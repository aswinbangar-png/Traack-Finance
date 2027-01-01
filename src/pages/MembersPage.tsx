import { useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  activeMembers,
  calcMemberCashBalance,
  calcOwnershipBreakdown,
  calcTotalUnits,
  genLoginId,
  mutateAddMember,
  mutateContribution,
  mutateWithdrawal,
} from '../lib/calculations';
import {
  buildShareLoginMessage,
  createEmailInvite,
  provisionMemberAccount,
} from '../lib/authService';
import { PAYMENT_METHODS } from '../lib/constants';
import {
  copyToClipboard,
  fmtDateNice,
  fmtInr,
  fmtInr2,
  fmtPct,
  genTempPassword,
  todayStr,
} from '../lib/format';
import { Badge, EmptyState, Field, Modal, SectionCard } from '../components/ui/Primitives';
import type { Member, MemberRole, PaymentMethod } from '../types';

export function MembersPage() {
  const {
    state,
    isAdmin,
    cloudEnabled,
    userDoc,
    myMember,
    memSub,
    setMemSub,
    commitMutation,
    replaceState,
    createdLoginCard,
    setCreatedLoginCard,
    requestMemberWithdrawal,
    processWithdrawalRequest,
    toast,
  } = useApp();

  const [filter, setFilter] = useState<'active' | 'past' | 'all'>('active');

  // Add Member form
  const [mName, setMName] = useState('');
  const [mRole, setMRole] = useState<MemberRole>('Member');
  const [mPhone, setMPhone] = useState('');
  const [mEmail, setMEmail] = useState('');
  const [mJoined, setMJoined] = useState(todayStr());
  const [mLoginId, setMLoginId] = useState('');
  const [mOpening, setMOpening] = useState('');
  const [mPayMethod, setMPayMethod] = useState<PaymentMethod>('Bank Transfer');
  const [mCreateLogin, setMCreateLogin] = useState(false);
  const [mTempPass, setMTempPass] = useState(genTempPassword());
  const [busy, setBusy] = useState(false);

  // Contribution form
  const actMems = activeMembers(state);
  const [cMid, setCMid] = useState('');
  const [cAmt, setCAmt] = useState('');
  const [cDate, setCDate] = useState(todayStr());
  const [cMethod, setCMethod] = useState<PaymentMethod>('UPI');
  const [cRef, setCRef] = useState('');
  const [cNote, setCNote] = useState('');
  const [cAllowDup, setCAllowDup] = useState(false);

  // Withdrawal form / confirm modal
  const [wMid, setWMid] = useState('');
  const [wAmt, setWAmt] = useState('');
  const [wDate, setWDate] = useState(todayStr());
  const [wNote, setWNote] = useState('');
  const [wAllowDup, setWAllowDup] = useState(false);
  const [wdConfirmOpen, setWdConfirmOpen] = useState(false);

  // Edit Member modal
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [provMember, setProvMember] = useState<Member | null>(null);
  const [provMode, setProvMode] = useState<'credentials' | 'invite'>('credentials');
  const [provPass, setProvPass] = useState(genTempPassword());
  const [provEmail, setProvEmail] = useState('');
  const [provLid, setProvLid] = useState('');
  const [removeTarget, setRemoveTarget] = useState<Member | null>(null);

  const own = calcOwnershipBreakdown(state);
  const totalUnits = calcTotalUnits(state);

  const filteredMembers = state.members.filter((m) =>
    filter === 'active' ? m.status !== 'removed' : filter === 'past' ? m.status === 'removed' : true,
  );

  const selectedContribMember = cMid || actMems[0]?.id || '';
  const selectedWdMember = isAdmin ? wMid || actMems[0]?.id || '' : myMember?.id || '';
  const wdMemObj = state.members.find((m) => m.id === selectedWdMember);
  const wdAvail = wdMemObj ? Math.max(0, calcMemberCashBalance(state, wdMemObj.id)) : 0;

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = mutateAddMember(
        state,
        {
          name: mName,
          role: mRole,
          joined: mJoined,
          phone: mPhone,
          email: mEmail,
          loginId: mLoginId || undefined,
          openingContribution: mOpening ? Number(mOpening) : 0,
          paymentMethod: mPayMethod,
        },
        userDoc?.name || 'Admin',
      );
      const ok = await commitMutation(res);
      if (ok && res.newMember) {
        if (mCreateLogin && cloudEnabled) {
          const prov = await provisionMemberAccount({
            member: res.newMember,
            loginId: res.newMember.loginId || genLoginId(res.newMember.name, state.members),
            phone: res.newMember.phone,
            email: res.newMember.email,
            tempPassword: mTempPass,
            role: mRole === 'Admin' ? 'admin' : 'member',
          });
          if (prov.card) setCreatedLoginCard(prov.card);
          else if (prov.error) toast(`Member added, but login failed: ${prov.error}`, 'warn');
        }
        setMName('');
        setMPhone('');
        setMEmail('');
        setMLoginId('');
        setMOpening('');
        setMCreateLogin(false);
        setMTempPass(genTempPassword());
      }
    } finally {
      setBusy(false);
    }
  };

  const handleContribution = async (e: FormEvent) => {
    e.preventDefault();
    const res = mutateContribution(
      state,
      {
        memberId: selectedContribMember,
        amount: Number(cAmt),
        date: cDate,
        paymentMethod: cMethod,
        reference: cRef,
        note: cNote,
        allowDup: cAllowDup,
      },
      userDoc?.name || 'Admin',
    );
    const ok = await commitMutation(res);
    if (ok) {
      setCAmt('');
      setCRef('');
      setCNote('');
      setCAllowDup(false);
    }
  };

  const handleWithdrawalSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const amt = Number(wAmt);
    if (!(amt > 0)) {
      toast('Enter a withdrawal amount above ₹0.', 'err');
      return;
    }
    if (!isAdmin) {
      const err = await requestMemberWithdrawal(amt, wDate, wNote);
      if (err) toast(err, 'err');
      else {
        setWAmt('');
        setWNote('');
      }
      return;
    }
    setWdConfirmOpen(true);
  };

  const confirmAdminWithdrawal = async () => {
    const res = mutateWithdrawal(
      state,
      {
        memberId: selectedWdMember,
        amount: Number(wAmt),
        date: wDate,
        note: wNote,
        allowDup: wAllowDup,
      },
      userDoc?.name || 'Admin',
    );
    const ok = await commitMutation(res);
    if (ok) {
      setWAmt('');
      setWNote('');
      setWAllowDup(false);
      setWdConfirmOpen(false);
    }
  };

  const handleRemoveMember = async () => {
    if (!removeTarget) return;
    const bal = calcMemberCashBalance(state, removeTarget.id);
    if (removeTarget.units > 1e-5 || bal > 1) {
      toast(`${removeTarget.name} still holds pool units or balance. Withdraw or transfer before removing.`, 'err');
      setRemoveTarget(null);
      return;
    }
    const next = {
      ...state,
      members: state.members.map((m) =>
        m.id === removeTarget.id
          ? { ...m, status: 'removed' as const, removedAt: new Date().toISOString() }
          : m,
      ),
    };
    await replaceState(next, 'REMOVE_MEMBER', `Removed member ${removeTarget.name}`, `${removeTarget.name} moved to Past members.`);
    setRemoveTarget(null);
  };

  const handleProvisionSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!provMember) return;
    setBusy(true);
    try {
      if (provMode === 'invite') {
        const res = await createEmailInvite({
          member: provMember,
          email: provEmail,
          loginId: provLid,
          role: provMember.role === 'Admin' ? 'admin' : 'member',
          invitedByUid: userDoc?.uid || '',
        });
        if (res.card) {
          setCreatedLoginCard(res.card);
          setProvMember(null);
          toast('Email invite created!', 'ok');
        } else toast(res.error || 'Invite failed.', 'err');
      } else {
        const res = await provisionMemberAccount({
          member: provMember,
          loginId: provLid,
          phone: provMember.phone,
          email: provEmail,
          tempPassword: provPass,
          role: provMember.role === 'Admin' ? 'admin' : 'member',
        });
        if (res.card) {
          setCreatedLoginCard(res.card);
          setProvMember(null);
          toast('Member login credentials provisioned!', 'ok');
        } else toast(res.error || 'Provisioning failed.', 'err');
      }
    } finally {
      setBusy(false);
    }
  };

  const saveMemberEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    const next = {
      ...state,
      members: state.members.map((m) => (m.id === editingMember.id ? editingMember : m)),
    };
    await replaceState(next, 'EDIT_MEMBER', `Updated member ${editingMember.name}`, 'Member details saved.');
    setEditingMember(null);
  };

  const subTabs = [
    { key: 'add' as const, label: 'Add Member', adminOnly: true },
    { key: 'accounts' as const, label: 'Member Accounts', adminOnly: true },
    { key: 'contrib' as const, label: 'Contributions & Withdrawals', adminOnly: false },
    { key: 'own' as const, label: 'Ownership (%)', adminOnly: false },
  ].filter((t) => !t.adminOnly || isAdmin);

  const activeSub = !isAdmin && (memSub === 'add' || memSub === 'accounts') ? 'contrib' : memSub;

  return (
    <div className="space-y-5">
      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-1.5">
        {subTabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setMemSub(t.key)}
            className={`rounded-xl px-3.5 py-2 text-[0.82rem] font-semibold transition-all ${
              activeSub === t.key
                ? 'bg-[var(--navy)] text-white shadow-xs'
                : 'text-[var(--muted)] hover:bg-[var(--soft)] hover:text-[var(--ink)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Created Login Credentials Ready Card */}
      {createdLoginCard && (
        <section className="rounded-2xl border border-emerald-500/35 bg-[var(--pos-bg)] p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 font-bold text-[var(--pos)]">
                <CheckCircle2 className="h-5 w-5" />
                <span>Account Ready for {createdLoginCard.name}</span>
              </div>
              <p className="mt-0.5 text-[0.8rem] text-[var(--ink-2)]">
                Share these login details securely with the member.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                className="tf-btn tf-btn-emerald tf-btn-sm"
                onClick={async () => {
                  const ok = await copyToClipboard(buildShareLoginMessage(createdLoginCard));
                  toast(ok ? 'Login details copied to clipboard!' : 'Copy failed.', ok ? 'ok' : 'err');
                }}
              >
                <Copy className="h-3.5 w-3.5" /> Copy Details
              </button>
              <button type="button" className="tf-btn tf-btn-ghost tf-btn-sm" onClick={() => setCreatedLoginCard(null)}>
                Dismiss
              </button>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-[var(--card)] p-2.5">
              <div className="text-[0.68rem] uppercase text-[var(--muted)]">Login ID</div>
              <div className="font-mono text-[0.88rem] font-bold">{createdLoginCard.loginId}</div>
            </div>
            {createdLoginCard.phone && (
              <div className="rounded-xl bg-[var(--card)] p-2.5">
                <div className="text-[0.68rem] uppercase text-[var(--muted)]">Mobile</div>
                <div className="font-mono text-[0.88rem] font-bold">{createdLoginCard.phone}</div>
              </div>
            )}
            {createdLoginCard.email && (
              <div className="rounded-xl bg-[var(--card)] p-2.5">
                <div className="text-[0.68rem] uppercase text-[var(--muted)]">Email</div>
                <div className="truncate text-[0.85rem] font-bold">{createdLoginCard.email}</div>
              </div>
            )}
            {createdLoginCard.pin && (
              <div className="rounded-xl bg-[var(--card)] p-2.5">
                <div className="text-[0.68rem] uppercase text-[var(--muted)]">Temp Password</div>
                <div className="font-mono text-[0.88rem] font-bold">{createdLoginCard.pin}</div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ADD MEMBER */}
      {activeSub === 'add' && isAdmin && (
        <SectionCard title="Add New Pool Member" subtitle="Register a member with an optional opening contribution and login credentials">
          <form onSubmit={handleAddMember} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Full Name *">
              <input className="tf-input" value={mName} onChange={(e) => setMName(e.target.value)} placeholder="e.g. Priya Nair" required />
            </Field>
            <Field label="Role">
              <select className="tf-input" value={mRole} onChange={(e) => setMRole(e.target.value as MemberRole)}>
                <option value="Member">Member</option>
                <option value="Treasurer">Treasurer</option>
                <option value="Admin">Admin</option>
              </select>
            </Field>
            <Field label="Date of Joining *">
              <input className="tf-input" type="date" value={mJoined} max={todayStr()} onChange={(e) => setMJoined(e.target.value)} required />
            </Field>
            <Field label="Mobile Number">
              <input className="tf-input" type="tel" value={mPhone} onChange={(e) => setMPhone(e.target.value)} placeholder="10-digit mobile number" />
            </Field>
            <Field label="Email Address (optional)">
              <input className="tf-input" type="email" value={mEmail} onChange={(e) => setMEmail(e.target.value)} placeholder="member@example.com" />
            </Field>
            <Field label="Custom Login ID (auto if blank)">
              <input
                className="tf-input uppercase"
                value={mLoginId}
                onChange={(e) => setMLoginId(e.target.value.toUpperCase())}
                placeholder="e.g. PRIYA402"
              />
            </Field>
            <Field label="Opening Contribution (₹)" hint="Leave blank or 0 to add contributions later">
              <input className="tf-input" type="number" min="0" step="any" value={mOpening} onChange={(e) => setMOpening(e.target.value)} placeholder="0" />
            </Field>
            <Field label="Payment Method">
              <select className="tf-input" value={mPayMethod} onChange={(e) => setMPayMethod(e.target.value as PaymentMethod)}>
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>{pm}</option>
                ))}
              </select>
            </Field>

            {cloudEnabled && (
              <div className="sm:col-span-2 lg:col-span-3 rounded-xl border border-[var(--line)] bg-[var(--soft)]/60 p-4 space-y-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-[0.86rem] font-semibold">
                  <input type="checkbox" checked={mCreateLogin} onChange={(e) => setMCreateLogin(e.target.checked)} className="h-4 w-4 accent-[var(--navy)]" />
                  <span>Provision Firebase Login credentials immediately</span>
                </label>
                {mCreateLogin && (
                  <div className="flex flex-wrap items-end gap-3">
                    <Field label="Temporary Password / 6-digit PIN" className="w-full sm:w-64">
                      <input className="tf-input font-mono" value={mTempPass} onChange={(e) => setMTempPass(e.target.value)} minLength={6} required />
                    </Field>
                    <button type="button" className="tf-btn tf-btn-ghost tf-btn-sm mb-0.5" onClick={() => setMTempPass(genTempPassword())}>
                      Regenerate PIN
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
              <button type="submit" disabled={busy} className="tf-btn tf-btn-primary">
                <UserPlus className="h-4 w-4" /> {busy ? 'Adding...' : 'Add Member'}
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      {/* MEMBER ACCOUNTS */}
      {activeSub === 'accounts' && isAdmin && (
        <SectionCard
          title="Member Directory & Accounts"
          subtitle="Manage member profiles, roles, login credentials, and status"
          action={
            <div className="inline-flex rounded-xl border border-[var(--line)] bg-[var(--soft)] p-0.5">
              {(['active', 'past', 'all'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilter(k)}
                  className={`rounded-[9px] px-3 py-1 text-[0.75rem] font-semibold capitalize ${
                    filter === k ? 'bg-[var(--card)] text-[var(--ink)] shadow-xs' : 'text-[var(--muted)]'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
          }
        >
          {filteredMembers.length ? (
            <div className="tf-table-wrap">
              <table className="tf-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Role</th>
                    <th>Login ID</th>
                    <th>Joined</th>
                    <th className="r">Net Contrib</th>
                    <th className="r">Cash Balance</th>
                    <th className="r">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMembers.map((m) => {
                    const bal = calcMemberCashBalance(state, m.id);
                    return (
                      <tr key={m.id}>
                        <td>
                          <div className="font-semibold text-[var(--ink)]">{m.name}</div>
                          <div className="text-[0.74rem] text-[var(--muted)]">
                            {[m.phone, m.email].filter(Boolean).join(' · ') || 'No contact info'}
                          </div>
                        </td>
                        <td>
                          <Badge tone={m.role === 'Admin' ? 'navy' : m.status === 'removed' ? 'neg' : 'neutral'}>
                            {m.status === 'removed' ? 'Removed' : m.role}
                          </Badge>
                        </td>
                        <td className="font-mono text-[0.8rem] font-semibold">{m.loginId || '—'}</td>
                        <td className="whitespace-nowrap text-[var(--muted)]">{fmtDateNice(m.joined)}</td>
                        <td className="r tabular-nums font-semibold">{fmtInr(m.contrib - m.wd)}</td>
                        <td className="r tabular-nums font-semibold text-[var(--pos)]">{fmtInr(Math.max(0, bal))}</td>
                        <td className="r">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setEditingMember({ ...m })}
                              className="tf-btn tf-btn-ghost tf-btn-sm px-2"
                              title="Edit member"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            {cloudEnabled && m.status !== 'removed' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setProvMember(m);
                                  setProvLid(m.loginId || genLoginId(m.name, state.members));
                                  setProvEmail(m.email || '');
                                  setProvPass(genTempPassword());
                                }}
                                className="tf-btn tf-btn-ghost tf-btn-sm px-2"
                                title="Provision login / invite"
                              >
                                <KeyRound className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {m.status !== 'removed' && (
                              <button
                                type="button"
                                onClick={() => setRemoveTarget(m)}
                                className="tf-btn tf-btn-danger-ghost tf-btn-sm px-2"
                                title="Remove member"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title="No members match this filter"
              description="Add members from the Add Member tab to populate the pool directory."
            />
          )}
        </SectionCard>
      )}

      {/* CONTRIBUTIONS & WITHDRAWALS */}
      {activeSub === 'contrib' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {isAdmin && (
              <SectionCard title="Record Contribution" subtitle="Adds capital, issues pool units at current NAV, and updates ownership %">
                {actMems.length ? (
                  <form onSubmit={handleContribution} className="space-y-3.5">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Field label="Member *">
                        <select className="tf-input" value={selectedContribMember} onChange={(e) => setCMid(e.target.value)}>
                          {actMems.map((m) => (
                            <option key={m.id} value={m.id}>{m.name}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Amount (₹) *">
                        <input className="tf-input" type="number" min="1" step="any" value={cAmt} onChange={(e) => setCAmt(e.target.value)} placeholder="e.g. 10000" required />
                      </Field>
                      <Field label="Contribution Date *">
                        <input className="tf-input" type="date" max={todayStr()} value={cDate} onChange={(e) => setCDate(e.target.value)} required />
                      </Field>
                      <Field label="Payment Method">
                        <select className="tf-input" value={cMethod} onChange={(e) => setCMethod(e.target.value as PaymentMethod)}>
                          {PAYMENT_METHODS.map((pm) => (
                            <option key={pm} value={pm}>{pm}</option>
                          ))}
                        </select>
                      </Field>
                    </div>
                    <Field label="Transaction Reference (UTR / Ref No.)">
                      <input className="tf-input" value={cRef} onChange={(e) => setCRef(e.target.value)} placeholder="Optional bank/UPI reference" />
                    </Field>
                    <Field label="Description / Note">
                      <input className="tf-input" value={cNote} onChange={(e) => setCNote(e.target.value)} placeholder="e.g. Monthly SIP pool contribution" />
                    </Field>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-[0.78rem] text-[var(--muted)]">
                        <input type="checkbox" checked={cAllowDup} onChange={(e) => setCAllowDup(e.target.checked)} className="h-4 w-4 accent-[var(--navy)]" />
                        <span>Allow duplicate on same date</span>
                      </label>
                      <button type="submit" className="tf-btn tf-btn-emerald">
                        <Plus className="h-4 w-4" /> Record Contribution
                      </button>
                    </div>
                  </form>
                ) : (
                  <EmptyState icon={<Users className="h-5 w-5" />} title="Add a member first" description="You need at least one active member before recording contributions." />
                )}
              </SectionCard>
            )}

            <SectionCard
              title={isAdmin ? 'Process Cash Withdrawal' : 'Request Cash Withdrawal'}
              subtitle={
                isAdmin
                  ? 'Validates member available cash balance and prevents duplicates'
                  : 'Submit a withdrawal request for administrator verification'
              }
            >
              {(isAdmin ? actMems.length > 0 : !!myMember) ? (
                <form onSubmit={handleWithdrawalSubmit} className="space-y-3.5">
                  {isAdmin && (
                    <Field label="Member *">
                      <select className="tf-input" value={selectedWdMember} onChange={(e) => setWMid(e.target.value)}>
                        {actMems.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} (Avail: {fmtInr(Math.max(0, calcMemberCashBalance(state, m.id)))})
                          </option>
                        ))}
                      </select>
                    </Field>
                  )}
                  <div className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--soft)]/60 px-3.5 py-2.5 text-[0.82rem]">
                    <span className="text-[var(--muted)]">Available cash balance</span>
                    <strong className="tabular-nums text-[var(--pos)]">{fmtInr2(wdAvail)}</strong>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label="Withdrawal Amount (₹) *">
                      <input className="tf-input" type="number" min="1" step="any" value={wAmt} onChange={(e) => setWAmt(e.target.value)} placeholder="e.g. 5000" required />
                    </Field>
                    <Field label="Date *">
                      <input className="tf-input" type="date" max={todayStr()} value={wDate} onChange={(e) => setWDate(e.target.value)} required />
                    </Field>
                  </div>
                  <Field label="Note / Reason">
                    <input className="tf-input" value={wNote} onChange={(e) => setWNote(e.target.value)} placeholder="Optional withdrawal note" />
                  </Field>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {isAdmin ? (
                      <label className="inline-flex cursor-pointer items-center gap-2 text-[0.78rem] text-[var(--muted)]">
                        <input type="checkbox" checked={wAllowDup} onChange={(e) => setWAllowDup(e.target.checked)} className="h-4 w-4 accent-[var(--navy)]" />
                        <span>Allow duplicate</span>
                      </label>
                    ) : <span />}
                    <button type="submit" className="tf-btn tf-btn-primary">
                      <Wallet className="h-4 w-4" /> {isAdmin ? 'Review & Withdraw' : 'Submit Request'}
                    </button>
                  </div>
                </form>
              ) : (
                <EmptyState icon={<Wallet className="h-5 w-5" />} title="No linked member profile" description="Link your account to a member profile to request withdrawals." />
              )}
            </SectionCard>
          </div>

          {/* Withdrawal Requests Queue */}
          {(state.withdrawalRequests || []).length > 0 && (
            <SectionCard title="Withdrawal Requests" subtitle="Track member requests and administrator approvals">
              <div className="tf-table-wrap">
                <table className="tf-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Member</th>
                      <th className="r">Amount</th>
                      <th>Status</th>
                      <th>Note</th>
                      {isAdmin && <th className="r">Action</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {state.withdrawalRequests.map((r) => (
                      <tr key={r.id}>
                        <td className="whitespace-nowrap text-[var(--muted)]">{fmtDateNice(r.date)}</td>
                        <td className="font-semibold">{r.memberName}</td>
                        <td className="r font-bold tabular-nums">{fmtInr2(r.amount)}</td>
                        <td>
                          <Badge tone={r.status === 'completed' ? 'pos' : r.status === 'rejected' ? 'neg' : 'warn'}>
                            {r.status}
                          </Badge>
                        </td>
                        <td className="text-[var(--muted)]">{r.note || '—'}</td>
                        {isAdmin && (
                          <td className="r">
                            {r.status === 'pending' && (
                              <div className="inline-flex gap-1.5">
                                <button
                                  type="button"
                                  className="tf-btn tf-btn-emerald tf-btn-sm"
                                  onClick={() => processWithdrawalRequest(r, true)}
                                >
                                  <Check className="h-3.5 w-3.5" /> Approve
                                </button>
                                <button
                                  type="button"
                                  className="tf-btn tf-btn-danger-ghost tf-btn-sm"
                                  onClick={() => processWithdrawalRequest(r, false, 'Declined by administrator')}
                                >
                                  <XCircle className="h-3.5 w-3.5" /> Reject
                                </button>
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          )}

          {/* Member-wise Contribution Summary */}
          <SectionCard title="Member-wise Contribution History Summary" subtitle="Total contributions, withdrawals, net capital, and cash balance">
            <div className="tf-table-wrap">
              <table className="tf-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th className="r">Contributions</th>
                    <th className="r">Withdrawals</th>
                    <th className="r">Net Capital</th>
                    <th className="r">Ownership %</th>
                    <th className="r">Cash Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {own.rows.map((r) => {
                    const m = state.members.find((x) => x.id === r.id);
                    return (
                      <tr key={r.id}>
                        <td className="font-semibold">{r.name}</td>
                        <td className="r tabular-nums text-[var(--pos)]">{fmtInr(m?.contrib || 0)}</td>
                        <td className="r tabular-nums text-[var(--warn)]">{fmtInr(m?.wd || 0)}</td>
                        <td className="r tabular-nums font-bold">{fmtInr(r.eligibleContrib)}</td>
                        <td className="r tabular-nums font-bold">{r.contribOwnershipPct.toFixed(2)}%</td>
                        <td className="r tabular-nums">{fmtInr(Math.max(0, r.cashBalance))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      )}

      {/* OWNERSHIP (%) */}
      {activeSub === 'own' && (
        <SectionCard
          title="Ownership Percentage Breakdown"
          subtitle="Formula: (Member Eligible Contribution ÷ Total Eligible Pool Contributions) × 100 — rounded cleanly to sum 100.00%"
        >
          {own.rows.length ? (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[var(--line)] bg-[var(--soft)]/60 p-3.5">
                  <div className="text-[0.72rem] uppercase text-[var(--muted)]">Total Eligible Contributions</div>
                  <div className="mt-1 text-[1.25rem] font-extrabold tabular-nums">{fmtInr(own.totalEligibleContrib)}</div>
                </div>
                <div className="rounded-xl border border-[var(--line)] bg-[var(--soft)]/60 p-3.5">
                  <div className="text-[0.72rem] uppercase text-[var(--muted)]">Live Holdings Value</div>
                  <div className="mt-1 text-[1.25rem] font-extrabold tabular-nums">{fmtInr(own.totalHoldingsValue)}</div>
                </div>
                <div className="rounded-xl border border-[var(--line)] bg-[var(--soft)]/60 p-3.5">
                  <div className="text-[0.72rem] uppercase text-[var(--muted)]">Total Pool Units</div>
                  <div className="mt-1 text-[1.25rem] font-extrabold tabular-nums">{totalUnits.toFixed(4)}</div>
                </div>
              </div>

              <div className="tf-table-wrap">
                <table className="tf-table">
                  <thead>
                    <tr>
                      <th>Member</th>
                      <th className="r">Eligible Contrib</th>
                      <th className="r">Contrib Share %</th>
                      <th className="r">Holdings Value</th>
                      <th className="r">Holdings Share %</th>
                      <th className="r">Portfolio Value</th>
                      <th className="r">P&amp;L</th>
                      <th className="r">Return %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {own.rows.map((r) => (
                      <tr key={r.id}>
                        <td>
                          <div className="flex items-center gap-2 font-semibold">
                            <span className="h-2.5 w-2.5 rounded-full" style={{ background: r.color }} />
                            <span>{r.name}</span>
                          </div>
                        </td>
                        <td className="r tabular-nums">{fmtInr(r.eligibleContrib)}</td>
                        <td className="r tabular-nums font-bold text-[var(--brand)]">{r.contribOwnershipPct.toFixed(2)}%</td>
                        <td className="r tabular-nums">{fmtInr(r.holdingsValue)}</td>
                        <td className="r tabular-nums font-semibold">{r.holdingsOwnershipPct.toFixed(2)}%</td>
                        <td className="r tabular-nums font-bold">{fmtInr(r.portfolioValue)}</td>
                        <td className={`r tabular-nums font-semibold ${r.profitLoss >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>
                          {r.profitLoss >= 0 ? '+' : ''}{fmtInr(r.profitLoss)}
                        </td>
                        <td className={`r tabular-nums font-bold ${(r.returnPct ?? 0) >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>
                          {fmtPct(r.returnPct, 2, true)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <EmptyState icon={<Users className="h-5 w-5" />} title="No ownership data yet" description="Add members and contributions to compute ownership shares." />
          )}
        </SectionCard>
      )}

      {/* Withdrawal Confirmation Modal */}
      <Modal
        open={wdConfirmOpen}
        onClose={() => setWdConfirmOpen(false)}
        title="Confirm Cash Withdrawal"
        subtitle="Verify balance impact before executing this withdrawal"
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 text-[0.84rem]">
            <div className="rounded-xl bg-[var(--soft)] p-3">
              <div className="text-[0.7rem] uppercase text-[var(--muted)]">Member</div>
              <div className="font-bold">{wdMemObj?.name}</div>
            </div>
            <div className="rounded-xl bg-[var(--soft)] p-3">
              <div className="text-[0.7rem] uppercase text-[var(--muted)]">Withdrawal</div>
              <div className="font-bold text-[var(--warn)] tabular-nums">{fmtInr2(Number(wAmt) || 0)}</div>
            </div>
            <div className="rounded-xl bg-[var(--soft)] p-3">
              <div className="text-[0.7rem] uppercase text-[var(--muted)]">Available Now</div>
              <div className="font-bold tabular-nums">{fmtInr2(wdAvail)}</div>
            </div>
            <div className="rounded-xl bg-[var(--soft)] p-3">
              <div className="text-[0.7rem] uppercase text-[var(--muted)]">Remaining After</div>
              <div className={`font-bold tabular-nums ${wdAvail - (Number(wAmt) || 0) >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>
                {fmtInr2(wdAvail - (Number(wAmt) || 0))}
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="tf-btn tf-btn-ghost" onClick={() => setWdConfirmOpen(false)}>Cancel</button>
            <button type="button" className="tf-btn tf-btn-primary" onClick={confirmAdminWithdrawal}>Confirm Withdrawal</button>
          </div>
        </div>
      </Modal>

      {/* Edit Member Modal */}
      <Modal
        open={!!editingMember}
        onClose={() => setEditingMember(null)}
        title="Edit Member Details"
        maxWidth="max-w-md"
      >
        {editingMember && (
          <form onSubmit={saveMemberEdit} className="space-y-3.5">
            <Field label="Full Name">
              <input className="tf-input" value={editingMember.name} onChange={(e) => setEditingMember({ ...editingMember, name: e.target.value })} required />
            </Field>
            <Field label="Role">
              <select className="tf-input" value={editingMember.role} onChange={(e) => setEditingMember({ ...editingMember, role: e.target.value as MemberRole })}>
                <option value="Member">Member</option>
                <option value="Treasurer">Treasurer</option>
                <option value="Admin">Admin</option>
              </select>
            </Field>
            <Field label="Mobile Number">
              <input className="tf-input" value={editingMember.phone || ''} onChange={(e) => setEditingMember({ ...editingMember, phone: e.target.value })} />
            </Field>
            <Field label="Email">
              <input className="tf-input" type="email" value={editingMember.email || ''} onChange={(e) => setEditingMember({ ...editingMember, email: e.target.value })} />
            </Field>
            <Field label="Joined Date">
              <input className="tf-input" type="date" value={editingMember.joined} onChange={(e) => setEditingMember({ ...editingMember, joined: e.target.value })} />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="tf-btn tf-btn-ghost" onClick={() => setEditingMember(null)}>Cancel</button>
              <button type="submit" className="tf-btn tf-btn-primary">Save Changes</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Provision Login Modal */}
      <Modal
        open={!!provMember}
        onClose={() => setProvMember(null)}
        title={`Access for ${provMember?.name || ''}`}
        subtitle="Create instant Login ID credentials or send an email invite"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleProvisionSubmit} className="space-y-4">
          <div className="inline-flex w-full rounded-xl border border-[var(--line)] bg-[var(--soft)] p-0.5">
            <button type="button" onClick={() => setProvMode('credentials')} className={`flex-1 rounded-[9px] py-1.5 text-[0.78rem] font-semibold ${provMode === 'credentials' ? 'bg-[var(--card)] shadow-xs' : 'text-[var(--muted)]'}`}>
              Login ID + Temp PIN
            </button>
            <button type="button" onClick={() => setProvMode('invite')} className={`flex-1 rounded-[9px] py-1.5 text-[0.78rem] font-semibold ${provMode === 'invite' ? 'bg-[var(--card)] shadow-xs' : 'text-[var(--muted)]'}`}>
              Email Invite
            </button>
          </div>
          <Field label="Login ID">
            <input className="tf-input uppercase font-mono" value={provLid} onChange={(e) => setProvLid(e.target.value.toUpperCase())} required />
          </Field>
          <Field label={provMode === 'invite' ? 'Email Address *' : 'Email Address (optional)'}>
            <input className="tf-input" type="email" value={provEmail} onChange={(e) => setProvEmail(e.target.value)} required={provMode === 'invite'} />
          </Field>
          {provMode === 'credentials' && (
            <Field label="Temporary Password / 6-digit PIN">
              <div className="flex gap-2">
                <input className="tf-input font-mono" value={provPass} onChange={(e) => setProvPass(e.target.value)} minLength={6} required />
                <button type="button" className="tf-btn tf-btn-ghost shrink-0" onClick={() => setProvPass(genTempPassword())}>New</button>
              </div>
            </Field>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="tf-btn tf-btn-ghost" onClick={() => setProvMember(null)}>Cancel</button>
            <button type="submit" disabled={busy} className="tf-btn tf-btn-primary">
              {busy ? 'Creating...' : provMode === 'invite' ? 'Create Invite' : 'Provision Account'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirm Remove Member */}
      <Modal
        open={!!removeTarget}
        onClose={() => setRemoveTarget(null)}
        title={`Remove ${removeTarget?.name || ''}?`}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-[0.86rem] text-[var(--muted)]">
            {removeTarget?.name} will be moved to the <strong>Past</strong> filter so historical transactions stay intact. Members with active units or cash balance cannot be removed until settled.
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" className="tf-btn tf-btn-ghost" onClick={() => setRemoveTarget(null)}>Cancel</button>
            <button type="button" className="tf-btn tf-btn-danger" onClick={handleRemoveMember}>Confirm Remove</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
