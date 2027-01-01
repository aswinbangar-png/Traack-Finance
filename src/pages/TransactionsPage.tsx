import { useMemo, useState } from 'react';
import { ArrowDownUp, ArrowLeftRight, FileSpreadsheet, FileText, Pencil, Receipt, Search, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  calcIndividualBrokerage,
  calcPercentageDistribution,
  mutateDeleteTransaction,
} from '../lib/calculations';
import { exportStatementCsv } from '../lib/pdfStatement';
import { fmtDateNice, fmtInr, fmtInr2, fmtNum, fmtSignedInr } from '../lib/format';
import { Badge, EmptyState, Modal, SectionCard, TxnTypeBadge } from '../components/ui/Primitives';
import { EditTxnModal } from '../components/modals/EditTxnModal';
import type { Transaction, TxnType } from '../types';

export function TransactionsPage() {
  const { state, isAdmin, txnSub, setTxnSub, commitMutation, setOpenStmt, toast } = useApp();
  const [searchQ, setSearchQ] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TxnType>('all');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [brkFrom, setBrkFrom] = useState('');
  const [brkTo, setBrkTo] = useState('');
  const [delTarget, setDelTarget] = useState<Transaction | null>(null);
  const [editTarget, setEditTarget] = useState<Transaction | null>(null);

  const filtered = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return (state.txns || [])
      .filter((t) => typeFilter === 'all' || t.t === typeFilter)
      .filter(
        (t) =>
          !q ||
          t.who.toLowerCase().includes(q) ||
          (t.note || '').toLowerCase().includes(q) ||
          (t.assetSym || '').toLowerCase().includes(q) ||
          (t.reference || '').toLowerCase().includes(q),
      )
      .sort((a, b) => {
        const cmp = a.d < b.d ? -1 : a.d > b.d ? 1 : (a.seq || 0) - (b.seq || 0);
        return sortDir === 'desc' ? -cmp : cmp;
      });
  }, [state.txns, searchQ, typeFilter, sortDir]);

  const brk = calcIndividualBrokerage(state, brkFrom || undefined, brkTo || undefined);
  const dist = calcPercentageDistribution(state);

  const handleDelete = async () => {
    if (!delTarget) return;
    const res = mutateDeleteTransaction(state, delTarget.id);
    const ok = await commitMutation(res, 'Transaction deleted & balances recalculated.');
    if (ok) setDelTarget(null);
  };

  return (
    <div className="space-y-5">
      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-1.5">
          {[
            { k: 'all' as const, l: `All Transactions (${state.txns.length})` },
            { k: 'brk' as const, l: 'Brokerage Fee Summary' },
            { k: 'dist' as const, l: 'Percentage Distribution' },
          ].map((t) => (
            <button
              key={t.k}
              type="button"
              onClick={() => setTxnSub(t.k)}
              className={`rounded-xl px-3.5 py-2 text-[0.82rem] font-semibold transition-all ${
                txnSub === t.k ? 'bg-[var(--navy)] text-white shadow-xs' : 'text-[var(--muted)] hover:bg-[var(--soft)] hover:text-[var(--ink)]'
              }`}
            >
              {t.l}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            className="tf-btn tf-btn-ghost tf-btn-sm"
            onClick={() => {
              exportStatementCsv(state, { type: 'transactions', from: '', to: '' });
              toast('Ledger exported as CSV.', 'ok');
            }}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> CSV
          </button>
          <button type="button" className="tf-btn tf-btn-primary tf-btn-sm" onClick={() => setOpenStmt(true)}>
            <FileText className="h-3.5 w-3.5" /> PDF Statement
          </button>
        </div>
      </div>

      {/* ALL TRANSACTIONS */}
      {txnSub === 'all' && (
        <SectionCard
          title="Transaction Ledger"
          subtitle="Search, filter, sort, and audit every pool entry"
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
                <input
                  className="tf-input min-h-[34px] w-48 pl-8 text-[0.8rem]"
                  placeholder="Search asset, member, ref..."
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                />
              </div>
              <select
                className="tf-input min-h-[34px] w-auto text-[0.8rem]"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'all' | TxnType)}
              >
                <option value="all">All Types</option>
                {(['Contribution', 'Withdrawal', 'Buy', 'Sell', 'Transfer', 'Expense'] as TxnType[]).map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                className="tf-btn tf-btn-ghost tf-btn-sm"
              >
                <ArrowDownUp className="h-3.5 w-3.5" /> {sortDir === 'desc' ? 'Newest' : 'Oldest'}
              </button>
            </div>
          }
        >
          {filtered.length ? (
            <div className="tf-table-wrap">
              <table className="tf-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Type</th>
                    <th>Details &amp; Splits</th>
                    <th className="r">Qty</th>
                    <th className="r">Price</th>
                    <th className="r">Fee</th>
                    <th className="r">Amount</th>
                    {isAdmin && <th className="r">Action</th>}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((t) => (
                    <tr key={t.id}>
                      <td className="whitespace-nowrap">
                        <div className="font-medium text-[var(--ink)]">{fmtDateNice(t.d)}</div>
                        {t.tradeTime && <div className="text-[0.7rem] text-[var(--muted)]">{t.tradeTime}</div>}
                      </td>
                      <td>
                        <div className="flex flex-col items-start gap-1">
                          <TxnTypeBadge type={t.t} />
                          {t.entryMode === 'manual' && (
                            <span className="text-[0.65rem] font-semibold text-[var(--muted)]">Manual</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="font-semibold text-[var(--ink)]">{t.who}</div>
                        <div className="max-w-[300px] text-[0.73rem] text-[var(--muted)]">
                          {[t.by, t.paymentMethod, t.reference ? `Ref: ${t.reference}` : '', t.note].filter(Boolean).join(' · ') || '—'}
                        </div>
                        {t.pnl !== undefined && (
                          <div className={`mt-0.5 text-[0.72rem] font-bold tabular-nums ${t.pnl >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>
                            Realized P&amp;L: {fmtSignedInr(t.pnl)}
                          </div>
                        )}
                      </td>
                      <td className="r tabular-nums">{t.qty || t.q ? fmtNum(t.qty || t.q || 0) : '—'}</td>
                      <td className="r tabular-nums">{t.price ? fmtInr2(t.price) : '—'}</td>
                      <td className="r tabular-nums text-[var(--muted)]">
                        {t.fee || t.charges ? fmtInr2((t.fee || 0) + (t.charges || 0)) : '—'}
                      </td>
                      <td className={`r font-bold tabular-nums ${t.t === 'Contribution' ? 'text-[var(--pos)]' : t.t === 'Withdrawal' || t.t === 'Expense' ? 'text-[var(--neg)]' : ''}`}>
                        {fmtInr(t.amt)}
                      </td>
                      {isAdmin && (
                        <td className="r">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setEditTarget(t)}
                              className="tf-btn tf-btn-ghost tf-btn-sm px-2"
                              title="Edit & recalculate"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDelTarget(t)}
                              className="tf-btn tf-btn-danger-ghost tf-btn-sm px-2"
                              title="Delete & recalculate"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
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
            <EmptyState
              icon={<ArrowLeftRight className="h-5 w-5" />}
              title="No matching transactions"
              description="Adjust your search filter or record a new contribution or investment trade."
            />
          )}
        </SectionCard>
      )}

      {/* BROKERAGE FEE SUMMARY */}
      {txnSub === 'brk' && (
        <SectionCard
          title="Brokerage Fee Summary"
          subtitle={`Combined fees: ${fmtInr2(brk.combined)} across ${brk.tradeCount} trade${brk.tradeCount === 1 ? '' : 's'}`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <input type="date" className="tf-input min-h-[34px] w-auto text-[0.78rem]" value={brkFrom} onChange={(e) => setBrkFrom(e.target.value)} />
              <span className="text-[var(--muted)] text-[0.8rem]">to</span>
              <input type="date" className="tf-input min-h-[34px] w-auto text-[0.78rem]" value={brkTo} onChange={(e) => setBrkTo(e.target.value)} />
              {(brkFrom || brkTo) && (
                <button type="button" className="tf-btn tf-btn-ghost tf-btn-sm" onClick={() => { setBrkFrom(''); setBrkTo(''); }}>Reset</button>
              )}
            </div>
          }
        >
          {brk.list.length && brk.combined > 0 ? (
            <div className="tf-table-wrap">
              <table className="tf-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th className="r">Buy Brokerage</th>
                    <th className="r">Sell Brokerage</th>
                    <th className="r">Total Paid</th>
                    <th className="r">Share of Total</th>
                  </tr>
                </thead>
                <tbody>
                  {brk.list.map((b) => (
                    <tr key={b.id}>
                      <td className="font-semibold">{b.name}</td>
                      <td className="r tabular-nums">{fmtInr2(b.buy)}</td>
                      <td className="r tabular-nums">{fmtInr2(b.sell)}</td>
                      <td className="r tabular-nums font-bold">{fmtInr2(b.total)}</td>
                      <td className="r tabular-nums text-[var(--muted)]">
                        {brk.combined > 0 ? `${((b.total / brk.combined) * 100).toFixed(1)}%` : '0%'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={<Receipt className="h-5 w-5" />}
              title="No brokerage charges in range"
              description="Any Buy or Sell transaction with brokerage fee > ₹0 appears here automatically."
            />
          )}
        </SectionCard>
      )}

      {/* PERCENTAGE DISTRIBUTION */}
      {txnSub === 'dist' && (
        <SectionCard
          title="Percentage Distribution Matrix"
          subtitle="Date-by-date deployment breakdown across participating members"
        >
          {dist.days.length ? (
            <div className="tf-table-wrap">
              <table className="tf-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    {dist.names.map((n) => (
                      <th key={n} className="r">{n}</th>
                    ))}
                    <th className="r">Day Total</th>
                  </tr>
                </thead>
                <tbody>
                  {dist.days.map((d) => {
                    const row = dist.byDay[d];
                    const dayTotal = dist.names.reduce((s, n) => s + (row[n] || 0), 0);
                    return (
                      <tr key={d}>
                        <td className="whitespace-nowrap font-medium">{fmtDateNice(d)}</td>
                        {dist.names.map((n) => {
                          const amt = row[n] || 0;
                          const pct = dayTotal > 0 ? (amt / dayTotal) * 100 : 0;
                          return (
                            <td key={n} className="r tabular-nums">
                              {amt > 0 ? (
                                <>
                                  <div className="font-semibold">{fmtInr(amt)}</div>
                                  <div className="text-[0.7rem] text-[var(--muted)]">{pct.toFixed(1)}%</div>
                                </>
                              ) : (
                                <span className="text-[var(--muted)]">—</span>
                              )}
                            </td>
                          );
                        })}
                        <td className="r font-bold tabular-nums">{fmtInr(dayTotal)}</td>
                      </tr>
                    );
                  })}
                  <tr className="bg-[var(--soft)]/80 font-bold">
                    <td>Cumulative Total</td>
                    {dist.names.map((n) => (
                      <td key={n} className="r tabular-nums">
                        {fmtInr(dist.totals[n] || 0)}
                        <div className="text-[0.7rem] text-[var(--brand)]">
                          {dist.grandTotal > 0 ? `${(((dist.totals[n] || 0) / dist.grandTotal) * 100).toFixed(1)}%` : '0%'}
                        </div>
                      </td>
                    ))}
                    <td className="r tabular-nums">{fmtInr(dist.grandTotal)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={<Badge tone="neutral">%</Badge>}
              title="No distribution data yet"
              description="Execute Buy orders with member splits to populate the daily percentage distribution matrix."
            />
          )}
        </SectionCard>
      )}

      {/* Delete Confirmation Modal */}
      <Modal
        open={!!delTarget}
        onClose={() => setDelTarget(null)}
        title="Delete Transaction?"
        subtitle="Pool cash, member balances, and holdings will be recalculated automatically"
        maxWidth="max-w-md"
      >
        {delTarget && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--line)] bg-[var(--soft)] p-3.5 text-[0.84rem]">
              <div className="font-bold">{delTarget.t} — {delTarget.who}</div>
              <div className="mt-1 text-[var(--muted)]">{fmtDateNice(delTarget.d)} · {fmtInr2(delTarget.amt)}</div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="tf-btn tf-btn-ghost" onClick={() => setDelTarget(null)}>Cancel</button>
              <button type="button" className="tf-btn tf-btn-danger" onClick={handleDelete}>Delete &amp; Recalculate</button>
            </div>
          </div>
        )}
      </Modal>

      <EditTxnModal key={editTarget?.id || 'none'} txn={editTarget} onClose={() => setEditTarget(null)} />
    </div>
  );
}
