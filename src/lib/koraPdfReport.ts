'use client';

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { db, todayISO } from './db';
import { currencySymbol, ensureKoraProfile, formatLitres } from './koraStore';

export async function buildMonthlyPdfReport(): Promise<{ doc: jsPDF; filename: string; blob: Blob }> {
  const monthPrefix = todayISO().slice(0, 7);
  const [profile, txs, healthLogs, workouts, focusSessions, tasks, moods] = await Promise.all([
    ensureKoraProfile(),
    db.transactions.toArray().catch(() => []),
    db.healthLogs.toArray().catch(() => []),
    db.workouts.toArray().catch(() => []),
    db.focusSessions.toArray().catch(() => []),
    db.tasks.toArray().catch(() => []),
    db.moodEntries.toArray().catch(() => []),
  ]);

  const sym = currencySymbol(profile.currency);
  const monthTxs = txs.filter(
    (t) => t.date?.startsWith(monthPrefix) && t.status !== 'cancelled' && t.type !== 'credit'
  );
  const totalSpent =
    monthTxs.reduce((s, t) => {
      const paise =
        t.amount_paise && Number.isFinite(t.amount_paise)
          ? Math.abs(Math.round(t.amount_paise))
          : Math.round(Math.abs(Number(t.amount || 0)) * 100);
      return s + paise;
    }, 0) / 100;

  const monthHealth = healthLogs.filter((h) => h.date?.startsWith(monthPrefix));
  const avgWater = monthHealth.length
    ? Math.round(monthHealth.reduce((s, h) => s + h.waterMl, 0) / monthHealth.length)
    : 0;
  const avgSteps = monthHealth.length
    ? Math.round(monthHealth.reduce((s, h) => s + h.steps, 0) / monthHealth.length)
    : 0;
  const sleepDays = monthHealth.filter((h) => h.sleepHours > 0);
  const avgSleep = sleepDays.length
    ? (sleepDays.reduce((s, h) => s + h.sleepHours, 0) / sleepDays.length).toFixed(1)
    : '0';

  const monthWorkouts = workouts.filter((w) => w.date?.startsWith(monthPrefix));
  const totalWorkoutMin = monthWorkouts.reduce((s, w) => s + w.durationMin, 0);

  const monthFocusMin = focusSessions
    .filter((f) => f.completedAt?.startsWith(monthPrefix) && f.mode === 'focus')
    .reduce((s, f) => s + f.durationMin, 0);

  const tasksDone = tasks.filter((t) => t.completed).length;
  const monthMoods = moods.filter((m) => m.date?.startsWith(monthPrefix));
  const avgMood = monthMoods.length
    ? (monthMoods.reduce((s, m) => s + m.score, 0) / monthMoods.length).toFixed(1)
    : 'N/A';

  const doc = new jsPDF();
  doc.setFillColor(62, 39, 35);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setTextColor(250, 246, 241);
  doc.setFontSize(20);
  doc.text('HeyPal Monthly Report', 14, 18);
  doc.setFontSize(10);
  doc.text(`${profile.userName || 'User'}  |  Period: ${monthPrefix}`, 14, 26);

  doc.setTextColor(43, 29, 22);
  autoTable(doc, {
    startY: 42,
    head: [['Category', 'Metric', 'Value']],
    headStyles: { fillColor: [62, 39, 35] },
    body: [
      ['Money', 'Total Spent', `${sym}${Math.round(totalSpent).toLocaleString()}`],
      ['Money', 'Monthly Budget', `${sym}${Math.round(profile.monthlyBudget || 0).toLocaleString()}`],
      ['Money', 'Expenses Logged', `${monthTxs.length}`],
      ['Health', 'Avg Daily Water', `${formatLitres(avgWater)} (goal ${formatLitres(profile.waterGoalMl)})`],
      ['Health', 'Avg Daily Steps', `${avgSteps.toLocaleString()} (goal ${profile.stepGoal.toLocaleString()})`],
      ['Health', 'Avg Sleep', `${avgSleep} hours`],
      ['Health', 'Workouts Completed', `${monthWorkouts.length} sessions (${totalWorkoutMin} min)`],
      ['Focus', 'Total Focus Time', `${monthFocusMin} minutes`],
      ['Tasks', 'Completed Tasks', `${tasksDone} / ${tasks.length}`],
      ['Mood', 'Average Mood Score', `${avgMood} / 5`],
    ],
  });

  if (monthTxs.length > 0) {
    const startY = ((doc as any).lastAutoTable?.finalY || 120) + 12;
    doc.setFontSize(13);
    doc.text('Recent Expenses This Month', 14, startY);
    autoTable(doc, {
      startY: startY + 4,
      head: [['Date', 'Merchant', 'Category', 'Amount']],
      headStyles: { fillColor: [45, 82, 65] },
      body: monthTxs
        .slice(0, 25)
        .map((t) => [t.date, t.merchant_clean || t.merchant_raw, t.category, `${sym}${t.amount}`]),
    });
  }

  const filename = `heypal-monthly-report-${monthPrefix}.pdf`;
  const blob = doc.output('blob');
  return { doc, filename, blob };
}

export async function downloadMonthlyPdfReport(): Promise<void> {
  const { doc, filename } = await buildMonthlyPdfReport();
  doc.save(filename);
}
