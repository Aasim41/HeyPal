import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Capacitor } from '@capacitor/core';

const NAV_HISTORY_KEY = 'lumina_nav_history_stack';

function getNavHistory(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = sessionStorage.getItem(NAV_HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function setNavHistory(stack: string[]) {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(NAV_HISTORY_KEY, JSON.stringify(stack.slice(-20)));
  } catch {}
}

function splitPathSuffix(rawPath: string): { pathOnly: string; query: string; hash: string } {
  const hashIdx = rawPath.indexOf('#');
  const hash = hashIdx >= 0 ? rawPath.slice(hashIdx) : '';
  const beforeHash = hashIdx >= 0 ? rawPath.slice(0, hashIdx) : rawPath;
  const queryIdx = beforeHash.indexOf('?');
  const query = queryIdx >= 0 ? beforeHash.slice(queryIdx) : '';
  const pathOnly = queryIdx >= 0 ? beforeHash.slice(0, queryIdx) : beforeHash;
  return { pathOnly, query, hash };
}

export function normalizeRoute(path: string): string {
  if (!path) return '/';
  const { pathOnly } = splitPathSuffix(path);
  const clean = pathOnly.replace(/^\/+/, '').replace(/\/+$/, '').replace(/(^|\/)index\.html$/, '');
  return clean ? `/${clean}` : '/';
}

export function appNavigate(path: string, options: { replace?: boolean } = {}) {
  if (typeof window === 'undefined') return;
  const { query, hash } = splitPathSuffix(path);
  const targetRoute = normalizeRoute(path);
  const currentRoute = normalizeRoute(window.location.pathname);

  if (targetRoute === currentRoute && !query && !hash) return;

  if (!options.replace) {
    const stack = getNavHistory();
    if (stack.length === 0 || stack[stack.length - 1] !== currentRoute) {
      stack.push(currentRoute);
      setNavHistory(stack);
    }
  }

  const clean = targetRoute.replace(/^\/+/, '');
  const baseUrl = Capacitor.isNativePlatform()
    ? (!clean ? '/index.html' : `/${clean}/index.html`)
    : (clean ? `/${clean}/` : '/');
  const url = `${baseUrl}${query}${hash}`;

  if (options.replace) {
    window.location.replace(url);
  } else {
    window.location.assign(url);
  }
}

export function appBack(fallback: string = '/') {
  if (typeof window === 'undefined') return;
  const currentRoute = normalizeRoute(window.location.pathname);
  const stack = getNavHistory();

  // Pop any duplicate current routes
  while (stack.length > 0 && stack[stack.length - 1] === currentRoute) {
    stack.pop();
  }

  const prev = stack.pop();
  setNavHistory(stack);

  let destination = prev || normalizeRoute(fallback);
  if (destination === currentRoute && destination !== '/') {
    destination = '/';
  }

  appNavigate(destination, { replace: true });
}

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatTitleCase(str: string): string {
  if (!str) return '';
  return str
    .replace(/[_-]/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase());
}

const INR_CURRENCY_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const DATE_UTC_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

const DATE_LOCAL_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

const MONTH_UTC_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const FORMAT_DATE_CACHE = new Map<string, string>();
const FORMAT_MONTH_CACHE = new Map<string, string>();
const ISO_DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function formatCurrency(amount: number): string {
  return INR_CURRENCY_FORMATTER.format(amount);
}

export function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDate(dateStr?: string | null): string {
  if (!dateStr || typeof dateStr !== 'string' || !dateStr.trim()) {
    return 'N/A';
  }
  const trimmed = dateStr.trim();
  const cached = FORMAT_DATE_CACHE.get(trimmed);
  if (cached !== undefined) return cached;

  try {
    let formatted: string;
    // Interpret YYYY-MM-DD in UTC to prevent timezone day-shift glitches
    if (ISO_DATE_ONLY_RE.test(trimmed)) {
      const [year, month, day] = trimmed.split('-').map(Number);
      const date = new Date(Date.UTC(year, month - 1, day));
      if (isNaN(date.getTime())) return 'N/A';
      formatted = DATE_UTC_FORMATTER.format(date);
    } else {
      const date = new Date(trimmed);
      if (isNaN(date.getTime())) return 'N/A';
      formatted = DATE_LOCAL_FORMATTER.format(date);
    }
    if (FORMAT_DATE_CACHE.size >= 500) FORMAT_DATE_CACHE.clear();
    FORMAT_DATE_CACHE.set(trimmed, formatted);
    return formatted;
  } catch {
    return 'N/A';
  }
}

export function formatMonth(monthStr?: string | null): string {
  if (!monthStr || typeof monthStr !== 'string' || !monthStr.trim()) {
    return '';
  }
  const trimmed = monthStr.trim();
  const cached = FORMAT_MONTH_CACHE.get(trimmed);
  if (cached !== undefined) return cached;

  try {
    const parts = trimmed.split('-');
    if (parts.length !== 2) return monthStr;
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);
    if (isNaN(year) || isNaN(month) || month < 1 || month > 12) {
      return monthStr;
    }
    const date = new Date(Date.UTC(year, month - 1, 1));
    if (isNaN(date.getTime())) return monthStr;
    const formatted = MONTH_UTC_FORMATTER.format(date);
    if (FORMAT_MONTH_CACHE.size >= 120) FORMAT_MONTH_CACHE.clear();
    FORMAT_MONTH_CACHE.set(trimmed, formatted);
    return formatted;
  } catch {
    return monthStr;
  }
}

export const CATEGORY_COLORS: Record<string, string> = {
  "Chai & Snacks": "#f59e0b", // warm amber tea / cutting chai
  "Food & Dining": "#f97316", // cat-food
  "Entertainment": "#a855f7", // cat-entertainment
  "Shopping": "#3b82f6", // cat-shopping
  "Transport": "#06b6d4", // cat-transport
  "Utilities": "#eab308", // cat-utilities
  "Housing": "#ec4899", // cat-housing
  "Health & Fitness": "#0ea5e9", // sky blue instead of green
  "Savings": "#6366f1", // indigo instead of emerald green
  "Miscellaneous": "#64748b", // cat-misc
};

const UNCLEAR_CATEGORIES = new Set(['miscellaneous', 'other', 'uncategorized', 'unknown']);

/** Returns true when a transaction has no specific inferred or assigned category label. */
export function isUnclearCategory(category?: string | null): boolean {
  if (!category) return true;
  return UNCLEAR_CATEGORIES.has(category.trim().toLowerCase());
}

export function getCategoryColor(category: string): string {
  return CATEGORY_COLORS[category] || CATEGORY_COLORS["Miscellaneous"];
}

export function getCategoryIcon(category: string): string {
  const icons: Record<string, string> = {
    "Chai & Snacks": "coffee",
    "Food & Dining": "utensils",
    "Entertainment": "film",
    "Shopping": "shopping-bag",
    "Transport": "car",
    "Utilities": "zap",
    "Housing": "home",
    "Health & Fitness": "heart-pulse",
    "Savings": "piggy-bank",
    "Miscellaneous": "circle-ellipsis"
  };
  return icons[category] || "circle-ellipsis";
}

// Persona configurations
export const PERSONA_CONFIGS: Record<string, {
  label: string;
  icon: string;
  color: string;
  categories: string[];
  budgetRange: [number, number];
  budgetPlaceholder: string;
  quickActions: string[];
}> = {
  hostel_student: {
    label: 'Hostel Student',
    icon: '🎓',
    color: '#f59e0b',
    categories: ['Mess & Food', 'Canteen & Snacks', 'Transport', 'Books & Xerox', 'Stationery', 'Laundry', 'Entertainment', 'Miscellaneous'],
    budgetRange: [3000, 12000],
    budgetPlaceholder: '8000',
    quickActions: ['Split Bill', 'Canteen', 'Books'],
  },
  school_student: {
    label: 'School Student',
    icon: '🎒',
    color: '#3b82f6',
    categories: ['School Fees', 'Stationery', 'Snacks & Tiffin', 'Transport / Bus', 'Hobbies & Gaming', 'Books', 'Entertainment', 'Miscellaneous'],
    budgetRange: [1000, 5000],
    budgetPlaceholder: '3000',
    quickActions: ['Snacks', 'Stationery', 'Gaming'],
  },
  unmarried_employee: {
    label: 'Single Professional',
    icon: '💻',
    color: '#8b5cf6',
    categories: ['Food & Dining', 'Rent & Maintenance', 'Subscriptions', 'Transport', 'Shopping', 'Outings', 'SIP / Investments', 'Bills & Utilities', 'Healthcare', 'Entertainment', 'Miscellaneous'],
    budgetRange: [25000, 90000],
    budgetPlaceholder: '50000',
    quickActions: ['Subscriptions', 'Save Money', 'Split Bill'],
  },
  married_employee: {
    label: 'Family',
    icon: '🏠',
    color: '#10b981',
    categories: ['Groceries & Provisions', 'Home Loan / Rent', 'Electricity & Bills', 'Insurance & Health', 'Child Education', 'Transport', 'Shopping', 'Entertainment', 'Family Emergency', 'SIP / Investments', 'Miscellaneous'],
    budgetRange: [50000, 200000],
    budgetPlaceholder: '100000',
    quickActions: ['Groceries', 'Bills', 'EMI'],
  },
};
