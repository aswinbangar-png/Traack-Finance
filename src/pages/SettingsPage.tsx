import { useState, type FormEvent } from 'react';
import {
  Bell,
  Cloud,
  DatabaseBackup,
  HelpCircle,
  KeyRound,
  LogOut,
  ScrollText,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { APP_NAME, APP_VERSION } from '../lib/constants';
import { getFirebaseProjectLabel, requestFcmToken } from '../lib/firebase';
import { registerPushTokenDoc, saveUserSettingsPatch } from '../lib/firestoreService';
import { Badge, Field, SectionCard } from '../components/ui/Primitives';
import { ThemeToggle } from '../components/ui/ThemeToggle';

export function SettingsPage() {
  const {
    state,
    userDoc,
    setUserDoc,
    isAdmin,
    cloudEnabled,
    notifPrefs,
    updateNotifPrefs,
    updatePoolSettings,
    setOpenChangePw,
    setOpenAudit,
    setOpenBackup,
    setOpenTour,
    logout,
    toast,
  } = useApp();

  const [displayName, setDisplayName] = useState(userDoc?.name || '');
  const [phone, setPhone] = useState(userDoc?.phone || '');
  const [poolName, setPoolName] = useState(state.settings.poolName);
  const [ltcgLimit, setLtcgLimit] = useState(String(state.settings.ltcgExemptionLimit || 125000));

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!userDoc) return;
    const updated = { ...userDoc, name: displayName.trim() || userDoc.name, phone: phone.trim() };
    setUserDoc(updated);
    if (cloudEnabled) {
      await saveUserSettingsPatch(userDoc.uid, { name: updated.name, phone: updated.phone });
    }
    toast('Profile saved.', 'ok');
  };

  const savePool = async (e: FormEvent) => {
    e.preventDefault();
    await updatePoolSettings({
      poolName: poolName.trim() || 'Traack Investment Pool',
      ltcgExemptionLimit: Math.max(0, Number(ltcgLimit) || 125000),
    });
  };

  const handleEnablePush = async () => {
    const res = await requestFcmToken();
    if (res.token && userDoc) {
      await registerPushTokenDoc(userDoc.uid, res.token);
      await updateNotifPrefs({ ...notifPrefs, pushEnabled: true });
      toast('Push notifications enabled!', 'ok');
    } else {
      toast(res.error || 'Could not enable push alerts.', 'warn');
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Profile */}
        <SectionCard title="User Profile" subtitle="Manage your display name, role details, and password">
          <form onSubmit={saveProfile} className="space-y-3.5">
            <div className="flex items-center gap-2">
              <Badge tone={isAdmin ? 'navy' : 'info'}>{isAdmin ? 'Administrator' : 'Member'}</Badge>
              {userDoc?.loginId && <Badge tone="neutral">ID: {userDoc.loginId}</Badge>}
            </div>
            <Field label="Display Name">
              <input className="tf-input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
            </Field>
            <Field label="Mobile Number">
              <input className="tf-input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </Field>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button type="submit" className="tf-btn tf-btn-primary">Save Profile</button>
              {cloudEnabled && (
                <button type="button" className="tf-btn tf-btn-ghost" onClick={() => setOpenChangePw(true)}>
                  <KeyRound className="h-4 w-4" /> Change Password
                </button>
              )}
            </div>
          </form>
        </SectionCard>

        {/* Appearance & Notifications */}
        <SectionCard title="Appearance & Notifications" subtitle="Customize theme preference and alert categories">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[0.86rem] font-bold">Theme Mode</div>
                <div className="text-[0.76rem] text-[var(--muted)]">Choose Light, Dark, or match system settings</div>
              </div>
              <ThemeToggle />
            </div>

            <div className="border-t border-[var(--line)] pt-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-[0.86rem]">
                  <Bell className="h-4 w-4" /> Alert Preferences
                </div>
                {cloudEnabled && (
                  <button type="button" className="tf-btn tf-btn-ghost tf-btn-sm" onClick={handleEnablePush}>
                    Enable FCM Push
                  </button>
                )}
              </div>
              {([
                { k: 'trades', l: 'Investment Buy/Sell Trades' },
                { k: 'contributions', l: 'Member Contributions' },
                { k: 'withdrawals', l: 'Withdrawals & Requests' },
                { k: 'transfers', l: 'Holding Transfers' },
                { k: 'announcements', l: 'Admin Announcements' },
              ] as const).map(({ k, l }) => (
                <label key={k} className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--soft)]/40 px-3.5 py-2 text-[0.83rem]">
                  <span>{l}</span>
                  <input
                    type="checkbox"
                    checked={notifPrefs[k]}
                    onChange={(e) => updateNotifPrefs({ ...notifPrefs, [k]: e.target.checked })}
                    className="h-4 w-4 accent-[var(--navy)]"
                  />
                </label>
              ))}
            </div>
          </div>
        </SectionCard>
      </div>

      {/* Admin Pool Settings */}
      {isAdmin && (
        <SectionCard title="Pool Configuration & Admin Tools" subtitle="Configure workspace branding, tax threshold, audit logs, and backups">
          <form onSubmit={savePool} className="grid grid-cols-1 gap-4 sm:grid-cols-3 mb-5">
            <Field label="Investment Pool Name">
              <input className="tf-input" value={poolName} onChange={(e) => setPoolName(e.target.value)} required />
            </Field>
            <Field label="Annual LTCG Exemption (₹)">
              <input className="tf-input" type="number" min="0" value={ltcgLimit} onChange={(e) => setLtcgLimit(e.target.value)} />
            </Field>
            <div className="flex items-end">
              <button type="submit" className="tf-btn tf-btn-primary w-full">Save Pool Settings</button>
            </div>
          </form>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button type="button" onClick={() => setOpenAudit(true)} className="flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--soft)]/50 p-3.5 text-left hover:bg-[var(--soft)]">
              <ScrollText className="h-5 w-5 text-[var(--brand)]" />
              <div>
                <div className="text-[0.86rem] font-bold">Audit Activity Log</div>
                <div className="text-[0.74rem] text-[var(--muted)]">Immutable admin action history</div>
              </div>
            </button>
            <button type="button" onClick={() => setOpenBackup(true)} className="flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--soft)]/50 p-3.5 text-left hover:bg-[var(--soft)]">
              <DatabaseBackup className="h-5 w-5 text-[var(--pos)]" />
              <div>
                <div className="text-[0.86rem] font-bold">Backups &amp; Thunai Import</div>
                <div className="text-[0.74rem] text-[var(--muted)]">Snapshot, export, or restore JSON</div>
              </div>
            </button>
            <button type="button" onClick={() => setOpenTour(true)} className="flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--soft)]/50 p-3.5 text-left hover:bg-[var(--soft)]">
              <HelpCircle className="h-5 w-5 text-[var(--warn)]" />
              <div>
                <div className="text-[0.86rem] font-bold">Guided Help Tour</div>
                <div className="text-[0.74rem] text-[var(--muted)]">Walk through key modules</div>
              </div>
            </button>
          </div>
        </SectionCard>
      )}

      {/* Firebase Connection & App Info */}
      <SectionCard title="Application & Cloud Status" subtitle={`${APP_NAME} v${APP_VERSION}`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 text-[0.83rem]">
            <div className="flex items-center gap-2 font-semibold">
              {cloudEnabled ? (
                <><Cloud className="h-4 w-4 text-[var(--pos)]" /> Connected to Firebase project: <code>{getFirebaseProjectLabel()}</code></>
              ) : (
                <><ShieldCheck className="h-4 w-4 text-[var(--warn)]" /> Running in Local Storage Mode (no <code>.env.local</code> Firebase keys detected)</>
              )}
            </div>
            <p className="text-[var(--muted)]">
              PWA installable · Decimal-safe INR ledger · Role-based Cloud Firestore security rules included in <code>firestore.rules</code>.
            </p>
          </div>
          {cloudEnabled && (
            <button type="button" onClick={logout} className="tf-btn tf-btn-danger-ghost">
              <LogOut className="h-4 w-4" /> Sign Out
            </button>
          )}
        </div>
      </SectionCard>
    </div>
  );
}
