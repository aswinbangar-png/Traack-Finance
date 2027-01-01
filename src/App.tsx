import { Loader2 } from 'lucide-react';
import { ThemeProvider } from './context/ThemeContext';
import { AppProvider, useApp } from './context/AppContext';
import { AuthGate } from './components/auth/AuthGate';
import { AppShell } from './components/layout/AppShell';
import { TraackLogo } from './components/ui/Logo';
import { ToastContainer } from './components/ui/Primitives';
import { DashboardPage } from './pages/DashboardPage';
import { MembersPage } from './pages/MembersPage';
import { AssetsPage } from './pages/AssetsPage';
import { HoldingsPage } from './pages/HoldingsPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { CalculatorsPage } from './pages/CalculatorsPage';
import { SettingsPage } from './pages/SettingsPage';
import { StatementModal } from './components/modals/StatementModal';
import { NotificationsModal } from './components/modals/NotificationsModal';
import { AuditLogModal, BackupModal } from './components/modals/AdminModals';
import { ChangePasswordModal, GuidedTourModal } from './components/modals/UtilityModals';

function AppContent() {
  const { cloudEnabled, authLoading, userDoc, tab, toasts, dismissToast } = useApp();

  if (cloudEnabled && authLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--bg)]">
        <TraackLogo size={48} showWordmark subtitle="Finance" />
        <div className="inline-flex items-center gap-2 text-[0.86rem] font-medium text-[var(--muted)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--brand)]" />
          <span>Connecting securely to Traack Finance…</span>
        </div>
      </div>
    );
  }

  if (cloudEnabled && !userDoc) {
    return (
      <>
        <AuthGate />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <>
      <AppShell>
        {tab === 'dash' && <DashboardPage />}
        {tab === 'mem' && <MembersPage />}
        {tab === 'ast' && <AssetsPage />}
        {tab === 'mh' && <HoldingsPage />}
        {tab === 'txn' && <TransactionsPage />}
        {tab === 'pl' && <AnalyticsPage />}
        {tab === 'calc' && <CalculatorsPage />}
        {tab === 'set' && <SettingsPage />}
      </AppShell>

      <StatementModal />
      <NotificationsModal />
      <AuditLogModal />
      <BackupModal />
      <ChangePasswordModal />
      <GuidedTourModal />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AppProvider>
        <AppContent />
      </AppProvider>
    </ThemeProvider>
  );
}
