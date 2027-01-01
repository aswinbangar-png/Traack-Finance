import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { DEFAULT_NOTIF_PREFS, DEFAULT_POOL_SETTINGS, STORAGE_KEYS } from '../lib/constants';
import { auth, db, isFirebaseConfigured } from '../lib/firebase';
import {
  clearAllAuditLogs,
  clearAllNotificationsCloud,
  deleteCloudBackup,
  saveCloudBackup,
  savePoolSettingsDoc,
  saveUserSettingsPatch,
  submitWithdrawalRequest,
  subscribeToPoolData,
  syncPoolDiffToFirestore,
  updateWithdrawalRequestStatus,
  writeAuditLog,
  writeNotification,
} from '../lib/firestoreService';
import { mutateWithdrawal, normalizeImportedState, type MutationResult } from '../lib/calculations';
import { makeId, todayStr } from '../lib/format';
import { signOutUser } from '../lib/authService';
import type {
  AppNotification,
  AuditLog,
  BackupSnapshot,
  CreatedLoginCard,
  Member,
  NavTab,
  NotificationPrefs,
  PoolSettings,
  PoolState,
  ToastMessage,
  UserDoc,
  WithdrawalRequest,
} from '../types';

function emptyState(): PoolState {
  return {
    members: [],
    assets: [],
    cash: 0,
    txns: [],
    pl: [],
    nm: [],
    withdrawalRequests: [],
    settings: { ...DEFAULT_POOL_SETTINGS },
  };
}

function loadLocalPool(): PoolState {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.poolState);
    if (!raw) return emptyState();
    const parsed = normalizeImportedState(JSON.parse(raw));
    return parsed || emptyState();
  } catch {
    return emptyState();
  }
}

interface NotifLocalState {
  readIds: string[];
  clearedIds: string[];
  clearedBeforeMs: number;
}

function loadNotifLocal(): NotifLocalState {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.notifState);
    if (raw) return JSON.parse(raw) as NotifLocalState;
  } catch {
    // ignore
  }
  return { readIds: [], clearedIds: [], clearedBeforeMs: 0 };
}

interface AppContextValue {
  // Environment & Auth
  cloudEnabled: boolean;
  authLoading: boolean;
  userDoc: UserDoc | null;
  setUserDoc: (u: UserDoc | null) => void;
  isAdmin: boolean;
  myMember: Member | null;
  syncStatus: 'cloud' | 'syncing' | 'local' | 'error';
  syncError: string;
  cloudUsers: UserDoc[];
  logout: () => Promise<void>;

  // Pool State
  state: PoolState;
  commitMutation: (res: MutationResult, okMessage?: string) => Promise<boolean>;
  replaceState: (next: PoolState, action: string, summary: string, okMessage?: string) => Promise<void>;
  updatePoolSettings: (settings: Partial<PoolSettings>) => Promise<void>;
  canUndo: boolean;
  canRedo: boolean;
  undo: () => Promise<void>;
  redo: () => Promise<void>;

  // Navigation & Modals
  tab: NavTab;
  setTab: (t: NavTab) => void;
  memSub: 'add' | 'accounts' | 'contrib' | 'own';
  setMemSub: (s: 'add' | 'accounts' | 'contrib' | 'own') => void;
  txnSub: 'all' | 'brk' | 'dist';
  setTxnSub: (s: 'all' | 'brk' | 'dist') => void;
  openStmt: boolean;
  setOpenStmt: (v: boolean) => void;
  openNotifs: boolean;
  setOpenNotifs: (v: boolean) => void;
  openAudit: boolean;
  setOpenAudit: (v: boolean) => void;
  openBackup: boolean;
  setOpenBackup: (v: boolean) => void;
  openTour: boolean;
  setOpenTour: (v: boolean) => void;
  openChangePw: boolean;
  setOpenChangePw: (v: boolean) => void;
  createdLoginCard: CreatedLoginCard | null;
  setCreatedLoginCard: (c: CreatedLoginCard | null) => void;

  // Notifications, Logs, Backups, Withdrawals
  notifications: AppNotification[];
  unreadCount: number;
  notifPrefs: NotificationPrefs;
  updateNotifPrefs: (prefs: NotificationPrefs) => Promise<void>;
  markAllNotifsRead: () => void;
  markNotifRead: (id: string) => void;
  sendAnnouncement: (title: string, message: string, targetTab?: NavTab) => Promise<void>;
  clearNotifications: () => Promise<void>;

  auditLogs: AuditLog[];
  clearAuditLogs: () => Promise<void>;

  backups: BackupSnapshot[];
  createBackup: (label: string) => Promise<void>;
  restoreBackup: (snap: BackupSnapshot) => Promise<void>;
  removeBackup: (id: string) => Promise<void>;

  requestMemberWithdrawal: (amount: number, date: string, note: string) => Promise<string | null>;
  processWithdrawalRequest: (req: WithdrawalRequest, approve: boolean, reason?: string) => Promise<string | null>;

  // Toasts
  toasts: ToastMessage[];
  toast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;

  // Guided Tour
  completeTour: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const cloudEnabled = isFirebaseConfigured && !!auth && !!db;
  const [authLoading, setAuthLoading] = useState(cloudEnabled);
  const [userDoc, setUserDoc] = useState<UserDoc | null>(
    cloudEnabled
      ? null
      : {
          uid: 'local_admin',
          name: 'Local Admin',
          email: '',
          authEmail: '',
          phone: '',
          loginId: 'LOCAL',
          role: 'admin',
          status: 'active',
          notificationPrefs: DEFAULT_NOTIF_PREFS,
        },
  );
  const [state, setState] = useState<PoolState>(() => (cloudEnabled ? emptyState() : loadLocalPool()));
  const stateRef = useRef(state);
  stateRef.current = state;

  const [syncStatus, setSyncStatus] = useState<'cloud' | 'syncing' | 'local' | 'error'>(
    cloudEnabled ? 'syncing' : 'local',
  );
  const [syncError, setSyncError] = useState('');

  const [history, setHistory] = useState<PoolState[]>([]);
  const [future, setFuture] = useState<PoolState[]>([]);

  const [tab, setTab] = useState<NavTab>('dash');
  const [memSub, setMemSub] = useState<'add' | 'accounts' | 'contrib' | 'own'>('add');
  const [txnSub, setTxnSub] = useState<'all' | 'brk' | 'dist'>('all');

  const [openStmt, setOpenStmt] = useState(false);
  const [openNotifs, setOpenNotifs] = useState(false);
  const [openAudit, setOpenAudit] = useState(false);
  const [openBackup, setOpenBackup] = useState(false);
  const [openTour, setOpenTour] = useState(false);
  const [openChangePw, setOpenChangePw] = useState(false);
  const [createdLoginCard, setCreatedLoginCard] = useState<CreatedLoginCard | null>(null);

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notifLocal, setNotifLocal] = useState<NotifLocalState>(loadNotifLocal);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [backups, setBackups] = useState<BackupSnapshot[]>([]);
  const [cloudUsers, setCloudUsers] = useState<UserDoc[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const toast = useCallback((text: string, tone: ToastMessage['tone'] = 'ok') => {
    const id = makeId('tst');
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    if (tone !== 'err') {
      setTimeout(() => {
        setToasts((prev) => prev.filter((x) => x.id !== id));
      }, 4200);
    }
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((x) => x.id !== id));
  }, []);

  // Persist local mode pool state
  useEffect(() => {
    if (!cloudEnabled) {
      try {
        localStorage.setItem(STORAGE_KEYS.poolState, JSON.stringify(state));
      } catch {
        // ignore quota errors
      }
    }
  }, [cloudEnabled, state]);

  // Persist notification read/clear state
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.notifState, JSON.stringify(notifLocal));
    } catch {
      // ignore
    }
  }, [notifLocal]);

  // Firebase Auth listener
  useEffect(() => {
    if (!cloudEnabled || !auth || !db) return;
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUserDoc(null);
        setAuthLoading(false);
        return;
      }
      try {
        const snap = await getDoc(doc(db!, 'users', fbUser.uid));
        if (snap.exists()) {
          const data = snap.data() as UserDoc;
          if (data.status === 'disabled') {
            await signOutUser();
            setUserDoc(null);
          } else {
            setUserDoc(data);
          }
        } else {
          setUserDoc(null);
        }
      } catch {
        setUserDoc(null);
      } finally {
        setAuthLoading(false);
      }
    });
    return () => unsub();
  }, [cloudEnabled]);

  // Real-time Firestore subscriptions
  useEffect(() => {
    if (!cloudEnabled || !userDoc) return;
    setSyncStatus('syncing');
    const unsub = subscribeToPoolData({
      uid: userDoc.uid,
      role: userDoc.role,
      memberId: userDoc.memberId,
      onStatePartial: (patch) => {
        setState((prev) => ({ ...prev, ...patch }));
        setSyncStatus('cloud');
        setSyncError('');
      },
      onNotifications: setNotifications,
      onAuditLogs: setAuditLogs,
      onBackups: setBackups,
      onUsers: setCloudUsers,
      onError: (err) => {
        setSyncError(err);
        setSyncStatus('error');
      },
    });
    return () => unsub();
  }, [cloudEnabled, userDoc?.uid, userDoc?.role, userDoc?.memberId]);

  const isAdmin = userDoc?.role === 'admin' && userDoc?.status === 'active';

  const myMember = useMemo(() => {
    if (!userDoc) return null;
    return (
      state.members.find((m) => m.id === userDoc.memberId) ||
      state.members.find((m) => m.linkedUid === userDoc.uid) ||
      state.members.find((m) => m.name.toLowerCase() === userDoc.name.toLowerCase()) ||
      null
    );
  }, [state.members, userDoc]);

  const pushLocalAudit = useCallback(
    (action: string, summary: string) => {
      const now = Date.now();
      setAuditLogs((prev) => [
        {
          id: makeId('log'),
          action,
          summary,
          actorUid: userDoc?.uid || 'local_admin',
          actorName: userDoc?.name || 'Admin',
          timestamp: new Date(now).toISOString(),
          timestampMs: now,
        },
        ...prev.slice(0, 299),
      ]);
    },
    [userDoc?.uid, userDoc?.name],
  );

  const pushLocalNotif = useCallback(
    (n: Omit<AppNotification, 'id' | 'createdAt' | 'createdAtMs'>) => {
      const now = Date.now();
      setNotifications((prev) => [
        {
          ...n,
          id: makeId('ntf'),
          createdAt: new Date(now).toISOString(),
          createdAtMs: now,
        },
        ...prev,
      ]);
    },
    [],
  );

  const commitMutation = useCallback(
    async (res: MutationResult, okMessage?: string): Promise<boolean> => {
      if (res.error || !res.nextState) {
        toast(res.error || 'Operation failed.', res.duplicate ? 'warn' : 'err');
        return false;
      }
      if (!isAdmin) {
        toast('Only administrators can modify financial records.', 'err');
        return false;
      }
      const prev = stateRef.current;
      const next = res.nextState;
      setHistory((h) => [...h.slice(-24), prev]);
      setFuture([]);
      setState(next);

      if (cloudEnabled) {
        setSyncStatus('syncing');
        try {
          await syncPoolDiffToFirestore(prev, next);
          await writeAuditLog({
            action: res.action || 'UPDATE',
            summary: res.summary || 'Updated pool records',
            actorUid: userDoc?.uid || 'admin',
            actorName: userDoc?.name || 'Admin',
            targetId: res.createdId,
          });
          if (res.notif) {
            await writeNotification({
              ...res.notif,
              targetUid: null,
              createdByName: userDoc?.name || 'Admin',
            });
          }
          setSyncStatus('cloud');
        } catch (err) {
          setSyncStatus('error');
          setSyncError(err instanceof Error ? err.message : 'Cloud sync error');
          toast('Saved locally, but cloud sync failed. Check permissions/network.', 'err');
          return false;
        }
      } else {
        if (res.summary) pushLocalAudit(res.action || 'UPDATE', res.summary);
        if (res.notif) pushLocalNotif({ ...res.notif, createdByName: userDoc?.name || 'Admin' });
      }

      if (okMessage || res.summary) toast(okMessage || res.summary || 'Saved.', 'ok');
      return true;
    },
    [cloudEnabled, isAdmin, pushLocalAudit, pushLocalNotif, toast, userDoc?.name, userDoc?.uid],
  );

  const replaceState = useCallback(
    async (next: PoolState, action: string, summary: string, okMessage?: string) => {
      const prev = stateRef.current;
      setHistory((h) => [...h.slice(-24), prev]);
      setFuture([]);
      setState(next);
      if (cloudEnabled) {
        await syncPoolDiffToFirestore(prev, next);
        await writeAuditLog({
          action,
          summary,
          actorUid: userDoc?.uid || 'admin',
          actorName: userDoc?.name || 'Admin',
        });
      } else {
        pushLocalAudit(action, summary);
      }
      if (okMessage) toast(okMessage, 'ok');
    },
    [cloudEnabled, pushLocalAudit, toast, userDoc?.name, userDoc?.uid],
  );

  const updatePoolSettings = useCallback(
    async (patch: Partial<PoolSettings>) => {
      const nextSettings = { ...stateRef.current.settings, ...patch, updatedAt: new Date().toISOString() };
      const next = { ...stateRef.current, settings: nextSettings };
      setState(next);
      if (cloudEnabled) {
        await savePoolSettingsDoc(nextSettings, next.cash);
        await writeAuditLog({
          action: 'UPDATE_SETTINGS',
          summary: `Updated pool settings (${nextSettings.poolName})`,
          actorUid: userDoc?.uid || 'admin',
          actorName: userDoc?.name || 'Admin',
        });
      } else {
        pushLocalAudit('UPDATE_SETTINGS', `Updated pool settings (${nextSettings.poolName})`);
      }
      toast('Pool settings updated.', 'ok');
    },
    [cloudEnabled, pushLocalAudit, toast, userDoc?.name, userDoc?.uid],
  );

  const undo = useCallback(async () => {
    if (!history.length) return;
    const prev = history[history.length - 1];
    const cur = stateRef.current;
    setHistory((h) => h.slice(0, -1));
    setFuture((f) => [cur, ...f.slice(0, 24)]);
    setState(prev);
    if (cloudEnabled) await syncPoolDiffToFirestore(cur, prev);
    toast('Reverted last change.', 'info');
  }, [cloudEnabled, history, toast]);

  const redo = useCallback(async () => {
    if (!future.length) return;
    const next = future[0];
    const cur = stateRef.current;
    setFuture((f) => f.slice(1));
    setHistory((h) => [...h.slice(-24), cur]);
    setState(next);
    if (cloudEnabled) await syncPoolDiffToFirestore(cur, next);
    toast('Re-applied change.', 'info');
  }, [cloudEnabled, future, toast]);

  const visibleNotifications = useMemo(
    () =>
      notifications.filter(
        (n) =>
          (n.createdAtMs || 0) > notifLocal.clearedBeforeMs &&
          !notifLocal.clearedIds.includes(n.id),
      ),
    [notifications, notifLocal.clearedBeforeMs, notifLocal.clearedIds],
  );

  const unreadCount = useMemo(
    () => visibleNotifications.filter((n) => !notifLocal.readIds.includes(n.id)).length,
    [visibleNotifications, notifLocal.readIds],
  );

  const markNotifRead = useCallback((id: string) => {
    setNotifLocal((prev) =>
      prev.readIds.includes(id) ? prev : { ...prev, readIds: [...prev.readIds, id] },
    );
  }, []);

  const markAllNotifsRead = useCallback(() => {
    setNotifLocal((prev) => ({
      ...prev,
      readIds: Array.from(new Set([...prev.readIds, ...visibleNotifications.map((n) => n.id)])),
    }));
    toast('All notifications marked read.', 'ok');
  }, [visibleNotifications, toast]);

  const clearNotifications = useCallback(async () => {
    if (cloudEnabled && isAdmin) {
      await clearAllNotificationsCloud();
      setNotifications([]);
    }
    setNotifLocal({ readIds: [], clearedIds: [], clearedBeforeMs: Date.now() });
    if (!cloudEnabled) setNotifications([]);
    toast('Notifications cleared.', 'ok');
  }, [cloudEnabled, isAdmin, toast]);

  const sendAnnouncement = useCallback(
    async (title: string, message: string, targetTab: NavTab = 'dash') => {
      if (!isAdmin) return;
      const payload = {
        title: title.trim() || 'Announcement',
        message: message.trim(),
        category: 'announcements' as const,
        targetTab,
        targetUid: null,
        createdByName: userDoc?.name || 'Admin',
      };
      if (cloudEnabled) {
        await writeNotification(payload);
        await writeAuditLog({
          action: 'ANNOUNCEMENT',
          summary: `Sent announcement: ${payload.title}`,
          actorUid: userDoc?.uid || 'admin',
          actorName: userDoc?.name || 'Admin',
        });
      } else {
        pushLocalNotif(payload);
        pushLocalAudit('ANNOUNCEMENT', `Sent announcement: ${payload.title}`);
      }
      toast('Announcement published to members.', 'ok');
    },
    [cloudEnabled, isAdmin, pushLocalAudit, pushLocalNotif, toast, userDoc?.name, userDoc?.uid],
  );

  const clearAuditLogs = useCallback(async () => {
    if (cloudEnabled && isAdmin) await clearAllAuditLogs();
    setAuditLogs([]);
    toast('Audit log permanently cleared.', 'ok');
  }, [cloudEnabled, isAdmin, toast]);

  const createBackup = useCallback(
    async (label: string) => {
      const snap = await saveCloudBackup(label, stateRef.current, userDoc?.name || 'Admin');
      if (!cloudEnabled) setBackups((prev) => [snap, ...prev]);
      toast(`Backup "${snap.label}" created.`, 'ok');
    },
    [cloudEnabled, toast, userDoc?.name],
  );

  const restoreBackup = useCallback(
    async (snap: BackupSnapshot) => {
      const normalized = normalizeImportedState(snap.data);
      if (!normalized) {
        toast('Invalid backup snapshot.', 'err');
        return;
      }
      await replaceState(
        normalized,
        'RESTORE_BACKUP',
        `Restored backup "${snap.label}"`,
        `Restored "${snap.label}".`,
      );
    },
    [replaceState, toast],
  );

  const removeBackup = useCallback(
    async (id: string) => {
      if (cloudEnabled) await deleteCloudBackup(id);
      else setBackups((prev) => prev.filter((b) => b.id !== id));
      toast('Backup deleted.', 'ok');
    },
    [cloudEnabled, toast],
  );

  const notifPrefs = userDoc?.notificationPrefs || DEFAULT_NOTIF_PREFS;

  const updateNotifPrefs = useCallback(
    async (prefs: NotificationPrefs) => {
      if (!userDoc) return;
      const updated = { ...userDoc, notificationPrefs: prefs };
      setUserDoc(updated);
      if (cloudEnabled) await saveUserSettingsPatch(userDoc.uid, { notificationPrefs: prefs });
      toast('Notification preferences saved.', 'ok');
    },
    [cloudEnabled, toast, userDoc],
  );

  const requestMemberWithdrawal = useCallback(
    async (amount: number, date: string, note: string): Promise<string | null> => {
      if (!myMember || !userDoc) return 'Your user account is not linked to a pool member profile.';
      if (!(amount > 0)) return 'Enter a withdrawal amount above ₹0.';
      try {
        const req = await submitWithdrawalRequest({
          memberId: myMember.id,
          memberName: myMember.name,
          requestedByUid: userDoc.uid,
          amount,
          date: date || todayStr(),
          note,
        });
        if (!cloudEnabled) {
          setState((prev) => ({
            ...prev,
            withdrawalRequests: [req, ...(prev.withdrawalRequests || [])],
          }));
        }
        toast('Withdrawal request submitted for admin approval.', 'ok');
        return null;
      } catch (err) {
        return err instanceof Error ? err.message : 'Failed to submit withdrawal request.';
      }
    },
    [cloudEnabled, myMember, toast, userDoc],
  );

  const processWithdrawalRequest = useCallback(
    async (req: WithdrawalRequest, approve: boolean, reason?: string): Promise<string | null> => {
      if (!isAdmin) return 'Only administrators can process withdrawal requests.';
      if (approve) {
        const res = mutateWithdrawal(
          stateRef.current,
          { memberId: req.memberId, amount: req.amount, date: req.date, note: req.note || 'Approved request' },
          userDoc?.name || 'Admin',
        );
        const ok = await commitMutation(res, `Approved & executed withdrawal for ${req.memberName}.`);
        if (!ok) return res.error || 'Could not execute withdrawal.';
      }
      if (cloudEnabled) {
        await updateWithdrawalRequestStatus(
          req.id,
          approve ? 'completed' : 'rejected',
          userDoc?.name || 'Admin',
          reason,
        );
      } else {
        setState((prev) => ({
          ...prev,
          withdrawalRequests: prev.withdrawalRequests.map((r) =>
            r.id === req.id
              ? {
                  ...r,
                  status: approve ? 'completed' : 'rejected',
                  reviewedBy: userDoc?.name || 'Admin',
                  reviewedAt: new Date().toISOString(),
                  rejectionReason: reason,
                }
              : r,
          ),
        }));
      }
      if (!approve) toast(`Rejected withdrawal request from ${req.memberName}.`, 'info');
      return null;
    },
    [cloudEnabled, commitMutation, isAdmin, toast, userDoc?.name],
  );

  const completeTour = useCallback(async () => {
    setOpenTour(false);
    try {
      localStorage.setItem(STORAGE_KEYS.tourDone, '1');
    } catch {
      // ignore
    }
    if (cloudEnabled && userDoc && !userDoc.tourCompleted) {
      setUserDoc({ ...userDoc, tourCompleted: true });
      await saveUserSettingsPatch(userDoc.uid, { tourCompleted: true }).catch(() => {});
    }
  }, [cloudEnabled, userDoc]);

  const logout = useCallback(async () => {
    if (cloudEnabled) {
      await signOutUser();
      setUserDoc(null);
      setState(emptyState());
      setTab('dash');
      toast('Signed out securely.', 'info');
    } else {
      toast('Running in local mode — connect Firebase to enable multi-user sign-in.', 'info');
    }
  }, [cloudEnabled, toast]);

  return (
    <AppContext.Provider
      value={{
        cloudEnabled,
        authLoading,
        userDoc,
        setUserDoc,
        isAdmin,
        myMember,
        syncStatus,
        syncError,
        cloudUsers,
        logout,
        state,
        commitMutation,
        replaceState,
        updatePoolSettings,
        canUndo: history.length > 0,
        canRedo: future.length > 0,
        undo,
        redo,
        tab,
        setTab,
        memSub,
        setMemSub,
        txnSub,
        setTxnSub,
        openStmt,
        setOpenStmt,
        openNotifs,
        setOpenNotifs,
        openAudit,
        setOpenAudit,
        openBackup,
        setOpenBackup,
        openTour,
        setOpenTour,
        openChangePw,
        setOpenChangePw,
        createdLoginCard,
        setCreatedLoginCard,
        notifications: visibleNotifications,
        unreadCount,
        notifPrefs,
        updateNotifPrefs,
        markAllNotifsRead,
        markNotifRead,
        sendAnnouncement,
        clearNotifications,
        auditLogs,
        clearAuditLogs,
        backups,
        createBackup,
        restoreBackup,
        removeBackup,
        requestMemberWithdrawal,
        processWithdrawalRequest,
        toasts,
        toast,
        dismissToast,
        completeTour,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
