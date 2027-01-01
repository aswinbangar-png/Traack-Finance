import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PieChart as PieIcon } from 'lucide-react';
import { SectionCard } from '../ui/Primitives';
import {
  calcAllocation,
  calcMonthlyInvestments,
} from '../../lib/calculations';
import { CATEGORY_COLORS, MEMBER_PALETTE } from '../../lib/constants';
import { fmtAxisInr, fmtInr, fmtPct } from '../../lib/format';
import type { PoolState } from '../../types';

export function AllocationChartCard({ state }: { state: PoolState }) {
  const [view, setView] = useState<'category' | 'sector' | 'asset'>('category');
  const data = calcAllocation(state, view);

  const colorFor = (name: string, idx: number) =>
    CATEGORY_COLORS[name] || MEMBER_PALETTE[idx % MEMBER_PALETTE.length];

  return (
    <SectionCard
      title="Asset Allocation"
      subtitle="Switch between category, sector, and individual asset weights"
      action={
        <div className="inline-flex rounded-xl border border-[var(--line)] bg-[var(--soft)] p-0.5">
          {([
            { k: 'category', l: 'Category' },
            { k: 'sector', l: 'Sector' },
            { k: 'asset', l: 'Asset' },
          ] as const).map((o) => (
            <button
              key={o.k}
              type="button"
              onClick={() => setView(o.k)}
              className={`rounded-[9px] px-2.5 py-1 text-[0.74rem] font-semibold transition-all ${
                view === o.k ? 'bg-[var(--card)] text-[var(--ink)] shadow-xs' : 'text-[var(--muted)]'
              }`}
            >
              {o.l}
            </button>
          ))}
        </div>
      }
    >
      {data.items.length ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[200px_1fr] items-center">
          <div className="h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.items}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={86}
                  paddingAngle={2}
                >
                  {data.items.map((item, idx) => (
                    <Cell key={item.name} fill={colorFor(item.name, idx)} stroke="none" />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: 'var(--card)',
                    border: '1px solid var(--line)',
                    borderRadius: '10px',
                    fontSize: '0.8rem',
                  }}
                  formatter={(v: unknown) => [fmtInr(Number(v)), 'Value']}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
            {data.items.map((item, idx) => (
              <div key={item.name} className="flex items-center justify-between gap-2 text-[0.83rem]">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ background: colorFor(item.name, idx) }}
                  />
                  <span className="truncate font-medium text-[var(--ink)]">{item.name}</span>
                </div>
                <div className="flex shrink-0 items-center gap-2.5 tabular-nums">
                  <span className="font-semibold text-[var(--ink)]">{fmtInr(item.value)}</span>
                  <span className="w-14 text-right text-[0.76rem] font-semibold text-[var(--muted)]">
                    {fmtPct(item.pct, 1)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex h-[180px] flex-col items-center justify-center rounded-xl border border-dashed border-[var(--line)] text-center text-[0.83rem] text-[var(--muted)]">
          <PieIcon className="mb-2 h-6 w-6 opacity-50" />
          No investments or cash balance recorded yet.
        </div>
      )}
    </SectionCard>
  );
}

export function MonthlyInvestmentsCard({ state }: { state: PoolState }) {
  const [source, setSource] = useState<'buy' | 'contrib'>('buy');
  const [year, setYear] = useState<number | 'ALL'>(new Date().getFullYear());
  const data = calcMonthlyInvestments(state, { year, source });

  return (
    <SectionCard
      title="Monthly Capital Flow"
      subtitle={`${source === 'buy' ? 'Purchases deployed' : 'Member contributions'} · ${fmtInr(data.totalAmount)} across ${data.totalCount} entries`}
      action={
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[var(--line)] bg-[var(--soft)] p-0.5">
            <button
              type="button"
              onClick={() => setSource('buy')}
              className={`rounded-[9px] px-2.5 py-1 text-[0.74rem] font-semibold ${
                source === 'buy' ? 'bg-[var(--card)] text-[var(--ink)] shadow-xs' : 'text-[var(--muted)]'
              }`}
            >
              Trades
            </button>
            <button
              type="button"
              onClick={() => setSource('contrib')}
              className={`rounded-[9px] px-2.5 py-1 text-[0.74rem] font-semibold ${
                source === 'contrib' ? 'bg-[var(--card)] text-[var(--ink)] shadow-xs' : 'text-[var(--muted)]'
              }`}
            >
              Contributions
            </button>
          </div>
          <select
            className="tf-input min-h-[32px] w-auto py-1 text-[0.76rem]"
            value={year}
            onChange={(e) => setYear(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))}
          >
            <option value="ALL">All Years</option>
            {data.years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      }
    >
      <div className="h-[220px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data.buckets} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={52}
              tickFormatter={(v) => fmtAxisInr(Number(v))}
            />
            <Tooltip
              cursor={{ fill: 'var(--soft)' }}
              contentStyle={{
                background: 'var(--card)',
                border: '1px solid var(--line)',
                borderRadius: '10px',
                fontSize: '0.8rem',
              }}
              formatter={(v: unknown) => [fmtInr(Number(v)), source === 'buy' ? 'Deployed' : 'Contributed']}
            />
            <Bar
              dataKey="amount"
              fill={source === 'buy' ? '#1d4ed8' : '#059669'}
              radius={[6, 6, 0, 0]}
              maxBarSize={36}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </SectionCard>
  );
}
