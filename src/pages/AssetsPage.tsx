import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeftRight,
  Briefcase,
  Check,
  Pencil,
  Receipt,
  Search,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  activeMembers,
  calcMemberCashBalance,
  calcMemberQtyHeld,
  mutateExpense,
  mutateTrade,
  mutateTransfer,
} from '../lib/calculations';
import {
  ASSET_CATEGORIES,
  CATEGORY_COLORS,
  EXPENSE_CATEGORIES,
  POPULAR_INDIAN_ASSETS,
  SECTORS,
} from '../lib/constants';
import { fmtInr, fmtInr2, fmtNum, fmtPct, round2, todayStr, unitLabel } from '../lib/format';
import { Badge, EmptyState, Field, Modal, SectionCard } from '../components/ui/Primitives';
import type { Asset, AssetCategory } from '../types';

export function AssetsPage() {
  const { state, isAdmin, userDoc, commitMutation, replaceState, toast } = useApp();
  const actMems = activeMembers(state);

  // Trade Form
  const [formMode, setFormMode] = useState<'buy' | 'sell' | 'expense'>('buy');
  const [name, setName] = useState('');
  const [sym, setSym] = useState('');
  const [cat, setCat] = useState<AssetCategory>('Stock');
  const [sector, setSector] = useState<string>('Banking');
  const [qty, setQty] = useState('');
  const [price, setPrice] = useState('');
  const [fee, setFee] = useState('0');
  const [charges, setCharges] = useState('0');
  const [broker, setBroker] = useState('');
  const [date, setDate] = useState(todayStr());
  const [note, setNote] = useState('');
  const [allowDup, setAllowDup] = useState(false);
  const [showSug, setShowSug] = useState(false);

  // Buy splits
  const [invMode, setInvMode] = useState<'equal' | 'custom'>('equal');
  const [selectedMids, setSelectedMids] = useState<string[]>([]);
  const [customAmts, setCustomAmts] = useState<Record<string, string>>({});

  // Sell seller
  const [sellerId, setSellerId] = useState('__SPLIT__');

  // Expense fields
  const [expCat, setExpCat] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [expAmt, setExpAmt] = useState('');
  const [expAlloc, setExpAlloc] = useState('__EQUAL__');
  const [expAssetId, setExpAssetId] = useState('');

  // Holdings filters
  const [searchQ, setSearchQ] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | AssetCategory>('all');
  const [editingPriceAsset, setEditingPriceAsset] = useState<Asset | null>(null);
  const [newPrice, setNewPrice] = useState('');

  // Transfer form & confirmation modal
  const [xfAssetId, setXfAssetId] = useState('');
  const [xfFrom, setXfFrom] = useState('');
  const [xfTo, setXfTo] = useState('');
  const [xfQty, setXfQty] = useState('');
  const [xfDate, setXfDate] = useState(todayStr());
  const [xfMode, setXfMode] = useState<'current' | 'discount'>('current');
  const [xfDiscPrice, setXfDiscPrice] = useState('');
  const [xfCurPriceOverride, setXfCurPriceOverride] = useState('');
  const [xfNote, setXfNote] = useState('');
  const [xfConfirmOpen, setXfConfirmOpen] = useState(false);

  const effectiveSelected = selectedMids.length ? selectedMids : actMems.map((m) => m.id);
  const grossOrder = round2((Number(qty) || 0) * (Number(price) || 0));

  const suggestions = useMemo(() => {
    const q = name.trim().toLowerCase();
    if (!q) return POPULAR_INDIAN_ASSETS.slice(0, 6);
    return POPULAR_INDIAN_ASSETS.filter(
      (x) =>
        x.name.toLowerCase().includes(q) ||
        x.sym.toLowerCase().includes(q),
    ).slice(0, 8);
  }, [name]);

  const filteredAssets = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return (state.assets || [])
      .filter((a) => catFilter === 'all' || a.cat === catFilter)
      .filter(
        (a) =>
          !q ||
          a.name.toLowerCase().includes(q) ||
          (a.sym || '').toLowerCase().includes(q) ||
          (a.sector || '').toLowerCase().includes(q),
      )
      .sort((a, b) => b.qty * b.price - a.qty * a.price);
  }, [state.assets, searchQ, catFilter]);

  const toggleMemberSelection = (id: string) => {
    setSelectedMids((prev) => {
      const cur = prev.length ? prev : actMems.map((m) => m.id);
      if (cur.includes(id)) return cur.length > 1 ? cur.filter((x) => x !== id) : cur;
      return [...cur, id];
    });
  };

  const handleTradeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (formMode === 'expense') {
      const res = mutateExpense(
        state,
        {
          expCat,
          amount: Number(expAmt),
          date,
          alloc: expAlloc,
          assetId: expAssetId || undefined,
          note,
          allowDup,
        },
        userDoc?.name || 'Admin',
      );
      const ok = await commitMutation(res);
      if (ok) {
        setExpAmt('');
        setNote('');
        setAllowDup(false);
      }
      return;
    }

    const customNumMap: Record<string, number> = {};
    for (const [k, v] of Object.entries(customAmts)) customNumMap[k] = Number(v) || 0;

    const res = mutateTrade(
      state,
      {
        side: formMode,
        name,
        sym,
        cat,
        sector,
        qty: Number(qty),
        price: Number(price),
        fee: Number(fee) || 0,
        charges: Number(charges) || 0,
        broker,
        date,
        note,
        investorMode: invMode,
        selectedMemberIds: effectiveSelected,
        customAmounts: invMode === 'custom' ? customNumMap : undefined,
        sellerId: formMode === 'sell' ? sellerId : undefined,
        allowDup,
      },
      userDoc?.name || 'Admin',
    );
    const ok = await commitMutation(res);
    if (ok) {
      setName('');
      setSym('');
      setQty('');
      setPrice('');
      setFee('0');
      setCharges('0');
      setNote('');
      setAllowDup(false);
      setCustomAmts({});
    }
  };

  const handleUpdateAssetPrice = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingPriceAsset) return;
    const p = Number(newPrice);
    if (!Number.isFinite(p) || p < 0) {
      toast('Enter a valid non-negative price.', 'err');
      return;
    }
    const next = {
      ...state,
      assets: state.assets.map((a) =>
        a.id === editingPriceAsset.id
          ? {
              ...a,
              price: p,
              priceSource: 'manual' as const,
              priceUpdatedBy: userDoc?.name || 'Admin',
              priceUpdatedAt: new Date().toISOString(),
            }
          : a,
      ),
    };
    await replaceState(
      next,
      'UPDATE_PRICE',
      `Updated manual price of ${editingPriceAsset.name} to ${fmtInr2(p)}`,
      `Price updated to ${fmtInr2(p)} (manual).`,
    );
    setEditingPriceAsset(null);
  };

  const xfAsset = state.assets.find((a) => a.id === xfAssetId) || state.assets[0];
  const xfFromId = xfFrom || actMems[0]?.id || '';
  const xfToId = xfTo || actMems.find((m) => m.id !== xfFromId)?.id || '';
  const xfHeld = xfAsset && xfFromId ? calcMemberQtyHeld(xfFromId, xfAsset) : 0;
  const xfCurPx = xfCurPriceOverride !== '' ? Number(xfCurPriceOverride) : xfAsset?.price || 0;
  const xfTransferPx = xfMode === 'discount' ? Number(xfDiscPrice) || 0 : xfCurPx;
  const xfVal = round2((Number(xfQty) || 0) * xfTransferPx);
  const xfDiscAmt = xfMode === 'discount' && xfCurPx > xfTransferPx ? round2((xfCurPx - xfTransferPx) * (Number(xfQty) || 0)) : 0;

  const openTransferReview = (e: FormEvent) => {
    e.preventDefault();
    if (!xfAsset) {
      toast('Select an asset to transfer.', 'err');
      return;
    }
    setXfCurPriceOverride(String(xfAsset.price));
    setXfConfirmOpen(true);
  };

  const confirmTransfer = async () => {
    if (!xfAsset) return;
    const res = mutateTransfer(
      state,
      {
        assetId: xfAsset.id,
        fromMemberId: xfFromId,
        toMemberId: xfToId,
        qty: Number(xfQty),
        date: xfDate,
        mode: xfMode,
        currentPrice: xfCurPx,
        discountPrice: xfMode === 'discount' ? Number(xfDiscPrice) : undefined,
        applyCurrentPrice: true,
        note: xfNote,
      },
      userDoc?.name || 'Admin',
    );
    const ok = await commitMutation(res);
    if (ok) {
      setXfQty('');
      setXfDiscPrice('');
      setXfNote('');
      setXfConfirmOpen(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Record Buy / Sell / Expense */}
      {isAdmin && (
        <SectionCard
          title="Record Investment Transaction"
          subtitle={`Available Pool Cash: ${fmtInr2(state.cash)} · All prices entered manually are tagged honestly as Manual`}
          action={
            <div className="inline-flex rounded-xl border border-[var(--line)] bg-[var(--soft)] p-0.5">
              {([
                { k: 'buy', l: 'BUY' },
                { k: 'sell', l: 'SELL' },
                { k: 'expense', l: 'Expense' },
              ] as const).map((m) => (
                <button
                  key={m.k}
                  type="button"
                  onClick={() => setFormMode(m.k)}
                  className={`rounded-[9px] px-3.5 py-1.5 text-[0.78rem] font-bold transition-all ${
                    formMode === m.k
                      ? m.k === 'buy'
                        ? 'bg-emerald-600 text-white'
                        : m.k === 'sell'
                          ? 'bg-sky-600 text-white'
                          : 'bg-[var(--neg)] text-white'
                      : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {m.l}
                </button>
              ))}
            </div>
          }
        >
          <form onSubmit={handleTradeSubmit} className="space-y-4">
            {formMode === 'expense' ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Expense Category">
                  <select className="tf-input" value={expCat} onChange={(e) => setExpCat(e.target.value)}>
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Amount (₹) *">
                  <input className="tf-input" type="number" min="0.01" step="any" value={expAmt} onChange={(e) => setExpAmt(e.target.value)} required />
                </Field>
                <Field label="Allocation">
                  <select className="tf-input" value={expAlloc} onChange={(e) => setExpAlloc(e.target.value)}>
                    <option value="__EQUAL__">Split Equally (Active Members)</option>
                    <option value="__POOL__">Pool Cash Reserve</option>
                    {actMems.map((m) => (
                      <option key={m.id} value={m.id}>{m.name} only</option>
                    ))}
                  </select>
                </Field>
                <Field label="Related Asset (optional)">
                  <select className="tf-input" value={expAssetId} onChange={(e) => setExpAssetId(e.target.value)}>
                    <option value="">None</option>
                    {state.assets.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Date *">
                  <input className="tf-input" type="date" max={todayStr()} value={date} onChange={(e) => setDate(e.target.value)} required />
                </Field>
                <Field label="Description" className="sm:col-span-1 lg:col-span-3">
                  <input className="tf-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="DP charge, STT, bank fee details..." />
                </Field>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="relative">
                    <Field label="Asset Name *">
                      <input
                        className="tf-input"
                        value={name}
                        onFocus={() => setShowSug(true)}
                        onBlur={() => setTimeout(() => setShowSug(false), 160)}
                        onChange={(e) => {
                          setName(e.target.value);
                          setShowSug(true);
                        }}
                        placeholder="e.g. HDFC Bank, Gold BeES"
                        required
                      />
                    </Field>
                    {showSug && formMode === 'buy' && suggestions.length > 0 && (
                      <div className="absolute left-0 right-0 top-[68px] z-20 max-h-56 overflow-y-auto rounded-xl border border-[var(--line)] bg-[var(--card)] p-1 shadow-[var(--shadow-md)]">
                        {suggestions.map((s) => (
                          <button
                            key={s.sym}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setName(s.name);
                              setSym(s.sym);
                              setCat(s.cat);
                              setSector(s.sector);
                              setShowSug(false);
                            }}
                            className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[0.8rem] hover:bg-[var(--soft)]"
                          >
                            <span className="font-semibold text-[var(--ink)]">{s.name}</span>
                            <span className="text-[0.72rem] text-[var(--muted)]">{s.sym} · {s.cat}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {showSug && formMode === 'sell' && state.assets.length > 0 && (
                      <div className="absolute left-0 right-0 top-[68px] z-20 max-h-56 overflow-y-auto rounded-xl border border-[var(--line)] bg-[var(--card)] p-1 shadow-[var(--shadow-md)]">
                        {state.assets.map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setName(a.name);
                              setSym(a.sym);
                              setCat(a.cat);
                              setSector(a.sector || 'Others');
                              setPrice(String(a.price));
                              setShowSug(false);
                            }}
                            className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[0.8rem] hover:bg-[var(--soft)]"
                          >
                            <span className="font-semibold">{a.name}</span>
                            <span className="text-[0.72rem] text-[var(--muted)]">{fmtNum(a.qty)} {unitLabel(a.cat)}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <Field label="Ticker / Symbol">
                    <input className="tf-input uppercase" value={sym} onChange={(e) => setSym(e.target.value.toUpperCase())} placeholder="e.g. HDFCBANK" />
                  </Field>
                  <Field label="Category">
                    <select className="tf-input" value={cat} onChange={(e) => setCat(e.target.value as AssetCategory)}>
                      {ASSET_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Sector">
                    <select className="tf-input" value={sector} onChange={(e) => setSector(e.target.value)}>
                      {SECTORS.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label={`Quantity (${unitLabel(cat)}) *`}>
                    <input className="tf-input" type="number" min="0.0001" step="any" value={qty} onChange={(e) => setQty(e.target.value)} required />
                  </Field>
                  <Field label={formMode === 'buy' ? 'Buy Price (₹) *' : 'Sell Price (₹) *'}>
                    <input className="tf-input" type="number" min="0.01" step="any" value={price} onChange={(e) => setPrice(e.target.value)} required />
                  </Field>
                  <Field label="Brokerage Fee (₹)">
                    <input className="tf-input" type="number" min="0" step="any" value={fee} onChange={(e) => setFee(e.target.value)} />
                  </Field>
                  <Field label="Other Charges / STT (₹)">
                    <input className="tf-input" type="number" min="0" step="any" value={charges} onChange={(e) => setCharges(e.target.value)} />
                  </Field>
                  <Field label="Transaction Date *">
                    <input className="tf-input" type="date" max={todayStr()} value={date} onChange={(e) => setDate(e.target.value)} required />
                  </Field>
                  <Field label="Broker / Seller">
                    <input className="tf-input" value={broker} onChange={(e) => setBroker(e.target.value)} placeholder="e.g. Zerodha / Groww" />
                  </Field>
                  <Field label="Notes / Description" className="sm:col-span-2">
                    <input className="tf-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional order rationale or contract note ref" />
                  </Field>
                </div>

                {/* Member Allocation / Attribution */}
                {formMode === 'buy' && actMems.length > 0 && (
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--soft)]/60 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-[0.83rem] font-bold text-[var(--ink)]">Participating Members</div>
                        <div className="text-[0.74rem] text-[var(--muted)] tabular-nums">
                          Order Value: <strong>{fmtInr2(grossOrder)}</strong> · Fees: <strong>{fmtInr2((Number(fee) || 0) + (Number(charges) || 0))}</strong>
                        </div>
                      </div>
                      <div className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--card)] p-0.5">
                        <button type="button" onClick={() => setInvMode('equal')} className={`rounded-md px-2.5 py-1 text-[0.74rem] font-semibold ${invMode === 'equal' ? 'bg-[var(--navy)] text-white' : 'text-[var(--muted)]'}`}>
                          Equal Split
                        </button>
                        <button type="button" onClick={() => setInvMode('custom')} className={`rounded-md px-2.5 py-1 text-[0.74rem] font-semibold ${invMode === 'custom' ? 'bg-[var(--navy)] text-white' : 'text-[var(--muted)]'}`}>
                          Custom Amounts
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {actMems.map((m) => {
                        const checked = effectiveSelected.includes(m.id);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => toggleMemberSelection(m.id)}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[0.78rem] font-semibold transition-all ${
                              checked
                                ? 'border-[var(--navy)] bg-[var(--navy)] text-white'
                                : 'border-[var(--line-strong)] bg-[var(--card)] text-[var(--muted)]'
                            }`}
                          >
                            {checked && <Check className="h-3 w-3" />}
                            <span>{m.name}</span>
                            <span className="opacity-75 text-[0.7rem]">({fmtInr(Math.max(0, calcMemberCashBalance(state, m.id)))})</span>
                          </button>
                        );
                      })}
                    </div>

                    {invMode === 'custom' && (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 pt-1">
                        {actMems
                          .filter((m) => effectiveSelected.includes(m.id))
                          .map((m) => (
                            <Field key={m.id} label={`${m.name} Share (₹)`}>
                              <input
                                className="tf-input"
                                type="number"
                                min="0"
                                step="any"
                                value={customAmts[m.id] || ''}
                                onChange={(e) => setCustomAmts((prev) => ({ ...prev, [m.id]: e.target.value }))}
                                placeholder="0"
                              />
                            </Field>
                          ))}
                      </div>
                    )}
                  </div>
                )}

                {formMode === 'sell' && (
                  <Field label="Attribute Sale To">
                    <select className="tf-input max-w-md" value={sellerId} onChange={(e) => setSellerId(e.target.value)}>
                      <option value="__SPLIT__">Proportional Joint Split (All Holders)</option>
                      {actMems.map((m) => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                  </Field>
                )}
              </>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex cursor-pointer items-center gap-2 text-[0.78rem] text-[var(--muted)]">
                <input type="checkbox" checked={allowDup} onChange={(e) => setAllowDup(e.target.checked)} className="h-4 w-4 accent-[var(--navy)]" />
                <span>Allow duplicate entry</span>
              </label>
              <button
                type="submit"
                className={`tf-btn ${
                  formMode === 'buy'
                    ? 'tf-btn-emerald'
                    : formMode === 'sell'
                      ? 'tf-btn-primary'
                      : 'tf-btn-danger'
                }`}
              >
                {formMode === 'buy' ? (
                  <><TrendingUp className="h-4 w-4" /> Execute BUY Order</>
                ) : formMode === 'sell' ? (
                  <><Briefcase className="h-4 w-4" /> Execute SELL Order</>
                ) : (
                  <><Receipt className="h-4 w-4" /> Record Expense</>
                )}
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      {/* Active Holdings Table */}
      <SectionCard
        title="Current Pool Holdings"
        subtitle={`${state.assets.length} active position${state.assets.length === 1 ? '' : 's'} · Prices marked Manual until connected to an equity quote API`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
              <input
                className="tf-input min-h-[34px] w-44 pl-8 text-[0.8rem]"
                placeholder="Search holdings..."
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
              />
            </div>
            <select
              className="tf-input min-h-[34px] w-auto text-[0.8rem]"
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value as 'all' | AssetCategory)}
            >
              <option value="all">All Categories</option>
              {ASSET_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        }
      >
        {filteredAssets.length ? (
          <div className="tf-table-wrap">
            <table className="tf-table">
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Category</th>
                  <th>Sector</th>
                  <th className="r">Qty</th>
                  <th className="r">Avg Cost</th>
                  <th className="r">Current Price</th>
                  <th className="r">Market Value</th>
                  <th className="r">Unrealized P&amp;L</th>
                  {isAdmin && <th className="r">Price</th>}
                </tr>
              </thead>
              <tbody>
                {filteredAssets.map((a) => {
                  const val = a.qty * a.price;
                  const avg = a.qty > 0 ? a.cost / a.qty : 0;
                  const pl = val - a.cost;
                  const plPct = a.cost > 0 ? (pl / a.cost) * 100 : 0;
                  return (
                    <tr key={a.id}>
                      <td>
                        <div className="font-bold text-[var(--ink)]">{a.name}</div>
                        <div className="flex items-center gap-1.5 text-[0.72rem] text-[var(--muted)]">
                          <span>{a.sym || '—'}</span>
                          <Badge tone={a.priceSource === 'live' ? 'pos' : 'neutral'} className="px-1.5 py-0 text-[0.65rem]">
                            {a.priceSource === 'live' ? 'Live' : 'Manual'}
                          </Badge>
                        </div>
                      </td>
                      <td>
                        <span className="inline-flex items-center gap-1.5 text-[0.8rem] font-medium">
                          <span className="h-2 w-2 rounded-full" style={{ background: CATEGORY_COLORS[a.cat] }} />
                          {a.cat}
                        </span>
                      </td>
                      <td className="text-[var(--muted)]">{a.sector || 'Others'}</td>
                      <td className="r tabular-nums">{fmtNum(a.qty)}</td>
                      <td className="r tabular-nums">{fmtInr2(avg)}</td>
                      <td className="r tabular-nums font-semibold">{fmtInr2(a.price)}</td>
                      <td className="r tabular-nums font-bold">{fmtInr(val)}</td>
                      <td className={`r tabular-nums font-bold ${pl >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>
                        {pl >= 0 ? '+' : ''}{fmtInr(pl)}
                        <div className="text-[0.7rem] font-semibold">{fmtPct(plPct, 2, true)}</div>
                      </td>
                      {isAdmin && (
                        <td className="r">
                          <button
                            type="button"
                            className="tf-btn tf-btn-ghost tf-btn-sm px-2"
                            onClick={() => {
                              setEditingPriceAsset(a);
                              setNewPrice(String(a.price));
                            }}
                            title="Update current price"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<Briefcase className="h-5 w-5" />}
            title="No holdings found"
            description="Record a BUY order above to add stocks, ETFs, Gold, Silver, or other investments."
          />
        )}
      </SectionCard>

      {/* Member-to-Member Investment Transfer */}
      {isAdmin && state.assets.length > 0 && actMems.length >= 2 && (
        <SectionCard
          title="Transfer Holdings Between Members"
          subtitle="Transfer at current market price or discounted price with pre-commit confirmation"
        >
          <form onSubmit={openTransferReview} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Asset *">
              <select className="tf-input" value={xfAsset?.id || ''} onChange={(e) => setXfAssetId(e.target.value)}>
                {state.assets.map((a) => (
                  <option key={a.id} value={a.id}>{a.name} ({fmtNum(a.qty)} total)</option>
                ))}
              </select>
            </Field>
            <Field label="From Member *">
              <select className="tf-input" value={xfFromId} onChange={(e) => setXfFrom(e.target.value)}>
                {actMems.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({xfAsset ? fmtNum(calcMemberQtyHeld(m.id, xfAsset)) : 0} held)
                  </option>
                ))}
              </select>
            </Field>
            <Field label="To Member *">
              <select className="tf-input" value={xfToId} onChange={(e) => setXfTo(e.target.value)}>
                {actMems.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </Field>
            <Field label={`Quantity * (Max ${fmtNum(xfHeld)})`}>
              <input className="tf-input" type="number" min="0.0001" step="any" value={xfQty} onChange={(e) => setXfQty(e.target.value)} required />
            </Field>
            <Field label="Transfer Pricing">
              <select className="tf-input" value={xfMode} onChange={(e) => setXfMode(e.target.value as 'current' | 'discount')}>
                <option value="current">Current Market Price ({fmtInr2(xfAsset?.price || 0)})</option>
                <option value="discount">Discounted / Custom Price</option>
              </select>
            </Field>
            {xfMode === 'discount' && (
              <Field label="Discounted Price / Unit (₹) *">
                <input className="tf-input" type="number" min="0.01" step="any" value={xfDiscPrice} onChange={(e) => setXfDiscPrice(e.target.value)} required />
              </Field>
            )}
            <Field label="Date *">
              <input className="tf-input" type="date" max={todayStr()} value={xfDate} onChange={(e) => setXfDate(e.target.value)} required />
            </Field>
            <Field label="Note">
              <input className="tf-input" value={xfNote} onChange={(e) => setXfNote(e.target.value)} placeholder="Optional note" />
            </Field>
            <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
              <button type="submit" className="tf-btn tf-btn-primary">
                <ArrowLeftRight className="h-4 w-4" /> Review &amp; Confirm Transfer
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      {/* Update Manual Price Modal */}
      <Modal
        open={!!editingPriceAsset}
        onClose={() => setEditingPriceAsset(null)}
        title={`Update Price — ${editingPriceAsset?.name || ''}`}
        subtitle="Manual price updates recalculate portfolio value, ownership, and unrealized P&L instantly"
        maxWidth="max-w-sm"
      >
        <form onSubmit={handleUpdateAssetPrice} className="space-y-4">
          <Field label="Current Manual Price (₹)">
            <input className="tf-input" type="number" min="0" step="any" value={newPrice} onChange={(e) => setNewPrice(e.target.value)} required />
          </Field>
          <div className="flex justify-end gap-2">
            <button type="button" className="tf-btn tf-btn-ghost" onClick={() => setEditingPriceAsset(null)}>Cancel</button>
            <button type="submit" className="tf-btn tf-btn-primary">Save Price</button>
          </div>
        </form>
      </Modal>

      {/* Transfer Confirmation Modal */}
      <Modal
        open={xfConfirmOpen}
        onClose={() => setXfConfirmOpen(false)}
        title="Confirm Investment Transfer"
        subtitle="Verify the market price, quantity, and value before committing"
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <Field label="Current Market Price per Unit (₹)" hint="Update this if the market price changed before confirming.">
            <input
              className="tf-input"
              type="number"
              min="0"
              step="any"
              value={xfCurPriceOverride}
              onChange={(e) => setXfCurPriceOverride(e.target.value)}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3 text-[0.83rem]">
            <div className="rounded-xl bg-[var(--soft)] p-3">
              <div className="text-[0.7rem] uppercase text-[var(--muted)]">Asset</div>
              <div className="font-bold">{xfAsset?.name}</div>
            </div>
            <div className="rounded-xl bg-[var(--soft)] p-3">
              <div className="text-[0.7rem] uppercase text-[var(--muted)]">Quantity</div>
              <div className="font-bold tabular-nums">{fmtNum(Number(xfQty) || 0)}</div>
            </div>
            <div className="rounded-xl bg-[var(--soft)] p-3">
              <div className="text-[0.7rem] uppercase text-[var(--muted)]">From → To</div>
              <div className="font-bold">
                {actMems.find((m) => m.id === xfFromId)?.name} → {actMems.find((m) => m.id === xfToId)?.name}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--soft)] p-3">
              <div className="text-[0.7rem] uppercase text-[var(--muted)]">Transfer Value</div>
              <div className="font-bold text-[var(--pos)] tabular-nums">{fmtInr2(xfVal)}</div>
            </div>
          </div>
          {xfMode === 'discount' && xfDiscAmt > 0 && (
            <div className="rounded-xl border border-amber-500/25 bg-[var(--warn-bg)] px-3.5 py-2.5 text-[0.8rem] text-[var(--warn)]">
              Discount applied: <strong>{fmtInr2(xfDiscAmt)}</strong> below current market price ({fmtInr2(xfCurPx)}/unit).
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="tf-btn tf-btn-ghost" onClick={() => setXfConfirmOpen(false)}>Cancel</button>
            <button type="button" className="tf-btn tf-btn-primary" onClick={confirmTransfer}>Execute Transfer</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
