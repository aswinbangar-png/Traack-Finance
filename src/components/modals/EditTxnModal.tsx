import { useState, type FormEvent } from 'react';
import { useApp } from '../../context/AppContext';
import {
  activeMembers,
  mutateContribution,
  mutateDeleteTransaction,
  mutateExpense,
  mutateTrade,
  mutateTransfer,
  mutateWithdrawal,
} from '../../lib/calculations';
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from '../../lib/constants';
import { todayStr } from '../../lib/format';
import { Field, Modal } from '../ui/Primitives';
import type { AssetCategory, PaymentMethod, Transaction } from '../../types';

export function EditTxnModal({
  txn,
  onClose,
}: {
  txn: Transaction | null;
  onClose: () => void;
}) {
  const { state, userDoc, commitMutation, toast } = useApp();
  const actMems = activeMembers(state);

  const [date, setDate] = useState(txn?.d || todayStr());
  const [amt, setAmt] = useState(String(txn?.amt ?? ''));
  const [qty, setQty] = useState(String(txn?.qty ?? txn?.q ?? ''));
  const [price, setPrice] = useState(String(txn?.price ?? ''));
  const [fee, setFee] = useState(String(txn?.fee ?? '0'));
  const [charges, setCharges] = useState(String(txn?.charges ?? '0'));
  const [broker, setBroker] = useState(txn?.broker || '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(txn?.paymentMethod || 'UPI');
  const [reference, setReference] = useState(txn?.reference || '');
  const [expCat, setExpCat] = useState(txn?.expCat || EXPENSE_CATEGORIES[0]);
  const [note, setNote] = useState(txn?.note || '');
  const [busy, setBusy] = useState(false);

  if (!txn) return null;

  const actor = userDoc?.name || 'Admin';

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      // Remove original transaction and cleanly replay the updated one so cash, units, cost basis, and P&L stay reconciled.
      const del = mutateDeleteTransaction(state, txn.id);
      if (del.error || !del.nextState) {
        toast(del.error || 'Could not prepare transaction edit.', 'err');
        return;
      }
      const base = del.nextState;
      let res;

      if (txn.t === 'Contribution') {
        const memberId = txn.mid || state.members.find((m) => m.name === txn.who)?.id || actMems[0]?.id || '';
        res = mutateContribution(
          base,
          { memberId, amount: Number(amt), date, paymentMethod, reference, note, allowDup: true },
          actor,
        );
      } else if (txn.t === 'Withdrawal') {
        const memberId = txn.mid || state.members.find((m) => m.name === txn.who)?.id || actMems[0]?.id || '';
        res = mutateWithdrawal(base, { memberId, amount: Number(amt), date, note, allowDup: true }, actor);
      } else if (txn.t === 'Expense') {
        const alloc =
          txn.invs?.length === 1 ? txn.invs[0].id : txn.by?.includes('Reserve') ? '__POOL__' : '__EQUAL__';
        res = mutateExpense(
          base,
          { expCat, amount: Number(amt), date, alloc, assetId: txn.aid, note, allowDup: true },
          actor,
        );
      } else if (txn.t === 'Buy' || txn.t === 'Sell') {
        const existingInvs = (txn.invs || []).filter((x) => x.id);
        const customAmounts: Record<string, number> = {};
        for (const x of existingInvs) customAmounts[x.id] = x.amt;
        const newGross = (Number(qty) || 0) * (Number(price) || 0);
        const oldGross = (txn.qty ?? txn.q ?? 0) * (txn.price ?? 0);
        const scale = oldGross > 0 ? newGross / oldGross : 1;
        if (txn.t === 'Buy' && existingInvs.length) {
          for (const k of Object.keys(customAmounts)) {
            customAmounts[k] = Number((customAmounts[k] * scale).toFixed(2));
          }
          // Snap rounding delta to first member
          const diff = Number((newGross - Object.values(customAmounts).reduce((s, v) => s + v, 0)).toFixed(2));
          const firstKey = Object.keys(customAmounts)[0];
          if (firstKey && Math.abs(diff) > 0) customAmounts[firstKey] = Number((customAmounts[firstKey] + diff).toFixed(2));
        }

        res = mutateTrade(
          base,
          {
            side: txn.t === 'Buy' ? 'buy' : 'sell',
            name: txn.assetName || txn.who,
            sym: txn.assetSym,
            cat: (txn.assetCat && txn.assetCat !== 'Cash' ? txn.assetCat : 'Stock') as AssetCategory,
            sector: txn.sector || 'Others',
            qty: Number(qty),
            price: Number(price),
            fee: Number(fee) || 0,
            charges: Number(charges) || 0,
            broker,
            date,
            note,
            investorMode: existingInvs.length ? 'custom' : 'equal',
            selectedMemberIds: existingInvs.length ? existingInvs.map((x) => x.id) : actMems.map((m) => m.id),
            customAmounts: existingInvs.length ? customAmounts : undefined,
            sellerId: txn.t === 'Sell' ? txn.mid || '__SPLIT__' : undefined,
            allowDup: true,
          },
          actor,
        );
      } else {
        res = mutateTransfer(
          base,
          {
            assetId: txn.aid || '',
            fromMemberId: txn.fromMemberId || '',
            toMemberId: txn.toMemberId || '',
            qty: Number(qty),
            date,
            mode: txn.transferMode || 'current',
            currentPrice: Number(price) || txn.marketPrice || 0,
            discountPrice: txn.transferMode === 'discount' ? Number(price) : undefined,
            note,
          },
          actor,
        );
      }

      if (res.error || !res.nextState) {
        toast(res.error || 'Edited transaction is invalid.', 'err');
        return;
      }

      // Tag edited metadata on the newest matching record
      const editedAt = new Date().toISOString();
      const updatedTxns = res.nextState.txns.map((item) =>
        item.id === res.createdId ? { ...item, editedBy: actor, editedAt } : item,
      );
      const ok = await commitMutation(
        {
          ...res,
          action: 'EDIT_TXN',
          summary: `Edited ${txn.t}: ${txn.who} (${date})`,
          nextState: { ...res.nextState, txns: updatedTxns },
        },
        'Transaction updated & pool balances recalculated.',
      );
      if (ok) onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!txn}
      onClose={onClose}
      title={`Edit ${txn.t} — ${txn.who}`}
      subtitle="Balances, holdings, and P&L recalculate automatically upon saving"
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Transaction Date *">
            <input className="tf-input" type="date" max={todayStr()} value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>

          {(txn.t === 'Contribution' || txn.t === 'Withdrawal' || txn.t === 'Expense') && (
            <Field label="Amount (₹) *">
              <input className="tf-input" type="number" min="0.01" step="any" value={amt} onChange={(e) => setAmt(e.target.value)} required />
            </Field>
          )}

          {txn.t === 'Contribution' && (
            <>
              <Field label="Payment Method">
                <select className="tf-input" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}>
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm} value={pm}>{pm}</option>
                  ))}
                </select>
              </Field>
              <Field label="Reference (UTR / Ref)">
                <input className="tf-input" value={reference} onChange={(e) => setReference(e.target.value)} />
              </Field>
            </>
          )}

          {txn.t === 'Expense' && (
            <Field label="Expense Category">
              <select className="tf-input" value={expCat} onChange={(e) => setExpCat(e.target.value)}>
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </Field>
          )}

          {(txn.t === 'Buy' || txn.t === 'Sell' || txn.t === 'Transfer') && (
            <>
              <Field label="Quantity *">
                <input className="tf-input" type="number" min="0.0001" step="any" value={qty} onChange={(e) => setQty(e.target.value)} required />
              </Field>
              <Field label="Price (₹) *">
                <input className="tf-input" type="number" min="0.01" step="any" value={price} onChange={(e) => setPrice(e.target.value)} required />
              </Field>
            </>
          )}

          {(txn.t === 'Buy' || txn.t === 'Sell') && (
            <>
              <Field label="Brokerage Fee (₹)">
                <input className="tf-input" type="number" min="0" step="any" value={fee} onChange={(e) => setFee(e.target.value)} />
              </Field>
              <Field label="Other Charges (₹)">
                <input className="tf-input" type="number" min="0" step="any" value={charges} onChange={(e) => setCharges(e.target.value)} />
              </Field>
              <Field label="Broker / Seller" className="sm:col-span-2">
                <input className="tf-input" value={broker} onChange={(e) => setBroker(e.target.value)} />
              </Field>
            </>
          )}

          <Field label="Notes / Description" className="sm:col-span-2">
            <input className="tf-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional note" />
          </Field>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="tf-btn tf-btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" disabled={busy} className="tf-btn tf-btn-primary">
            {busy ? 'Saving...' : 'Save & Recalculate'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
