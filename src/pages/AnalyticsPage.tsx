import { useMemo, useState, type FormEvent } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CalendarDays, ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  calcLtcgSummary,
  calcOwnershipBreakdown,
  calcPoolOverview,
} from '../lib/calculations';
import { fmtAxisInr, fmtDateNice, fmtInr, fmtInr2, fmtNum, fmtSignedInr, makeId, round2, todayStr } from '../lib/format';
import { EmptyState, Field, KpiTile, Modal, SectionCard } from '../components/ui/Primitives';
import { AllocationChartCard } from '../components/charts/PortfolioCharts';
import type { PlEntry } from '../types';

export function AnalyticsPage() {
  const { state, isAdmin, replaceState, toast } = useApp();
  const [calYear, setCalYear] = useState(new Date().getFullYear());
  const [calMonth, setCalMonth] = useState(new Date().getMonth());
  const [selectedDay, setSelectedDay] = useState<string>('');
  const [rangeFrom, setRangeFrom] = useState('');
  const [rangeTo, setRangeTo] = useState('');

  // Add manual P&L journal entry
  const [plDate, setPlDate] = useState(todayStr());
  const [plName, setPlName] = useState('');
  const [plQty, setPlQty] = useState('1');
  const [plBuy, setPlBuy] = useState('');
  const [plSell, setPlSell] = useState('');
  const [plSeller, setPlSeller] = useState('');
  const [plDesc, setPlDesc] = useState('');
  const [armedDel, setArmedDel] = useState<{ id: string; count: number }>({ id: '', count: 0 });
  const [editPl, setEditPl] = useState<PlEntry | null>(null);

  const ov = calcPoolOverview(state);
  const ltcg = calcLtcgSummary(state);
  const own = calcOwnershipBreakdown(state);

  const filteredPl = useMemo(
    () =>
      (state.pl || []).filter(
        (x) => (!rangeFrom || x.d >= rangeFrom) && (!rangeTo || x.d <= rangeTo),
      ),
    [state.pl, rangeFrom, rangeTo],
  );

  // Monthly calendar cells
  const monthLabel = new Date(calYear, calMonth, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });
  const firstDow = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const dailyMap = useMemo(() => {
    const map = new Map<string, { pnl: number; count: number; items: PlEntry[] }>();
    for (const p of state.pl || []) {
      const prev = map.get(p.d) || { pnl: 0, count: 0, items: [] };
      prev.pnl = round2(prev.pnl + p.amt);
      prev.count += 1;
      prev.items.push(p);
      map.set(p.d, prev);
    }
    return map;
  }, [state.pl]);

  const monthPnl = useMemo(() => {
    const prefix = `${calYear}-${String(calMonth + 1).padStart(2, '0')}`;
    return round2(
      (state.pl || [])
        .filter((p) => p.d.startsWith(prefix))
        .reduce((s, p) => s + p.amt, 0),
    );
  }, [state.pl, calYear, calMonth]);

  // Asset-wise performance bar data
  const assetPerf = useMemo(
    () =>
      (state.assets || [])
        .map((a) => ({
          name: a.sym || a.name.slice(0, 12),
          pl: round2(a.qty * a.price - a.cost),
        }))
        .sort((a, b) => b.pl - a.pl),
    [state.assets],
  );

  const handleAddPl = async (e: FormEvent) => {
    e.preventDefault();
    const q = Number(plQty);
    const b = Number(plBuy);
    const s = Number(plSell);
    if (!plName.trim() || !(q > 0) || !Number.isFinite(b) || !Number.isFinite(s)) {
      toast('Enter valid stock name, quantity, buy price, and sell price.', 'err');
      return;
    }
    const amt = round2((s - b) * q);
    const entry: PlEntry = {
      id: makeId('pl'),
      d: plDate,
      name: plName.trim(),
      qty: q,
      buy: b,
      sell: s,
      amt,
      w: amt > 0 ? 1 : 0,
      l: amt < 0 ? 1 : 0,
      t: 1,
      seller: plSeller.trim() || undefined,
      desc: plDesc.trim() || undefined,
      entryMode: 'manual',
    };
    const next = { ...state, pl: [entry, ...(state.pl || [])] };
    await replaceState(next, 'ADD_PL', `Logged P&L: ${entry.name} (${fmtSignedInr(amt)})`, 'P&L journal entry added.');
    setPlName('');
    setPlQty('1');
    setPlBuy('');
    setPlSell('');
    setPlSeller('');
    setPlDesc('');
  };

  const handleTripleDeletePl = async (entry: PlEntry) => {
    if (armedDel.id !== entry.id) {
      setArmedDel({ id: entry.id, count: 1 });
      toast('Click Delete 2 more times to permanently remove this P&L entry.', 'warn');
      return;
    }
    if (armedDel.count < 2) {
      setArmedDel({ id: entry.id, count: armedDel.count + 1 });
      toast('Click Delete 1 more time to confirm.', 'warn');
      return;
    }
    setArmedDel({ id: '', count: 0 });
    const next = { ...state, pl: state.pl.filter((p) => p.id !== entry.id) };
    await replaceState(next, 'DELETE_PL', `Deleted P&L entry: ${entry.name} (${entry.d})`, 'P&L entry removed.');
  };

  const prevMonth = () => {
    if (calMonth === 0) {
      setCalMonth(11);
      setCalYear((y) => y - 1);
    } else setCalMonth((m) => m - 1);
  };
  const nextMonth = () => {
    if (calMonth === 11) {
      setCalMonth(0);
      setCalYear((y) => y + 1);
    } else setCalMonth((m) => m + 1);
  };

  const dayDetails = selectedDay ? dailyMap.get(selectedDay)?.items || [] : [];

  return (
    <div className="space-y-5">
      {/* KPI Overview */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiTile label="Overall Pool P&L" value={fmtSignedInr(ov.totalPnl)} sub={`${ov.returnPct.toFixed(2)}% overall`} tone={ov.totalPnl >= 0 ? 'pos' : 'neg'} />
        <KpiTile label="Realized P&L" value={fmtSignedInr(ltcg.netRealized)} sub={`Gross Profit ${fmtInr(ltcg.bookedProfit)}`} tone={ltcg.netRealized >= 0 ? 'pos' : 'neg'} />
        <KpiTile label="Unrealized P&L" value={fmtSignedInr(ov.unrealizedPnl)} sub={`Cost Basis ${fmtInr(ov.assetsCost)}`} tone={ov.unrealizedPnl >= 0 ? 'pos' : 'neg'} />
        <KpiTile label="LTCG Exemption Left" value={fmtInr(ltcg.remaining)} sub={`Of ${fmtInr(ltcg.limit)} limit`} tone="default" />
      </div>

      {/* LTCG Progress Bar */}
      <SectionCard title="Annual Profit Summary & Exemption Tracker" subtitle="Total profitable closed trades vs configured ₹1,25,000 LTCG exemption threshold">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[0.85rem] mb-2">
          <span>Booked Profit: <strong className="text-[var(--pos)] tabular-nums">{fmtInr(ltcg.bookedProfit)}</strong></span>
          <span>Remaining Exemption: <strong className="tabular-nums">{fmtInr(ltcg.remaining)}</strong></span>
        </div>
        <div className="h-3 w-full overflow-hidden rounded-full bg-[var(--soft)]">
          <div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${ltcg.usedPct}%` }} />
        </div>
      </SectionCard>

      {/* Interactive P&L Calendar */}
      <SectionCard
        title="Interactive P&L Calendar"
        subtitle={`Month Realized P&L: ${fmtSignedInr(monthPnl)} · Click any highlighted day to inspect trades`}
        action={
          <div className="inline-flex items-center gap-2">
            <button type="button" className="tf-btn tf-btn-ghost tf-btn-sm px-2" onClick={prevMonth} aria-label="Previous month">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[130px] text-center text-[0.86rem] font-bold">{monthLabel}</span>
            <button type="button" className="tf-btn tf-btn-ghost tf-btn-sm px-2" onClick={nextMonth} aria-label="Next month">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-7 gap-1.5 text-center text-[0.7rem] font-bold uppercase tracking-wider text-[var(--muted)] mb-2">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
            <div key={d}>{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: firstDow }).map((_, i) => (
            <div key={`pad-${i}`} className="h-14 sm:h-16" />
          ))}
          {Array.from({ length: daysInMonth }).map((_, idx) => {
            const day = idx + 1;
            const key = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const info = dailyMap.get(key);
            const active = selectedDay === key;
            const bg = info
              ? info.pnl >= 0
                ? 'bg-[var(--pos-bg)] border-emerald-500/35 text-[var(--pos)]'
                : 'bg-[var(--neg-bg)] border-red-500/35 text-[var(--neg)]'
              : 'bg-[var(--soft)]/40 border-[var(--line)] text-[var(--muted)]';
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedDay(active ? '' : key)}
                className={`flex h-14 flex-col items-start justify-between rounded-xl border p-1.5 text-left transition-all sm:h-16 ${bg} ${
                  active ? 'ring-2 ring-[var(--brand)]' : ''
                }`}
              >
                <span className="text-[0.72rem] font-bold">{day}</span>
                {info && (
                  <span className="w-full truncate text-[0.65rem] font-extrabold tabular-nums">
                    {fmtAxisInr(info.pnl)}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {selectedDay && (
          <div className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--soft)]/60 p-3.5">
            <div className="mb-2 text-[0.84rem] font-bold">Trades on {fmtDateNice(selectedDay)}</div>
            {dayDetails.length ? (
              <div className="space-y-1.5 text-[0.82rem]">
                {dayDetails.map((d) => (
                  <div key={d.id} className="flex items-center justify-between gap-2">
                    <span><strong>{d.name}</strong> ({fmtNum(d.qty)} qty @ {fmtInr2(d.sell)})</span>
                    <span className={`font-bold tabular-nums ${d.amt >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>
                      {fmtSignedInr(d.amt)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-[0.8rem] text-[var(--muted)]">No closed P&L entries on this date.</div>
            )}
          </div>
        )}
      </SectionCard>

      {/* Asset-wise & Member-wise Performance + Allocation */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <SectionCard title="Asset-wise Unrealized P&L" subtitle="Current mark-to-market gain/loss per holding">
          {assetPerf.length ? (
            <div className="h-[230px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={assetPerf} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: 'var(--muted)', fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fill: 'var(--muted)', fontSize: 11 }} tickLine={false} axisLine={false} width={52} tickFormatter={(v) => fmtAxisInr(Number(v))} />
                  <Tooltip
                    contentStyle={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: '10px', fontSize: '0.8rem' }}
                    formatter={(v: unknown) => [fmtSignedInr(Number(v)), 'P&L']}
                  />
                  <Bar dataKey="pl" radius={[6, 6, 0, 0]} maxBarSize={38}>
                    {assetPerf.map((entry) => (
                      <Cell key={entry.name} fill={entry.pl >= 0 ? '#059669' : '#DC2626'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState icon={<CalendarDays className="h-5 w-5" />} title="No open positions" description="Buy assets to compare unrealized P&L performance." />
          )}
        </SectionCard>

        <AllocationChartCard state={state} />
      </div>

      {/* Add Manual P&L Journal Entry */}
      {isAdmin && (
        <SectionCard title="Add P&L Trade Journal Entry" subtitle="Manually log a closed trade to update the P&L calendar and LTCG tracker">
          <form onSubmit={handleAddPl} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <Field label="Date *"><input className="tf-input" type="date" max={todayStr()} value={plDate} onChange={(e) => setPlDate(e.target.value)} required /></Field>
            <Field label="Asset Name *"><input className="tf-input" value={plName} onChange={(e) => setPlName(e.target.value)} placeholder="e.g. TCS" required /></Field>
            <Field label="Qty *"><input className="tf-input" type="number" min="0.0001" step="any" value={plQty} onChange={(e) => setPlQty(e.target.value)} required /></Field>
            <Field label="Buy Price (₹) *"><input className="tf-input" type="number" min="0" step="any" value={plBuy} onChange={(e) => setPlBuy(e.target.value)} required /></Field>
            <Field label="Sell Price (₹) *"><input className="tf-input" type="number" min="0" step="any" value={plSell} onChange={(e) => setPlSell(e.target.value)} required /></Field>
            <Field label="Seller"><input className="tf-input" value={plSeller} onChange={(e) => setPlSeller(e.target.value)} placeholder="Optional" /></Field>
            <Field label="Notes" className="sm:col-span-2 lg:col-span-5"><input className="tf-input" value={plDesc} onChange={(e) => setPlDesc(e.target.value)} placeholder="Optional trade journal note" /></Field>
            <div className="flex items-end">
              <button type="submit" className="tf-btn tf-btn-primary w-full"><Plus className="h-4 w-4" /> Log Entry</button>
            </div>
          </form>
        </SectionCard>
      )}

      {/* Realized P&L Journal Table */}
      <SectionCard
        title={`Closed Trade Journal (${filteredPl.length})`}
        subtitle="Inspect realized gains & losses by custom date range"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <input type="date" className="tf-input min-h-[34px] w-auto text-[0.78rem]" value={rangeFrom} onChange={(e) => setRangeFrom(e.target.value)} />
            <span className="text-[var(--muted)] text-[0.8rem]">to</span>
            <input type="date" className="tf-input min-h-[34px] w-auto text-[0.78rem]" value={rangeTo} onChange={(e) => setRangeTo(e.target.value)} />
          </div>
        }
      >
        {filteredPl.length ? (
          <div className="tf-table-wrap">
            <table className="tf-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Asset</th>
                  <th className="r">Qty</th>
                  <th className="r">Buy</th>
                  <th className="r">Sell</th>
                  <th className="r">Realized P&amp;L</th>
                  <th>Seller</th>
                  {isAdmin && <th className="r">Remove</th>}
                </tr>
              </thead>
              <tbody>
                {filteredPl.map((p) => (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap text-[var(--muted)]">{fmtDateNice(p.d)}</td>
                    <td>
                      <div className="font-semibold">{p.name}</div>
                      {p.desc && <div className="max-w-[220px] truncate text-[0.72rem] text-[var(--muted)]">{p.desc}</div>}
                    </td>
                    <td className="r tabular-nums">{fmtNum(p.qty)}</td>
                    <td className="r tabular-nums">{fmtInr2(p.buy)}</td>
                    <td className="r tabular-nums">{fmtInr2(p.sell)}</td>
                    <td className={`r tabular-nums font-bold ${p.amt >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>
                      {fmtSignedInr(p.amt)}
                    </td>
                    <td className="text-[var(--muted)]">{p.seller || 'Pool'}</td>
                    {isAdmin && (
                      <td className="r">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setEditPl({ ...p })}
                            className="tf-btn tf-btn-ghost tf-btn-sm px-2"
                            title="Edit P&L entry"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleTripleDeletePl(p)}
                            className={`tf-btn tf-btn-sm ${armedDel.id === p.id ? 'tf-btn-danger' : 'tf-btn-danger-ghost'}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {armedDel.id === p.id ? `${3 - armedDel.count} more` : 'Delete'}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={<CalendarDays className="h-5 w-5" />} title="No P&L entries yet" description="Execute SELL orders or log closed trades above to analyze realized performance." />
        )}
      </SectionCard>

      {/* Member-wise Returns Summary */}
      {own.rows.length > 0 && (
        <SectionCard title="Member-wise Returns Performance" subtitle="Individual net return across active pool members">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {own.rows.map((r) => (
              <div key={r.id} className="rounded-xl border border-[var(--line)] bg-[var(--soft)]/50 p-4">
                <div className="flex items-center justify-between">
                  <span className="font-bold">{r.name}</span>
                  <span className={`text-[0.8rem] font-bold tabular-nums ${(r.returnPct ?? 0) >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>
                    {r.returnPct != null ? `${r.returnPct >= 0 ? '+' : ''}${r.returnPct.toFixed(2)}%` : '—'}
                  </span>
                </div>
                <div className="mt-2 flex justify-between text-[0.8rem] text-[var(--muted)]">
                  <span>Value: <strong className="text-[var(--ink)]">{fmtInr(r.portfolioValue)}</strong></span>
                  <span className={`font-semibold tabular-nums ${r.profitLoss >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>
                    {fmtSignedInr(r.profitLoss)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      <Modal open={!!editPl} onClose={() => setEditPl(null)} title="Edit P&L Journal Entry" maxWidth="max-w-md">
        {editPl && (
          <form
            className="space-y-3.5"
            onSubmit={async (e) => {
              e.preventDefault();
              const amt = round2((editPl.sell - editPl.buy) * editPl.qty);
              const updated: PlEntry = { ...editPl, amt, w: amt > 0 ? 1 : 0, l: amt < 0 ? 1 : 0 };
              const next = { ...state, pl: state.pl.map((x) => (x.id === updated.id ? updated : x)) };
              await replaceState(next, 'EDIT_PL', `Edited P&L entry: ${updated.name} (${fmtSignedInr(amt)})`, 'P&L entry updated.');
              setEditPl(null);
            }}
          >
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date"><input className="tf-input" type="date" value={editPl.d} onChange={(e) => setEditPl({ ...editPl, d: e.target.value })} required /></Field>
              <Field label="Asset Name"><input className="tf-input" value={editPl.name} onChange={(e) => setEditPl({ ...editPl, name: e.target.value })} required /></Field>
              <Field label="Qty"><input className="tf-input" type="number" min="0.0001" step="any" value={editPl.qty} onChange={(e) => setEditPl({ ...editPl, qty: Number(e.target.value) })} required /></Field>
              <Field label="Seller"><input className="tf-input" value={editPl.seller || ''} onChange={(e) => setEditPl({ ...editPl, seller: e.target.value })} /></Field>
              <Field label="Buy Price (₹)"><input className="tf-input" type="number" min="0" step="any" value={editPl.buy} onChange={(e) => setEditPl({ ...editPl, buy: Number(e.target.value) })} required /></Field>
              <Field label="Sell Price (₹)"><input className="tf-input" type="number" min="0" step="any" value={editPl.sell} onChange={(e) => setEditPl({ ...editPl, sell: Number(e.target.value) })} required /></Field>
            </div>
            <Field label="Notes"><input className="tf-input" value={editPl.desc || ''} onChange={(e) => setEditPl({ ...editPl, desc: e.target.value })} /></Field>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="tf-btn tf-btn-ghost" onClick={() => setEditPl(null)}>Cancel</button>
              <button type="submit" className="tf-btn tf-btn-primary">Save Entry</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
