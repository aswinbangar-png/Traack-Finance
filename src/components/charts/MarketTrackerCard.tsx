import { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, AlertCircle, RefreshCw } from 'lucide-react';
import { SectionCard, Badge } from '../ui/Primitives';
import { fetchIndianMarketSnapshot } from '../../lib/marketService';
import { buildPortfolioHistorySeries } from '../../lib/calculations';
import { fmtAxisInr, fmtInr, fmtPct, getIndianMarketStatus } from '../../lib/format';
import type { MarketPoint, MarketQuote, PoolState } from '../../types';

type FeedMode = 'PORTFOLIO' | 'NIFTY' | 'SENSEX';
type RangeKey = '1D' | '1W' | '1M' | '1Y';

export function MarketTrackerCard({ state }: { state: PoolState }) {
  const [mode, setMode] = useState<FeedMode>('PORTFOLIO');
  const [range, setRange] = useState<RangeKey>('1M');
  const [quotes, setQuotes] = useState<Partial<Record<'NIFTY' | 'SENSEX', MarketQuote>>>({});
  const [marketSeries, setMarketSeries] = useState<MarketPoint[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const mktStatus = getIndianMarketStatus();

  const loadLive = useCallback(async (sym: 'NIFTY' | 'SENSEX', r: RangeKey) => {
    setLoading(true);
    setError('');
    const res = await fetchIndianMarketSnapshot(sym, r);
    setQuotes((prev) => ({ ...prev, ...res.quotes }));
    setMarketSeries(res.series);
    if (res.error) setError(res.error);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (mode === 'NIFTY' || mode === 'SENSEX') {
      loadLive(mode, range);
    }
  }, [mode, range, loadLive]);

  const portfolioPts = buildPortfolioHistorySeries(state, range);
  const activeQuote = mode === 'NIFTY' ? quotes.NIFTY : mode === 'SENSEX' ? quotes.SENSEX : undefined;
  const chartData = mode === 'PORTFOLIO' ? portfolioPts : marketSeries;

  const firstVal = chartData[0]?.value ?? 0;
  const lastVal = chartData[chartData.length - 1]?.value ?? 0;
  const delta = lastVal - firstVal;
  const deltaPct = firstVal > 0 ? (delta / firstVal) * 100 : 0;
  const isUp = delta >= 0;
  const strokeColor = isUp ? '#059669' : '#DC2626';

  const chartValues = chartData.flatMap((d) =>
    mode === 'PORTFOLIO' && typeof d.invested === 'number' ? [d.value, d.invested] : [d.value],
  );
  const minV = chartValues.length ? Math.min(...chartValues) : 0;
  const maxV = chartValues.length ? Math.max(...chartValues) : 0;
  const spread = maxV - minV;
  const yPad = spread > 0 ? spread * 0.2 : Math.max(100, maxV * 0.02 || 100);
  const yDomain: [number, number] = [Math.max(0, minV - yPad), maxV + yPad];
  const formatYTick = (v: number) => {
    if (mode !== 'PORTFOLIO') return v.toLocaleString('en-IN', { maximumFractionDigits: 0 });
    if (yDomain[1] - yDomain[0] < 10000) return `₹${Math.round(v).toLocaleString('en-IN')}`;
    return fmtAxisInr(v);
  };

  return (
    <SectionCard
      title="Performance & Market Tracker"
      subtitle={
        mode === 'PORTFOLIO'
          ? 'Calculated from your actual pool transactions & recorded asset valuations (manual prices marked).'
          : `${mktStatus.detail} · Live index feed via Moneycontrol`
      }
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={mode === 'PORTFOLIO' ? 'navy' : activeQuote ? 'pos' : 'warn'}>
            {mode === 'PORTFOLIO' ? 'Pool Ledger' : activeQuote ? 'Live Market' : mktStatus.label}
          </Badge>
          {(mode === 'NIFTY' || mode === 'SENSEX') && (
            <button
              type="button"
              onClick={() => loadLive(mode, range)}
              disabled={loading}
              className="tf-btn tf-btn-ghost tf-btn-sm"
              aria-label="Refresh market feed"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          )}
        </div>
      }
    >
      {/* Switcher Row */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[var(--line)] bg-[var(--soft)] p-0.5">
          {([
            { k: 'PORTFOLIO', l: 'My Pool' },
            { k: 'NIFTY', l: 'NIFTY 50' },
            { k: 'SENSEX', l: 'SENSEX' },
          ] as { k: FeedMode; l: string }[]).map((item) => (
            <button
              key={item.k}
              type="button"
              onClick={() => setMode(item.k)}
              className={`rounded-[9px] px-3 py-1.5 text-[0.78rem] font-semibold transition-all ${
                mode === item.k
                  ? 'bg-[var(--card)] text-[var(--ink)] shadow-xs'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              {item.l}
            </button>
          ))}
        </div>

        <div className="inline-flex gap-1">
          {(['1D', '1W', '1M', '1Y'] as RangeKey[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`rounded-lg px-2.5 py-1 text-[0.75rem] font-bold transition-colors ${
                range === r
                  ? 'bg-[var(--navy)] text-white'
                  : 'bg-[var(--soft)] text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* Headline Value */}
      <div className="mb-3 flex flex-wrap items-baseline gap-3">
        {mode === 'PORTFOLIO' ? (
          <>
            <span className="text-[1.6rem] font-extrabold tabular-nums text-[var(--ink)]">
              {fmtInr(lastVal)}
            </span>
            <span className={`text-[0.86rem] font-bold tabular-nums ${isUp ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>
              {delta >= 0 ? '+' : ''}
              {fmtInr(delta)} ({fmtPct(deltaPct, 2, true)})
            </span>
          </>
        ) : activeQuote ? (
          <>
            <span className="text-[1.6rem] font-extrabold tabular-nums text-[var(--ink)]">
              {activeQuote.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
            </span>
            <span
              className={`text-[0.86rem] font-bold tabular-nums ${
                activeQuote.change >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'
              }`}
            >
              {activeQuote.change >= 0 ? '+' : ''}
              {activeQuote.change.toFixed(2)} ({fmtPct(activeQuote.changePct, 2, true)})
            </span>
            <span className="text-[0.74rem] text-[var(--muted)]">Updated {activeQuote.updatedAt} IST</span>
          </>
        ) : (
          <span className="text-[0.9rem] font-medium text-[var(--muted)]">
            {loading ? 'Loading live NSE/BSE feed…' : 'Live quote unavailable'}
          </span>
        )}
      </div>

      {error && mode !== 'PORTFOLIO' && (
        <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-500/25 bg-[var(--warn-bg)] px-3 py-2 text-[0.79rem] text-[var(--warn)]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Chart */}
      <div className="h-[240px] w-full">
        {chartData.length >= 2 ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
              <defs>
                <linearGradient id="tfAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={strokeColor} stopOpacity={0.25} />
                  <stop offset="95%" stopColor={strokeColor} stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: 'var(--muted)', fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                minTickGap={24}
              />
              <YAxis
                tick={{ fill: 'var(--muted)', fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={66}
                domain={yDomain}
                tickFormatter={(v) => formatYTick(Number(v))}
              />
              <Tooltip
                contentStyle={{
                  background: 'var(--card)',
                  border: '1px solid var(--line)',
                  borderRadius: '12px',
                  boxShadow: 'var(--shadow-md)',
                  fontSize: '0.8rem',
                }}
                formatter={(value: unknown, name: unknown) => [
                  mode === 'PORTFOLIO'
                    ? fmtInr(Number(value))
                    : Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 }),
                  name === 'invested' ? 'Net Capital' : mode === 'PORTFOLIO' ? 'Pool Value' : mode,
                ]}
              />
              {mode === 'PORTFOLIO' && (
                <Area
                  type="monotone"
                  dataKey="invested"
                  stroke="#64748b"
                  strokeWidth={1.6}
                  strokeDasharray="4 4"
                  fill="none"
                />
              )}
              <Area
                type="monotone"
                dataKey="value"
                stroke={strokeColor}
                strokeWidth={2.4}
                fill="url(#tfAreaGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-[var(--line)] text-center text-[0.83rem] text-[var(--muted)]">
            <Activity className="mb-2 h-6 w-6 opacity-50" />
            {mode === 'PORTFOLIO'
              ? 'Record contributions or trades to chart your historical pool performance.'
              : 'Live index series unavailable right now.'}
          </div>
        )}
      </div>
    </SectionCard>
  );
}
