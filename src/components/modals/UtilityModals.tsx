import { useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Sparkles } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { changeOwnPassword } from '../../lib/authService';
import { Badge, Field, Modal } from '../ui/Primitives';

export function ChangePasswordModal() {
  const { openChangePw, setOpenChangePw, toast } = useApp();
  const [cur, setCur] = useState('');
  const [nxt, setNxt] = useState('');
  const [cnf, setCnf] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    if (nxt !== cnf) {
      setErr('New passwords do not match.');
      return;
    }
    setBusy(true);
    const res = await changeOwnPassword(cur, nxt);
    setBusy(false);
    if (res.error) setErr(res.error);
    else {
      toast('Password updated successfully.', 'ok');
      setCur('');
      setNxt('');
      setCnf('');
      setOpenChangePw(false);
    }
  };

  return (
    <Modal open={openChangePw} onClose={() => setOpenChangePw(false)} title="Change Password / PIN" maxWidth="max-w-md">
      <form onSubmit={submit} className="space-y-3.5">
        {err && <div className="rounded-xl bg-[var(--neg-bg)] px-3 py-2 text-[0.8rem] text-[var(--neg)]">{err}</div>}
        <Field label="Current Password / PIN">
          <input className="tf-input" type="password" value={cur} onChange={(e) => setCur(e.target.value)} minLength={6} required />
        </Field>
        <Field label="New Password / PIN">
          <input className="tf-input" type="password" value={nxt} onChange={(e) => setNxt(e.target.value)} minLength={6} required />
        </Field>
        <Field label="Confirm New Password / PIN">
          <input className="tf-input" type="password" value={cnf} onChange={(e) => setCnf(e.target.value)} minLength={6} required />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="tf-btn tf-btn-ghost" onClick={() => setOpenChangePw(false)}>Cancel</button>
          <button type="submit" disabled={busy} className="tf-btn tf-btn-primary">{busy ? 'Updating...' : 'Update Password'}</button>
        </div>
      </form>
    </Modal>
  );
}

const TOUR_STEPS = [
  {
    title: 'Welcome to Traack Finance!',
    body: 'Traack Finance tracks every member contribution, asset purchase, brokerage split, transfer, and profit/loss calculation in one real-time dashboard.',
    tips: ['NAV-based pool accounting with decimal-safe INR math', 'Installable as a PWA on Android and desktop', 'Light, Dark, and System themes supported'],
  },
  {
    title: 'Members, Contributions & Ownership',
    body: 'Add members, provision Login ID or email invite credentials, record contributions and withdrawals, and see exact ownership percentages summing to 100.00%.',
    tips: ['Duplicate contribution & withdrawal detection built in', 'Members can submit withdrawal requests for admin review'],
  },
  {
    title: 'Assets, Trades & Transfers',
    body: 'Record BUY and SELL orders across Stocks, ETFs, Gold, Silver, and Other assets. Brokerage fees split equally in paise among participating members.',
    tips: ['Transfer holdings between members at market or discounted prices', 'Prices entered manually are always tagged honestly as Manual'],
  },
  {
    title: 'Statements, Analytics & Backups',
    body: 'Use the P&L Calendar, ₹1.25L LTCG tracker, SIP/Step-Up calculators, 2-page PDF statements, and Thunai JSON backup importer anytime.',
    tips: ['Export CSV or PDF statements filtered by member or date range', 'Admin Audit Log tracks every mutation automatically'],
  },
];

export function GuidedTourModal() {
  const { openTour, completeTour, isAdmin } = useApp();
  const [step, setStep] = useState(0);
  const current = TOUR_STEPS[step];

  return (
    <Modal
      open={openTour}
      onClose={completeTour}
      title={current.title}
      subtitle={`Step ${step + 1} of ${TOUR_STEPS.length}`}
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <Badge tone={isAdmin ? 'navy' : 'info'}>{isAdmin ? 'ADMIN GUIDE' : 'MEMBER GUIDE'}</Badge>
          <Sparkles className="h-4 w-4 text-[var(--accent)]" />
        </div>
        <p className="text-[0.88rem] leading-relaxed text-[var(--ink-2)]">{current.body}</p>
        <ul className="space-y-1.5 rounded-xl border border-[var(--line)] bg-[var(--soft)]/60 p-3.5 text-[0.82rem] text-[var(--muted)]">
          {current.tips.map((tip) => (
            <li key={tip}>• {tip}</li>
          ))}
        </ul>
        <div className="flex items-center justify-between pt-2">
          <button type="button" className="tf-btn tf-btn-ghost tf-btn-sm" onClick={completeTour}>Skip</button>
          <div className="flex gap-2">
            {step > 0 && (
              <button type="button" className="tf-btn tf-btn-ghost tf-btn-sm" onClick={() => setStep((s) => s - 1)}>
                <ArrowLeft className="h-3.5 w-3.5" /> Back
              </button>
            )}
            <button
              type="button"
              className="tf-btn tf-btn-primary tf-btn-sm"
              onClick={() => (step < TOUR_STEPS.length - 1 ? setStep((s) => s + 1) : completeTour())}
            >
              {step < TOUR_STEPS.length - 1 ? <>Next <ArrowRight className="h-3.5 w-3.5" /></> : 'Done'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
