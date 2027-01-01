import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Printer, Share2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  exportStatementCsv,
  filterStatementTxns,
  generateStatementPdf,
  type StatementType,
} from '../../lib/pdfStatement';
import { dateStr, fmtDateNice, fmtInr, fmtInr2, todayStr } from '../../lib/format';
import { Field, Modal, TxnTypeBadge } from '../ui/Primitives';

export function StatementModal() {
  const { openStmt, setOpenStmt, state, isAdmin, myMember, toast } = useApp();
  const [type, setType] = useState<StatementType>(isAdmin ? 'pool' : 'member');
  const [preset, setPreset] = useState<'week' | 'month' | 'all' | 'custom'>('month');
  const [from, setFrom] = useState(() => dateStr(new Date(Date.now() - 30 * 86400000)));
  const [to, setTo] = useState(todayStr());
  const [memberId, setMemberId] = useState(myMember?.id || '');
  const [stocksOnly, setStocksOnly] = useState(false);

  const applyPreset = (p: 'week' | 'month' | 'all' | 'custom') => {
    setPreset(p);
    const t = todayStr();
    if (p === 'week') {
      setFrom(dateStr(new Date(Date.now() - 7 * 86400000)));
      setTo(t);
    } else if (p === 'month') {
      setFrom(dateStr(new Date(Date.now() - 30 * 86400000)));
      setTo(t);
    } else if (p === 'all') {
      setFrom('');
      setTo('');
    }
  };

  const opts = {
    type,
    from,
    to,
    memberId: type === 'member' ? (isAdmin ? memberId || state.members[0]?.id : myMember?.id) : undefined,
    stocksOnly,
  };

  const txns = useMemo(() => filterStatementTxns(state, opts), [state, type, from, to, memberId, stocksOnly, isAdmin, myMember?.id]);

  const handleDownloadPdf = () => {
    const doc = generateStatementPdf(state, opts);
    doc.save(`traack-finance-${type}-${from || 'all'}.pdf`);
    toast('PDF statement downloaded!', 'ok');
  };

  const handleSharePdf = async () => {
    try {
      const doc = generateStatementPdf(state, opts);
      const blob = doc.output('blob');
      const file = new File([blob], `traack-finance-${type}.pdf`, { type: 'application/pdf' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: 'Traack Finance Statement', files: [file] });
      } else {
        doc.save(`traack-finance-${type}.pdf`);
        toast('Web Share not supported here — PDF downloaded instead.', 'info');
      }
    } catch {
      toast('Share cancelled.', 'info');
    }
  };

  return (
    <Modal
      open={openStmt}
      onClose={() => setOpenStmt(false)}
      title="Generate Account Statement (PDF / CSV)"
      subtitle="Page 1: Period ledger or P&L · Page 2: Holdings, ownership % & brokerage fees"
      maxWidth="max-w-3xl"
      footer={
        <>
          <span className="text-[0.78rem] text-[var(--muted)]">{txns.length} records match · INR (₹)</span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="tf-btn tf-btn-ghost tf-btn-sm"
              onClick={() => {
                exportStatementCsv(state, opts);
                toast('CSV exported.', 'ok');
              }}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> CSV
            </button>
            <button type="button" className="tf-btn tf-btn-ghost tf-btn-sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print
            </button>
            <button type="button" className="tf-btn tf-btn-ghost tf-btn-sm" onClick={handleSharePdf}>
              <Share2 className="h-3.5 w-3.5" /> Share
            </button>
            <button type="button" className="tf-btn tf-btn-primary tf-btn-sm" onClick={handleDownloadPdf}>
              <Download className="h-3.5 w-3.5" /> Download PDF
            </button>
          </div>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Report Type">
            <select className="tf-input" value={type} onChange={(e) => setType(e.target.value as StatementType)}>
              {isAdmin && <option value="pool">Complete Pool Statement</option>}
              <option value="member">Member Statement</option>
              <option value="transactions">Transaction Statement</option>
              <option value="contributions">Contribution Statement</option>
              <option value="pnl">Profit &amp; Loss Report</option>
            </select>
          </Field>

          {type === 'member' && isAdmin && (
            <Field label="Member">
              <select className="tf-input" value={memberId || state.members[0]?.id || ''} onChange={(e) => setMemberId(e.target.value)}>
                {state.members.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </Field>
          )}

          <Field label="Period Preset">
            <div className="grid grid-cols-4 gap-1">
              {(['week', 'month', 'all', 'custom'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className={`rounded-lg border py-2 text-[0.72rem] font-semibold capitalize ${
                    preset === p ? 'border-[var(--navy)] bg-[var(--navy)] text-white' : 'border-[var(--line)] bg-[var(--soft)] text-[var(--muted)]'
                  }`}
                >
                  {p === 'week' ? '7D' : p === 'month' ? '30D' : p === 'all' ? 'All' : 'Pick'}
                </button>
              ))}
            </div>
          </Field>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <Field label="From Date" className="w-40">
            <input className="tf-input" type="date" value={from} onChange={(e) => { setPreset('custom'); setFrom(e.target.value); }} />
          </Field>
          <Field label="To Date" className="w-40">
            <input className="tf-input" type="date" value={to} onChange={(e) => { setPreset('custom'); setTo(e.target.value); }} />
          </Field>
          <label className="mb-2 inline-flex cursor-pointer items-center gap-2 text-[0.82rem] font-medium">
            <input type="checkbox" checked={stocksOnly} onChange={(e) => setStocksOnly(e.target.checked)} className="h-4 w-4 accent-[var(--navy)]" />
            <span>Stocks only statement</span>
          </label>
        </div>

        {/* Live Preview */}
        <div className="rounded-xl border border-[var(--line)] overflow-hidden">
          <div className="bg-[var(--soft)] px-3.5 py-2 text-[0.75rem] font-bold uppercase tracking-wider text-[var(--muted)]">
            Preview ({txns.slice(0, 12).length} of {txns.length} entries)
          </div>
          <div className="tf-table-wrap max-h-60">
            <table className="tf-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Description</th>
                  <th className="r">Fee</th>
                  <th className="r">Amount</th>
                </tr>
              </thead>
              <tbody>
                {txns.slice(0, 12).map((t) => (
                  <tr key={t.id}>
                    <td className="whitespace-nowrap">{fmtDateNice(t.d)}</td>
                    <td><TxnTypeBadge type={t.t} /></td>
                    <td className="font-medium">{t.who}</td>
                    <td className="r tabular-nums text-[var(--muted)]">{t.fee ? fmtInr2(t.fee) : '—'}</td>
                    <td className="r tabular-nums font-bold">{fmtInr(t.amt)}</td>
                  </tr>
                ))}
                {!txns.length && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-[var(--muted)]">
                      No records match this date range and filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Modal>
  );
}
