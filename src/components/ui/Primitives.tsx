import { useEffect, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import type { ToastMessage } from '../../types';

export function Badge({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'pos' | 'neg' | 'warn' | 'info' | 'navy';
  className?: string;
}) {
  const styles: Record<string, string> = {
    neutral: 'bg-[var(--soft)] text-[var(--muted)] border-[var(--line)]',
    pos: 'bg-[var(--pos-bg)] text-[var(--pos)] border-transparent',
    neg: 'bg-[var(--neg-bg)] text-[var(--neg)] border-transparent',
    warn: 'bg-[var(--warn-bg)] text-[var(--warn)] border-transparent',
    info: 'bg-[var(--info-bg)] text-[var(--info)] border-transparent',
    navy: 'bg-[var(--brand-soft)] text-[var(--brand-ink)] border-transparent',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[0.72rem] font-semibold whitespace-nowrap ${styles[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function TxnTypeBadge({ type }: { type: string }) {
  const map: Record<string, 'pos' | 'neg' | 'navy' | 'info' | 'warn'> = {
    Contribution: 'pos',
    Withdrawal: 'warn',
    Buy: 'navy',
    Sell: 'info',
    Transfer: 'neutral' as 'info',
    Expense: 'neg',
  };
  return <Badge tone={map[type] || 'neutral'}>{type}</Badge>;
}

export function SectionCard({
  title,
  subtitle,
  action,
  children,
  className = '',
}: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`tf-surface p-4 sm:p-5 ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && <h2 className="text-[1rem] font-bold text-[var(--ink)]">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-[0.79rem] text-[var(--muted)]">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function KpiTile({
  label,
  value,
  sub,
  tone = 'default',
  icon,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: 'default' | 'pos' | 'neg' | 'warn';
  icon?: ReactNode;
}) {
  const valueColor =
    tone === 'pos'
      ? 'text-[var(--pos)]'
      : tone === 'neg'
        ? 'text-[var(--neg)]'
        : tone === 'warn'
          ? 'text-[var(--warn)]'
          : 'text-[var(--ink)]';
  return (
    <div className="tf-surface p-4 transition-shadow hover:shadow-[var(--shadow-sm)]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[0.73rem] font-semibold uppercase tracking-wider text-[var(--muted)]">
          {label}
        </span>
        {icon && (
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--soft)] text-[var(--muted)]">
            {icon}
          </span>
        )}
      </div>
      <div className={`mt-2 text-[1.25rem] font-bold tabular-nums leading-tight sm:text-[1.4rem] ${valueColor}`}>
        {value}
      </div>
      {sub && <div className="mt-1 text-[0.76rem] text-[var(--muted)]">{sub}</div>}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--line-strong)] bg-[var(--soft)]/50 px-6 py-10 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--card)] text-[var(--muted)] shadow-sm">
        {icon}
      </div>
      <h3 className="text-[0.95rem] font-bold text-[var(--ink)]">{title}</h3>
      <p className="mt-1 max-w-sm text-[0.83rem] text-[var(--muted)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = 'max-w-xl',
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`tf-animate-in flex max-h-[92vh] w-full ${maxWidth} flex-col overflow-hidden rounded-t-2xl border border-[var(--line)] bg-[var(--card)] shadow-2xl sm:rounded-2xl`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-[1.02rem] font-bold text-[var(--ink)]">{title}</h2>
            {subtitle && <p className="mt-0.5 text-[0.78rem] text-[var(--muted)]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--muted)] transition-colors hover:bg-[var(--soft)] hover:text-[var(--ink)]"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--soft)]/60 px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/** 3-step permanent deletion confirmation (preserved from Thunai safety UX) */
export function TripleConfirmModal({
  open,
  onClose,
  title,
  warning,
  safeNote,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  warning: string;
  safeNote: string;
  onConfirm: () => Promise<void> | void;
}) {
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setStep(1);
      setBusy(false);
    }
  }, [open]);

  const handleNext = async () => {
    if (step < 3) {
      setStep((s) => s + 1);
      return;
    }
    setBusy(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={title} subtitle="3 consecutive confirmations required" maxWidth="max-w-md">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <Badge tone="neg">Confirmation {step} of 3</Badge>
          <div className="flex gap-1.5">
            {[1, 2, 3].map((n) => (
              <span
                key={n}
                className={`h-2 w-7 rounded-full transition-colors ${
                  n <= step ? 'bg-[var(--neg)]' : 'bg-[var(--line)]'
                }`}
              />
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--neg)]/25 bg-[var(--neg-bg)] p-3.5 text-[0.84rem] text-[var(--neg)]">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Permanent action warning</span>
          </div>
          <p className="mt-1.5 leading-relaxed">{warning}</p>
        </div>
        <p className="text-[0.8rem] text-[var(--muted)]">{safeNote}</p>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="tf-btn tf-btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="tf-btn tf-btn-danger" onClick={handleNext} disabled={busy}>
            {busy ? 'Clearing...' : step < 3 ? `Confirm (${step} / 3)` : 'Permanently Delete'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function Field({
  label,
  hint,
  children,
  className = '',
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block space-y-1.5 ${className}`}>
      <span className="block text-[0.78rem] font-semibold text-[var(--ink-2)]">{label}</span>
      {children}
      {hint && <span className="block text-[0.72rem] text-[var(--muted)]">{hint}</span>}
    </label>
  );
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (!toasts.length) return null;
  const iconFor = (tone: ToastMessage['tone']) => {
    if (tone === 'err') return <XCircle className="h-4 w-4 shrink-0 text-[var(--neg)]" />;
    if (tone === 'warn') return <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--warn)]" />;
    if (tone === 'info') return <Info className="h-4 w-4 shrink-0 text-[var(--info)]" />;
    return <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--pos)]" />;
  };
  return (
    <div className="no-print fixed bottom-20 right-4 z-[70] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2 sm:bottom-5">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className="tf-animate-in flex items-start gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3.5 py-3 text-[0.83rem] font-medium text-[var(--ink)] shadow-[var(--shadow-md)]"
        >
          {iconFor(t.tone)}
          <span className="flex-1 leading-snug">{t.text}</span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            className="text-[var(--muted)] hover:text-[var(--ink)]"
            aria-label="Dismiss message"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
