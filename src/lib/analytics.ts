import { db, generateId, nowISO, todayISO, toLocalDateStr, toPaise, fromPaise, type DBUser, type DBTransaction, type DBSubscription, type DBCategoryBudget, type DBGoal } from './db';

export const EXCLUDED_EXPENSE_CATEGORIES = ['Savings', 'SecretVault', 'SecretVault_Processed'];

const EXCLUDED_CATEGORY_SET = new Set(['Savings', 'SecretVault', 'SecretVault_Processed']);
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseLocalDate(dateStr?: string): Date {
  if (!dateStr) return new Date(NaN);
  const trimmed = dateStr.trim();
  if (ISO_DATE_RE.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  const d = new Date(trimmed);
  if (isNaN(d.getTime())) return d;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Fast O(1) YYYY-MM-DD normalization without allocating Date objects for ISO strings. */
function normalizeDateKey(dateStr?: string): string {
  if (!dateStr) return '';
  const trimmed = dateStr.trim();
  if (ISO_DATE_RE.test(trimmed)) return trimmed;
  const parsed = parseLocalDate(trimmed);
  return !isNaN(parsed.getTime()) ? toLocalDateStr(parsed) : '';
}

function sumAmounts(items: Array<{ amount: number }>): number {
  let totalPaise = 0;
  for (const item of items) {
    totalPaise += toPaise(item.amount);
  }
  return fromPaise(totalPaise);
}

export function getBudgetCycle(user?: DBUser, referenceNow?: Date) {
  const today = referenceNow || new Date();
  const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const parsedStart = user?.last_budget_update ? parseLocalDate(user.last_budget_update) : new Date(NaN);
  let currentStart = !isNaN(parsedStart.getTime())
    ? new Date(parsedStart.getFullYear(), parsedStart.getMonth(), parsedStart.getDate())
    : new Date(today.getFullYear(), today.getMonth(), 1);

  const customBudgetDays = Math.floor(Number(user?.budget_days || 0));
  const hasCustomBudgetDays = Number.isFinite(customBudgetDays) && customBudgetDays > 0;
  const getCycleDays = (start: Date) =>
    hasCustomBudgetDays
      ? customBudgetDays
      : new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();

  // Roll forward if currentStart is in the past by at least one full cycle
  let iters = 0;
  while (iters < 2000) {
    iters++;
    const stepDays = getCycleDays(currentStart);
    if (stepDays <= 0 || isNaN(stepDays)) break;
    const nextStart = new Date(currentStart.getFullYear(), currentStart.getMonth(), currentStart.getDate() + stepDays);
    if (nextStart > todayMidnight) break;
    currentStart = nextStart;
  }

  let days = getCycleDays(currentStart);
  if (days <= 0 || isNaN(days)) days = 30;

  const endDate = new Date(currentStart.getFullYear(), currentStart.getMonth(), currentStart.getDate() + days - 1);

  // Elapsed days in this cycle (1-indexed, inclusive of today)
  const diffTime = todayMidnight.getTime() - currentStart.getTime();
  const rawElapsed = Math.floor(diffTime / (1000 * 60 * 60 * 24)) + 1;
  const elapsedDays = Math.min(Math.max(1, rawElapsed), days);
  const remainingDays = Math.max(1, days - elapsedDays + 1);

  // Previous cycle
  const prevDays = hasCustomBudgetDays
    ? days
    : new Date(currentStart.getFullYear(), currentStart.getMonth(), 0).getDate();
  const prevStart = new Date(currentStart.getFullYear(), currentStart.getMonth(), currentStart.getDate() - prevDays);
  const prevEnd = new Date(currentStart.getFullYear(), currentStart.getMonth(), currentStart.getDate() - 1);

  return {
    startStr: toLocalDateStr(currentStart),
    endStr: toLocalDateStr(endDate),
    prevStartStr: toLocalDateStr(prevStart),
    prevEndStr: toLocalDateStr(prevEnd),
    days,
    elapsedDays,
    remainingDays,
  };
}

export const isCreditTransaction = (t: DBTransaction) => t.type === 'credit' || ['Income', 'Salary', 'Refund'].includes(t.category);

// 1. computeSummary (Single-pass O(N) aggregation)
export async function computeSummary(user: DBUser, transactions?: DBTransaction[]) {
  const [allTransactions, subs, fallbackUser] = await Promise.all([
    transactions ? Promise.resolve(transactions) : db.transactions.toArray(),
    db.subscriptions.toArray(),
    user?.vault_balance !== undefined ? Promise.resolve(user) : db.users.toCollection().first(),
  ]);

  const cycle = getBudgetCycle(user);
  const nowLocal = new Date();
  const todayLocalStr = toLocalDateStr(nowLocal);
  const todayDate = new Date(nowLocal.getFullYear(), nowLocal.getMonth(), nowLocal.getDate());

  let rawExpensesPaise = 0;
  let vaultCycleSavedPaise = 0;
  let thisMonthCreditsPaise = 0;
  let totalSavedThisMonthPaise = 0;
  let lastMonthPaise = 0;
  let thisMonthExpenseCount = 0;

  let spentTodayExpensePaise = 0;
  let todayVaultPaise = 0;
  let today_tx_count = 0;
  let incomeTodayPaise = 0;
  let currentUnprocessedVaultPaise = 0;
  let hasNonVaultTx = false;

  let microTotalPaise = 0;
  const microExpenses: DBTransaction[] = [];
  const categoryTotals: Record<string, number> = {};
  const dailyTotalsPaise: Record<string, number> = {};

  for (let i = 0; i < allTransactions.length; i++) {
    const t = allTransactions[i];
    const cat = t.category;
    const isExcluded = EXCLUDED_CATEGORY_SET.has(cat);
    const isSecretVault = cat === 'SecretVault';
    const credit = isCreditTransaction(t);
    const amtPaise = toPaise(t.amount);
    const dateRaw = t.date || '';

    if (!isSecretVault) hasNonVaultTx = true;
    else currentUnprocessedVaultPaise += amtPaise;

    // Daily totals across all expenses + SecretVault
    if ((!isExcluded || isSecretVault) && !credit) {
      const dateKey = normalizeDateKey(dateRaw);
      if (dateKey) {
        dailyTotalsPaise[dateKey] = (dailyTotalsPaise[dateKey] || 0) + amtPaise;
      }
      if (dateKey === todayLocalStr || (!dateKey && dateRaw.startsWith(todayLocalStr))) {
        if (isSecretVault) {
          todayVaultPaise += amtPaise;
        } else {
          spentTodayExpensePaise += amtPaise;
          today_tx_count += 1;
        }
      }
    } else if (credit) {
      const dateKey = normalizeDateKey(dateRaw);
      if (dateKey === todayLocalStr || (!dateKey && dateRaw.startsWith(todayLocalStr))) {
        incomeTodayPaise += amtPaise;
      }
    }

    // Current cycle
    if (dateRaw >= cycle.startStr && dateRaw <= cycle.endStr) {
      if (isExcluded) {
        totalSavedThisMonthPaise += amtPaise;
        if (isSecretVault) vaultCycleSavedPaise += amtPaise;
      } else if (credit) {
        thisMonthCreditsPaise += amtPaise;
      } else {
        rawExpensesPaise += amtPaise;
        thisMonthExpenseCount += 1;
        categoryTotals[cat] = (categoryTotals[cat] || 0) + amtPaise;
        if (t.amount <= 150) {
          microTotalPaise += amtPaise;
          microExpenses.push(t);
        }
      }
    } else if (dateRaw >= cycle.prevStartStr && dateRaw <= cycle.prevEndStr) {
      if (!isExcluded && !credit) {
        lastMonthPaise += amtPaise;
      }
    }
  }

  const raw_expenses_this_month = fromPaise(rawExpensesPaise);
  const vault_cycle_saved = fromPaise(vaultCycleSavedPaise);
  // Adjust spent amount for active-cycle Secret Vault round-ups & stealth micro-savings
  const total_this_month = fromPaise(rawExpensesPaise + vaultCycleSavedPaise);
  const total_income_this_month = fromPaise(thisMonthCreditsPaise);
  const net_cash_flow = fromPaise(thisMonthCreditsPaise - (rawExpensesPaise + vaultCycleSavedPaise));
  const total_saved_this_month = fromPaise(totalSavedThisMonthPaise);
  const total_last_month = fromPaise(lastMonthPaise);

  let month_over_month_change = 0;
  if (total_last_month > 0) {
    month_over_month_change = Math.round((((total_this_month - total_last_month) / total_last_month) * 100) * 10) / 10;
  }

  let top_category = '';
  let top_category_paise = 0;
  for (const [cat, amtPaise] of Object.entries(categoryTotals)) {
    if (amtPaise > top_category_paise) {
      top_category_paise = amtPaise;
      top_category = cat;
    }
  }
  const top_category_amount = fromPaise(top_category_paise);

  const daily_average = Math.round((total_this_month / cycle.elapsedDays) * 100) / 100;
  const total_subscriptions_this_month = sumAmounts(subs);
  const db_vault_balance = fallbackUser?.vault_balance || 0;

  const badges: string[] = [];
  if (hasNonVaultTx) badges.push('First Steps');

  const monthly_budget = user.monthly_budget || 0;
  if (monthly_budget > 0 && total_saved_this_month > monthly_budget * 0.2) badges.push('Super Saver');

  const projected = daily_average * cycle.days;
  if (monthly_budget > 0 && projected < monthly_budget) badges.push('On Track');

  const daily_budget = monthly_budget > 0 ? monthly_budget / cycle.days : 0;
  const dailyBudgetPaise = daily_budget * 100;

  const createdDate = user?.created_at ? parseLocalDate(user.created_at) : new Date(todayDate);
  const minDate = isNaN(createdDate.getTime()) ? new Date(todayDate) : createdDate;
  minDate.setHours(0, 0, 0, 0);

  let current_streak = 0;
  const d = new Date(todayDate);
  let streakSafety = 0;
  while (d >= minDate && streakSafety < 60) {
    streakSafety++;
    const dStr = toLocalDateStr(d);
    if ((dailyTotalsPaise[dStr] || 0) <= dailyBudgetPaise + 1e-6) {
      current_streak++;
      d.setDate(d.getDate() - 1);
    } else {
      break;
    }
  }

  let best_streak = current_streak;
  let current_run = 0;
  const sortedDates = Object.keys(dailyTotalsPaise).sort();
  if (sortedDates.length > 0) {
    const earliest = parseLocalDate(sortedDates[0]);
    const tmpD = new Date(earliest);
    let runSafety = 0;
    while (tmpD <= todayDate && runSafety < 365) {
      runSafety++;
      const dStr = toLocalDateStr(tmpD);
      if ((dailyTotalsPaise[dStr] || 0) <= dailyBudgetPaise + 1e-6) {
        current_run++;
        if (current_run > best_streak) best_streak = current_run;
      } else {
        current_run = 0;
      }
      tmpD.setDate(tmpD.getDate() + 1);
    }
  }

  const streak_status = current_streak > 0 ? 'Active' : 'Broken';
  const spent_today_paise = spentTodayExpensePaise + todayVaultPaise;
  const spent_today = fromPaise(spent_today_paise);
  const income_today = fromPaise(incomeTodayPaise);

  const rawRemainingMonthlyPaise =
    toPaise(monthly_budget) - toPaise(total_this_month) - toPaise(total_subscriptions_this_month);
  const remaining_monthly = fromPaise(rawRemainingMonthlyPaise);
  const remainingMonthlyPaise = Math.max(0, rawRemainingMonthlyPaise);
  const remainingMonthly = fromPaise(remainingMonthlyPaise);
  const remainingDays = cycle.remainingDays;

  const daily_allowance = monthly_budget > 0
    ? Math.round((remainingMonthly / remainingDays) * 100) / 100
    : 0;

  const daily_start_cap = monthly_budget > 0
    ? Math.round((fromPaise(remainingMonthlyPaise + spent_today_paise) / remainingDays) * 100) / 100
    : 0;

  const balance_left_today = fromPaise(toPaise(daily_start_cap) - spent_today_paise);
  const vault_balance = fromPaise(toPaise(db_vault_balance) + currentUnprocessedVaultPaise);

  const micro_total = fromPaise(microTotalPaise);
  const micro_count = microExpenses.length;
  const micro_percentage = total_this_month > 0 ? Number(((micro_total / total_this_month) * 100).toFixed(1)) : 0;
  const micro_avg = micro_count > 0 ? Math.round(micro_total / micro_count) : 0;
  const chai_cups = Math.round(micro_total / 15);
  const micro_recent = microExpenses.slice(-5).reverse();

  return {
    total_this_month,
    raw_expenses_this_month,
    vault_cycle_saved,
    today_vault_saved: fromPaise(todayVaultPaise),
    remaining_monthly,
    total_income_this_month,
    net_cash_flow,
    total_saved_this_month,
    total_subscriptions_this_month,
    total_last_month,
    month_over_month_change,
    top_category,
    top_category_amount,
    transaction_count: thisMonthExpenseCount,
    daily_average,
    vault_balance,
    badges,
    next_badge_target: 'Consistent Saver',
    current_streak,
    best_streak,
    streak_status,
    spent_today,
    today_tx_count,
    daily_allowance,
    daily_start_cap,
    balance_left_today,
    remaining_days: remainingDays,
    cycle_days: cycle.days,
    cycle_start: cycle.startStr,
    cycle_end: cycle.endStr,
    income_today,
    micro_spend: {
      total: micro_total,
      count: micro_count,
      percentage: micro_percentage,
      avg: micro_avg,
      chai_cups,
      recent: micro_recent
    }
  };
}

// 2. computeCategories
export async function computeCategories(transactions?: DBTransaction[]) {
  const allTransactions = transactions || (await db.transactions.toArray());
  const todayDate = new Date();
  const firstOfThisMonthStr = toLocalDateStr(new Date(todayDate.getFullYear(), todayDate.getMonth(), 1));
  const endOfThisMonthStr = toLocalDateStr(new Date(todayDate.getFullYear(), todayDate.getMonth() + 1, 0));

  let totalPaise = 0;
  const categoryMap: Record<string, { paise: number; count: number }> = {};

  for (let i = 0; i < allTransactions.length; i++) {
    const t = allTransactions[i];
    if (
      t.date >= firstOfThisMonthStr &&
      t.date <= endOfThisMonthStr &&
      !EXCLUDED_CATEGORY_SET.has(t.category) &&
      !isCreditTransaction(t)
    ) {
      const p = toPaise(t.amount);
      totalPaise += p;
      const entry = categoryMap[t.category] || (categoryMap[t.category] = { paise: 0, count: 0 });
      entry.paise += p;
      entry.count += 1;
    }
  }

  const total = fromPaise(totalPaise);
  return Object.keys(categoryMap)
    .map(cat => {
      const amt = fromPaise(categoryMap[cat].paise);
      return {
        category: cat,
        amount: amt,
        percentage: total > 0 ? (amt / total) * 100 : 0,
        count: categoryMap[cat].count,
      };
    })
    .sort((a, b) => b.amount - a.amount);
}

// 3. computeTrends
export async function computeTrends(transactions?: DBTransaction[]) {
  const allTransactions = transactions || (await db.transactions.toArray());
  const now = new Date();
  const map: Record<string, number> = {};
  const orderedMonths: string[] = [];

  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const monthStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    map[monthStr] = 0;
    orderedMonths.push(monthStr);
  }

  const minMonthStr = orderedMonths[0];

  for (let i = 0; i < allTransactions.length; i++) {
    const t = allTransactions[i];
    if (EXCLUDED_CATEGORY_SET.has(t.category) || isCreditTransaction(t)) continue;
    const dateKey = normalizeDateKey(t.date);
    if (!dateKey) continue;
    const monthStr = dateKey.slice(0, 7);
    if (monthStr >= minMonthStr && map[monthStr] !== undefined) {
      map[monthStr] += toPaise(t.amount);
    }
  }

  return orderedMonths.map(month => ({ month, amount: fromPaise(map[month]) }));
}

// 4. computeHeatmap
export async function computeHeatmap(transactions?: DBTransaction[]) {
  const allTransactions = transactions || (await db.transactions.toArray());
  const todayDate = new Date();
  const firstOfThisMonthStr = toLocalDateStr(new Date(todayDate.getFullYear(), todayDate.getMonth(), 1));
  const endOfThisMonthStr = toLocalDateStr(new Date(todayDate.getFullYear(), todayDate.getMonth() + 1, 0));

  const heatmapPaise = [0, 0, 0, 0, 0, 0, 0]; // Sun..Sat
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  for (let i = 0; i < allTransactions.length; i++) {
    const t = allTransactions[i];
    if (
      t.date >= firstOfThisMonthStr &&
      t.date <= endOfThisMonthStr &&
      !EXCLUDED_CATEGORY_SET.has(t.category) &&
      !isCreditTransaction(t)
    ) {
      const d = parseLocalDate(t.date);
      if (!isNaN(d.getTime())) {
        heatmapPaise[d.getDay()] += toPaise(t.amount);
      }
    }
  }

  const orderedIdx = [1, 2, 3, 4, 5, 6, 0]; // Mon..Sun
  return orderedIdx.map(idx => ({
    day: days[idx],
    amount: fromPaise(heatmapPaise[idx]),
  }));
}

// 5. computeTopMerchants
export async function computeTopMerchants(transactions?: DBTransaction[]) {
  const allTransactions = transactions || (await db.transactions.toArray());
  const excludeCats = EXCLUDED_EXPENSE_CATEGORIES;

  const map: Record<string, { paise: number, count: number }> = {};
  
  allTransactions.forEach(t => {
    if (!excludeCats.includes(t.category) && !isCreditTransaction(t) && t.merchant_clean) {
      const key = t.merchant_clean.trim();
      if (!map[key]) map[key] = { paise: 0, count: 0 };
      map[key].paise += toPaise(t.amount);
      map[key].count += 1;
    }
  });

  return Object.keys(map).map(merchant => ({
    merchant,
    amount: fromPaise(map[merchant].paise),
    count: map[merchant].count
  })).sort((a, b) => b.amount - a.amount).slice(0, 10);
}

// 6. computeInsights
export async function computeInsights(user: DBUser, transactions?: DBTransaction[]) {
  const allTransactions = transactions || (await db.transactions.toArray());
  const excludeCats = EXCLUDED_EXPENSE_CATEGORIES;
  const todayDate = new Date(todayISO());
  
  const sevenDaysAgo = new Date(todayDate);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  
  const fourteenDaysAgo = new Date(todayDate);
  fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);

  const thisWeekTxs = allTransactions.filter(t => new Date(t.date) >= sevenDaysAgo && new Date(t.date) <= todayDate && !excludeCats.includes(t.category) && !isCreditTransaction(t));
  const lastWeekTxs = allTransactions.filter(t => new Date(t.date) >= fourteenDaysAgo && new Date(t.date) < sevenDaysAgo && !excludeCats.includes(t.category) && !isCreditTransaction(t));

  const insights: Array<{ title: string, message: string, explanation: string, type: 'warning' | 'positive' | 'info', icon: string }> = [];

  const thisWeekCats: Record<string, number> = {};
  thisWeekTxs.forEach(t => thisWeekCats[t.category] = (thisWeekCats[t.category] || 0) + t.amount);
  
  const lastWeekCats: Record<string, number> = {};
  lastWeekTxs.forEach(t => lastWeekCats[t.category] = (lastWeekCats[t.category] || 0) + t.amount);

  for (const cat in thisWeekCats) {
    const lwAmt = lastWeekCats[cat] || 0;
    const twAmt = thisWeekCats[cat];
    if (lwAmt > 0) {
      const change = ((twAmt - lwAmt) / lwAmt) * 100;
      if (change > 30) {
        insights.push({ 
          title: `${cat} Spending Up`,
          message: `Your ${cat} expenses rose by ${change.toFixed(0)}% this week.`,
          explanation: `You spent ₹${Math.round(twAmt - lwAmt).toLocaleString('en-IN')} more on ${cat} compared to last week. Checking small recurring habits can help you cut back.`,
          type: 'warning', 
          icon: '📈' 
        });
      } else if (change < -20) {
        insights.push({ 
          title: `${cat} Savings`,
          message: `Great job! You cut ${cat} spending by ${Math.abs(change).toFixed(0)}% this week.`,
          explanation: `You saved ₹${Math.round(lwAmt - twAmt).toLocaleString('en-IN')} on ${cat} this week compared to last week. Keep up the disciplined spending!`,
          type: 'positive', 
          icon: '🎉' 
        });
      }
    }
  }

  const firstOfThisMonth = new Date(todayDate.getFullYear(), todayDate.getMonth(), 1);
  const thisMonthExpenses = allTransactions.filter(t => new Date(t.date) >= firstOfThisMonth && new Date(t.date) <= todayDate && !excludeCats.includes(t.category) && !isCreditTransaction(t));
  const total_this_month = thisMonthExpenses.reduce((sum, t) => sum + t.amount, 0);
  const daily_average = total_this_month / Math.max(1, todayDate.getDate());
  const projected = daily_average * new Date(todayDate.getFullYear(), todayDate.getMonth() + 1, 0).getDate();
  
  const monthly_budget = user.monthly_budget || 0;
  if (monthly_budget > 0) {
    if (projected > monthly_budget * 1.1) {
      insights.push({ 
        title: 'Budget Alert',
        message: 'At your current daily pace, you might exceed your monthly budget.',
        explanation: `Your projected monthly spend is ₹${Math.round(projected).toLocaleString('en-IN')} against your budget of ₹${monthly_budget.toLocaleString('en-IN')}. Try pacing discretionary expenses for the rest of the month.`,
        type: 'warning', 
        icon: '⚠️' 
      });
    } else if (projected < monthly_budget * 0.8) {
      insights.push({ 
        title: 'Budget On Track',
        message: 'You are spending well within your monthly budget!',
        explanation: `You are projected to finish the month under budget with healthy surplus savings. Excellent financial discipline!`,
        type: 'positive', 
        icon: '✅' 
      });
    }
  }

  const topMerchants = await computeTopMerchants(allTransactions);
  if (topMerchants.length > 0) {
    const thisMonthTop = topMerchants[0];
    if (thisMonthTop.amount > 500) {
      insights.push({ 
        title: 'Top Merchant',
        message: `You spent ₹${thisMonthTop.amount.toLocaleString('en-IN')} at ${thisMonthTop.merchant} this month.`,
        explanation: `${thisMonthTop.merchant} represents your largest single vendor spend so far this month.`,
        type: 'info', 
        icon: '🛍️' 
      });
    }
  }

  const totalThisWeek = thisWeekTxs.reduce((sum, t) => sum + t.amount, 0);
  const totalLastWeek = lastWeekTxs.reduce((sum, t) => sum + t.amount, 0);
  if (totalLastWeek > 0) {
    const diff = totalThisWeek - totalLastWeek;
    if (diff > 0) {
      insights.push({ 
        title: 'Weekly Spending Up',
        message: `Overall spending is up by ₹${diff.toLocaleString('en-IN')} compared to last week.`,
        explanation: 'Your total weekly purchases increased compared to the previous week.',
        type: 'warning', 
        icon: '📊' 
      });
    } else if (diff < 0) {
      insights.push({ 
        title: 'Weekly Spending Down',
        message: `Overall spending dropped by ₹${Math.abs(diff).toLocaleString('en-IN')} compared to last week.`,
        explanation: 'You spent less money overall this week than the week prior. Great work!',
        type: 'positive', 
        icon: '📉' 
      });
    }
  }

  if (insights.length === 0) {
    insights.push({ 
      title: 'Getting Started',
      message: 'Keep adding expenses to see personalized insights!',
      explanation: 'As you log daily transactions, Lumina automatically detects spending patterns and suggests ways to save money.',
      type: 'info', 
      icon: '💡' 
    });
  }

  return insights;
}

// 7. computeAlerts
export async function computeAlerts(user: DBUser, transactions?: DBTransaction[]) {
  const alerts: Array<{ id: string, type: string, title: string, message: string, icon: string }> = [];

  const [allTransactions, categories, subs, goals] = await Promise.all([
    transactions ? Promise.resolve(transactions) : db.transactions.toArray(),
    db.categoryBudgets.toArray(),
    db.subscriptions.toArray(),
    db.goals.toArray(),
  ]);

  const summary = await computeSummary(user, allTransactions);
  const monthly_budget = user.monthly_budget || 0;
  
  if (monthly_budget > 0 && summary.total_this_month >= monthly_budget * 0.8) {
    alerts.push({
      id: generateId(),
      type: 'danger',
      title: 'Budget Alert',
      message: `You have spent ${(summary.total_this_month / monthly_budget * 100).toFixed(0)}% of your monthly budget.`,
      icon: 'alert-triangle'
    });
  }

  const todayDate = new Date();
  const daysInMonth = new Date(todayDate.getFullYear(), todayDate.getMonth() + 1, 0).getDate();
  const daily_limit = monthly_budget / daysInMonth;
  const todayStr = toLocalDateStr(todayDate);
  const todayTxs = allTransactions.filter(t => t.date.startsWith(todayStr) && !EXCLUDED_EXPENSE_CATEGORIES.includes(t.category));
  const todayTotal = todayTxs.reduce((sum, t) => sum + t.amount, 0);
  
  if (daily_limit > 0 && todayTotal > daily_limit * 1.5) {
    alerts.push({
      id: generateId(),
      type: 'danger',
      title: 'Overspending',
      message: `You have exceeded your daily limit by spending ₹${todayTotal} today.`,
      icon: 'alert-triangle'
    });
  }

  for (const cat of categories) {
    const spent = await computeSpentThisMonth(cat.category, allTransactions);
    if (cat.amount > 0 && spent >= cat.amount * 0.8) {
      alerts.push({
        id: generateId(),
        type: 'warning',
        title: 'Category Budget Alert',
        message: `You have spent ₹${spent} out of ₹${cat.amount} for ${cat.category}.`,
        icon: 'pie-chart'
      });
    }
  }

  const todayDay = todayDate.getDate();
  for (const sub of subs) {
    let diff = sub.billing_day - todayDay;
    if (diff < 0) diff += daysInMonth; 
    if (diff <= 3) {
      alerts.push({
        id: generateId(),
        type: 'info',
        title: 'Subscription Reminder',
        message: `${sub.merchant} (₹${sub.amount}) is due in ${diff} day(s).`,
        icon: 'calendar'
      });
    }
  }

  for (const goal of goals) {
    if (goal.target_amount > 0) {
      const progress = goal.saved_amount / goal.target_amount;
      if (progress >= 1) {
        alerts.push({
          id: generateId(),
          type: 'positive',
          title: 'Goal Achieved!',
          message: `Congratulations! You have reached your goal: ${goal.name}.`,
          icon: 'target'
        });
      } else if (progress >= 0.5) {
        alerts.push({
          id: generateId(),
          type: 'info',
          title: 'Goal Milestone',
          message: `You are ${Math.floor(progress * 100)}% of the way to your goal: ${goal.name}.`,
          icon: 'target'
        });
      }
    }
  }

  return alerts;
}

// 8. generateRoast
export async function generateRoast(user: DBUser, data: { amount: number, category: string, merchant: string }) {
  const allTransactions = await db.transactions.toArray();
  const firstOfThisMonthStr = toLocalDateStr(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  
  const categoryTxs = allTransactions.filter(t => t.category === data.category && t.date >= firstOfThisMonthStr);
  const total = categoryTxs.reduce((sum, t) => sum + t.amount, 0) + data.amount;
  const count = categoryTxs.length + 1;

  const monthly_budget = user.monthly_budget || 0;
  
  let barrierHit = false;
  if (count > 5 || (monthly_budget > 0 && total > monthly_budget * 0.25)) {
    barrierHit = true;
  }

  if (!barrierHit) return { message: null };

  const roasts: Record<string, string[]> = {
    'Food & Dining': [
      `₹${data.amount} at ${data.merchant}? Are you allergic to your own kitchen?`,
      `Another ₹${data.amount} on food? Your tastebuds are living better than you.`
    ],
    'Entertainment': [
      `₹${data.amount} on ${data.merchant}? I hope you're having fun, because your wallet is crying.`,
      `Entertainment is cool, but is ${data.merchant} really worth ₹${data.amount}?`
    ],
    'Shopping': [
      `₹${data.amount} at ${data.merchant}?! Do you really need more stuff?`,
      `Your closet might be full, but your bank account is getting empty after that ₹${data.amount} at ${data.merchant}.`
    ],
    'General': [
      `₹${data.amount} on ${data.merchant}? Are we made of money now?`,
      `That's ₹${data.amount} you could have saved. Just saying.`
    ]
  };

  const templates = roasts[data.category] || roasts['General'];
  const template = templates[Math.floor(Math.random() * templates.length)];

  let context = '';
  if (count > 5) context = ` (This is your ${count}th time spending on ${data.category} this month!)`;
  else if (monthly_budget > 0 && total > monthly_budget * 0.25) context = ` (You've spent over 25% of your budget on ${data.category}!)`;

  return { message: template + context };
}

// 9. computeWrapUp
export async function computeWrapUp() {
  const allTransactions = await db.transactions.toArray();
  const todayDate = new Date();
  const todayStr = todayISO();
  const firstOfThisMonthStr = toLocalDateStr(new Date(todayDate.getFullYear(), todayDate.getMonth(), 1));
  const firstOfLastMonthStr = toLocalDateStr(new Date(todayDate.getFullYear(), todayDate.getMonth() - 1, 1));
  const excludeCats = ['Savings', 'SecretVault', 'SecretVault_Processed'];

  const thisMonthExpenses = allTransactions.filter(t => t.date >= firstOfThisMonthStr && t.date <= todayStr && !excludeCats.includes(t.category) && !isCreditTransaction(t));
  const lastMonthExpenses = allTransactions.filter(t => t.date >= firstOfLastMonthStr && t.date < firstOfThisMonthStr && !excludeCats.includes(t.category) && !isCreditTransaction(t));

  const total_spent = sumAmounts(thisMonthExpenses);
  const total_last_month = sumAmounts(lastMonthExpenses);

  const categoryTotals: Record<string, number> = {};
  let biggest_splurge_merchant = '';
  let biggest_splurge_amount = 0;

  thisMonthExpenses.forEach(t => {
    categoryTotals[t.category] = (categoryTotals[t.category] || 0) + toPaise(t.amount);
    if (t.amount > biggest_splurge_amount) {
      biggest_splurge_amount = t.amount;
      biggest_splurge_merchant = t.merchant_clean || 'Unknown';
    }
  });

  let top_category = '';
  let top_category_paise = 0;
  for (const [cat, amtPaise] of Object.entries(categoryTotals)) {
    if (amtPaise > top_category_paise) {
      top_category_paise = amtPaise;
      top_category = cat;
    }
  }
  const top_category_amount = fromPaise(top_category_paise);
  const top_category_percentage = total_spent > 0 ? Math.round((top_category_amount / total_spent) * 100) : 0;

  // Compute merchant frequency
  const merchantCounts: Record<string, { count: number; paise: number }> = {};
  thisMonthExpenses.forEach(t => {
    const name = t.merchant_clean || 'Store';
    if (!merchantCounts[name]) merchantCounts[name] = { count: 0, paise: 0 };
    merchantCounts[name].count += 1;
    merchantCounts[name].paise += toPaise(t.amount);
  });
  const sortedMerchants = Object.entries(merchantCounts).sort(([, a], [, b]) => b.count - a.count);
  const top_merchant = sortedMerchants.length > 0
    ? { name: sortedMerchants[0][0], count: sortedMerchants[0][1].count, amount: fromPaise(sortedMerchants[0][1].paise) }
    : { name: 'Stores', count: 0, amount: 0 };

  // Calculate No-Spend Days this month
  const spendDates = new Set(thisMonthExpenses.map(t => t.date));
  const currentDay = todayDate.getDate();
  const no_spend_days = Math.max(0, currentDay - spendDates.size);

  // Calculate Income
  const thisMonthIncome = sumAmounts(
    allTransactions.filter(t => t.date >= firstOfThisMonthStr && t.date <= todayStr && isCreditTransaction(t))
  );

  const net_savings = fromPaise(toPaise(thisMonthIncome) - toPaise(total_spent));
  const savings_vs_last_month = fromPaise(toPaise(total_last_month) - toPaise(total_spent));
  const is_positive_savings = savings_vs_last_month >= 0;

  // Determine Archetype
  let archetype = {
    title: 'The Balanced Strategist ⚖️',
    desc: 'Smart, calculated, and mindful with your money across the board.',
    icon: '⚖️'
  };
  if (top_category === 'Food & Dining' && top_category_percentage >= 30) {
    archetype = {
      title: 'The Foodie Connoisseur 🍕',
      desc: 'Good food is your love language! Treat yourself, but mind those delivery fees.',
      icon: '🍕'
    };
  } else if (top_category === 'Shopping' && top_category_percentage >= 30) {
    archetype = {
      title: 'The Style Icon 🛍️',
      desc: 'You appreciate great quality. Your deliveries keep the packages rolling in!',
      icon: '🛍️'
    };
  } else if (top_category === 'Transport' && top_category_percentage >= 20) {
    archetype = {
      title: 'The City Explorer 🚗',
      desc: 'Always on the move. Your cabs and transit keep your life in the fast lane.',
      icon: '🚗'
    };
  } else if (top_category === 'Entertainment' && top_category_percentage >= 20) {
    archetype = {
      title: 'The Culture Connoisseur 🎬',
      desc: 'Movies, concerts, and streaming keep your weekends electric!',
      icon: '🎬'
    };
  } else if (net_savings > 0 && net_savings >= total_spent) {
    archetype = {
      title: 'The Zen Wealth Builder 🧘',
      desc: 'Remarkable discipline! You saved more money than you spent this month.',
      icon: '🧘'
    };
  }

  return {
    month: todayDate.toLocaleString('default', { month: 'long' }),
    total_spent,
    total_income: thisMonthIncome,
    net_savings,
    top_category,
    top_category_amount,
    top_category_percentage,
    biggest_splurge_merchant,
    biggest_splurge_amount,
    savings_vs_last_month: Math.abs(savings_vs_last_month),
    is_positive_savings,
    no_spend_days,
    top_merchant,
    archetype,
  };
}

// 10. computeGoalMetrics
export function computeGoalMetrics(goal: DBGoal, user: DBUser) {
  let progress_percent = (goal.saved_amount / goal.target_amount) * 100;
  if (progress_percent > 100) progress_percent = 100;

  let months_remaining = 0;
  let monthly_needed = 0;
  let weekly_needed = 0;
  let daily_needed = 0;

  if (goal.target_date) {
    const today = new Date(todayISO());
    const target = new Date(goal.target_date);
    if (target > today) {
      const diffTime = Math.abs(target.getTime() - today.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      months_remaining = diffDays / 30; 
      const remaining_amount = goal.target_amount - goal.saved_amount;
      
      if (months_remaining > 0) monthly_needed = remaining_amount / months_remaining;
      weekly_needed = remaining_amount / (diffDays / 7);
      daily_needed = remaining_amount / diffDays;
    }
  }

  let strategy = "Keep saving!";
  if (user.user_persona === 'hostel_student') {
    strategy = "Skip ordering snacks 2-3 times a week to boost your savings.";
  } else if (user.user_persona === 'school_student') {
    strategy = "Save a small portion of your pocket money immediately when you receive it.";
  } else if (user.user_persona === 'married_employee') {
    strategy = "Try cooking at home more often instead of dining out to reach this goal faster.";
  } else if (user.user_persona === 'unmarried_employee') {
    strategy = "Skip an outing or two this month, and you'll hit your target sooner.";
  }

  return {
    progress_percent,
    monthly_needed,
    weekly_needed,
    daily_needed,
    strategy
  };
}

// 11. syncRollover
export async function syncRollover(budget: DBCategoryBudget, transactions?: DBTransaction[]) {
  const todayDate = new Date();
  const currentMonthStartStr = toLocalDateStr(new Date(todayDate.getFullYear(), todayDate.getMonth(), 1));
  
  if (budget.month_updated && budget.month_updated < currentMonthStartStr) {
    const allTransactions = transactions || (await db.transactions.toArray());
    
    const updatedMonthStart = new Date(budget.month_updated);
    const nextMonthStart = new Date(updatedMonthStart.getFullYear(), updatedMonthStart.getMonth() + 1, 1);
    
    const lastTrackedTxs = allTransactions.filter(t => 
      t.category === budget.category && 
      new Date(t.date) >= updatedMonthStart && 
      new Date(t.date) < nextMonthStart
    );
    
    const spent = lastTrackedTxs.reduce((sum, t) => sum + t.amount, 0);
    const rolloverBalance = budget.rollover_balance || 0;
    const savings = (budget.amount + rolloverBalance) - spent;
    
    const newRolloverBalance = savings > 0 ? savings : 0;
    
    budget.rollover_balance = newRolloverBalance;
    budget.month_updated = currentMonthStartStr;
    
    await db.categoryBudgets.put(budget);
  }
  return budget;
}

// 12. computeSpentThisMonth
export async function computeSpentThisMonth(category: string, transactions?: DBTransaction[]) {
  const allTransactions = transactions || (await db.transactions.toArray());
  const todayDate = new Date();
  const firstOfThisMonthStr = toLocalDateStr(new Date(todayDate.getFullYear(), todayDate.getMonth(), 1));
  const endOfThisMonthStr = toLocalDateStr(new Date(todayDate.getFullYear(), todayDate.getMonth() + 1, 0));

  const matching = allTransactions.filter(
    t => t.category === category && t.date >= firstOfThisMonthStr && t.date <= endOfThisMonthStr && !isCreditTransaction(t)
  );
  return sumAmounts(matching);
}
