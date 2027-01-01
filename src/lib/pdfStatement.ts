import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  activeMembers,
  calcIndividualBrokerage,
  calcMemberCashBalance,
  calcMemberHoldingsSummary,
  calcOwnershipBreakdown,
  calcPoolOverview,
} from './calculations';
import { csvEscape, downloadFile, fmtNum, fmtPct, round2 } from './format';
import type { PoolState, Transaction } from '../types';

export type StatementType =
  | 'pool'
  | 'member'
  | 'transactions'
  | 'contributions'
  | 'pnl';

export interface StatementOptions {
  type: StatementType;
  from: string;
  to: string;
  memberId?: string;
  stocksOnly?: boolean;
}

const pdfInr = (n: number): string => {
  const v = round2(n);
  const abs = Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${v < 0 ? '-' : ''}Rs. ${abs}`;
};

export function filterStatementTxns(state: PoolState, opts: StatementOptions): Transaction[] {
  return (state.txns || []).filter((t) => {
    if (opts.from && t.d < opts.from) return false;
    if (opts.to && t.d > opts.to) return false;
    if (opts.stocksOnly && t.t !== 'Buy' && t.t !== 'Sell' && t.t !== 'Transfer') return false;
    if (opts.stocksOnly && t.assetCat && t.assetCat !== 'Stock') return false;
    if (opts.type === 'contributions' && t.t !== 'Contribution') return false;
    if (opts.memberId) {
      const m = state.members.find((x) => x.id === opts.memberId);
      if (!m) return false;
      const inWho = t.who.toLowerCase().includes(m.name.toLowerCase());
      const inMid = t.mid === m.id || t.fromMemberId === m.id || t.toMemberId === m.id;
      const inSplits = (t.invs || []).some((x) => x.id === m.id || x.n === m.name);
      if (!inWho && !inMid && !inSplits) return false;
    }
    return true;
  });
}

export function generateStatementPdf(state: PoolState, opts: StatementOptions): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const ov = calcPoolOverview(state);
  const txns = filterStatementTxns(state, opts);
  const own = calcOwnershipBreakdown(state);
  const brk = calcIndividualBrokerage(state, opts.from, opts.to);
  const selectedMember = opts.memberId ? state.members.find((m) => m.id === opts.memberId) : undefined;

  const pageW = doc.internal.pageSize.getWidth();
  const margin = 40;

  // Header Banner (Navy)
  doc.setFillColor(11, 31, 58);
  doc.rect(0, 0, pageW, 86, 'F');
  doc.setFillColor(16, 185, 129);
  doc.rect(0, 82, pageW, 4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('Traack Finance', margin, 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  const titles: Record<StatementType, string> = {
    pool: 'Investment Pool Account Statement',
    member: `Member Financial Statement — ${selectedMember?.name || 'Member'}`,
    transactions: 'Transaction Ledger Statement',
    contributions: 'Member Contribution Statement',
    pnl: 'Profit & Loss Performance Report',
  };
  doc.text(`${titles[opts.type]}${opts.stocksOnly ? ' (Stocks Only)' : ''}`, margin, 56);
  doc.text(`Period: ${opts.from || 'Start'} to ${opts.to || 'Present'}  |  Pool: ${state.settings.poolName}`, margin, 72);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9);
  doc.text(`Generated: ${new Date().toLocaleDateString('en-IN')}`, pageW - margin, 36, { align: 'right' });
  doc.text('Currency: INR', pageW - margin, 52, { align: 'right' });

  // KPI Strip
  let y = 108;
  const kpis = selectedMember
    ? [
        ['Contribution', pdfInr(selectedMember.contrib - selectedMember.wd)],
        ['Holdings Value', pdfInr(calcMemberHoldingsSummary(state, selectedMember.id).value)],
        ['Cash Balance', pdfInr(Math.max(0, calcMemberCashBalance(state, selectedMember.id)))],
        ['Net Return', pdfInr(calcMemberHoldingsSummary(state, selectedMember.id).ret)],
      ]
    : [
        ['Pool Value', pdfInr(ov.poolValue)],
        ['Net Capital', pdfInr(ov.netCapital)],
        ['Total P&L', `${pdfInr(ov.totalPnl)} (${fmtPct(ov.returnPct, 2, true)})`],
        ['Cash Reserve', pdfInr(ov.cash)],
      ];

  const boxW = (pageW - margin * 2 - 24) / 4;
  kpis.forEach(([label, val], i) => {
    const x = margin + i * (boxW + 8);
    doc.setFillColor(244, 247, 251);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, y, boxW, 46, 6, 6, 'FD');
    doc.setTextColor(82, 98, 119);
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'bold');
    doc.text(label.toUpperCase(), x + 10, y + 16);
    doc.setTextColor(11, 31, 58);
    doc.setFontSize(9.5);
    doc.text(val, x + 10, y + 34);
  });

  y += 66;
  doc.setTextColor(11, 31, 58);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(`Page 1 — Period Activity (${txns.length} records)`, margin, y);

  if (opts.type === 'pnl') {
    const plRows = (state.pl || []).filter(
      (p) => (!opts.from || p.d >= opts.from) && (!opts.to || p.d <= opts.to),
    );
    autoTable(doc, {
      startY: y + 10,
      margin: { left: margin, right: margin },
      head: [['Date', 'Asset', 'Qty', 'Buy Price', 'Sell Price', 'Realized P&L', 'Seller']],
      body: plRows.length
        ? plRows.map((p) => [
            p.d,
            p.name,
            fmtNum(p.qty),
            pdfInr(p.buy),
            pdfInr(p.sell),
            pdfInr(p.amt),
            p.seller || 'Pool',
          ])
        : [['—', 'No P&L entries in selected date range', '', '', '', '', '']],
      headStyles: { fillColor: [11, 31, 58], fontSize: 8 },
      bodyStyles: { fontSize: 8 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    });
  } else {
    autoTable(doc, {
      startY: y + 10,
      margin: { left: margin, right: margin },
      head: [['Date', 'Type', 'Asset / Member', 'Qty', 'Price', 'Fee', 'Amount']],
      body: txns.length
        ? txns.map((t) => [
            t.d,
            t.t,
            t.who.slice(0, 34),
            t.qty || t.q ? fmtNum(t.qty || t.q || 0) : '—',
            t.price ? pdfInr(t.price) : '—',
            t.fee ? pdfInr(t.fee) : '—',
            pdfInr(t.amt),
          ])
        : [['—', '—', 'No transactions in selected date range', '', '', '', '']],
      headStyles: { fillColor: [11, 31, 58], fontSize: 8 },
      bodyStyles: { fontSize: 8 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    });
  }

  // Page 2: Holdings, Ownership & Brokerage Summary
  doc.addPage();
  doc.setFillColor(11, 31, 58);
  doc.rect(0, 0, pageW, 50, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('Page 2 — Holdings, Ownership & Brokerage Summary', margin, 30);

  const filteredAssets = (state.assets || []).filter((a) => !opts.stocksOnly || a.cat === 'Stock');
  autoTable(doc, {
    startY: 70,
    margin: { left: margin, right: margin },
    head: [['Asset', 'Category', 'Sector', 'Qty', 'Avg Cost', 'Current Price', 'Value', 'Unrealized P&L']],
    body: filteredAssets.length
      ? filteredAssets.map((a) => {
          const val = a.qty * a.price;
          const avg = a.qty > 0 ? a.cost / a.qty : 0;
          return [
            `${a.name}${a.sym ? ` (${a.sym})` : ''}`,
            a.cat,
            a.sector || 'Others',
            fmtNum(a.qty),
            pdfInr(avg),
            pdfInr(a.price),
            pdfInr(val),
            pdfInr(val - a.cost),
          ];
        })
      : [['No active holdings match the filter', '', '', '', '', '', '', '']],
    headStyles: { fillColor: [11, 31, 58], fontSize: 7.5 },
    bodyStyles: { fontSize: 7.5 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  const lastY1 = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 220;

  autoTable(doc, {
    startY: lastY1 + 24,
    margin: { left: margin, right: margin },
    head: [['Member', 'Net Contrib', 'Contrib %', 'Holdings Val', 'Holdings %', 'Cash Bal', 'Net P&L']],
    body: activeMembers(state).length
      ? own.rows.map((r) => [
          r.name,
          pdfInr(r.eligibleContrib),
          `${r.contribOwnershipPct.toFixed(2)}%`,
          pdfInr(r.holdingsValue),
          `${r.holdingsOwnershipPct.toFixed(2)}%`,
          pdfInr(Math.max(0, r.cashBalance)),
          pdfInr(r.profitLoss),
        ])
      : [['No active members', '', '', '', '', '', '']],
    headStyles: { fillColor: [5, 150, 105], fontSize: 7.5 },
    bodyStyles: { fontSize: 7.5 },
    alternateRowStyles: { fillColor: [240, 253, 244] },
  });

  const lastY2 = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 420;
  doc.setTextColor(11, 31, 58);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(`Brokerage Fees in Period: ${pdfInr(brk.combined)} (${brk.tradeCount} fee trades)`, margin, lastY2 + 24);

  autoTable(doc, {
    startY: lastY2 + 34,
    margin: { left: margin, right: margin },
    head: [['Member', 'Buy Fees', 'Sell Fees', 'Total Brokerage Paid']],
    body: brk.list.length
      ? brk.list.map((b) => [b.name, pdfInr(b.buy), pdfInr(b.sell), pdfInr(b.total)])
      : [['No brokerage fees recorded', '', '', '']],
    headStyles: { fillColor: [71, 85, 105], fontSize: 7.5 },
    bodyStyles: { fontSize: 7.5 },
  });

  // Footer
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Traack Finance · Confidential Financial Statement · Page ${p} of ${totalPages}`,
      pageW / 2,
      doc.internal.pageSize.getHeight() - 18,
      { align: 'center' },
    );
  }
  return doc;
}

export function exportStatementCsv(state: PoolState, opts: StatementOptions): void {
  const txns = filterStatementTxns(state, opts);
  const headers = ['Date', 'Type', 'Asset/Member', 'Category', 'Quantity', 'Price', 'Fee', 'Charges', 'Amount', 'Realized P&L', 'Payment Method', 'Reference', 'Notes', 'Recorded By'];
  const rows = txns.map((t) => [
    t.d,
    t.t,
    t.who,
    t.assetCat || '',
    t.qty ?? t.q ?? '',
    t.price ?? '',
    t.fee ?? '',
    t.charges ?? '',
    t.amt,
    t.pnl ?? '',
    t.paymentMethod || '',
    t.reference || '',
    t.note || '',
    t.recordedBy || '',
  ]);
  const csv = [headers, ...rows].map((r) => r.map(csvEscape).join(',')).join('\n');
  downloadFile(`traack-statement-${opts.type}-${opts.from || 'all'}-to-${opts.to || 'now'}.csv`, csv, 'text/csv;charset=utf-8');
}
