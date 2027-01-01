import { useState, type FormEvent } from 'react';
import { Bell, CheckCheck, Megaphone, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { fmtDateTimeNice } from '../../lib/format';
import { Badge, EmptyState, Field, Modal, TripleConfirmModal } from '../ui/Primitives';

export function NotificationsModal() {
  const {
    openNotifs,
    setOpenNotifs,
    notifications,
    unreadCount,
    isAdmin,
    markAllNotifsRead,
    markNotifRead,
    sendAnnouncement,
    clearNotifications,
    setTab,
  } = useApp();

  const [annTitle, setAnnTitle] = useState('');
  const [annMsg, setAnnMsg] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const handlePublish = async (e: FormEvent) => {
    e.preventDefault();
    if (!annMsg.trim()) return;
    await sendAnnouncement(annTitle, annMsg, 'dash');
    setAnnTitle('');
    setAnnMsg('');
  };

  return (
    <>
      <Modal
        open={openNotifs}
        onClose={() => setOpenNotifs(false)}
        title="Notifications & Announcements"
        subtitle={`${unreadCount} unread alert${unreadCount === 1 ? '' : 's'}`}
        maxWidth="max-w-2xl"
        footer={
          <>
            <span className="text-[0.76rem] text-[var(--muted)]">{notifications.length} total notifications</span>
            <div className="flex gap-2">
              {notifications.length > 0 && (
                <button type="button" className="tf-btn tf-btn-danger-ghost tf-btn-sm" onClick={() => setConfirmClear(true)}>
                  <Trash2 className="h-3.5 w-3.5" /> Clear All
                </button>
              )}
              <button type="button" className="tf-btn tf-btn-primary tf-btn-sm" onClick={markAllNotifsRead}>
                <CheckCheck className="h-3.5 w-3.5" /> Mark All Read
              </button>
            </div>
          </>
        }
      >
        <div className="space-y-4">
          {isAdmin && (
            <form onSubmit={handlePublish} className="rounded-xl border border-[var(--line)] bg-[var(--soft)]/60 p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 text-[0.82rem] font-bold">
                <Megaphone className="h-4 w-4 text-[var(--brand)]" /> Broadcast Announcement to Members
              </div>
              <Field label="Title">
                <input className="tf-input min-h-[36px]" value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="e.g. Monthly SIP Reminder" />
              </Field>
              <Field label="Message *">
                <textarea className="tf-input min-h-[64px]" value={annMsg} onChange={(e) => setAnnMsg(e.target.value)} placeholder="Write announcement for all pool members..." required />
              </Field>
              <div className="flex justify-end">
                <button type="submit" className="tf-btn tf-btn-primary tf-btn-sm">Send Announcement</button>
              </div>
            </form>
          )}

          {notifications.length ? (
            <div className="space-y-2">
              {notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    markNotifRead(n.id);
                    if (n.targetTab) {
                      setTab(n.targetTab);
                      setOpenNotifs(false);
                    }
                  }}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--card)] p-3.5 text-left transition-colors hover:bg-[var(--hover)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge tone={n.category === 'announcements' ? 'navy' : n.category === 'contributions' ? 'pos' : n.category === 'withdrawals' ? 'warn' : 'info'}>
                        {n.category}
                      </Badge>
                      <span className="text-[0.86rem] font-bold">{n.title}</span>
                    </div>
                    <span className="text-[0.72rem] text-[var(--muted)]">{fmtDateTimeNice(n.createdAt)}</span>
                  </div>
                  <p className="mt-1.5 text-[0.82rem] text-[var(--muted)]">{n.message}</p>
                </button>
              ))}
            </div>
          ) : (
            <EmptyState icon={<Bell className="h-5 w-5" />} title="All caught up" description="Trades, contributions, withdrawals, transfers, and announcements appear here." />
          )}
        </div>
      </Modal>

      <TripleConfirmModal
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="Clear All Notifications?"
        warning="This permanently removes all visible notification history."
        safeNote="Your financial ledger, members, and holdings remain completely untouched."
        onConfirm={clearNotifications}
      />
    </>
  );
}
