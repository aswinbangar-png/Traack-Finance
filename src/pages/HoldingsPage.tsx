import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Briefcase, UserCheck, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  activeMembers,
  calcIndividualBrokerage,
  calcMemberCashBalance,
  calcMemberHoldingsSummary,
  calcOwnershipBreakdown,
} from '../lib/calculations';
import { fmtAxisInr, fmtInr, fmtInr2, fmtNum, fmtPct, fmtSignedInr, unitLabel } from '../lib/format';
import { Badge, EmptyState, KpiTile, SectionCard } from '../components/ui/Primitives';

export function HoldingsPage() {
  const { state, isAdmin, myMember } = useApp();
  const actMems = activeMembers(state);
  const [selectedId, setSelectedId] = useState('');

  const targetMember = isAdmin
    ? actMems.find((m) => m.id === selectedId) || actMems[0] || null
    : myMember;

  const own = calcOwnershipBreakdown(state);
  const brk = calcIndividualBrokerage(state);
  const summary = targetMember ? calcMemberHoldingsSummary(state, targetMember.id) : null;
  const ownRow = targetMember ? own.rows.find((r) => r.id === targetMember.id) : null;
  const memBrk = targetMember ? brk.list.find((x) => x.id === targetMember.id) : null;
  const cashBal = targetMember ? Math.max(0, calcMemberCashBalance(state, targetMember.id)) : 0;

  if (!targetMember || !summary) {
    return (
      <EmptyState
        icon={<Users className="h-6 w-6" />}
        title="No member holdings available"
        description="Add members and execute investments with member splits to view individual portfolios."
      />
    );
  }

  return (
    <div className="space-y-5">
      <SectionCard
        title={isAdmin ? 'Inspect Member Portfolio' : 'My Portfolio Overview'}
        subtitle="Individual holdings value, eligible contribution share, brokerage paid, and returns"
        action={
          isAdmin ? (
            <select
              className="tf-input min-h-[38px] w-auto min-w-[200px]"
              value={targetMember.id}
              onChange={(e) => setSelectedId(e.target.value)}
            >
              {actMems.map((m) => (
                <option key={m.id} value={m.id}>{m.name} ({m.role})</option>
              ))}
            </select>
          ) : (
            <Badge tone="navy">{targetMember.role}</Badge>
          )
        }
      >
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <KpiTile label="Holdings Value" value={fmtInr(summary.value)} sub={`Cost ${fmtInr(summary.invested)}`} icon={<Briefcase className="h-4 w-4" />} />
          <KpiTile label="Cash Balance" value={fmtInr(cashBal)} sub={`Eligible Contrib ${fmtInr(ownRow?.eligibleContrib ?? 0)}`} />
          <KpiTile
            label="Unrealized Return"
            value={fmtSignedInr(summary.ret)}
            sub={fmtPct(summary.pct, 2, true)}
            tone={summary.ret >= 0 ? 'pos' : 'neg'}
          />
          <KpiTile
            label="Ownership Share"
            value={fmtPct(ownRow?.contribOwnershipPct ?? 0, 2)}
            sub={`Brokerage Paid: ${fmtInr2(memBrk?.total ?? 0)}`}
            icon={<UserCheck className="h-4 w-4" />}
          />
        </div>
      </SectionCard>

      {/* Per-Member Holdings List */}
      <SectionCard
        title={`${targetMember.name}'s Active Holdings (${summary.items.length})`}
        subtitle="Computed proportionally from each recorded buy, sell, and transfer split"
      >
        {summary.items.length ? (
          <div className="tf-table-wrap">
            <table className="tf-table">
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Category</th>
                  <th className="r">Held Qty</th>
                  <th className="r">Share of Asset</th>
                  <th className="r">Invested Cost</th>
                  <th className="r">Current Value</th>
                  <th className="r">P&amp;L</th>
                </tr>
              </thead>
              <tbody>
                {summary.items.map((item) => (
                  <tr key={item.asset.id}>
                    <td>
                      <div className="font-bold">{item.asset.name}</div>
                      <div className="text-[0.72rem] text-[var(--muted)]">{item.asset.sym || item.asset.sector}</div>
                    </td>
                    <td><Badge tone="neutral">{item.asset.cat}</Badge></td>
                    <td className="r tabular-nums">{fmtNum(item.qty)} {unitLabel(item.asset.cat)}</td>
                    <td className="r tabular-nums text-[var(--muted)]">{(item.shareRatio * 100).toFixed(1)}%</td>
                    <td className="r tabular-nums">{fmtInr(item.invested)}</td>
                    <td className="r tabular-nums font-bold">{fmtInr(item.value)}</td>
                    <td className={`r tabular-nums font-bold ${item.pl >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>
                      {fmtSignedInr(item.pl)} ({fmtPct(item.plPct, 2, true)})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<Briefcase className="h-5 w-5" />}
            title="No active asset holdings"
            description={`${targetMember.name} does not currently hold any investments in this pool.`}
          />
        )}
      </SectionCard>

      {/* Member-wise Portfolio Comparison Chart */}
      {own.rows.length > 0 && (
        <SectionCard title="Member-wise Portfolio Comparison" subtitle="Holdings value vs cash balance across active pool members">
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={own.rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: 'var(--muted)', fontSize: 12 }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fill: 'var(--muted)', fontSize: 11 }} tickLine={false} axisLine={false} width={54} tickFormatter={(v) => fmtAxisInr(Number(v))} />
                <Tooltip
                  cursor={{ fill: 'var(--soft)' }}
                  contentStyle={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: '10px', fontSize: '0.8rem' }}
                  formatter={(v: unknown, n: unknown) => [fmtInr(Number(v)), n === 'holdingsValue' ? 'Holdings' : 'Cash']}
                />
                <Bar dataKey="holdingsValue" stackId="a" fill="#1d4ed8" radius={[0, 0, 0, 0]} maxBarSize={44} />
                <Bar dataKey="cashBalance" stackId="a" fill="#059669" radius={[6, 6, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
