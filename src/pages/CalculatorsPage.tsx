import { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { calcSipProjection } from '../lib/calculations';
import { fmtAxisInr, fmtInr } from '../lib/format';
import { Field, SectionCard } from '../components/ui/Primitives';

type CalcMode = 'sip' | 'stepup' | 'lumpsum' | 'compound';

export function CalculatorsPage() {
  const [mode, setMode] = useState<CalcMode>('sip');
  const [monthly, setMonthly] = useState(10000);
  const [lumpsum, setLumpsum] = useState(100000);
  const [rate, setRate] = useState(12);
  const [years, setYears] = useState(10);
  const [stepUp, setStepUp] = useState(10);
  const [compFreq, setCompFreq] = useState(4);

  const result = calcSipProjection({
    mode,
    monthlyAmount: monthly,
    lumpsumAmount: lumpsum,
    annualRate: rate,
    years,
    stepUpPct: stepUp,
    compoundingPerYear: compFreq,
  });

  const investedRatio = result.total > 0 ? Math.min(100, (result.invested / result.total) * 100) : 100;

  return (
    <div className="space-y-5">
      <SectionCard
        title="Financial & Investment Calculators"
        subtitle="Plan systematic wealth growth with SIP, Step-Up SIP, Lumpsum, and Compound Interest projections"
        action={
          <div className="inline-flex flex-wrap rounded-xl border border-[var(--line)] bg-[var(--soft)] p-0.5">
            {([
              { k: 'sip', l: 'SIP' },
              { k: 'stepup', l: 'Step-Up SIP' },
              { k: 'lumpsum', l: 'Lumpsum' },
              { k: 'compound', l: 'Compound' },
            ] as const).map((m) => (
              <button
                key={m.k}
                type="button"
                onClick={() => setMode(m.k)}
                className={`rounded-[9px] px-3 py-1.5 text-[0.78rem] font-semibold transition-all ${
                  mode === m.k ? 'bg-[var(--card)] text-[var(--ink)] shadow-xs' : 'text-[var(--muted)]'
                }`}
              >
                {m.l}
              </button>
            ))}
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_1fr]">
          {/* Inputs */}
          <div className="space-y-5">
            {(mode === 'sip' || mode === 'stepup') ? (
              <Field label={`Monthly Investment: ${fmtInr(monthly)}`}>
                <input
                  className="tf-input"
                  type="number"
                  min="500"
                  step="500"
                  value={monthly}
                  onChange={(e) => setMonthly(Math.max(0, Number(e.target.value)))}
                />
                <input
                  type="range"
                  min="500"
                  max="200000"
                  step="500"
                  value={Math.min(200000, monthly)}
                  onChange={(e) => setMonthly(Number(e.target.value))}
                  className="mt-2 w-full accent-[var(--navy)]"
                />
              </Field>
            ) : (
              <Field label={`Principal / One-time Amount: ${fmtInr(lumpsum)}`}>
                <input
                  className="tf-input"
                  type="number"
                  min="1000"
                  step="1000"
                  value={lumpsum}
                  onChange={(e) => setLumpsum(Math.max(0, Number(e.target.value)))}
                />
                <input
                  type="range"
                  min="5000"
                  max="5000000"
                  step="5000"
                  value={Math.min(5000000, lumpsum)}
                  onChange={(e) => setLumpsum(Number(e.target.value))}
                  className="mt-2 w-full accent-[var(--navy)]"
                />
              </Field>
            )}

            {mode === 'stepup' && (
              <Field label={`Annual Step-Up: +${stepUp}% / year`}>
                <div className="flex gap-1.5 mb-2">
                  {[5, 10, 15, 20].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setStepUp(v)}
                      className={`flex-1 rounded-lg border py-1.5 text-[0.76rem] font-bold ${
                        stepUp === v
                          ? 'border-[var(--navy)] bg-[var(--navy)] text-white'
                          : 'border-[var(--line)] bg-[var(--soft)] text-[var(--muted)]'
                      }`}
                    >
                      +{v}%
                    </button>
                  ))}
                </div>
                <input
                  className="tf-input"
                  type="number"
                  min="0"
                  max="100"
                  value={stepUp}
                  onChange={(e) => setStepUp(Number(e.target.value))}
                />
              </Field>
            )}

            {mode === 'compound' && (
              <Field label="Compounding Frequency">
                <select className="tf-input" value={compFreq} onChange={(e) => setCompFreq(Number(e.target.value))}>
                  <option value={1}>Annually (1x / yr)</option>
                  <option value={2}>Half-Yearly (2x / yr)</option>
                  <option value={4}>Quarterly (4x / yr)</option>
                  <option value={12}>Monthly (12x / yr)</option>
                </select>
              </Field>
            )}

            <Field label={`Expected Annual Return: ${rate.toFixed(1)}%`}>
              <input
                className="tf-input"
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={rate}
                onChange={(e) => setRate(Math.max(0, Math.min(100, Number(e.target.value))))}
              />
              <input
                type="range"
                min="1"
                max="30"
                step="0.5"
                value={Math.min(30, rate)}
                onChange={(e) => setRate(Number(e.target.value))}
                className="mt-2 w-full accent-emerald-600"
              />
            </Field>

            <Field label={`Time Period: ${years} Years`}>
              <input
                className="tf-input"
                type="number"
                min="1"
                max="50"
                value={years}
                onChange={(e) => setYears(Math.max(1, Math.min(50, Number(e.target.value))))}
              />
              <input
                type="range"
                min="1"
                max="40"
                value={Math.min(40, years)}
                onChange={(e) => setYears(Number(e.target.value))}
                className="mt-2 w-full accent-[var(--navy)]"
              />
            </Field>
          </div>

          {/* Outputs & Visuals */}
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-[var(--line)] bg-[var(--soft)]/60 p-4">
                <div className="text-[0.72rem] font-semibold uppercase tracking-wider text-[var(--muted)]">Total Invested</div>
                <div className="mt-1 text-[1.35rem] font-extrabold tabular-nums">{fmtInr(result.invested)}</div>
              </div>
              <div className="rounded-2xl border border-emerald-500/25 bg-[var(--pos-bg)] p-4">
                <div className="text-[0.72rem] font-semibold uppercase tracking-wider text-[var(--pos)]">Estimated Returns</div>
                <div className="mt-1 text-[1.35rem] font-extrabold tabular-nums text-[var(--pos)]">{fmtInr(result.gain)}</div>
              </div>
              <div className="rounded-2xl p-4 text-white" style={{ background: 'var(--hero-gradient)' }}>
                <div className="text-[0.72rem] font-semibold uppercase tracking-wider text-slate-300">Future Value</div>
                <div className="mt-1 text-[1.35rem] font-extrabold tabular-nums text-emerald-300">{fmtInr(result.total)}</div>
              </div>
            </div>

            {/* Split Ratio Bar */}
            <div>
              <div className="mb-1.5 flex justify-between text-[0.76rem] font-semibold text-[var(--muted)]">
                <span>Principal {investedRatio.toFixed(1)}%</span>
                <span className="text-[var(--pos)]">Wealth Gain {(100 - investedRatio).toFixed(1)}%</span>
              </div>
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-emerald-500">
                <div className="h-full bg-[var(--navy)] transition-all duration-300" style={{ width: `${investedRatio}%` }} />
              </div>
            </div>

            {/* Growth Chart */}
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={result.series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="calcGainGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#059669" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#059669" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: 'var(--muted)', fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fill: 'var(--muted)', fontSize: 11 }} tickLine={false} axisLine={false} width={56} tickFormatter={(v) => fmtAxisInr(Number(v))} />
                  <Tooltip
                    contentStyle={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: '10px', fontSize: '0.8rem' }}
                    formatter={(v: unknown, n: unknown) => [fmtInr(Number(v)), n === 'total' ? 'Total Value' : 'Invested']}
                  />
                  <Area type="monotone" dataKey="total" stroke="#059669" strokeWidth={2.4} fill="url(#calcGainGrad)" />
                  <Area type="monotone" dataKey="invested" stroke="#1d4ed8" strokeWidth={1.8} strokeDasharray="4 4" fill="none" />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <p className="text-[0.76rem] text-[var(--muted)]">
              {mode === 'stepup' && `Final year monthly SIP: ${fmtInr(result.lastMonthly)}. `}
              Projections are mathematical estimates for planning purposes and do not guarantee future market returns.
            </p>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
