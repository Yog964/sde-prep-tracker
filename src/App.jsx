import React, { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useMatch } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { AuthGate } from './components/AuthGate';
import { useDerivedData } from './store/useDerivedData';
import { usePrepStore } from './store/usePrepStore';
import { AddTopicModal } from './components/AddTopicModal';
import { Sidebar } from './components/Sidebar';
import { ToastBar } from './components/ToastBar';
import { Topbar } from './components/Topbar';
import { TopicDetailsDrawer } from './components/TopicDetailsDrawer';

// Lazy-loaded pages & heavy dialogs
const ImportExportDialog = lazy(() =>
  import('./components/ImportExportDialog').then((m) => ({ default: m.ImportExportDialog }))
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const SubjectsPage = lazy(() =>
  import('./pages/SubjectsPage').then((m) => ({ default: m.SubjectsPage }))
);
const SubjectDetailPage = lazy(() =>
  import('./pages/SubjectDetailPage').then((m) => ({ default: m.SubjectDetailPage }))
);
const RevisionQueuePage = lazy(() =>
  import('./pages/RevisionQueuePage').then((m) => ({ default: m.RevisionQueuePage }))
);
const WeeklyPlannerPage = lazy(() =>
  import('./pages/WeeklyPlannerPage').then((m) => ({ default: m.WeeklyPlannerPage }))
);
const TodaysStudyPage = lazy(() =>
  import('./pages/TodaysStudyPage').then((m) => ({ default: m.TodaysStudyPage }))
);
const ConsistencyTrackerPage = lazy(() =>
  import('./pages/ConsistencyTrackerPage').then((m) => ({ default: m.ConsistencyTrackerPage }))
);
const AnalyticsPage = lazy(() =>
  import('./pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const StudyWorkspacePage = lazy(() =>
  import('./pages/StudyWorkspacePage').then((m) => ({ default: m.StudyWorkspacePage }))
);

function AppShell() {
  const auth = useAuth();
  const location = useLocation();
  const subjectMatch = useMatch('/subjects/:subjectId');
  const focusMatch = useMatch('/focus/:subjectId?');
  const isLoaded = usePrepStore((s) => s.isLoaded);
  const isLoading = usePrepStore((s) => s.isLoading);
  const error = usePrepStore((s) => s.error);
  const init = usePrepStore((s) => s.init);
  const undoLastAction = usePrepStore((s) => s.undoLastAction);

  const { subjectsById, dashboardMetrics, todayStudyMetrics } = useDerivedData();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [addModalState, setAddModalState] = useState({
    open: false,
    subjectId: '',
    module: '',
    mode: 'single',
  });
  const [importExportState, setImportExportState] = useState({
    open: false,
    tab: 'import-excel',
  });

  useEffect(() => {
    if (!auth?.authEnabled) {
      init();
    }
  }, [auth?.authEnabled, init]);

  useEffect(() => {
    if (focusMatch) return undefined;
    const handleUndoKey = (e) => {
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || document.activeElement?.isContentEditable) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undoLastAction();
      }
    };
    window.addEventListener('keydown', handleUndoKey);
    return () => window.removeEventListener('keydown', handleUndoKey);
  }, [focusMatch, undoLastAction]);

  let pageTitle = 'Dashboard';
  let pageSubtitle = 'Your SDE Interview Preparation Overview';
  if (subjectMatch?.params?.subjectId) {
    const subj = subjectsById.get(subjectMatch.params.subjectId);
    pageTitle = subj ? subj.name : 'Subject';
    pageSubtitle = subj?.description || 'Assess topics, practice status, and consistency';
  } else if (location.pathname === '/subjects') {
    pageTitle = 'All Subjects';
    pageSubtitle = 'Add, organize, and track every interview preparation area';
  } else if (location.pathname === '/revisions') {
    pageTitle = 'Revision Queue';
    pageSubtitle = 'Spaced revisions driven by your learning levels and study dates';
  } else if (location.pathname === '/today') {
    pageTitle = "Today's Study";
    pageSubtitle = 'Scheduled daily tasks, due revisions, direct mastery updates & goals';
  } else if (location.pathname === '/planner') {
    pageTitle = 'Weekly Planner';
    pageSubtitle = 'Select topics from your syllabus bucket and organize Monday–Sunday tasks';
  } else if (location.pathname === '/consistency') {
    pageTitle = 'Consistency Tracker';
    pageSubtitle = 'Daily study streaks and 30-day subject activity matrix';
  } else if (location.pathname === '/analytics') {
    pageTitle = 'Analytics';
    pageSubtitle = 'Learning level distribution and interview pillar completion';
  } else if (location.pathname === '/settings') {
    pageTitle = 'Settings';
    pageSubtitle = 'Preparation calendar, spaced revision intervals, and backups';
  }

  if (isLoading && !isLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ui-canvas">
        <div className="surface-card px-6 py-5 text-center">
          <div className="font-display text-sm font-bold text-ui-ink">
            Loading SDE Prep Tracker...
          </div>
          <p className="mt-1 text-xs text-ui-copy">
            Initializing local IndexedDB workspace (29 subjects, 1,988 topics).
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ui-canvas p-4">
        <div className="max-w-md rounded-2xl border border-ui-danger-border bg-ui-surface p-6 shadow-card">
          <h1 className="font-display text-sm font-bold text-ui-danger-ink">
            Database Initialization Error
          </h1>
          <p className="mt-1 text-xs text-ui-copy">{error}</p>
        </div>
      </div>
    );
  }

  if (focusMatch) {
    return (
      <Suspense fallback={<div role="status" className="p-6 text-sm text-ui-copy">Loading Study Workspace…</div>}>
        <Routes>
          <Route path="/focus/:subjectId?" element={<StudyWorkspacePage />} />
        </Routes>
      </Suspense>
    );
  }

  const openQuickAdd = (subjectId = '', module = '', mode = 'single') => {
    setAddModalState({
      open: true,
      subjectId: subjectId || subjectMatch?.params?.subjectId || '',
      module,
      mode,
    });
  };

  const openImportExport = (tab = 'import-excel') => {
    setImportExportState({ open: true, tab });
  };

  return (
    <div className="flex min-h-screen">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        dueCount={dashboardMetrics.dueOrOverdueCount}
        todayPendingCount={todayStudyMetrics.pendingCount + todayStudyMetrics.inProgressCount}
        readinessPct={dashboardMetrics.overallReadinessPct}
        readyCount={dashboardMetrics.readyCount}
        totalTopics={dashboardMetrics.totalTopics}
      />

      <div className="flex flex-1 flex-col min-w-0">
        <Topbar
          pageTitle={pageTitle}
          pageSubtitle={pageSubtitle}
          showDate={location.pathname !== '/today'}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="mx-auto w-full max-w-[1680px] flex-1 px-4 pb-6 pt-3 lg:px-6">
          <Suspense
            fallback={
              <div className="surface-card p-8 text-center text-xs font-medium text-ui-muted">
                Loading view...
              </div>
            }
          >
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/subjects" element={<SubjectsPage />} />
              <Route
                path="/subjects/:subjectId"
                element={<SubjectDetailPage onOpenAddTopic={openQuickAdd} />}
              />
              <Route path="/revisions" element={<RevisionQueuePage />} />
              <Route path="/today" element={<TodaysStudyPage />} />
              <Route path="/planner" element={<WeeklyPlannerPage />} />
              <Route path="/sessions" element={<Navigate to="/" replace />} />
              <Route path="/goals" element={<Navigate to="/today" replace />} />
              <Route path="/roadmap" element={<Navigate to="/planner" replace />} />
              <Route path="/consistency" element={<ConsistencyTrackerPage />} />
              <Route path="/analytics" element={<AnalyticsPage />} />
              <Route
                path="/settings"
                element={<SettingsPage onOpenImportExport={openImportExport} />}
              />
              <Route path="/search" element={<Navigate to="/subjects" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </main>
      </div>

      <TopicDetailsDrawer />

      <AddTopicModal
        open={addModalState.open}
        initialSubjectId={addModalState.subjectId}
        initialModule={addModalState.module}
        initialMode={addModalState.mode}
        onClose={() => setAddModalState({ open: false, subjectId: '', module: '', mode: 'single' })}
      />

      {importExportState.open && (
        <Suspense fallback={null}>
          <ImportExportDialog
            open={importExportState.open}
            initialTab={importExportState.tab}
            onClose={() => setImportExportState({ open: false, tab: 'import-excel' })}
          />
        </Suspense>
      )}

      <ToastBar />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AuthGate>
          <AppShell />
        </AuthGate>
      </AuthProvider>
    </BrowserRouter>
  );
}
