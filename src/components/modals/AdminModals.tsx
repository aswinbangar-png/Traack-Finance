import { useState, type ChangeEvent } from 'react';
import { Download, RotateCcw, Save, ScrollText, Trash2, Upload } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { normalizeImportedState } from '../../lib/calculations';
import { csvEscape, downloadFile, fmtDateTimeNice, fmtInr } from '../../lib/format';
import { Badge, EmptyState, Modal, TripleConfirmModal } from '../ui/Primitives';

export function AuditLogModal() {
  const { openAudit, setOpenAudit, auditLogs, clearAuditLogs } = useApp();
  const [confirmClear, setConfirmClear] = useState(false);

  const exportCsv = () => {
    const headers = ['Timestamp', 'Action', 'Actor', 'Summary'];
    const rows = auditLogs.map((l) => [l.timestamp, l.action, l.actorName, l.summary]);
    const csv = [headers, ...rows].map((r) => r.map(csvEscape).join(',')).join('\n');
    downloadFile('traack-audit-logs.csv', csv, 'text/csv;charset=utf-8');
  };

  return (
    <>
      <Modal
        open={openAudit}
        onClose={() => setOpenAudit(false)}
        title="Administrator Audit Log"
        subtitle="Immutable record of all pool, member, contribution, and trade changes"
        maxWidth="max-w-3xl"
        footer={
          <>
            <span className="text-[0.76rem] text-[var(--muted)]">{auditLogs.length} logged event{auditLogs.length === 1 ? '' : 's'}</span>
            <div className="flex gap-2">
              {auditLogs.length > 0 && (
                <>
                  <button type="button" className="tf-btn tf-btn-danger-ghost tf-btn-sm" onClick={() => setConfirmClear(true)}>
                    <Trash2 className="h-3.5 w-3.5" /> Clear Log
                  </button>
                  <button type="button" className="tf-btn tf-btn-ghost tf-btn-sm" onClick={exportCsv}>
                    <Download className="h-3.5 w-3.5" /> Export CSV
                  </button>
                </>
              )}
            </div>
          </>
        }
      >
        {auditLogs.length ? (
          <div className="tf-table-wrap">
            <table className="tf-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Action</th>
                  <th>Actor</th>
                  <th>Description</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="whitespace-nowrap text-[0.76rem] text-[var(--muted)]">{fmtDateTimeNice(l.timestamp)}</td>
                    <td><Badge tone="navy">{l.action}</Badge></td>
                    <td className="font-semibold text-[0.8rem]">{l.actorName}</td>
                    <td className="text-[0.82rem]">{l.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={<ScrollText className="h-5 w-5" />} title="No audit events yet" description="Admin actions will be recorded automatically with actor details and timestamps." />
        )}
      </Modal>

      <TripleConfirmModal
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="Permanently Clear Audit Log?"
        warning="This deletes the entire administrator activity history."
        safeNote="Financial balances, members, and transaction records are unaffected."
        onConfirm={clearAuditLogs}
      />
    </>
  );
}

export function BackupModal() {
  const { openBackup, setOpenBackup, state, backups, createBackup, restoreBackup, removeBackup, replaceState, toast } = useApp();
  const [label, setLabel] = useState('');

  const handleCreate = async () => {
    await createBackup(label);
    setLabel('');
  };

  const handleExportJson = () => {
    downloadFile(
      `traack-finance-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify({ app: 'Traack Finance', schemaVersion: '2.0.0', exportedAt: new Date().toISOString(), data: state }, null, 2),
      'application/json',
    );
    toast('JSON backup exported.', 'ok');
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = normalizeImportedState(JSON.parse(text));
      if (!parsed) {
        toast('Invalid backup file format. Expected Traack Finance or Thunai JSON.', 'err');
        return;
      }
      await replaceState(
        parsed,
        'IMPORT_BACKUP',
        `Imported backup "${file.name}" (${parsed.members.length} members, ${parsed.txns.length} txns)`,
        `Imported ${parsed.members.length} members & ${parsed.txns.length} transactions!`,
      );
      setOpenBackup(false);
    } catch {
      toast('Could not parse JSON backup file.', 'err');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <Modal
      open={openBackup}
      onClose={() => setOpenBackup(false)}
      title="Backups, Export & Thunai Migration"
      subtitle="Create snapshots, download JSON backups, or import existing Thunai v1 / Traack backups"
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <input
            className="tf-input flex-1 min-w-[180px]"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Snapshot label (e.g. Q4 2026 Close)"
          />
          <button type="button" className="tf-btn tf-btn-primary" onClick={handleCreate}>
            <Save className="h-4 w-4" /> Save Snapshot
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" className="tf-btn tf-btn-ghost tf-btn-sm" onClick={handleExportJson}>
            <Download className="h-3.5 w-3.5" /> Export Full JSON
          </button>
          <label className="tf-btn tf-btn-emerald tf-btn-sm cursor-pointer">
            <Upload className="h-3.5 w-3.5" /> Import JSON / Thunai Backup
            <input type="file" accept="application/json,.json" className="hidden" onChange={handleImportFile} />
          </label>
        </div>

        <div className="border-t border-[var(--line)] pt-4 space-y-2">
          <div className="text-[0.8rem] font-bold uppercase tracking-wider text-[var(--muted)]">
            Saved Snapshots ({backups.length})
          </div>
          {backups.length ? (
            backups.map((b) => (
              <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--soft)]/50 p-3">
                <div>
                  <div className="font-bold text-[0.86rem]">{b.label}</div>
                  <div className="text-[0.74rem] text-[var(--muted)]">
                    {fmtDateTimeNice(b.createdAt)} · {b.stats.members} members · {b.stats.txns} txns · {fmtInr(b.stats.poolValue)}
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <button type="button" className="tf-btn tf-btn-ghost tf-btn-sm" onClick={() => restoreBackup(b)}>
                    <RotateCcw className="h-3.5 w-3.5" /> Restore
                  </button>
                  <button type="button" className="tf-btn tf-btn-danger-ghost tf-btn-sm px-2" onClick={() => removeBackup(b.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          ) : (
            <p className="text-[0.82rem] text-[var(--muted)]">No snapshots saved yet. Click Save Snapshot to protect your current ledger.</p>
          )}
        </div>
      </div>
    </Modal>
  );
}
