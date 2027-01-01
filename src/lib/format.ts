/* Decimal-safe formatting and date helpers for Traack Finance */

const inrFormatter0 = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

const inrFormatter2 = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Round strictly to 2 decimal places (paise-safe) */
export function round2(v: number): number {
  const n = Number.isFinite(v) ? v : 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Round strictly to 4 decimal places (unit/price-safe) */
export function round4(v: number): number {
  const n = Number.isFinite(v) ? v : 0;
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
}

/** Round strictly to 6 decimal places (quantity-safe) */
export function round6(v: number): number {
  const n = Number.isFinite(v) ? v : 0;
  return Math.round((n + Number.EPSILON) * 1000000) / 1000000;
}

/** Safe addition in integer paise */
export function addMoney(...values: number[]): number {
  let paise = 0;
  for (const v of values) {
    paise += Math.round((Number.isFinite(v) ? v : 0) * 100);
  }
  return paise / 100;
}

export function fmtInr(n: number): string {
  const v = Number.isFinite(n) ? n : 0;
  const abs = Math.abs(v);
  return (v < -0.004 ? '-' : '') + inrFormatter0.format(abs);
}

export function fmtInr2(n: number): string {
  const v = Number.isFinite(n) ? n : 0;
  const abs = Math.abs(v);
  return (v < -0.004 ? '-' : '') + inrFormatter2.format(abs);
}

export function fmtSignedInr(n: number): string {
  const v = round2(n);
  if (Math.abs(v) < 0.005) return fmtInr(0);
  return (v > 0 ? '+' : '') + fmtInr(v);
}

export function fmtAxisInr(v: number): string {
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(abs >= 1e8 ? 0 : 1)}Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(abs >= 1e6 ? 0 : 1)}L`;
  if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(abs >= 1e4 ? 0 : 1)}k`;
  return `${sign}₹${Math.round(abs)}`;
}

export function fmtNum(n: number, maxDec = 4): string {
  const v = Number.isFinite(n) ? n : 0;
  return v.toLocaleString('en-IN', { maximumFractionDigits: maxDec });
}

export function fmtPct(n: number | null | undefined, digits = 2, withSign = false): string {
  if (n == null || !Number.isFinite(n)) return '—';
  const sign = withSign && n > 0 ? '+' : '';
  return `${sign}${n.toFixed(digits)}%`;
}

export function makeId(prefix = ''): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  return prefix ? `${prefix}_${rand}` : rand;
}

export function dateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayStr(): string {
  return dateStr(new Date());
}

export function nowTimeIst(): string {
  return new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

export function fmtDateNice(iso: string | undefined): string {
  if (!iso) return '—';
  const dt = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function fmtDateTimeNice(iso: string | undefined): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function unitLabel(cat: string): string {
  return cat === 'Gold' || cat === 'Silver' ? 'g' : 'qty';
}

export function normEmail(e: string | undefined): string {
  return String(e || '').trim().toLowerCase();
}

export function normPhone(p: string | undefined): string {
  const digits = String(p || '').replace(/\D+/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function normLoginId(s: string | undefined): string {
  return String(s || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
}

export function isValidPassword(p: string): boolean {
  return String(p || '').length >= 6;
}

export function isSynthEmail(email: string | undefined): boolean {
  return /@member\.(traack|thunai|growwmore)\.app$/i.test(String(email || ''));
}

export function isStrictEmail(email: string | undefined): boolean {
  const v = String(email || '').trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) && !isSynthEmail(v);
}

export function genTempPassword(): string {
  const n = 100000 + Math.floor(Math.random() * 900000);
  return String(n);
}

export function csvEscape(v: unknown): string {
  const s = String(v ?? '');
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function downloadFile(filename: string, content: string | Blob, mime = 'text/plain;charset=utf-8'): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export function getIndianMarketStatus(now = new Date()): {
  isOpen: boolean;
  label: string;
  detail: string;
} {
  const ist = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const day = ist.getDay();
  const mins = ist.getHours() * 60 + ist.getMinutes();
  if (day === 0 || day === 6) {
    return { isOpen: false, label: 'Market Closed', detail: 'Weekend · NSE/BSE reopen Mon 9:15 AM IST' };
  }
  if (mins >= 9 * 60 + 15 && mins <= 15 * 60 + 30) {
    return { isOpen: true, label: 'Market Open', detail: 'Live IST session (9:15 AM – 3:30 PM)' };
  }
  if (mins >= 9 * 60 && mins < 9 * 60 + 15) {
    return { isOpen: false, label: 'Pre-Open', detail: 'Pre-open session · Regular trading at 9:15 AM IST' };
  }
  return { isOpen: false, label: 'Market Closed', detail: 'NSE/BSE hours: Mon–Fri 9:15 AM – 3:30 PM IST' };
}
