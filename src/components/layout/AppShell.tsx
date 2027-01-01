import { useState, type ReactNode } from 'react';
import {
  ArrowLeftRight,
  Bell,
  Briefcase,
  Calculator,
  CalendarRange,
  ChevronDown,
  Cloud,
  CloudOff,
  DatabaseBackup,
  FileText,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Redo2,
  ScrollText,
  Settings,
  Undo2,
  UserCheck,
  Users,
} from 'lucide-react';
import { TraackLogo } from '../ui/Logo';
import { ThemeToggle } from '../ui/ThemeToggle';
import { useApp } from '../../context/AppContext';
import { calcPoolOverview } from '../../lib/calculations';
import { fmtPct } from '../../lib/format';
import type { NavTab } from '../../types';

const TAB_META: Record<NavTab, { title: string; subtitle: string }> = {
  dash: { title: 'Dashboard', subtitle: 'Live pool performance, allocation & recent activity' },
  mem: { title: 'Members', subtitle: 'Accounts, contributions, withdrawals & ownership %' },
  ast: { title: 'Assets & Trades', subtitle: 'Buy/sell orders, expenses, holdings & transfers' },
  mh: { title: 'Member Holdings', subtitle: 'Individual portfolio value, cost basis & returns' },
  txn: { title: 'Transactions', subtitle: 'Complete ledger, brokerage summary & distributions' },
  pl: { title: 'P&L & Analytics', subtitle: 'Realized/unrealized returns, calendar & allocation' },
  calc: { title: 'Calculators', subtitle: 'SIP, Step-Up SIP, Lumpsum & compound projections' },
  set: { title: 'Settings', subtitle: 'Profile, security, appearance, backups & help' },
};

export function AppShell({ children }: { children: ReactNode }) {
  const {
    state,
    tab,
    setTab,
    memSub,
    setMemSub,
    txnSub,
    setTxnSub,
    isAdmin,
    userDoc,
    cloudEnabled,
    syncStatus,
    unreadCount,
    setOpenNotifs,
    setOpenStmt,
    setOpenAudit,
    setOpenBackup,
    setOpenTour,
    canUndo,
    canRedo,
    undo,
    redo,
    logout,
  } = useApp();

  const [memExpanded, setMemExpanded] = useState(true);
  const [txnExpanded, setTxnExpanded] = useState(false);

  const ov = calcPoolOverview(state);
  const meta = TAB_META[tab];

  const navItems: { key: NavTab; label: string; short: string; icon: typeof LayoutDashboard }[] = [
    { key: 'dash', label: 'Dashboard', short: 'Home', icon: LayoutDashboard },
    { key: 'mem', label: 'Members', short: 'Members', icon: Users },
    { key: 'ast', label: 'Assets & Trades', short: 'Assets', icon: Briefcase },
    { key: 'mh', label: 'Member Holdings', short: 'Holdings', icon: UserCheck },
    { key: 'txn', label: 'Transactions', short: 'Ledger', icon: ArrowLeftRight },
    { key: 'pl', label: 'P&L & Analytics', short: 'Analytics', icon: CalendarRange },
    { key: 'calc', label: 'Calculators', short: 'SIP', icon: Calculator },
    { key: 'set', label: 'Settings', short: 'Settings', icon: Settings },
  ];

  const mobileNavItems = navItems.slice(0, 6);

  const go = (t: NavTab) => {
    setTab(t);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-[260px] lg:shrink-0 lg:flex-col border-r border-[var(--line)] bg-[var(--side)] sticky top-0 h-screen">
        <div className="px-5 py-5 border-b border-[var(--line)]">
          <TraackLogo size={36} showWordmark subtitle="Finance" />
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main navigation">
          {navItems.map(({ key, label, icon: Icon }) => {
            const active = tab === key;
            const hasSub = key === 'mem' || key === 'txn';
            const expanded = key === 'mem' ? memExpanded : key === 'txn' ? txnExpanded : false;

            return (
              <div key={key}>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => go(key)}
                    className={`flex flex-1 items-center gap-3 rounded-xl px-3 py-2.5 text-[0.87rem] font-semibold transition-all ${
                      active
                        ? 'bg-[var(--navy)] text-white shadow-sm'
                        : 'text-[var(--muted)] hover:bg-[var(--soft)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px] shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                  {hasSub && (
                    <button
                      type="button"
                      onClick={() =>
                        key === 'mem' ? setMemExpanded((v) => !v) : setTxnExpanded((v) => !v)
                      }
                      className="flex h-9 w-7 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--soft)] hover:text-[var(--ink)]"
                      aria-label={`Toggle ${label} submenu`}
                    >
                      <ChevronDown className={`h-4 w-4 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                    </button>
                  )}
                </div>

                {key === 'mem' && expanded && (
                  <div className="ml-8 mt-1 space-y-0.5 border-l border-[var(--line)] pl-3">
                    {[
                      { k: 'add' as const, l: 'Add Member', adminOnly: true },
                      { k: 'accounts' as const, l: 'Member Accounts', adminOnly: true },
                      { k: 'contrib' as const, l: 'Contributions & Withdrawals', adminOnly: false },
                      { k: 'own' as const, l: 'Ownership (%)', adminOnly: false },
                    ]
                      .filter((s) => !s.adminOnly || isAdmin)
                      .map((s) => (
                        <button
                          key={s.k}
                          type="button"
                          onClick={() => {
                            setMemSub(s.k);
                            go('mem');
                          }}
                          className={`block w-full rounded-lg px-2.5 py-1.5 text-left text-[0.78rem] font-medium transition-colors ${
                            tab === 'mem' && memSub === s.k
                              ? 'bg-[var(--brand-soft)] text-[var(--brand-ink)] font-semibold'
                              : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--soft)]'
                          }`}
                        >
                          {s.l}
                        </button>
                      ))}
                  </div>
                )}

                {key === 'txn' && expanded && (
                  <div className="ml-8 mt-1 space-y-0.5 border-l border-[var(--line)] pl-3">
                    {[
                      { k: 'all' as const, l: 'All Transactions' },
                      { k: 'brk' as const, l: 'Brokerage Summary' },
                      { k: 'dist' as const, l: 'Percentage Distribution' },
                    ].map((s) => (
                      <button
                        key={s.k}
                        type="button"
                        onClick={() => {
                          setTxnSub(s.k);
                          go('txn');
                        }}
                        className={`block w-full rounded-lg px-2.5 py-1.5 text-left text-[0.78rem] font-medium transition-colors ${
                          tab === 'txn' && txnSub === s.k
                            ? 'bg-[var(--brand-soft)] text-[var(--brand-ink)] font-semibold'
                            : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--soft)]'
                        }`}
                      >
                        {s.l}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Sidebar Pool Performance Card */}
        <div className="p-3 space-y-2 border-t border-[var(--line)]">
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setOpenStmt(true)}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--soft)] px-2 py-2 text-[0.76rem] font-semibold text-[var(--ink)] hover:bg-[var(--soft-2)] transition-colors"
            >
              <FileText className="h-3.5 w-3.5" /> Statements
            </button>
            <button
              type="button"
              onClick={() => setOpenTour(true)}
              className="flex items-center justify-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--soft)] px-2.5 py-2 text-[0.76rem] font-semibold text-[var(--muted)] hover:text-[var(--ink)] transition-colors"
              title="Guided Help Tour"
            >
              <HelpCircle className="h-3.5 w-3.5" />
            </button>
          </div>

          <div
            className="rounded-2xl p-3.5 text-white"
            style={{ background: 'var(--hero-gradient)' }}
          >
            <div className="text-[0.68rem] font-semibold uppercase tracking-wider text-slate-300">
              Pool Return
            </div>
            <div
              className={`mt-0.5 text-[1.35rem] font-extrabold tabular-nums ${
                ov.returnPct >= 0 ? 'text-emerald-300' : 'text-red-300'
              }`}
            >
              {fmtPct(ov.returnPct, 2, true)}
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-emerald-400 transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(0, ov.investedPct))}%` }}
              />
            </div>
            <div className="mt-1.5 flex justify-between text-[0.7rem] text-slate-300 tabular-nums">
              <span>{ov.investedPct.toFixed(1)}% deployed</span>
              <span>{ov.cashPct.toFixed(1)}% cash</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Topbar */}
        <header className="no-print sticky top-0 z-30 border-b border-[var(--line)] bg-[var(--card)]/90 backdrop-blur-md pt-safe">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <div className="lg:hidden shrink-0">
                <TraackLogo size={32} />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-[1.08rem] font-extrabold text-[var(--ink)] sm:text-[1.22rem]">
                  {meta.title}
                </h1>
                <p className="hidden truncate text-[0.78rem] text-[var(--muted)] sm:block">
                  {meta.subtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="hidden md:flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--soft)] px-3 py-1 text-[0.76rem] font-semibold">
                <span className="text-[var(--muted)]">Return</span>
                <span className={`tabular-nums ${ov.returnPct >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>
                  {fmtPct(ov.returnPct, 2, true)}
                </span>
              </div>

              <span
                className={`hidden sm:inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[0.72rem] font-semibold ${
                  syncStatus === 'cloud'
                    ? 'border-emerald-500/25 bg-[var(--pos-bg)] text-[var(--pos)]'
                    : syncStatus === 'error'
                      ? 'border-[var(--neg)]/30 bg-[var(--neg-bg)] text-[var(--neg)]'
                      : 'border-[var(--line)] bg-[var(--soft)] text-[var(--muted)]'
                }`}
                title={cloudEnabled ? 'Firebase Cloud Sync' : 'Local Browser Storage Mode'}
              >
                {syncStatus === 'cloud' ? (
                  <Cloud className="h-3 w-3" />
                ) : (
                  <CloudOff className="h-3 w-3" />
                )}
                <span>
                  {syncStatus === 'cloud'
                    ? 'Live'
                    : syncStatus === 'syncing'
                      ? 'Syncing'
                      : syncStatus === 'error'
                        ? 'Sync Error'
                        : 'Local'}
                </span>
              </span>

              <span
                className={`hidden md:inline-flex rounded-full px-2.5 py-1 text-[0.68rem] font-bold uppercase tracking-wider ${
                  isAdmin
                    ? 'bg-[var(--navy)] text-white'
                    : 'bg-[var(--brand-soft)] text-[var(--brand-ink)]'
                }`}
              >
                {isAdmin ? 'Admin' : 'Member'}
              </span>

              {isAdmin && (canUndo || canRedo) && (
                <div className="hidden sm:flex items-center gap-1">
                  <button
                    type="button"
                    onClick={undo}
                    disabled={!canUndo}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-35"
                    title="Undo last change"
                    aria-label="Undo"
                  >
                    <Undo2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={redo}
                    disabled={!canRedo}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-35"
                    title="Redo change"
                    aria-label="Redo"
                  >
                    <Redo2 className="h-4 w-4" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setOpenNotifs(true)}
                className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--card)] text-[var(--ink)] hover:bg-[var(--soft)]"
                aria-label="Notifications"
                title="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--neg)] px-1 text-[0.65rem] font-bold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              <ThemeToggle compact />

              <button
                type="button"
                onClick={() => go('set')}
                className="lg:hidden flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--card)] text-[var(--ink)] hover:bg-[var(--soft)]"
                aria-label="Settings"
              >
                <Settings className="h-4 w-4" />
              </button>

              {cloudEnabled && (
                <button
                  type="button"
                  onClick={logout}
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 h-9 text-[0.79rem] font-semibold text-[var(--muted)] hover:bg-[var(--soft)] hover:text-[var(--ink)]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign out</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Local Mode Notice Banner (Honest status — never pretends fake cloud data) */}
        {!cloudEnabled && (
          <div className="no-print border-b border-amber-500/25 bg-[var(--warn-bg)] px-4 py-2 text-[0.78rem] text-[var(--warn)]">
            <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
              <span>
                <strong>Local Mode:</strong> Firebase environment keys are not configured yet. Changes are stored securely in your browser. Add <code className="rounded bg-black/10 px-1 py-0.5">.env.local</code> values to enable real-time Firebase Auth, Firestore &amp; Push sync.
              </span>
              <button
                type="button"
                onClick={() => go('set')}
                className="font-bold underline hover:opacity-80"
              >
                View setup details
              </button>
            </div>
          </div>
        )}

        {/* Main View */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 pb-24 sm:px-6 lg:pb-8">
          <div key={tab} className="tf-animate-in space-y-5">
            {children}
          </div>
        </main>

        {/* Footer */}
        <footer className="no-print hidden lg:block border-t border-[var(--line)] bg-[var(--card)]/50 px-6 py-4">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 text-[0.78rem] text-[var(--muted)]">
            <span>
              <strong className="text-[var(--ink)]">Traack Finance</strong> · {state.settings.poolName} · Signed in as {userDoc?.name || 'Admin'}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && (
                <>
                  <button type="button" onClick={() => setOpenAudit(true)} className="inline-flex items-center gap-1 hover:text-[var(--ink)]">
                    <ScrollText className="h-3.5 w-3.5" /> Activity Log
                  </button>
                  <span className="opacity-30">·</span>
                  <button type="button" onClick={() => setOpenBackup(true)} className="inline-flex items-center gap-1 hover:text-[var(--ink)]">
                    <DatabaseBackup className="h-3.5 w-3.5" /> Backups &amp; Import
                  </button>
                  <span className="opacity-30">·</span>
                </>
              )}
              <button type="button" onClick={() => setOpenStmt(true)} className="inline-flex items-center gap-1 hover:text-[var(--ink)]">
                <FileText className="h-3.5 w-3.5" /> Statements
              </button>
              <span className="opacity-30">·</span>
              <button type="button" onClick={() => go('calc')} className="inline-flex items-center gap-1 hover:text-[var(--ink)]">
                <Calculator className="h-3.5 w-3.5" /> Calculators
              </button>
            </div>
          </div>
        </footer>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        className="no-print fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--line)] bg-[var(--card)]/95 backdrop-blur-md pb-safe lg:hidden"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-6">
          {mobileNavItems.map(({ key, short, icon: Icon }) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => go(key)}
                className={`flex flex-col items-center justify-center gap-1 py-2 text-[0.65rem] font-semibold transition-colors ${
                  active ? 'text-[var(--brand)]' : 'text-[var(--muted)]'
                }`}
              >
                <Icon className={`h-[19px] w-[19px] ${active ? 'stroke-[2.4]' : ''}`} />
                <span className="truncate">{short}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
