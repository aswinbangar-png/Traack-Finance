import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  TrendingUp,
  UserPlus,
} from 'lucide-react';
import { TraackLogo } from '../ui/Logo';
import { ThemeToggle } from '../ui/ThemeToggle';
import {
  activateMemberInvite,
  bootstrapFirstAdmin,
  checkBootstrapExists,
  requestPasswordReset,
  signInWithIdentifier,
} from '../../lib/authService';
import { STORAGE_KEYS } from '../../lib/constants';
import { useApp } from '../../context/AppContext';

type AuthMode = 'login' | 'setup' | 'activate' | 'forgot';

export function AuthGate() {
  const { setUserDoc, toast } = useApp();
  const [mode, setMode] = useState<AuthMode>('login');
  const [needsBootstrap, setNeedsBootstrap] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [showPw, setShowPw] = useState(false);

  const [identifier, setIdentifier] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.remember) !== 'false'
        ? localStorage.getItem(STORAGE_KEYS.savedId) || ''
        : '';
    } catch {
      return '';
    }
  });
  const [remember, setRemember] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.remember) !== 'false';
    } catch {
      return true;
    }
  });
  const [password, setPassword] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [poolName, setPoolName] = useState('Traack Investment Pool');

  useEffect(() => {
    checkBootstrapExists().then((exists) => {
      if (!exists) {
        setNeedsBootstrap(true);
        setMode('setup');
      }
    });
  }, []);

  const switchMode = (m: AuthMode) => {
    setMode(m);
    setErr('');
    setOk('');
    setPassword('');
    setConfirmPw('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    setOk('');
    setBusy(true);
    try {
      if (mode === 'login') {
        const res = await signInWithIdentifier(identifier, password, remember);
        if (res.error || !res.userDoc) {
          setErr(res.error || 'Sign-in failed.');
          return;
        }
        try {
          localStorage.setItem(STORAGE_KEYS.remember, remember ? 'true' : 'false');
          if (remember) localStorage.setItem(STORAGE_KEYS.savedId, identifier.trim());
          else localStorage.removeItem(STORAGE_KEYS.savedId);
        } catch {
          // ignore
        }
        setUserDoc(res.userDoc);
        toast(`Welcome back, ${res.userDoc.name}.`, 'ok');
      } else if (mode === 'setup') {
        const res = await bootstrapFirstAdmin({
          name,
          email,
          phone,
          password,
          confirmPassword: confirmPw,
          poolName,
        });
        if (res.error || !res.userDoc) {
          setErr(res.error || 'Admin setup failed.');
          return;
        }
        setUserDoc(res.userDoc);
        toast('Administrator workspace initialized!', 'ok');
      } else if (mode === 'activate') {
        const res = await activateMemberInvite({
          name,
          email,
          password,
          confirmPassword: confirmPw,
        });
        if (res.error || !res.userDoc) {
          setErr(res.error || 'Activation failed.');
          return;
        }
        setUserDoc(res.userDoc);
        toast('Account activated! Welcome to Traack Finance.', 'ok');
      } else if (mode === 'forgot') {
        const res = await requestPasswordReset(identifier);
        if (res.error) {
          setErr(res.error);
          return;
        }
        setOk(res.ok || 'Password reset email sent.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] flex flex-col lg:flex-row">
      {/* Left Brand Showcase (Desktop) */}
      <div
        className="hidden lg:flex lg:w-[46%] xl:w-[48%] flex-col justify-between p-12 text-white relative overflow-hidden"
        style={{ background: 'var(--hero-gradient)' }}
      >
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(16,185,129,0.22) 0%, transparent 70%)' }}
        />
        <div className="relative z-10">
          <TraackLogo size={42} showWordmark subtitle="Investment Platform" inverted />
        </div>

        <div className="relative z-10 max-w-md space-y-6">
          <h1 className="text-[2.3rem] font-extrabold leading-[1.12] tracking-tight text-white">
            Every rupee, member share, and return tracked with precision.
          </h1>
          <p className="text-[0.98rem] leading-relaxed text-slate-300">
            Traack Finance unifies your shared investment pool into one live, audited ledger — built for
            transparency across equity, ETF, gold, and silver portfolios.
          </p>
          <div className="grid grid-cols-1 gap-3 pt-2">
            {[
              { icon: ShieldCheck, title: 'Role-Based Security', desc: 'Granular Admin and Member access enforced by Cloud Firestore rules.' },
              { icon: TrendingUp, title: 'Live Ownership & P&L', desc: 'Decimal-safe NAV, largest-remainder 100% ownership, and fee splitting.' },
              { icon: Lock, title: 'Audited & Backed Up', desc: 'Immutable activity logs, 3-step clear guards, and PDF statements.' },
            ].map(({ icon: Icon, title, desc }) => (
              <div key={title} className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-sm">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300">
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-[0.86rem] font-bold text-white">{title}</div>
                  <div className="text-[0.78rem] text-slate-300">{desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 text-[0.78rem] text-slate-400">
          Traack Finance · Real-time Firebase Cloud Sync · PWA Ready
        </div>
      </div>

      {/* Right Auth Form */}
      <div className="flex flex-1 flex-col items-center justify-center p-5 sm:p-8">
        <div className="w-full max-w-[440px]">
          <div className="mb-6 flex items-center justify-between">
            <div className="lg:hidden">
              <TraackLogo size={36} showWordmark subtitle="Finance" />
            </div>
            <div className="ml-auto">
              <ThemeToggle />
            </div>
          </div>

          <div className="tf-surface-elevated p-6 sm:p-8 tf-animate-in">
            <div className="mb-6">
              <h2 className="text-[1.4rem] font-extrabold text-[var(--ink)]">
                {mode === 'login' && 'Sign in to Traack Finance'}
                {mode === 'setup' && 'Initialize Admin Workspace'}
                {mode === 'activate' && 'Activate Member Invite'}
                {mode === 'forgot' && 'Reset Your Password'}
              </h2>
              <p className="mt-1 text-[0.84rem] text-[var(--muted)]">
                {mode === 'login' && 'Use your email address, Login ID, or registered mobile number.'}
                {mode === 'setup' && 'Create the primary administrator account for your investment pool.'}
                {mode === 'activate' && 'Use the email invited by your administrator to set a password.'}
                {mode === 'forgot' && 'We will send a password reset link to your registered email.'}
              </p>
            </div>

            {err && (
              <div role="alert" className="mb-4 rounded-xl border border-[var(--neg)]/30 bg-[var(--neg-bg)] px-3.5 py-2.5 text-[0.82rem] font-medium text-[var(--neg)]">
                {err}
              </div>
            )}
            {ok && (
              <div role="status" className="mb-4 flex items-start gap-2 rounded-xl border border-[var(--pos)]/30 bg-[var(--pos-bg)] px-3.5 py-2.5 text-[0.82rem] font-medium text-[var(--pos)]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{ok}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {(mode === 'setup' || mode === 'activate') && (
                <div>
                  <label className="mb-1.5 block text-[0.78rem] font-semibold text-[var(--ink-2)]">Full Name</label>
                  <input
                    className="tf-input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Aarav Sharma"
                    required
                  />
                </div>
              )}

              {mode === 'setup' && (
                <>
                  <div>
                    <label className="mb-1.5 block text-[0.78rem] font-semibold text-[var(--ink-2)]">Pool Name</label>
                    <input
                      className="tf-input"
                      value={poolName}
                      onChange={(e) => setPoolName(e.target.value)}
                      placeholder="e.g. Horizon Family Pool"
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[0.78rem] font-semibold text-[var(--ink-2)]">Mobile Number (optional)</label>
                    <input
                      className="tf-input"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="10-digit mobile number"
                    />
                  </div>
                </>
              )}

              {(mode === 'login' || mode === 'forgot') && (
                <div>
                  <label className="mb-1.5 block text-[0.78rem] font-semibold text-[var(--ink-2)]">
                    Email, Login ID, or Mobile Number
                  </label>
                  <input
                    className="tf-input"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="e.g. AARAV482 or name@example.com"
                    autoComplete="username"
                    required
                  />
                </div>
              )}

              {(mode === 'setup' || mode === 'activate') && (
                <div>
                  <label className="mb-1.5 block text-[0.78rem] font-semibold text-[var(--ink-2)]">Email Address</label>
                  <input
                    className="tf-input"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    autoComplete="email"
                    required
                  />
                </div>
              )}

              {mode !== 'forgot' && (
                <div>
                  <label className="mb-1.5 block text-[0.78rem] font-semibold text-[var(--ink-2)]">
                    Password / 6-digit PIN
                  </label>
                  <div className="relative">
                    <input
                      className="tf-input pr-11"
                      type={showPw ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      minLength={6}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--muted)] hover:text-[var(--ink)]"
                      aria-label={showPw ? 'Hide password' : 'Show password'}
                    >
                      {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              )}

              {(mode === 'setup' || mode === 'activate') && (
                <div>
                  <label className="mb-1.5 block text-[0.78rem] font-semibold text-[var(--ink-2)]">Confirm Password</label>
                  <input
                    className="tf-input"
                    type={showPw ? 'text' : 'password'}
                    value={confirmPw}
                    onChange={(e) => setConfirmPw(e.target.value)}
                    placeholder="Re-enter password"
                    minLength={6}
                    required
                  />
                </div>
              )}

              {mode === 'login' && (
                <div className="flex items-center justify-between text-[0.8rem]">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--muted)]">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(e) => setRemember(e.target.checked)}
                      className="h-4 w-4 rounded accent-[var(--navy)]"
                    />
                    <span>Remember me</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="font-semibold text-[var(--brand)] hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              <button type="submit" disabled={busy} className="tf-btn tf-btn-primary w-full py-2.5 text-[0.92rem]">
                <span>
                  {busy
                    ? 'Please wait...'
                    : mode === 'login'
                      ? 'Sign In'
                      : mode === 'setup'
                        ? 'Create Admin Account'
                        : mode === 'activate'
                          ? 'Activate Account'
                          : 'Send Reset Email'}
                </span>
                {!busy && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-[var(--line)] pt-5 text-[0.8rem]">
              {mode !== 'login' && (
                <button type="button" onClick={() => switchMode('login')} className="inline-flex items-center gap-1 font-semibold text-[var(--brand)] hover:underline">
                  <KeyRound className="h-3.5 w-3.5" /> Back to Sign In
                </button>
              )}
              {mode === 'login' && (
                <button type="button" onClick={() => switchMode('activate')} className="inline-flex items-center gap-1 font-semibold text-[var(--brand)] hover:underline">
                  <UserPlus className="h-3.5 w-3.5" /> Activate Member Invite
                </button>
              )}
              {needsBootstrap && mode !== 'setup' && (
                <button type="button" onClick={() => switchMode('setup')} className="font-semibold text-[var(--pos)] hover:underline">
                  New Admin Setup
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
