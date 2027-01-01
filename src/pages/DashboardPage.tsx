import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  FileText,
  Plus,
  Receipt,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  calcIndividualBrokerage,
  calcMemberHoldingsSummary,
  calcOwnershipBreakdown,
  calcPoolOverview,
} from '../lib/calculations';
import { fmtDateNice, fmtInr, fmtInr2, fmtPct, fmtSignedInr } from '../lib/format';
import { Badge, EmptyState, KpiTile, SectionCard, TxnTypeBadge } from '../components/ui/Primitives';
import { MarketTrackerCard } from '../components/charts/MarketTrackerCard';
import { AllocationChartCard, MonthlyInvestmentsCard } from '../components/charts/PortfolioCharts';

export function DashboardPage() {
  const { state, isAdmin, myMember, setTab, setMemSub, setOpenStmt } = useApp();
  const ov = calcPoolOverview(state);
  const own = calcOwnershipBreakdown(state);
  const brk = calcIndividualBrokerage(state);
  const recent = state.txns.slice(0, 8);
  const pendingWd = (state.withdrawalRequests || []).filter((w) => w.status === 'pending').length;

  const mySummary = !isAdmin && myMember ? calcMemberHoldingsSummary(state, myMember.id) : null;
  const myOwnRow = !isAdmin && myMember ? own.rows.find((r) => r.id === myMember.id) : null;

  return (
    <div className="space-y-5">
      {/* Executive Hero Summary */}
      <section className="tf-hero p-5 sm:p-7">
        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[0.72rem] font-semibold uppercase tracking-wider text-slate-200">
              <span>{isAdmin ? state.settings.poolName : `${myMember?.name || 'Member'} Portfolio`}</span>
              <span>·</span>
              <span className="text-emerald-300">NAV ₹{ov.nav.toFixed(2)}</span>
            </div>

            <div className="mt-4 text-[0.8rem] font-medium text-slate-300">
              {isAdmin ? 'Current Pool Portfolio Value' : 'Your Total Portfolio Value'}
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-3">
              <div className="text-[2.15rem] font-extrabold leading-none tracking-tight tabular-nums sm:text-[2.65rem]">
                {fmtInr(isAdmin ? ov.poolValue : myOwnRow?.portfolioValue ?? 0)}
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.82rem] font-bold tabular-nums ${
                  (isAdmin ? ov.totalPnl : myOwnRow?.profitLoss ?? 0) >= 0
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-red-500/20 text-red-300'
                }`}
              >
                {(isAdmin ? ov.totalPnl : myOwnRow?.profitLoss ?? 0) >= 0 ? (
                  <TrendingUp className="h-3.5 w-3.5" />
                ) : (
                  <TrendingDown className="h-3.5 w-3.5" />
                )}
                {fmtSignedInr(isAdmin ? ov.totalPnl : myOwnRow?.profitLoss ?? 0)} (
                {fmtPct(isAdmin ? ov.returnPct : myOwnRow?.returnPct ?? 0, 2, true)})
              </span>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 sm:flex sm:flex-wrap">
              <div>
                <div className="text-[0.7rem] uppercase tracking-wider text-slate-400">
                  {isAdmin ? 'Total Contributions' : 'Your Contributions'}
                </div>
                <div className="text-[0.98rem] font-bold tabular-nums text-white">
                  {fmtInr(isAdmin ? ov.totalContributions : myMember?.contrib ?? 0)}
                </div>
              </div>
              <div>
                <div className="text-[0.7rem] uppercase tracking-wider text-slate-400">
                  {isAdmin ? 'Net Invested Cost' : 'Holdings Cost'}
                </div>
                <div className="text-[0.98rem] font-bold tabular-nums text-white">
                  {fmtInr(isAdmin ? ov.assetsCost : mySummary?.invested ?? 0)}
                </div>
              </div>
              <div>
                <div className="text-[0.7rem] uppercase tracking-wider text-slate-400">
                  {isAdmin ? 'Available Pool Cash' : 'Your Cash Balance'}
                </div>
                <div className="text-[0.98rem] font-bold tabular-nums text-emerald-300">
                  {fmtInr(isAdmin ? ov.cash : Math.max(0, myOwnRow?.cashBalance ?? 0))}
                </div>
              </div>
              {!isAdmin && (
                <div>
                  <div className="text-[0.7rem] uppercase tracking-wider text-slate-400">Your Ownership</div>
                  <div className="text-[0.98rem] font-bold tabular-nums text-sky-300">
                    {fmtPct(myOwnRow?.contribOwnershipPct ?? 0, 2)}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => setTab('ast')}
                  className="tf-btn tf-btn-emerald"
                >
                  <Plus className="h-4 w-4" /> Record Trade
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMemSub('contrib');
                    setTab('mem');
                  }}
                  className="tf-btn border-white/20 bg-white/10 text-white hover:bg-white/20"
                >
                  <ArrowDownLeft className="h-4 w-4" /> Add Contribution
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setOpenStmt(true)}
              className="tf-btn border-white/20 bg-white/10 text-white hover:bg-white/20"
            >
              <FileText className="h-4 w-4" /> Statement
            </button>
          </div>
        </div>
      </section>

      {/* Pending Withdrawal Alert for Admin */}
      {isAdmin && pendingWd > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-[var(--warn-bg)] px-4 py-3 text-[0.85rem] text-[var(--warn)]">
          <span>
            <strong>{pendingWd}</strong> pending member withdrawal request{pendingWd > 1 ? 's' : ''} awaiting review.
          </span>
          <button
            type="button"
            onClick={() => {
              setMemSub('contrib');
              setTab('mem');
            }}
            className="inline-flex items-center gap-1 font-bold underline"
          >
            Review requests <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <KpiTile
          label="Active Members"
          value={String(ov.activeCount)}
          sub={`${state.members.length} total recorded`}
          icon={<Users className="h-4 w-4" />}
        />
        <KpiTile
          label="Investments"
          value={String(ov.investmentCount)}
          sub={`${ov.investedPct.toFixed(1)}% deployed`}
          icon={<Briefcase className="h-4 w-4" />}
        />
        <KpiTile
          label="Unrealized P&L"
          value={fmtSignedInr(ov.unrealizedPnl)}
          sub={`Cost ${fmtInr(ov.assetsCost)}`}
          tone={ov.unrealizedPnl >= 0 ? 'pos' : 'neg'}
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <KpiTile
          label="Realized P&L"
          value={fmtSignedInr(ov.realizedPnl)}
          sub={`${state.pl.length} closed trades`}
          tone={ov.realizedPnl >= 0 ? 'pos' : 'neg'}
          icon={<Wallet className="h-4 w-4" />}
        />
        <KpiTile
          label="Brokerage & Fees"
          value={fmtInr(ov.totalBrokerage + ov.totalExpenses)}
          sub={`${brk.tradeCount} fee trade${brk.tradeCount === 1 ? '' : 's'}`}
          icon={<Receipt className="h-4 w-4" />}
        />
      </div>

      {/* Live Performance & Market Tracker */}
      <MarketTrackerCard state={state} />

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <AllocationChartCard state={state} />
        <MonthlyInvestmentsCard state={state} />
      </div>

      {/* Member Ownership & Brokerage Summary */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.35fr_1fr]">
        <SectionCard
          title="Member Ownership & Contribution Summary"
          subtitle="Dynamic share calculated from eligible contributions (sum = 100.00%)"
          action={
            <button
              type="button"
              onClick={() => {
                setMemSub('own');
                setTab('mem');
              }}
              className="tf-btn tf-btn-ghost tf-btn-sm"
            >
              Details <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          }
        >
          {own.rows.length ? (
            <div className="space-y-3.5">
              {own.rows.map((row) => (
                <div key={row.id} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[0.84rem]">
                    <div className="flex items-center gap-2 font-semibold text-[var(--ink)]">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: row.color }} />
                      <span>{row.name}</span>
                      {row.id === myMember?.id && <Badge tone="navy">You</Badge>}
                    </div>
                    <div className="flex items-center gap-3 tabular-nums text-[0.8rem]">
                      <span className="text-[var(--muted)]">
                        Contrib <strong className="text-[var(--ink)]">{fmtInr(row.eligibleContrib)}</strong>
                      </span>
                      <span className="font-bold text-[var(--ink)]">
                        {row.contribOwnershipPct.toFixed(2)}%
                      </span>
                    </div>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--soft)]">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.max(row.contribOwnershipPct > 0 ? 2 : 0, Math.min(100, row.contribOwnershipPct))}%`,
                        background: row.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title="No members yet"
              description="Add your first pool member to start tracking contributions and ownership percentages."
              action={
                isAdmin ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMemSub('add');
                      setTab('mem');
                    }}
                    className="tf-btn tf-btn-primary tf-btn-sm"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Member
                  </button>
                ) : undefined
              }
            />
          )}
        </SectionCard>

        <SectionCard
          title="Individual Brokerage Paid"
          subtitle="Buy + Sell fees split accurately among participating members"
          action={
            <Badge tone="neutral">{fmtInr2(brk.combined)} total</Badge>
          }
        >
          {brk.list.length && brk.combined > 0 ? (
            <div className="space-y-2.5">
              {brk.list.map((item) => {
                const share = brk.combined > 0 ? (item.total / brk.combined) * 100 : 0;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--soft)]/60 px-3.5 py-2.5 text-[0.83rem]"
                  >
                    <div>
                      <div className="font-semibold text-[var(--ink)]">{item.name}</div>
                      <div className="text-[0.72rem] text-[var(--muted)] tabular-nums">
                        Buy {fmtInr2(item.buy)} · Sell {fmtInr2(item.sell)}
                      </div>
                    </div>
                    <div className="text-right tabular-nums">
                      <div className="font-bold text-[var(--ink)]">{fmtInr2(item.total)}</div>
                      <div className="text-[0.72rem] text-[var(--muted)]">{share.toFixed(1)}%</div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={<Receipt className="h-5 w-5" />}
              title="No brokerage fees recorded"
              description="Fees entered during Buy and Sell trades are split automatically and summarized here."
            />
          )}
        </SectionCard>
      </div>

      {/* Recent Transactions */}
      <SectionCard
        title="Recent Transactions"
        subtitle="Latest activity recorded in the Traack Finance ledger"
        action={
          <button type="button" onClick={() => setTab('txn')} className="tf-btn tf-btn-ghost tf-btn-sm">
            View Full Ledger <ArrowRight className="h-3.5 w-3.5" />
          </button>
        }
      >
        {recent.length ? (
          <div className="tf-table-wrap">
            <table className="tf-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Member / Asset</th>
                  <th className="r">Fee</th>
                  <th className="r">Amount</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((t) => (
                  <tr key={t.id}>
                    <td className="whitespace-nowrap text-[var(--muted)]">{fmtDateNice(t.d)}</td>
                    <td><TxnTypeBadge type={t.t} /></td>
                    <td>
                      <div className="font-semibold text-[var(--ink)]">{t.who}</div>
                      {t.note && <div className="max-w-[260px] truncate text-[0.74rem] text-[var(--muted)]">{t.note}</div>}
                    </td>
                    <td className="r tabular-nums text-[var(--muted)]">
                      {t.fee ? fmtInr2(t.fee) : '—'}
                    </td>
                    <td className={`r font-bold tabular-nums ${t.t === 'Contribution' ? 'text-[var(--pos)]' : t.t === 'Withdrawal' || t.t === 'Expense' ? 'text-[var(--neg)]' : 'text-[var(--ink)]'}`}>
                      {t.t === 'Contribution' ? '+' : t.t === 'Withdrawal' || t.t === 'Expense' ? '-' : ''}
                      {fmtInr(t.amt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<Briefcase className="h-5 w-5" />}
            title="No transactions yet"
            description="Record a member contribution or trade to populate your live dashboard."
          />
        )}
      </SectionCard>
    </div>
  );
}
