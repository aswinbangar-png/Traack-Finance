import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';
import { DEFAULT_POOL_SETTINGS } from './constants';
import { makeId, round2 } from './format';
import { calcPoolValue } from './calculations';
import type {
  AppNotification,
  Asset,
  AuditLog,
  BackupSnapshot,
  Member,
  PlEntry,
  PoolSettings,
  PoolState,
  Transaction,
  UserDoc,
  WithdrawalRequest,
} from '../types';

function clean<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

/** Subscribe to real-time pool collections. Respects Firestore query rules for non-admin users. */
export function subscribeToPoolData(params: {
  uid: string;
  role: 'admin' | 'member';
  memberId?: string;
  onStatePartial: (patch: Partial<PoolState>) => void;
  onNotifications: (items: AppNotification[]) => void;
  onAuditLogs: (items: AuditLog[]) => void;
  onBackups: (items: BackupSnapshot[]) => void;
  onUsers: (items: UserDoc[]) => void;
  onError: (err: string) => void;
}): () => void {
  if (!db) return () => {};
  const unsubs: Unsubscribe[] = [];
  const handleErr = (label: string) => (e: Error) => {
    params.onError(`${label}: ${e.message}`);
  };

  unsubs.push(
    onSnapshot(
      doc(db, 'settings', 'pool'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          params.onStatePartial({
            cash: round2(Number(d.cash) || 0),
            settings: {
              ...DEFAULT_POOL_SETTINGS,
              poolName: String(d.poolName || DEFAULT_POOL_SETTINGS.poolName),
              ltcgExemptionLimit: Number(d.ltcgExemptionLimit) || 125000,
              updatedAt: d.updatedAt ? String(d.updatedAt) : undefined,
            },
          });
        }
      },
      handleErr('Settings sync'),
    ),
  );

  unsubs.push(
    onSnapshot(
      collection(db, 'members'),
      (snap) => {
        const members = snap.docs.map((d) => ({ ...(d.data() as Member), id: d.id }));
        members.sort((a, b) => a.name.localeCompare(b.name));
        params.onStatePartial({ members });
      },
      handleErr('Members sync'),
    ),
  );

  unsubs.push(
    onSnapshot(
      collection(db, 'investments'),
      (snap) => {
        const assets = snap.docs.map((d) => ({ ...(d.data() as Asset), id: d.id }));
        assets.sort((a, b) => a.name.localeCompare(b.name));
        params.onStatePartial({ assets });
      },
      handleErr('Investments sync'),
    ),
  );

  unsubs.push(
    onSnapshot(
      collection(db, 'transactions'),
      (snap) => {
        const txns = snap.docs.map((d) => ({ ...(d.data() as Transaction), id: d.id }));
        txns.sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : (b.seq || 0) - (a.seq || 0)));
        params.onStatePartial({ txns });
      },
      handleErr('Transactions sync'),
    ),
  );

  unsubs.push(
    onSnapshot(
      collection(db, 'plEntries'),
      (snap) => {
        const pl = snap.docs.map((d) => ({ ...(d.data() as PlEntry), id: d.id }));
        pl.sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0));
        params.onStatePartial({ pl });
      },
      handleErr('P&L sync'),
    ),
  );

  // Withdrawals: admin reads all, member queries only their own (matches firestore.rules)
  const wdQuery =
    params.role === 'admin'
      ? collection(db, 'withdrawals')
      : params.memberId
        ? query(collection(db, 'withdrawals'), where('memberId', '==', params.memberId))
        : query(collection(db, 'withdrawals'), where('requestedByUid', '==', params.uid));

  unsubs.push(
    onSnapshot(
      wdQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as WithdrawalRequest), id: d.id }));
        list.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
        params.onStatePartial({ withdrawalRequests: list });
      },
      handleErr('Withdrawals sync'),
    ),
  );

  // Notifications: admin sees all; member sees broadcast (targetUid == null)
  const notifQuery =
    params.role === 'admin'
      ? query(collection(db, 'notifications'), orderBy('createdAtMs', 'desc'))
      : query(collection(db, 'notifications'), where('targetUid', '==', null));

  unsubs.push(
    onSnapshot(
      notifQuery,
      (snap) => {
        const items = snap.docs.map((d) => ({ ...(d.data() as AppNotification), id: d.id }));
        items.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        params.onNotifications(items);
      },
      handleErr('Notifications sync'),
    ),
  );

  if (params.role === 'admin') {
    unsubs.push(
      onSnapshot(
        collection(db, 'auditLogs'),
        (snap) => {
          const items = snap.docs.map((d) => ({ ...(d.data() as AuditLog), id: d.id }));
          items.sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
          params.onAuditLogs(items.slice(0, 300));
        },
        handleErr('Audit logs sync'),
      ),
    );
    unsubs.push(
      onSnapshot(
        collection(db, 'backups'),
        (snap) => {
          const items = snap.docs.map((d) => ({ ...(d.data() as BackupSnapshot), id: d.id }));
          items.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
          params.onBackups(items);
        },
        handleErr('Backups sync'),
      ),
    );
    unsubs.push(
      onSnapshot(
        collection(db, 'users'),
        (snap) => {
          params.onUsers(snap.docs.map((d) => d.data() as UserDoc));
        },
        handleErr('Users sync'),
      ),
    );
  }

  return () => {
    for (const u of unsubs) {
      try {
        u();
      } catch {
        // ignore
      }
    }
  };
}

/** Commit state diffs atomically in a Firestore batch (chunks > 400 ops safely) */
export async function syncPoolDiffToFirestore(prev: PoolState, next: PoolState): Promise<void> {
  if (!db) return;
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
  const now = new Date().toISOString();

  if (
    prev.cash !== next.cash ||
    prev.settings.poolName !== next.settings.poolName ||
    prev.settings.ltcgExemptionLimit !== next.settings.ltcgExemptionLimit
  ) {
    ops.push((b) =>
      b.set(
        doc(db!, 'settings', 'pool'),
        clean({
          poolName: next.settings.poolName,
          currency: 'INR',
          cash: next.cash,
          ltcgExemptionLimit: next.settings.ltcgExemptionLimit,
          updatedAt: now,
        }),
        { merge: true },
      ),
    );
  }

  const diffCol = <T extends { id: string }>(
    colName: string,
    prevArr: T[],
    nextArr: T[],
    transform?: (item: T) => Record<string, unknown>,
  ) => {
    const prevMap = new Map(prevArr.map((x) => [x.id, JSON.stringify(x)]));
    const nextMap = new Map(nextArr.map((x) => [x.id, x]));
    for (const [id] of prevMap) {
      if (!nextMap.has(id)) {
        ops.push((b) => b.delete(doc(db!, colName, id)));
      }
    }
    for (const [id, item] of nextMap) {
      const json = JSON.stringify(item);
      if (prevMap.get(id) !== json) {
        const payload = clean(transform ? transform(item) : (item as unknown as Record<string, unknown>));
        ops.push((b) => b.set(doc(db!, colName, id), payload));
      }
    }
  };

  diffCol('members', prev.members, next.members);
  diffCol('investments', prev.assets, next.assets);
  diffCol('transactions', prev.txns, next.txns, (t) => ({
    ...t,
    date: t.d,
    amount: t.amt,
  }));
  diffCol('plEntries', prev.pl, next.pl, (p) => ({
    ...p,
    date: p.d,
  }));

  // Also mirror Contribution and Transfer docs into their dedicated collections
  const prevContribs = prev.txns.filter((t) => t.t === 'Contribution');
  const nextContribs = next.txns.filter((t) => t.t === 'Contribution');
  diffCol('contributions', prevContribs, nextContribs, (t) => ({
    id: t.id,
    memberId: t.mid || '',
    memberName: t.who,
    amount: t.amt,
    date: t.d,
    paymentMethod: t.paymentMethod || 'UPI',
    reference: t.reference || '',
    description: t.note || '',
  }));

  const prevXfers = prev.txns.filter((t) => t.t === 'Transfer');
  const nextXfers = next.txns.filter((t) => t.t === 'Transfer');
  diffCol('transfers', prevXfers, nextXfers, (t) => ({
    id: t.id,
    assetId: t.aid || '',
    assetName: t.assetName || t.who,
    fromMemberId: t.fromMemberId || '',
    toMemberId: t.toMemberId || '',
    fromMemberName: t.fromMemberName || '',
    toMemberName: t.toMemberName || '',
    qty: t.qty || t.q || 1,
    price: t.price || 0,
    totalValue: t.total || t.amt,
    date: t.d,
    mode: t.transferMode || 'current',
  }));

  // Execute in safe chunks of 400
  for (let i = 0; i < ops.length; i += 400) {
    const batch = writeBatch(db);
    for (const fn of ops.slice(i, i + 400)) fn(batch);
    await batch.commit();
  }
}

export async function writeAuditLog(log: Omit<AuditLog, 'id' | 'timestamp' | 'timestampMs'>): Promise<void> {
  if (!db) return;
  const id = makeId('log');
  const now = Date.now();
  await setDoc(doc(db, 'auditLogs', id), {
    id,
    ...clean(log),
    timestamp: new Date(now).toISOString(),
    timestampMs: now,
  });
}

export async function clearAllAuditLogs(): Promise<void> {
  if (!db) return;
  const snap = await getDocs(collection(db, 'auditLogs'));
  const docs = snap.docs;
  for (let i = 0; i < docs.length; i += 400) {
    const batch = writeBatch(db);
    docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
}

export async function writeNotification(
  n: Omit<AppNotification, 'id' | 'createdAt' | 'createdAtMs'>,
): Promise<void> {
  if (!db) return;
  const id = makeId('ntf');
  const now = Date.now();
  await setDoc(doc(db, 'notifications', id), {
    id,
    ...clean(n),
    targetUid: n.targetUid ?? null,
    createdAt: new Date(now).toISOString(),
    createdAtMs: now,
  });
}

export async function submitWithdrawalRequest(req: {
  memberId: string;
  memberName: string;
  requestedByUid: string;
  amount: number;
  date: string;
  note?: string;
}): Promise<WithdrawalRequest> {
  const id = makeId('wdr');
  const item: WithdrawalRequest = {
    id,
    memberId: req.memberId,
    memberName: req.memberName,
    requestedByUid: req.requestedByUid,
    amount: round2(req.amount),
    date: req.date,
    note: req.note || '',
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  if (db) {
    await setDoc(doc(db, 'withdrawals', id), {
      memberId: item.memberId,
      memberName: item.memberName,
      requestedByUid: item.requestedByUid,
      amount: item.amount,
      date: item.date,
      note: item.note,
      status: item.status,
      createdAt: item.createdAt,
    });
  }
  return item;
}

export async function updateWithdrawalRequestStatus(
  id: string,
  status: 'approved' | 'completed' | 'rejected',
  reviewedBy: string,
  rejectionReason?: string,
): Promise<void> {
  if (!db) return;
  await updateDoc(doc(db, 'withdrawals', id), clean({
    status,
    reviewedBy,
    reviewedAt: new Date().toISOString(),
    rejectionReason: rejectionReason || '',
  }));
}

export async function saveCloudBackup(label: string, state: PoolState, createdByName: string): Promise<BackupSnapshot> {
  const id = makeId('bkp');
  const now = Date.now();
  const snap: BackupSnapshot = {
    id,
    label: label.trim() || `Snapshot ${new Date(now).toLocaleDateString('en-IN')}`,
    createdAt: new Date(now).toISOString(),
    createdAtMs: now,
    createdByName,
    schemaVersion: '2.0.0',
    stats: {
      members: state.members.length,
      assets: state.assets.length,
      txns: state.txns.length,
      pl: state.pl.length,
      poolValue: calcPoolValue(state),
    },
    data: clean(state),
  };
  if (db) {
    await setDoc(doc(db, 'backups', id), snap);
  }
  return snap;
}

export async function deleteCloudBackup(id: string): Promise<void> {
  if (!db) return;
  await deleteDoc(doc(db, 'backups', id));
}

export async function saveUserSettingsPatch(uid: string, patch: Partial<UserDoc>): Promise<void> {
  if (!db) return;
  await updateDoc(doc(db, 'users', uid), clean({
    ...patch,
    updatedAt: new Date().toISOString(),
  }));
}

export async function savePoolSettingsDoc(settings: PoolSettings, cash: number): Promise<void> {
  if (!db) return;
  await setDoc(
    doc(db, 'settings', 'pool'),
    clean({
      ...settings,
      cash,
      updatedAt: new Date().toISOString(),
    }),
    { merge: true },
  );
}

export async function registerPushTokenDoc(uid: string, token: string): Promise<void> {
  if (!db) return;
  const hash = token.slice(-16).replace(/[^A-Za-z0-9]/g, '');
  await setDoc(doc(db, 'pushDevices', `${uid}_${hash}`), {
    uid,
    token,
    platform: typeof navigator !== 'undefined' ? navigator.platform || 'web' : 'web',
    updatedAt: new Date().toISOString(),
  });
}

export async function clearAllNotificationsCloud(): Promise<void> {
  if (!db) return;
  const snap = await getDocs(collection(db, 'notifications'));
  const docs = snap.docs;
  for (let i = 0; i < docs.length; i += 400) {
    const batch = writeBatch(db);
    docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
}
