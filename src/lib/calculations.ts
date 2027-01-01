import {
  DEFAULT_POOL_SETTINGS,
  MEMBER_PALETTE,
} from './constants';
import {
  addMoney,
  dateStr,
  fmtInr,
  fmtInr2,
  fmtNum,
  makeId,
  normEmail,
  normLoginId,
  normPhone,
  nowTimeIst,
  round2,
  round4,
  round6,
  todayStr,
} from './format';
import type {
  Asset,
  AssetCategory,
  Member,
  MemberRole,
  PaymentMethod,
  PlEntry,
  PoolState,
  Transaction,
  TxnSplit,
} from '../types';

let seqCounter = Date.now();
export const nextSeq = (): number => ++seqCounter;

export const isActiveMember = (m: Member): boolean => m.status !== 'removed';
export const activeMembers = (state: PoolState): Member[] =>
  (state.members || []).filter(isActiveMember);

export function genLoginId(name: string, existingMembers: Member[] = [], extraIds: string[] = []): string {
  const base =
    String(name || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 5) || 'TF';
  const used = new Set(
    existingMembers
      .map((m) => String(m.loginId || '').toUpperCase())
      .concat(extraIds.map((x) => x.toUpperCase())),
  );
  for (let i = 0; i < 40; i++) {
    const id = `${base}${100 + Math.floor(Math.random() * 900)}`;
    if (!used.has(id)) return id;
  }
  return `TF${Date.now().toString().slice(-5)}`;
}

/* ─── Core Pool Metrics ─── */

export function calcAssetsValue(state: PoolState): number {
  return round2(
    (state.assets || []).reduce(
      (sum, a) => sum + (Number(a.qty) || 0) * (Number(a.price) || 0),
      0,
    ),
  );
}

export function calcAssetsCost(state: PoolState): number {
  return round2((state.assets || []).reduce((sum, a) => sum + (Number(a.cost) || 0), 0));
}

export function calcPoolValue(state: PoolState): number {
  return addMoney(Number(state.cash) || 0, calcAssetsValue(state));
}

export function calcTotalUnits(state: PoolState): number {
  return round6((state.members || []).reduce((sum, m) => sum + (Number(m.units) || 0), 0));
}

export function calcNav(state: PoolState): number {
  const u = calcTotalUnits(state);
  return u > 0 ? round4(calcPoolValue(state) / u) : 100;
}

export function calcTotalContributions(state: PoolState): number {
  return round2((state.members || []).reduce((sum, m) => sum + (Number(m.contrib) || 0), 0));
}

export function calcTotalWithdrawals(state: PoolState): number {
  return round2((state.members || []).reduce((sum, m) => sum + (Number(m.wd) || 0), 0));
}

export function calcNetCapital(state: PoolState): number {
  return round2(calcTotalContributions(state) - calcTotalWithdrawals(state));
}

export function calcMemberCashBalance(state: PoolState, memberId: string): number {
  const m = (state.members || []).find((x) => x.id === memberId);
  if (!m) return 0;
  return round2((Number(m.contrib) || 0) - (Number(m.wd) || 0) - (Number(m.spent) || 0));
}

export function calcRealizedPnl(state: PoolState): number {
  return round2((state.pl || []).reduce((sum, x) => sum + (Number(x.amt) || 0), 0));
}

export function calcUnrealizedPnl(state: PoolState): number {
  return round2(calcAssetsValue(state) - calcAssetsCost(state));
}

export function calcTotalBrokerage(state: PoolState): number {
  return round2(
    (state.txns || [])
      .filter((t) => t.t === 'Buy' || t.t === 'Sell')
      .reduce((sum, t) => sum + (Number(t.fee) || 0) + (Number(t.charges) || 0), 0),
  );
}

export function calcPoolOverview(state: PoolState) {
  const assetsVal = calcAssetsValue(state);
  const assetsCost = calcAssetsCost(state);
  const cash = round2(Number(state.cash) || 0);
  const poolValue = addMoney(cash, assetsVal);
  const totalContributions = calcTotalContributions(state);
  const totalWithdrawals = calcTotalWithdrawals(state);
  const netCapital = round2(totalContributions - totalWithdrawals);
  const totalUnits = calcTotalUnits(state);
  const nav = totalUnits > 0 ? round4(poolValue / totalUnits) : 100;
  const totalPnl = round2(poolValue - netCapital);
  const returnPct = netCapital > 0 ? (totalPnl / netCapital) * 100 : 0;
  const realizedPnl = calcRealizedPnl(state);
  const unrealizedPnl = round2(assetsVal - assetsCost);
  const investedPct = poolValue > 0 ? (assetsVal / poolValue) * 100 : 0;
  const cashPct = poolValue > 0 ? (cash / poolValue) * 100 : 100;
  const activeCount = activeMembers(state).length;
  const totalBrokerage = calcTotalBrokerage(state);
  const totalExpenses = round2(
    (state.txns || [])
      .filter((t) => t.t === 'Expense')
      .reduce((s, t) => s + (Number(t.amt) || 0), 0),
  );

  return {
    assetsVal,
    assetsCost,
    cash,
    poolValue,
    totalContributions,
    totalWithdrawals,
    netCapital,
    totalUnits,
    nav,
    totalPnl,
    returnPct,
    realizedPnl,
    unrealizedPnl,
    investedPct,
    cashPct,
    activeCount,
    investmentCount: (state.assets || []).length,
    txnCount: (state.txns || []).length,
    totalBrokerage,
    totalExpenses,
  };
}

/* ─── Paise-Safe Brokerage Splitting ─── */

export function uniqMembers(arr: (Member | undefined | null)[]): Member[] {
  const seen = new Set<string>();
  const out: Member[] = [];
  for (const m of arr) {
    if (m && m.id && !seen.has(m.id)) {
      seen.add(m.id);
      out.push(m);
    }
  }
  return out;
}

export function getTradeFeePayers(
  state: PoolState,
  side: 'buy' | 'sell',
  buyMembers: Member[] = [],
  asset?: Asset,
  sellerMember?: Member | null,
): Member[] {
  const act = uniqMembers(activeMembers(state));
  if (side === 'buy') {
    const buyers = uniqMembers(buyMembers);
    if (buyers.length >= 2) return buyers;
    if (act.length === 2) return act;
    return buyers.length ? buyers : act;
  }
  const owners = asset
    ? uniqMembers(
        (asset.inv || [])
          .filter((x) => x.m && x.amt > 0.005)
          .map((x) => state.members.find((m) => m.id === x.id)),
      )
    : [];
  if (owners.length >= 2) return owners;
  if (act.length === 2) return act;
  if (sellerMember) return [sellerMember];
  if (owners.length === 1) return owners;
  return act;
}

export function splitBrokerageEqual(
  fee: number,
  payers: Member[],
): { id: string; n: string; fee: number }[] {
  const f = Math.max(0, Number(fee) || 0);
  const list = uniqMembers(payers);
  if (!list.length) return [];
  if (f === 0) return list.map((m) => ({ id: m.id, n: m.name, fee: 0 }));
  const totalP = Math.round(f * 100);
  const n = list.length;
  const base = Math.floor(totalP / n);
  const rem = totalP % n;
  return list.map((m, i) => ({
    id: m.id,
    n: m.name,
    fee: (base + (i < rem ? 1 : 0)) / 100,
  }));
}

/* ─── Largest-Remainder Rounding to Exactly 100.00% ─── */

export function normalizePercentagesTo100(values: number[]): number[] {
  const total = values.reduce((s, v) => s + Math.max(0, v), 0);
  if (total <= 0 || !values.length) return values.map(() => 0);
  const scaled = values.map((v) => (Math.max(0, v) / total) * 10000);
  const floors = scaled.map((v) => Math.floor(v + 1e-9));
  let rem = 10000 - floors.reduce((s, v) => s + v, 0);
  const order = scaled
    .map((v, i) => ({ i, frac: v - floors[i] }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < order.length && rem > 0; k++, rem--) {
    floors[order[k].i]++;
  }
  return floors.map((v) => Number((v / 100).toFixed(2)));
}

/* ─── Member Holdings & Ownership Summaries ─── */

export interface MemberHoldingItem {
  asset: Asset;
  qty: number;
  invested: number;
  value: number;
  pl: number;
  plPct: number;
  shareRatio: number;
}

export function calcMemberHoldingsSummary(state: PoolState, memberId: string) {
  let invested = 0;
  let value = 0;
  const items: MemberHoldingItem[] = [];

  for (const a of state.assets || []) {
    if (!(a.cost > 0)) continue;
    let memAmt = 0;
    for (const p of a.inv || []) {
      if (p.m && p.id === memberId && p.amt > 0.005) memAmt += p.amt;
    }
    if (!(memAmt > 0.005)) continue;
    const shareRatio = memAmt / a.cost;
    const v = a.qty * a.price * shareRatio;
    const q = a.qty * shareRatio;
    invested += memAmt;
    value += v;
    items.push({
      asset: a,
      qty: round6(q),
      invested: round2(memAmt),
      value: round2(v),
      pl: round2(v - memAmt),
      plPct: memAmt > 0 ? ((v - memAmt) / memAmt) * 100 : 0,
      shareRatio,
    });
  }

  const ret = round2(value - invested);
  const pct = invested > 0 ? (ret / invested) * 100 : null;
  items.sort((a, b) => b.value - a.value);
  return { items, invested: round2(invested), value: round2(value), ret, pct };
}

export function calcMemberQtyHeld(memberId: string, asset: Asset): number {
  const p = (asset.inv || []).find((x) => x.m && x.id === memberId);
  return p && asset.cost > 0 ? round6((asset.qty * p.amt) / asset.cost) : 0;
}

export interface OwnershipRow {
  id: string;
  name: string;
  role: MemberRole;
  eligibleContrib: number;
  contribOwnershipPct: number;
  holdingsValue: number;
  holdingsInvested: number;
  holdingsOwnershipPct: number;
  unitOwnershipPct: number;
  cashBalance: number;
  portfolioValue: number;
  profitLoss: number;
  returnPct: number | null;
  color: string;
}

/** Dual-perspective ownership breakdown: Contribution-based & Live Holdings-based */
export function calcOwnershipBreakdown(state: PoolState): {
  rows: OwnershipRow[];
  totalEligibleContrib: number;
  totalHoldingsValue: number;
  totalUnits: number;
} {
  const ms = activeMembers(state);
  const nav = calcNav(state);
  const totalUnits = calcTotalUnits(state);

  const raw = ms.map((m, idx) => {
    const eligibleContrib = Math.max(0, round2((m.contrib || 0) - (m.wd || 0)));
    const h = calcMemberHoldingsSummary(state, m.id);
    const cashBalance = calcMemberCashBalance(state, m.id);
    const portfolioValue = round2(h.value + Math.max(0, cashBalance));
    const unitPoolVal = round2((m.units || 0) * nav);
    const profitLoss = h.invested > 0 ? h.ret : round2(unitPoolVal - eligibleContrib);
    const returnPct =
      h.invested > 0
        ? h.pct
        : eligibleContrib > 0
          ? ((unitPoolVal - eligibleContrib) / eligibleContrib) * 100
          : null;
    return {
      m,
      eligibleContrib,
      h,
      cashBalance,
      portfolioValue,
      profitLoss,
      returnPct,
      color: MEMBER_PALETTE[idx % MEMBER_PALETTE.length],
    };
  });

  const contribPcts = normalizePercentagesTo100(raw.map((r) => r.eligibleContrib));
  const useVal = raw.reduce((s, r) => s + r.h.value, 0) > 0;
  const holdingsPcts = normalizePercentagesTo100(
    raw.map((r) => (useVal ? r.h.value : r.h.invested)),
  );
  const unitPcts = normalizePercentagesTo100(raw.map((r) => r.m.units || 0));

  const rows: OwnershipRow[] = raw
    .map((r, i) => ({
      id: r.m.id,
      name: r.m.name,
      role: r.m.role,
      eligibleContrib: r.eligibleContrib,
      contribOwnershipPct: contribPcts[i],
      holdingsValue: r.h.value,
      holdingsInvested: r.h.invested,
      holdingsOwnershipPct: holdingsPcts[i],
      unitOwnershipPct: unitPcts[i],
      cashBalance: r.cashBalance,
      portfolioValue: r.portfolioValue,
      profitLoss: r.profitLoss,
      returnPct: r.returnPct,
      color: r.color,
    }))
    .sort((a, b) => b.portfolioValue - a.portfolioValue || b.eligibleContrib - a.eligibleContrib);

  return {
    rows,
    totalEligibleContrib: round2(raw.reduce((s, r) => s + r.eligibleContrib, 0)),
    totalHoldingsValue: round2(raw.reduce((s, r) => s + r.h.value, 0)),
    totalUnits,
  };
}

/* ─── Individual Brokerage Summary ─── */

export function txnFeeMap(state: PoolState, t: Transaction): Record<string, number> {
  const out: Record<string, number> = {};
  const fee = round2(Number(t.fee) || 0);
  if (fee <= 0) return out;
  const withFees = (t.invs || []).filter((x) => (Number(x.fee) || 0) > 0);
  if (withFees.length) {
    for (const x of withFees) {
      const k = x.id || x.n;
      out[k] = round2((out[k] || 0) + (Number(x.fee) || 0));
    }
    return out;
  }
  const act = activeMembers(state);
  if (act.length) {
    const splits = splitBrokerageEqual(fee, act);
    for (const s of splits) out[s.id] = s.fee;
  }
  return out;
}

export function calcIndividualBrokerage(state: PoolState, from?: string, to?: string) {
  const trades = (state.txns || []).filter((t) => {
    if (t.t !== 'Buy' && t.t !== 'Sell') return false;
    if (!((Number(t.fee) || 0) > 0)) return false;
    if (from && t.d < from) return false;
    if (to && t.d > to) return false;
    return true;
  });

  const byId: Record<string, { id: string; name: string; buy: number; sell: number; total: number }> = {};
  for (const m of activeMembers(state)) {
    byId[m.id] = { id: m.id, name: m.name, buy: 0, sell: 0, total: 0 };
  }

  let combined = 0;
  for (const t of trades) {
    const f = round2(Number(t.fee) || 0);
    combined = round2(combined + f);
    const fm = txnFeeMap(state, t);
    for (const [k, v] of Object.entries(fm)) {
      if (!byId[k]) {
        const mem = state.members.find((x) => x.id === k || x.name === k);
        byId[k] = { id: k, name: mem ? mem.name : k, buy: 0, sell: 0, total: 0 };
      }
      if (t.t === 'Buy') byId[k].buy = round2(byId[k].buy + v);
      else byId[k].sell = round2(byId[k].sell + v);
      byId[k].total = round2(byId[k].total + v);
    }
  }
  return {
    list: Object.values(byId).sort((a, b) => b.total - a.total),
    combined,
    tradeCount: trades.length,
  };
}

/* ─── Allocation & Distribution ─── */

export function calcAllocation(state: PoolState, mode: 'category' | 'sector' | 'asset' | 'all') {
  const map: Record<string, { name: string; value: number; cost: number; count: number; color?: string }> = {};

  if (mode === 'category' || mode === 'all') {
    if (state.cash > 0.01 && mode === 'category') {
      map.Cash = { name: 'Cash', value: round2(state.cash), cost: round2(state.cash), count: 1 };
    }
    for (const a of state.assets || []) {
      const k = mode === 'category' ? a.cat : a.cat;
      const entry = map[k] || { name: k, value: 0, cost: 0, count: 0 };
      entry.value = round2(entry.value + a.qty * a.price);
      entry.cost = round2(entry.cost + a.cost);
      entry.count += 1;
      map[k] = entry;
    }
  } else if (mode === 'sector') {
    for (const a of state.assets || []) {
      const k = a.sector || 'Others';
      const entry = map[k] || { name: k, value: 0, cost: 0, count: 0 };
      entry.value = round2(entry.value + a.qty * a.price);
      entry.cost = round2(entry.cost + a.cost);
      entry.count += 1;
      map[k] = entry;
    }
  } else {
    for (const a of state.assets || []) {
      const k = a.name;
      const entry = map[k] || { name: k, value: 0, cost: 0, count: 0 };
      entry.value = round2(entry.value + a.qty * a.price);
      entry.cost = round2(entry.cost + a.cost);
      entry.count += 1;
      map[k] = entry;
    }
  }

  const list = Object.values(map)
    .filter((x) => x.value > 0)
    .sort((a, b) => b.value - a.value);
  const pcts = normalizePercentagesTo100(list.map((x) => x.value));
  const totalValue = round2(list.reduce((s, x) => s + x.value, 0));

  return {
    totalValue,
    items: list.map((x, i) => ({
      ...x,
      pct: pcts[i],
      pl: round2(x.value - x.cost),
      plPct: x.cost > 0 ? ((x.value - x.cost) / x.cost) * 100 : 0,
    })),
  };
}

export function calcPercentageDistribution(state: PoolState) {
  const byDay: Record<string, Record<string, number>> = {};
  const totals: Record<string, number> = {};
  let grandTotal = 0;

  for (const t of state.txns || []) {
    if (t.t !== 'Buy') continue;
    const invs = t.invs || [];
    if (!invs.length) continue;
    const dayMap = byDay[t.d] || (byDay[t.d] = {});
    for (const x of invs) {
      if (!(x.amt > 0)) continue;
      dayMap[x.n] = round2((dayMap[x.n] || 0) + x.amt);
      totals[x.n] = round2((totals[x.n] || 0) + x.amt);
      grandTotal = round2(grandTotal + x.amt);
    }
  }

  const days = Object.keys(byDay).sort((a, b) => (a < b ? 1 : -1));
  const names = Object.keys(totals).sort((a, b) => totals[b] - totals[a]);
  return { days, names, byDay, totals, grandTotal };
}

/* ─── Monthly Investment Series ─── */

export function calcMonthlyInvestments(
  state: PoolState,
  opts: { year?: number | 'ALL'; source?: 'buy' | 'contrib' } = {},
) {
  const src = opts.source || 'buy';
  const txns = (state.txns || []).filter((t) =>
    src === 'contrib' ? t.t === 'Contribution' : t.t === 'Buy',
  );
  const yearsSet = new Set<number>();
  for (const t of txns) {
    const y = Number(String(t.d || '').slice(0, 4));
    if (y >= 2000 && y <= 2100) yearsSet.add(y);
  }
  const years = Array.from(yearsSet).sort((a, b) => b - a);
  const curYear = new Date().getFullYear();
  if (!years.includes(curYear)) years.unshift(curYear);

  const selectedYear = opts.year ?? curYear;
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const buckets = monthNames.map((label, idx) => ({
    month: idx + 1,
    label,
    amount: 0,
    count: 0,
    fees: 0,
  }));

  for (const t of txns) {
    const y = Number(String(t.d || '').slice(0, 4));
    const m = Number(String(t.d || '').slice(5, 7));
    if (selectedYear !== 'ALL' && y !== selectedYear) continue;
    if (m >= 1 && m <= 12) {
      buckets[m - 1].amount = round2(buckets[m - 1].amount + (Number(t.amt) || 0));
      buckets[m - 1].count += 1;
      buckets[m - 1].fees = round2(buckets[m - 1].fees + (Number(t.fee) || 0));
    }
  }

  return {
    years,
    selectedYear,
    buckets,
    totalAmount: round2(buckets.reduce((s, b) => s + b.amount, 0)),
    totalCount: buckets.reduce((s, b) => s + b.count, 0),
  };
}

/* ─── Portfolio Historical Value Series ─── */

export function buildPortfolioHistorySeries(
  state: PoolState,
  range: '1D' | '1W' | '1M' | '1Y' | 'ALL',
) {
  const sorted = [...(state.txns || [])].sort((a, b) =>
    a.d < b.d ? -1 : a.d > b.d ? 1 : (a.seq || 0) - (b.seq || 0),
  );
  const curPool = calcPoolValue(state);
  const curNet = calcNetCapital(state);

  if (!sorted.length) {
    return [{ ts: Date.now(), label: 'Today', value: curPool, invested: curNet }];
  }

  const now = new Date();
  let cutoff = '';
  if (range === '1D') cutoff = dateStr(new Date(now.getTime() - 1 * 86400000));
  else if (range === '1W') cutoff = dateStr(new Date(now.getTime() - 7 * 86400000));
  else if (range === '1M') cutoff = dateStr(new Date(now.getTime() - 30 * 86400000));
  else if (range === '1Y') cutoff = dateStr(new Date(now.getTime() - 365 * 86400000));

  let runningInvested = 0;
  let runningCash = 0;
  let runningCost = 0;
  const dailyMap = new Map<string, { invested: number; bookValue: number }>();

  for (const t of sorted) {
    if (t.t === 'Contribution') {
      runningInvested += t.amt;
      runningCash += t.amt;
    } else if (t.t === 'Withdrawal') {
      runningInvested = Math.max(0, runningInvested - t.amt);
      runningCash = Math.max(0, runningCash - t.amt);
    } else if (t.t === 'Buy') {
      runningCash -= t.amt + (t.fee || 0);
      runningCost += t.amt;
    } else if (t.t === 'Sell') {
      runningCash += t.amt - (t.fee || 0);
      const estCostOut = t.amt - (t.pnl || 0) - (t.fee || 0);
      runningCost = Math.max(0, runningCost - Math.max(0, estCostOut));
    } else if (t.t === 'Expense') {
      runningCash = Math.max(0, runningCash - t.amt);
    }
    dailyMap.set(t.d, {
      invested: round2(runningInvested),
      bookValue: round2(Math.max(0, runningCash + runningCost)),
    });
  }

  const pts = Array.from(dailyMap.entries())
    .filter(([d]) => !cutoff || d >= cutoff)
    .map(([d, v]) => ({
      ts: Date.parse(`${d}T15:30:00+05:30`) || Date.now(),
      label: d.slice(5),
      value: v.bookValue,
      invested: v.invested,
    }));

  // Anchor latest point to live current pool value & net invested
  const today = todayStr();
  pts.push({
    ts: Date.now(),
    label: today === sorted[sorted.length - 1]?.d ? 'Now' : 'Today',
    value: curPool,
    invested: curNet,
  });

  if (pts.length === 1) {
    pts.unshift({
      ts: pts[0].ts - 86400000,
      label: 'Start',
      value: curNet,
      invested: curNet,
    });
  }
  return pts;
}

/* ─── Duplicate Transaction Detection ─── */

export function dupSignature(cand: {
  t: string;
  d: string;
  label: string;
  amt: number;
  q?: number;
}): string {
  return [
    cand.t || '',
    cand.d || '',
    String(cand.label || '').trim().toLowerCase(),
    round2(Number(cand.amt) || 0).toFixed(2),
    round4(Number(cand.q) || 0).toFixed(4),
  ].join('|');
}

export function findDuplicateTxn(
  state: PoolState,
  cand: { t: string; d: string; label: string; amt: number; q?: number },
): { sig: string; hit: Transaction | null } {
  const sig = dupSignature(cand);
  const hit =
    (state.txns || []).find(
      (x) =>
        dupSignature({
          t: x.t,
          d: x.d,
          label: x.assetName || x.who,
          amt: x.amt,
          q: x.qty ?? x.q ?? 0,
        }) === sig,
    ) || null;
  return { sig, hit };
}

/* ─── Calculators (SIP, Step-Up SIP, Lumpsum, Compound Interest) ─── */

export function calcSipProjection(params: {
  mode: 'sip' | 'stepup' | 'lumpsum' | 'compound';
  monthlyAmount: number;
  lumpsumAmount: number;
  annualRate: number;
  years: number;
  stepUpPct?: number;
  compoundingPerYear?: number;
}) {
  const r = Math.min(100, Math.max(0, Number(params.annualRate) || 0));
  const yrs = Math.min(50, Math.max(1, Math.round(Number(params.years) || 1)));
  const n = yrs * 12;
  const i = r / 1200;
  const series: { year: number; label: string; invested: number; returns: number; total: number }[] = [];

  if (params.mode === 'lumpsum') {
    const L = Math.max(0, Number(params.lumpsumAmount) || 0);
    for (let y = 1; y <= yrs; y++) {
      const fv = L * Math.pow(1 + r / 100, y);
      series.push({
        year: y,
        label: `Yr ${y}`,
        invested: Math.round(L),
        returns: Math.round(fv - L),
        total: Math.round(fv),
      });
    }
    const last = series[series.length - 1] || { invested: L, returns: 0, total: L };
    return { invested: last.invested, gain: last.returns, total: last.total, lastMonthly: 0, series };
  }

  if (params.mode === 'compound') {
    const L = Math.max(0, Number(params.lumpsumAmount) || 0);
    const freq = Math.max(1, Number(params.compoundingPerYear) || 4);
    for (let y = 1; y <= yrs; y++) {
      const fv = L * Math.pow(1 + r / (100 * freq), freq * y);
      series.push({
        year: y,
        label: `Yr ${y}`,
        invested: Math.round(L),
        returns: Math.round(fv - L),
        total: Math.round(fv),
      });
    }
    const last = series[series.length - 1] || { invested: L, returns: 0, total: L };
    return { invested: last.invested, gain: last.returns, total: last.total, lastMonthly: 0, series };
  }

  const P = Math.max(0, Number(params.monthlyAmount) || 0);
  const st = params.mode === 'stepup' ? Math.min(100, Math.max(0, Number(params.stepUpPct) || 0)) / 100 : 0;
  let inv = 0;
  let fv = 0;
  let curP = P;
  for (let m = 1; m <= n; m++) {
    curP = P * Math.pow(1 + st, Math.floor((m - 1) / 12));
    inv += curP;
    fv = (fv + curP) * (1 + i);
    if (m % 12 === 0) {
      const y = m / 12;
      series.push({
        year: y,
        label: `Yr ${y}`,
        invested: Math.round(inv),
        returns: Math.round(fv - inv),
        total: Math.round(fv),
      });
    }
  }
  return {
    invested: Math.round(inv),
    gain: Math.round(fv - inv),
    total: Math.round(fv),
    lastMonthly: Math.round(curP),
    series,
  };
}

export function calcLtcgSummary(state: PoolState) {
  const limit = Number(state.settings?.ltcgExemptionLimit) || 125000;
  const bookedProfit = round2(
    (state.pl || []).reduce((sum, x) => sum + (x.amt > 0 ? Number(x.amt) : 0), 0),
  );
  const bookedLoss = round2(
    (state.pl || []).reduce((sum, x) => sum + (x.amt < 0 ? Number(x.amt) : 0), 0),
  );
  const netRealized = round2(bookedProfit + bookedLoss);
  const remaining = Math.max(0, round2(limit - bookedProfit));
  const usedPct = limit > 0 ? Math.min(100, (bookedProfit / limit) * 100) : 0;
  return { limit, bookedProfit, bookedLoss, netRealized, remaining, usedPct };
}

/* ─── Pure State Mutation Helpers (Atomic, Cloned) ─── */

function cloneState(state: PoolState): PoolState {
  return JSON.parse(JSON.stringify(state)) as PoolState;
}

function sortTxns(txns: Transaction[]): void {
  txns.sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : (b.seq || 0) - (a.seq || 0)));
}

export interface MutationResult {
  error?: string;
  duplicate?: boolean;
  nextState?: PoolState;
  createdId?: string;
  summary?: string;
  action?: string;
  notif?: {
    title: string;
    message: string;
    category: 'trades' | 'contributions' | 'withdrawals' | 'transfers' | 'announcements' | 'account';
    targetTab: 'dash' | 'mem' | 'ast' | 'mh' | 'txn' | 'pl';
    amount?: number;
    assetSym?: string;
  };
  newMember?: Member;
}

export function mutateAddMember(
  state: PoolState,
  input: {
    name: string;
    role: MemberRole;
    joined: string;
    phone?: string;
    email?: string;
    loginId?: string;
    openingContribution?: number;
    paymentMethod?: PaymentMethod;
  },
  actorName: string,
): MutationResult {
  const name = input.name.trim();
  if (!name) return { error: 'Enter a member name.' };
  if (state.members.some((m) => m.name.toLowerCase() === name.toLowerCase())) {
    return { error: `${name} already exists in this pool (check the Past filter).` };
  }
  const joined = input.joined || todayStr();
  if (joined > todayStr()) return { error: 'Joining date cannot be in the future.' };
  const initAmt = Number(input.openingContribution) || 0;
  if (!Number.isFinite(initAmt) || initAmt < 0) {
    return { error: 'Opening contribution must be 0 or greater.' };
  }
  const email = input.email ? normEmail(input.email) : '';
  if (email && !email.includes('@')) return { error: 'Enter a valid email address.' };

  const next = cloneState(state);
  const navBefore = calcNav(next);
  const id = makeId('m');
  const phone = normPhone(input.phone) || String(input.phone || '').trim();
  const loginId = input.loginId ? normLoginId(input.loginId) : genLoginId(name, next.members);

  const member: Member = {
    id,
    name,
    role: input.role || 'Member',
    units: 0,
    contrib: 0,
    wd: 0,
    spent: 0,
    joined,
    phone,
    email,
    contact: phone || email || '',
    loginId,
    status: 'active',
  };
  next.members.push(member);

  if (initAmt > 0) {
    const u = round6(initAmt / navBefore);
    member.units = round6(member.units + u);
    member.contrib = round2(member.contrib + initAmt);
    next.cash = round2(next.cash + initAmt);
    next.txns.unshift({
      id: makeId('t'),
      seq: nextSeq(),
      d: joined,
      t: 'Contribution',
      type: 'contrib',
      who: name,
      amt: round2(initAmt),
      u,
      nav: navBefore,
      mid: id,
      assetCat: 'Cash',
      paymentMethod: input.paymentMethod || 'Bank Transfer',
      note: 'Opening contribution',
      entryMode: 'manual',
      recordedBy: actorName,
      tradeTime: nowTimeIst(),
    });
    sortTxns(next.txns);
  }

  return {
    nextState: next,
    createdId: id,
    newMember: member,
    action: 'ADD_MEMBER',
    summary: `Added member ${name} (${member.role}${initAmt > 0 ? `, opening ${fmtInr2(initAmt)}` : ''})`,
    notif: {
      title: `New Member Joined: ${name}`,
      message: `${name} was added as ${member.role}${initAmt > 0 ? ` with ${fmtInr2(initAmt)} opening contribution` : ''}.`,
      category: 'account',
      targetTab: 'mem',
      amount: initAmt || undefined,
    },
  };
}

export function mutateContribution(
  state: PoolState,
  input: {
    memberId: string;
    amount: number;
    date: string;
    paymentMethod?: PaymentMethod;
    reference?: string;
    note?: string;
    allowDup?: boolean;
  },
  actorName: string,
): MutationResult {
  const next = cloneState(state);
  const m = next.members.find((x) => x.id === input.memberId);
  const amt = round2(Number(input.amount));
  const dt = input.date || todayStr();
  if (!m) return { error: 'Select a valid member.' };
  if (!Number.isFinite(amt) || !(amt > 0)) return { error: 'Contribution amount must be greater than ₹0.' };
  if (dt > todayStr()) return { error: 'Contribution date cannot be in the future.' };

  const dup = findDuplicateTxn(next, { t: 'Contribution', d: dt, label: m.name, amt, q: 0 });
  if (dup.hit && !input.allowDup) {
    return {
      duplicate: true,
      error: `Duplicate detected: ${m.name} already has a ${fmtInr2(amt)} contribution on ${dt}. Tick "Allow duplicate" to record anyway.`,
    };
  }

  const navBefore = calcNav(next);
  const u = round6(amt / navBefore);
  m.units = round6(m.units + u);
  m.contrib = round2(m.contrib + amt);
  next.cash = round2(next.cash + amt);

  const txId = makeId('t');
  next.txns.unshift({
    id: txId,
    seq: nextSeq(),
    d: dt,
    t: 'Contribution',
    type: 'contrib',
    who: m.name,
    amt,
    u,
    nav: navBefore,
    mid: m.id,
    assetCat: 'Cash',
    paymentMethod: input.paymentMethod || 'UPI',
    reference: String(input.reference || '').trim().slice(0, 80),
    note: String(input.note || '').trim().slice(0, 240),
    entryMode: 'manual',
    recordedBy: actorName,
    tradeTime: nowTimeIst(),
  });
  sortTxns(next.txns);

  return {
    nextState: next,
    createdId: txId,
    action: 'CONTRIBUTION',
    summary: `Contribution ${fmtInr2(amt)} by ${m.name} (${dt})`,
    notif: {
      title: `Contribution Recorded: ${m.name}`,
      message: `${m.name} contributed ${fmtInr2(amt)} via ${input.paymentMethod || 'UPI'} on ${dt}.`,
      category: 'contributions',
      targetTab: 'mem',
      amount: amt,
    },
  };
}

export function mutateWithdrawal(
  state: PoolState,
  input: {
    memberId: string;
    amount: number;
    date: string;
    note?: string;
    allowDup?: boolean;
  },
  actorName: string,
): MutationResult {
  const next = cloneState(state);
  const m = next.members.find((x) => x.id === input.memberId);
  const amt = round2(Number(input.amount));
  const dt = input.date || todayStr();
  if (!m) return { error: 'Select a valid member.' };
  if (!Number.isFinite(amt) || !(amt > 0)) return { error: 'Withdrawal amount must be greater than ₹0.' };
  if (dt > todayStr()) return { error: 'Withdrawal date cannot be in the future.' };

  const avail = calcMemberCashBalance(next, m.id);
  if (amt > avail + 0.005) {
    return {
      error: `${m.name} has ${fmtInr2(Math.max(0, avail))} available cash balance. Withdrawal cannot exceed available balance.`,
    };
  }
  const navBefore = calcNav(next);
  const u = round6(amt / navBefore);
  if (u > m.units + 1e-6) {
    return {
      error: `${m.name}'s pool unit value is ${fmtInr(m.units * navBefore)}, which is below ${fmtInr2(amt)}.`,
    };
  }
  if (amt > next.cash + 0.005) {
    return { error: `Pool cash balance is ${fmtInr2(next.cash)}. Sell an asset before withdrawing.` };
  }

  const dup = findDuplicateTxn(next, { t: 'Withdrawal', d: dt, label: m.name, amt, q: 0 });
  if (dup.hit && !input.allowDup) {
    return {
      duplicate: true,
      error: `Duplicate detected: ${m.name} already withdrew ${fmtInr2(amt)} on ${dt}.`,
    };
  }

  const wdTime = nowTimeIst();
  m.units = Math.max(0, round6(m.units - u));
  m.wd = round2(m.wd + amt);
  next.cash = Math.max(0, round2(next.cash - amt));
  const remBal = Math.max(0, calcMemberCashBalance(next, m.id));

  const txId = makeId('t');
  next.txns.unshift({
    id: txId,
    seq: nextSeq(),
    d: dt,
    t: 'Withdrawal',
    type: 'wd',
    who: m.name,
    amt,
    u: -u,
    nav: navBefore,
    mid: m.id,
    assetCat: 'Cash',
    tradeTime: wdTime,
    by: `Time: ${wdTime}`,
    invs: [{ id: m.id, n: m.name, amt: -amt, balAfter: remBal }],
    note: String(input.note || '').trim().slice(0, 240),
    entryMode: 'manual',
    recordedBy: actorName,
  });
  sortTxns(next.txns);

  return {
    nextState: next,
    createdId: txId,
    action: 'WITHDRAWAL',
    summary: `Withdrawal ${fmtInr2(amt)} by ${m.name} (${dt}) · Rem. balance ${fmtInr2(remBal)}`,
    notif: {
      title: `Cash Withdrawal: ${m.name}`,
      message: `${m.name} withdrew ${fmtInr2(amt)} on ${dt}. Remaining balance: ${fmtInr2(remBal)}.`,
      category: 'withdrawals',
      targetTab: 'mem',
      amount: amt,
    },
  };
}

export function mutateExpense(
  state: PoolState,
  input: {
    expCat: string;
    amount: number;
    date: string;
    alloc: string; // '__EQUAL__' | '__POOL__' | memberId
    assetId?: string;
    note?: string;
    allowDup?: boolean;
  },
  actorName: string,
): MutationResult {
  const next = cloneState(state);
  const amt = round2(Number(input.amount));
  const dt = input.date || todayStr();
  if (!Number.isFinite(amt) || !(amt > 0)) return { error: 'Expense amount must be greater than ₹0.' };
  if (dt > todayStr()) return { error: 'Expense date cannot be in the future.' };
  if (amt > next.cash + 0.005) {
    return { error: `Pool cash (${fmtInr2(next.cash)}) is below expense ${fmtInr2(amt)}.` };
  }

  const ast = input.assetId ? next.assets.find((a) => a.id === input.assetId) : undefined;
  const label = `${input.expCat || 'Other Expense'}${ast ? ` · ${ast.name}` : ''}`.slice(0, 120);
  const dup = findDuplicateTxn(next, { t: 'Expense', d: dt, label, amt, q: 0 });
  if (dup.hit && !input.allowDup) {
    return {
      duplicate: true,
      error: `Duplicate expense "${label}" (${fmtInr2(amt)}) on ${dt} already exists.`,
    };
  }

  let payers: Member[] = [];
  if (input.alloc === '__EQUAL__') payers = activeMembers(next);
  else if (input.alloc !== '__POOL__') {
    const pm = next.members.find((m) => m.id === input.alloc);
    if (!pm) return { error: 'Select a valid member for expense allocation.' };
    payers = [pm];
  }

  const splits = payers.length ? splitBrokerageEqual(amt, payers) : [];
  for (const s of splits) {
    const avail = calcMemberCashBalance(next, s.id);
    if (s.fee > avail + 0.005) {
      return {
        error: `${s.n} has ${fmtInr2(Math.max(0, avail))} available, below expense share ${fmtInr2(s.fee)}.`,
      };
    }
  }

  next.cash = Math.max(0, round2(next.cash - amt));
  for (const s of splits) {
    const mm = next.members.find((m) => m.id === s.id);
    if (mm) mm.spent = round4((mm.spent || 0) + s.fee);
  }

  const txId = makeId('t');
  next.txns.unshift({
    id: txId,
    seq: nextSeq(),
    d: dt,
    t: 'Expense',
    type: 'expense',
    who: label,
    amt,
    u: 0,
    nav: calcNav(next),
    expCat: input.expCat,
    aid: ast?.id,
    assetName: ast?.name,
    assetSym: ast?.sym,
    assetCat: ast?.cat || 'Cash',
    by:
      input.alloc === '__POOL__'
        ? 'Pool Cash Reserve'
        : `${payers.length === 2 ? '50:50 Split' : 'Equal Split'}: ${splits.map((s) => `${s.n} -${fmtInr2(s.fee)}`).join(', ')}`,
    invs: splits.map((s) => ({
      id: s.id,
      n: s.n,
      amt: 0,
      fee: s.fee,
      balAfter: calcMemberCashBalance(next, s.id),
    })),
    note: String(input.note || '').trim().slice(0, 240),
    entryMode: 'manual',
    recordedBy: actorName,
    tradeTime: nowTimeIst(),
  });
  sortTxns(next.txns);

  return {
    nextState: next,
    createdId: txId,
    action: 'ADD_EXPENSE',
    summary: `Expense ${label} ${fmtInr2(amt)} (${dt})`,
    notif: {
      title: `Expense Recorded: ${input.expCat}`,
      message: `${label} of ${fmtInr2(amt)} recorded on ${dt}.`,
      category: 'trades',
      targetTab: 'txn',
      amount: amt,
    },
  };
}

export function mutateTrade(
  state: PoolState,
  input: {
    side: 'buy' | 'sell';
    name: string;
    sym?: string;
    cat: AssetCategory;
    sector?: string;
    qty: number;
    price: number;
    fee: number;
    charges?: number;
    broker?: string;
    date: string;
    dateTo?: string;
    note?: string;
    // Buy allocation
    investorMode?: 'equal' | 'custom';
    selectedMemberIds?: string[];
    customAmounts?: Record<string, number>;
    // Sell attribution
    sellerId?: string; // '__SPLIT__' or memberId or ''
    allowDup?: boolean;
  },
  actorName: string,
): MutationResult {
  const name = input.name.trim();
  const sym = (input.sym || '').trim().toUpperCase();
  const q = round6(Number(input.qty));
  const p = round4(Number(input.price));
  const fee = round2(Math.max(0, Number(input.fee) || 0));
  const charges = round2(Math.max(0, Number(input.charges) || 0));
  const totalFee = round2(fee + charges);
  const dt = input.date || todayStr();
  const d2 = input.dateTo && input.dateTo !== dt ? input.dateTo : '';

  if (!name || !Number.isFinite(q) || !(q > 0) || !Number.isFinite(p) || !(p > 0)) {
    return { error: 'Enter a valid asset name, quantity, and price above 0.' };
  }
  if (dt > todayStr() || (d2 && d2 > todayStr())) {
    return { error: 'Transaction dates cannot be in the future.' };
  }
  if (d2 && d2 < dt) return { error: 'End date must be on or after the start date.' };

  const next = cloneState(state);
  const gross = round2(q * p);
  const dup = findDuplicateTxn(next, {
    t: input.side === 'buy' ? 'Buy' : 'Sell',
    d: dt,
    label: name,
    amt: gross,
    q,
  });
  if (dup.hit && !input.allowDup) {
    return {
      duplicate: true,
      error: `Duplicate warning: ${input.side.toUpperCase()} for "${name}" (${fmtNum(q)} @ ${fmtInr2(p)}) on ${dt} already exists.`,
    };
  }

  let asset = next.assets.find(
    (x) => x.name.toLowerCase() === name.toLowerCase() && x.cat === input.cat,
  );

  if (input.side === 'buy') {
    const ids = input.selectedMemberIds?.length
      ? input.selectedMemberIds
      : activeMembers(next).map((m) => m.id);
    if (!ids.length) return { error: 'Add and select at least one member for this purchase.' };

    const buyMembers = ids
      .map((id) => next.members.find((m) => m.id === id))
      .filter((m): m is Member => !!m);
    if (!buyMembers.length) return { error: 'Selected members were not found.' };

    let parts: { id: string; amt: number }[];
    if (input.investorMode === 'custom' && input.customAmounts) {
      parts = buyMembers.map((m) => ({
        id: m.id,
        amt: round2(Number(input.customAmounts?.[m.id]) || 0),
      }));
      const sumParts = round2(parts.reduce((s, x) => s + x.amt, 0));
      if (Math.abs(sumParts - gross) > 0.01) {
        return {
          error: `Custom member splits total ${fmtInr2(sumParts)}, but order value is ${fmtInr2(gross)}. Adjust amounts to match.`,
        };
      }
    } else {
      const totalP = Math.round(gross * 100);
      const base = Math.floor(totalP / buyMembers.length);
      const rem = totalP % buyMembers.length;
      parts = buyMembers.map((m, i) => ({
        id: m.id,
        amt: (base + (i < rem ? 1 : 0)) / 100,
      }));
    }

    const feePayers = getTradeFeePayers(next, 'buy', buyMembers);
    const feeSplits = splitBrokerageEqual(totalFee, feePayers);
    const buyById: Record<string, number> = {};
    const feeById: Record<string, number> = {};
    parts.forEach((x) => {
      buyById[x.id] = round2((buyById[x.id] || 0) + x.amt);
    });
    feeSplits.forEach((x) => {
      feeById[x.id] = round2((feeById[x.id] || 0) + x.fee);
    });

    const allMems = uniqMembers([
      ...buyMembers,
      ...feeSplits.map((x) => next.members.find((m) => m.id === x.id)),
    ]);

    for (const mm of allMems) {
      const needed = round2((buyById[mm.id] || 0) + (feeById[mm.id] || 0));
      const avail = calcMemberCashBalance(next, mm.id);
      if (needed > avail + 0.01) {
        return {
          error: `${mm.name} has ${fmtInr2(Math.max(0, avail))} available, but this BUY needs ${fmtInr2(needed)}${feeById[mm.id] ? ` (incl. ${fmtInr2(feeById[mm.id])} fees)` : ''}. Record a contribution first.`,
        };
      }
    }

    if (gross + totalFee > next.cash + 0.01) {
      return {
        error: `Order requires ${fmtInr2(gross + totalFee)}, but pool cash is ${fmtInr2(next.cash)}.`,
      };
    }

    if (!asset) {
      asset = {
        id: makeId('a'),
        name,
        sym,
        cat: input.cat,
        sector: input.sector || 'Others',
        qty: 0,
        cost: 0,
        price: p,
        inv: [],
        ent: [],
      };
      next.assets.push(asset);
    } else {
      if (sym) asset.sym = sym;
      if (input.sector) asset.sector = input.sector;
    }

    asset.qty = round6(asset.qty + q);
    asset.cost = round2(asset.cost + gross);
    asset.price = p;
    asset.priceSource = 'manual';
    asset.priceUpdatedBy = actorName;
    asset.priceUpdatedAt = new Date().toISOString();
    asset.from = asset.from && asset.from < dt ? asset.from : dt;
    const hi = d2 || dt;
    asset.to = asset.to && asset.to > hi ? asset.to : hi;

    for (const pt of parts) {
      const mm = next.members.find((m) => m.id === pt.id);
      if (!mm || pt.amt <= 0) continue;
      const k = `m:${mm.id}`;
      const existing = asset.inv.find((x) => x.k === k);
      if (existing) existing.amt = round2(existing.amt + pt.amt);
      else asset.inv.push({ k, n: mm.name, m: true, id: mm.id, amt: pt.amt });
    }
    asset.ent = asset.ent || [];
    asset.ent.push({
      mode: input.investorMode === 'custom' ? 'Individual' : 'Group',
      d: dt,
      items: parts.map((pt) => {
        const mm = next.members.find((m) => m.id === pt.id);
        return { n: mm?.name || 'Member', amt: pt.amt };
      }),
    });

    next.cash = round2(next.cash - gross - totalFee);
    for (const mm of allMems) {
      mm.spent = round4((mm.spent || 0) + (buyById[mm.id] || 0) + (feeById[mm.id] || 0));
    }

    const txId = makeId('t');
    const invSplits: TxnSplit[] = allMems.map((mm) => ({
      id: mm.id,
      n: mm.name,
      amt: buyById[mm.id] || 0,
      fee: feeById[mm.id] || 0,
      balAfter: calcMemberCashBalance(next, mm.id),
    }));

    next.txns.unshift({
      id: txId,
      seq: nextSeq(),
      d: dt,
      d2,
      t: 'Buy',
      type: 'buy',
      who: name,
      amt: gross,
      u: 0,
      nav: calcNav(next),
      aid: asset.id,
      assetName: name,
      assetSym: asset.sym,
      assetCat: asset.cat,
      sector: asset.sector,
      q,
      qty: q,
      price: p,
      fee,
      charges,
      total: round2(gross + totalFee),
      broker: String(input.broker || '').trim().slice(0, 80),
      by: parts
        .map((pt) => {
          const mm = next.members.find((m) => m.id === pt.id);
          return `${mm?.name || 'Member'} ${fmtInr2(pt.amt)}`;
        })
        .join(', '),
      invs: invSplits,
      note: String(input.note || '').trim().slice(0, 240),
      entryMode: 'manual',
      recordedBy: actorName,
      tradeTime: nowTimeIst(),
    });
    sortTxns(next.txns);

    return {
      nextState: next,
      createdId: txId,
      action: 'BUY',
      summary: `BUY ${fmtNum(q)} ${name}${asset.sym ? ` (${asset.sym})` : ''} @ ${fmtInr2(p)}`,
      notif: {
        title: `BUY: ${name}${asset.sym ? ` (${asset.sym})` : ''}`,
        message: `Bought ${fmtNum(q)} @ ${fmtInr2(p)} · Total ${fmtInr2(gross + totalFee)}.`,
        category: 'trades',
        targetTab: 'ast',
        amount: round2(gross + totalFee),
        assetSym: asset.sym,
      },
    };
  }

  // SELL
  if (!asset || q > asset.qty + 1e-6) {
    return { error: `You currently hold ${asset ? fmtNum(asset.qty) : 0} of ${name}.` };
  }
  const isSplitSell = input.sellerId === '__SPLIT__';
  const seller = isSplitSell ? null : next.members.find((m) => m.id === input.sellerId) || null;
  const hasMemberOwners = (asset.inv || []).some((x) => x.m && x.amt > 0.005);

  if (hasMemberOwners && !seller && !isSplitSell) {
    return { error: 'Choose which member is selling (or choose Proportional Split Sell).' };
  }
  if (seller && calcMemberQtyHeld(seller.id, asset) < q - 1e-6) {
    return {
      error: `${seller.name} holds ${fmtNum(calcMemberQtyHeld(seller.id, asset))} of ${name}.`,
    };
  }
  if (next.cash + gross < totalFee - 0.005) {
    return { error: `Proceeds and pool cash cannot cover ${fmtInr2(totalFee)} in fees.` };
  }

  const feeSplits = splitBrokerageEqual(totalFee, getTradeFeePayers(next, 'sell', [], asset, seller));
  const avg = asset.qty > 0 ? asset.cost / asset.qty : 0;
  const costOut = avg * q;
  const preOwners = (asset.inv || [])
    .filter((x) => x.m && x.amt > 0.005)
    .map((x) => ({ id: x.id, n: x.n, amt: x.amt }));
  const totalOwnerAmt = preOwners.reduce((s, x) => s + x.amt, 0);

  if (seller) {
    const pf = asset.inv.find((x) => x.m && x.id === seller.id);
    if (pf) pf.amt = Math.max(0, round2(pf.amt - costOut));
  } else if (asset.cost > 0) {
    const ratio = Math.max(0, (asset.cost - costOut) / asset.cost);
    asset.inv.forEach((x) => {
      x.amt = round2(x.amt * ratio);
    });
  }

  asset.cost = Math.max(0, round2(asset.cost - costOut));
  asset.qty = Math.max(0, round6(asset.qty - q));
  asset.price = p;
  asset.priceSource = 'manual';
  asset.priceUpdatedBy = actorName;
  asset.priceUpdatedAt = new Date().toISOString();

  next.cash = round2(next.cash + gross - totalFee);
  const proceedsById: Record<string, number> = {};
  const feeById: Record<string, number> = {};
  if (seller) proceedsById[seller.id] = gross;
  else if (isSplitSell && totalOwnerAmt > 0) {
    preOwners.forEach((x) => {
      proceedsById[x.id] = round2(gross * (x.amt / totalOwnerAmt));
    });
  }
  feeSplits.forEach((x) => {
    feeById[x.id] = round2((feeById[x.id] || 0) + x.fee);
  });

  const sellMems = uniqMembers([
    ...(seller ? [seller] : []),
    ...preOwners.map((x) => next.members.find((m) => m.id === x.id)),
    ...feeSplits.map((x) => next.members.find((m) => m.id === x.id)),
  ]);
  for (const mm of sellMems) {
    mm.spent = round4((mm.spent || 0) - (proceedsById[mm.id] || 0) + (feeById[mm.id] || 0));
  }

  const pnl = round2((p - avg) * q - totalFee);
  const txId = makeId('t');
  const sellerLabel = seller
    ? seller.name
    : isSplitSell
      ? preOwners.map((x) => x.n).join(' & ').slice(0, 80)
      : 'Pool';

  next.txns.unshift({
    id: txId,
    seq: nextSeq(),
    d: dt,
    d2,
    t: 'Sell',
    type: 'sell',
    who: name,
    amt: gross,
    u: 0,
    nav: calcNav(next),
    aid: asset.id,
    assetName: name,
    assetSym: asset.sym,
    assetCat: asset.cat,
    sector: asset.sector,
    q,
    qty: q,
    price: p,
    fee,
    charges,
    net: round2(Math.max(0, gross - totalFee)),
    pnl,
    mid: seller?.id,
    sellerName: sellerLabel,
    broker: String(input.broker || '').trim().slice(0, 80),
    by: seller ? `Seller: ${seller.name}` : isSplitSell ? `Split Sell: ${sellerLabel}` : 'Pool Sell',
    invs: sellMems
      .filter((mm) => (proceedsById[mm.id] || 0) > 0 || (feeById[mm.id] || 0) > 0)
      .map((mm) => ({
        id: mm.id,
        n: mm.name,
        amt: proceedsById[mm.id] || 0,
        fee: feeById[mm.id] || 0,
        balAfter: calcMemberCashBalance(next, mm.id),
      })),
    note: String(input.note || '').trim().slice(0, 240),
    entryMode: 'manual',
    recordedBy: actorName,
    tradeTime: nowTimeIst(),
  });
  sortTxns(next.txns);

  next.pl.push({
    id: makeId('pl'),
    d: dt,
    name: asset.name,
    qty: q,
    buy: round4(avg),
    sell: p,
    amt: pnl,
    w: pnl > 0 ? 1 : 0,
    l: pnl < 0 ? 1 : 0,
    t: 1,
    seller: sellerLabel,
    entryMode: 'auto',
    desc: `Sold ${fmtNum(q)} ${asset.name} (${sellerLabel})${totalFee ? ` after ${fmtInr2(totalFee)} fees` : ''}`,
  });

  if (asset.qty < 1e-6) {
    next.assets = next.assets.filter((x) => x.id !== asset!.id);
  }

  return {
    nextState: next,
    createdId: txId,
    action: 'SELL',
    summary: `SELL ${fmtNum(q)} ${name} @ ${fmtInr2(p)} · P&L ${fmtInr2(pnl)}`,
    notif: {
      title: `SELL: ${name}`,
      message: `Sold ${fmtNum(q)} @ ${fmtInr2(p)} · Net P&L: ${fmtInr2(pnl)}.`,
      category: 'trades',
      targetTab: 'ast',
      amount: gross,
      assetSym: asset.sym,
    },
  };
}

export function mutateTransfer(
  state: PoolState,
  input: {
    assetId: string;
    fromMemberId: string;
    toMemberId: string;
    qty: number;
    date: string;
    mode: 'current' | 'discount';
    currentPrice: number;
    discountPrice?: number;
    applyCurrentPrice?: boolean;
    note?: string;
  },
  actorName: string,
): MutationResult {
  const next = cloneState(state);
  const a = next.assets.find((x) => x.id === input.assetId);
  const from = next.members.find((m) => m.id === input.fromMemberId);
  const to = next.members.find((m) => m.id === input.toMemberId);
  const qty = round6(Number(input.qty));
  const dt = input.date || todayStr();

  if (!a || !from || !to) return { error: 'Select the asset, sender, and recipient.' };
  if (from.id === to.id) return { error: 'Sender and recipient must be different members.' };
  if (!Number.isFinite(qty) || !(qty > 0)) return { error: 'Enter a transfer quantity greater than 0.' };
  if (dt > todayStr()) return { error: 'Transfer date cannot be in the future.' };

  const held = calcMemberQtyHeld(from.id, a);
  if (qty > held + 1e-6) {
    return { error: `${from.name} holds only ${fmtNum(held)} of ${a.name}.` };
  }

  const curPrice = Number.isFinite(input.currentPrice) && input.currentPrice >= 0 ? input.currentPrice : a.price;
  if (input.mode === 'discount') {
    const dp = Number(input.discountPrice) || 0;
    if (!(dp > 0)) return { error: 'Enter a valid discounted price per unit above 0.' };
    if (curPrice > 0 && dp > curPrice + 1e-6) {
      return { error: `Discounted price (${fmtInr2(dp)}) cannot exceed market price (${fmtInr2(curPrice)}).` };
    }
  }

  if (input.applyCurrentPrice && Math.abs(curPrice - a.price) > 1e-5) {
    a.price = curPrice;
    a.priceSource = 'manual';
    a.priceUpdatedBy = actorName;
    a.priceUpdatedAt = new Date().toISOString();
  }

  const actualPrice = input.mode === 'discount' ? Number(input.discountPrice) || 0 : curPrice;
  const costTransferred = a.qty > 0 ? round2((qty * a.cost) / a.qty) : 0;
  const pf = a.inv.find((p) => p.m && p.id === from.id);
  if (!pf) return { error: `${from.name} has no recorded holding in ${a.name}.` };
  pf.amt = Math.max(0, round2(pf.amt - costTransferred));

  const pt = a.inv.find((p) => p.m && p.id === to.id);
  if (pt) pt.amt = round2(pt.amt + costTransferred);
  else a.inv.push({ k: `m:${to.id}`, n: to.name, m: true, id: to.id, amt: costTransferred });

  const actualVal = round2(actualPrice > 0 ? qty * actualPrice : costTransferred);
  const discAmt =
    input.mode === 'discount' && curPrice > actualPrice ? round2((curPrice - actualPrice) * qty) : 0;

  const txId = makeId('t');
  next.txns.unshift({
    id: txId,
    seq: nextSeq(),
    d: dt,
    t: 'Transfer',
    type: 'xfer',
    who: `${a.name}: ${from.name} → ${to.name}`,
    amt: actualVal,
    u: 0,
    nav: calcNav(next),
    aid: a.id,
    assetName: a.name,
    assetSym: a.sym,
    assetCat: a.cat,
    q: qty,
    qty,
    price: actualPrice,
    total: actualVal,
    fromMemberId: from.id,
    toMemberId: to.id,
    fromMemberName: from.name,
    toMemberName: to.name,
    transferMode: input.mode,
    marketPrice: curPrice,
    discountAmt: discAmt,
    by:
      input.mode === 'discount'
        ? `Discount Transfer @ ${fmtInr2(actualPrice)} (Mkt ${fmtInr2(curPrice)}, -${fmtInr2(discAmt)})`
        : `Market Price Transfer @ ${fmtInr2(actualPrice)}`,
    note: String(input.note || '').trim().slice(0, 240),
    entryMode: 'manual',
    recordedBy: actorName,
    tradeTime: nowTimeIst(),
  });
  sortTxns(next.txns);

  return {
    nextState: next,
    createdId: txId,
    action: 'TRANSFER',
    summary: `Transferred ${fmtNum(qty)} ${a.name} (${from.name} → ${to.name} @ ${fmtInr2(actualPrice)})`,
    notif: {
      title: `Share Transfer: ${a.name}`,
      message: `${fmtNum(qty)} units transferred from ${from.name} to ${to.name} @ ${fmtInr2(actualPrice)}.`,
      category: 'transfers',
      targetTab: 'ast',
      amount: actualVal,
      assetSym: a.sym,
    },
  };
}

/** Delete a transaction and cleanly rebuild affected member cash/units & asset cost/qty */
export function mutateDeleteTransaction(state: PoolState, txnId: string): MutationResult {
  const next = cloneState(state);
  const idx = next.txns.findIndex((t) => t.id === txnId);
  if (idx < 0) return { error: 'Transaction not found.' };
  const t = next.txns[idx];

  if (t.t === 'Contribution') {
    const m = next.members.find((x) => x.id === t.mid || x.name === t.who);
    if (m) {
      m.contrib = Math.max(0, round2(m.contrib - t.amt));
      m.units = Math.max(0, round6(m.units - Math.abs(t.u || 0)));
    }
    next.cash = Math.max(0, round2(next.cash - t.amt));
  } else if (t.t === 'Withdrawal') {
    const m = next.members.find((x) => x.id === t.mid || x.name === t.who);
    if (m) {
      m.wd = Math.max(0, round2(m.wd - t.amt));
      m.units = round6(m.units + Math.abs(t.u || 0));
    }
    next.cash = round2(next.cash + t.amt);
  } else if (t.t === 'Expense') {
    next.cash = round2(next.cash + t.amt);
    for (const inv of t.invs || []) {
      const m = next.members.find((x) => x.id === inv.id);
      if (m && inv.fee) m.spent = Math.max(0, round4((m.spent || 0) - inv.fee));
    }
  } else if (t.t === 'Buy') {
    const totalFee = round2((t.fee || 0) + (t.charges || 0));
    next.cash = round2(next.cash + t.amt + totalFee);
    for (const inv of t.invs || []) {
      const m = next.members.find((x) => x.id === inv.id);
      if (m) m.spent = Math.max(0, round4((m.spent || 0) - (inv.amt || 0) - (inv.fee || 0)));
    }
  } else if (t.t === 'Sell') {
    const totalFee = round2((t.fee || 0) + (t.charges || 0));
    next.cash = Math.max(0, round2(next.cash - t.amt + totalFee));
    for (const inv of t.invs || []) {
      const m = next.members.find((x) => x.id === inv.id);
      if (m) m.spent = round4((m.spent || 0) + (inv.amt || 0) - (inv.fee || 0));
    }
    // Remove matching auto P&L entry if found
    const plIdx = next.pl.findIndex(
      (p) =>
        p.d === t.d &&
        p.name === (t.assetName || t.who) &&
        Math.abs(p.qty - (t.qty ?? t.q ?? 0)) < 1e-4 &&
        Math.abs(p.sell - (t.price || 0)) < 0.05,
    );
    if (plIdx >= 0) next.pl.splice(plIdx, 1);
  }

  next.txns.splice(idx, 1);

  // Replay asset timeline if Buy/Sell/Transfer
  if (t.t === 'Buy' || t.t === 'Sell' || t.t === 'Transfer') {
    const assetKeyName = (t.assetName || t.who.split(':')[0]).toLowerCase();
    const assetTxns = next.txns
      .filter(
        (x) =>
          (x.t === 'Buy' || x.t === 'Sell' || x.t === 'Transfer') &&
          ((t.aid && x.aid === t.aid) ||
            (x.assetName || x.who.split(':')[0]).toLowerCase() === assetKeyName),
      )
      .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : (a.seq || 0) - (b.seq || 0)));

    let qty = 0;
    let cost = 0;
    const inv: { k: string; n: string; m: boolean; id: string; amt: number }[] = [];
    for (const tx of assetTxns) {
      const q = Number(tx.qty ?? tx.q ?? 0);
      if (tx.t === 'Buy') {
        qty = round6(qty + q);
        cost = round2(cost + tx.amt);
        for (const s of tx.invs || []) {
          if (!(s.amt > 0)) continue;
          const k = `m:${s.id}`;
          const hit = inv.find((p) => p.k === k);
          if (hit) hit.amt = round2(hit.amt + s.amt);
          else inv.push({ k, n: s.n, m: !!s.id, id: s.id, amt: s.amt });
        }
      } else if (tx.t === 'Sell') {
        const avg = qty > 0 ? cost / qty : 0;
        const mv = avg * q;
        if (tx.mid) {
          const pf = inv.find((p) => p.id === tx.mid);
          if (pf) pf.amt = Math.max(0, round2(pf.amt - mv));
        } else if (cost > 0) {
          const r = Math.max(0, (cost - mv) / cost);
          inv.forEach((p) => {
            p.amt = round2(p.amt * r);
          });
        }
        qty = Math.max(0, round6(qty - q));
        cost = Math.max(0, round2(cost - mv));
      } else if (tx.t === 'Transfer') {
        const mv = qty > 0 ? (q * cost) / qty : 0;
        const fromId = tx.fromMemberId;
        const toId = tx.toMemberId;
        const fromName = tx.fromMemberName || '';
        const toName = tx.toMemberName || '';
        const pf = inv.find((p) => (fromId ? p.id === fromId : p.n === fromName));
        if (pf) pf.amt = Math.max(0, round2(pf.amt - mv));
        const pt = inv.find((p) => (toId ? p.id === toId : p.n === toName));
        if (pt) pt.amt = round2(pt.amt + mv);
        else if (toId || toName) {
          inv.push({ k: `m:${toId || toName}`, n: toName || 'Member', m: true, id: toId || '', amt: mv });
        }
      }
    }

    const existing = next.assets.find(
      (a) => (t.aid && a.id === t.aid) || a.name.toLowerCase() === assetKeyName,
    );
    if (qty <= 1e-6) {
      next.assets = next.assets.filter((a) => a !== existing);
    } else if (existing) {
      existing.qty = qty;
      existing.cost = cost;
      existing.inv = inv.filter((p) => p.amt > 0.005);
    } else {
      next.assets.push({
        id: t.aid || makeId('a'),
        name: t.assetName || t.who,
        sym: t.assetSym || '',
        cat: (t.assetCat && t.assetCat !== 'Cash' ? t.assetCat : 'Stock') as AssetCategory,
        sector: t.sector || 'Others',
        qty,
        cost,
        price: t.price || (qty > 0 ? cost / qty : 0),
        inv: inv.filter((p) => p.amt > 0.005),
      });
    }
  }

  return {
    nextState: next,
    action: 'DELETE_TXN',
    summary: `Deleted ${t.t}: ${t.who} (${fmtInr2(t.amt)}) on ${t.d}`,
  };
}

/** Import either a Traack Finance backup JSON or a legacy Thunai v1 JSON snapshot */
export function normalizeImportedState(raw: unknown): PoolState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const root = (obj.data && typeof obj.data === 'object' ? obj.data : obj) as Record<string, unknown>;
  const membersRaw = Array.isArray(root.members) ? root.members : [];
  const assetsRaw = Array.isArray(root.assets) ? root.assets : [];
  const txnsRaw = Array.isArray(root.txns) ? root.txns : Array.isArray(root.transactions) ? root.transactions : [];
  const plRaw = Array.isArray(root.pl) ? root.pl : Array.isArray(root.plEntries) ? root.plEntries : [];
  const nmRaw = Array.isArray(root.nm) ? root.nm : [];
  const wdRaw = Array.isArray(root.withdrawalRequests) ? root.withdrawalRequests : [];

  const members: Member[] = membersRaw.map((m) => {
    const x = m as Record<string, unknown>;
    return {
      id: String(x.id || makeId('m')),
      name: String(x.name || 'Member'),
      role: (['Admin', 'Member', 'Treasurer'].includes(String(x.role)) ? String(x.role) : 'Member') as MemberRole,
      units: Number(x.units) || 0,
      contrib: round2(Number(x.contrib) || 0),
      wd: round2(Number(x.wd) || 0),
      spent: round4(Number(x.spent) || 0),
      joined: String(x.joined || todayStr()).slice(0, 10),
      phone: String(x.phone || ''),
      email: String(x.email || ''),
      contact: String(x.contact || x.phone || x.email || ''),
      loginId: String(x.loginId || ''),
      linkedUid: x.linkedUid ? String(x.linkedUid) : undefined,
      status: x.status === 'removed' ? 'removed' : 'active',
      removedAt: x.removedAt ? String(x.removedAt) : undefined,
    };
  });

  const assets: Asset[] = assetsRaw.map((a) => {
    const x = a as Record<string, unknown>;
    const cat = String(x.cat || 'Stock');
    const validCat = (['Stock', 'ETF', 'Gold', 'Silver', 'Other'].includes(cat) ? cat : 'Other') as AssetCategory;
    return {
      id: String(x.id || makeId('a')),
      name: String(x.name || 'Asset'),
      sym: String(x.sym || ''),
      cat: validCat,
      sector: String(x.sector || 'Others'),
      qty: Number(x.qty) || 0,
      cost: round2(Number(x.cost) || 0),
      price: Number(x.price) || 0,
      from: x.from ? String(x.from) : undefined,
      to: x.to ? String(x.to) : undefined,
      inv: Array.isArray(x.inv) ? (x.inv as Asset['inv']) : [],
      ent: Array.isArray(x.ent) ? (x.ent as Asset['ent']) : [],
      priceSource: x.priceSource === 'live' ? 'live' : 'manual',
      priceUpdatedBy: x.priceUpdatedBy ? String(x.priceUpdatedBy) : undefined,
      priceUpdatedAt: x.priceUpdatedAt ? String(x.priceUpdatedAt) : undefined,
    };
  });

  const typeMap: Record<string, Transaction['type']> = {
    Contribution: 'contrib',
    Withdrawal: 'wd',
    Buy: 'buy',
    Sell: 'sell',
    Transfer: 'xfer',
    Expense: 'expense',
  };

  const txns: Transaction[] = txnsRaw.map((t, i) => {
    const x = t as Record<string, unknown>;
    const tName = (String(x.t || 'Buy') as Transaction['t']);
    return {
      ...(x as unknown as Transaction),
      id: String(x.id || makeId('t')),
      seq: Number(x.seq) || Date.now() - i,
      d: String(x.d || x.date || todayStr()).slice(0, 10),
      t: tName,
      type: (x.type as Transaction['type']) || typeMap[tName] || 'buy',
      who: String(x.who || x.assetName || ''),
      amt: round2(Number(x.amt ?? x.amount) || 0),
      u: Number(x.u) || 0,
      nav: Number(x.nav) || 100,
    };
  });
  sortTxns(txns);

  const pl: PlEntry[] = plRaw.map((p) => {
    const x = p as Record<string, unknown>;
    const amt = round2(Number(x.amt) || 0);
    return {
      id: String(x.id || makeId('pl')),
      d: String(x.d || x.date || todayStr()).slice(0, 10),
      name: String(x.name || 'Trade'),
      qty: Number(x.qty) || 1,
      buy: Number(x.buy) || 0,
      sell: Number(x.sell) || 0,
      amt,
      w: Number(x.w ?? (amt > 0 ? 1 : 0)),
      l: Number(x.l ?? (amt < 0 ? 1 : 0)),
      t: Number(x.t) || 1,
      seller: x.seller ? String(x.seller) : undefined,
      desc: x.desc ? String(x.desc) : undefined,
      entryMode: x.entryMode === 'auto' ? 'auto' : 'manual',
    };
  });

  const rawSettings = (root.settings && typeof root.settings === 'object' ? root.settings : {}) as Record<string, unknown>;
  return {
    members,
    assets,
    cash: round2(Number(root.cash) || 0),
    txns,
    pl,
    nm: nmRaw as PoolState['nm'],
    withdrawalRequests: wdRaw as PoolState['withdrawalRequests'],
    settings: {
      ...DEFAULT_POOL_SETTINGS,
      poolName: String(rawSettings.poolName || obj.poolName || DEFAULT_POOL_SETTINGS.poolName),
      ltcgExemptionLimit: Number(rawSettings.ltcgExemptionLimit) || 125000,
    },
  };
}
