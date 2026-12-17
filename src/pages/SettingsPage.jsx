import React, { useEffect, useState } from 'react';
import { Check, Cloud, FolderOpen, LogOut, Palette, RefreshCw, RotateCcw, Save, Upload } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { hasLegacyLocalTrackerData } from '../db/storage';
import { LEARNING_LEVEL_OPTIONS } from '../domain/constants';
import { formatDisplayDate } from '../domain/calculations';
import { useDerivedData } from '../store/useDerivedData';
import { usePrepStore } from '../store/usePrepStore';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { SoftIcon, SoftIconBadge } from '../components/SoftIcon';
import { readWorkspaceTheme, selectWorkspaceTheme, WORKSPACE_THEMES } from '../workspaceTheme';

function WorkspaceThemePicker() {
  const [selected, setSelected] = useState(readWorkspaceTheme);

  return (
    <section className="surface-card overflow-hidden" aria-labelledby="appearance-heading">
      <div className="surface-header flex items-center gap-2.5 px-5 py-3.5">
        <Palette className="h-5 w-5 text-ui-accent" aria-hidden="true" />
        <h2 id="appearance-heading" className="text-sm font-extrabold">Appearance</h2>
      </div>

      <fieldset className="min-w-0 p-4 sm:p-5">
        <legend className="sr-only">Workspace color theme</legend>
        <div className="space-y-4">
          {['light', 'dark'].map((mode) => (
            <div key={mode}>
              <h3 className="mb-2 text-xs font-bold text-ui-copy">{mode === 'light' ? 'Light themes' : 'Dark themes'}</h3>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
                {WORKSPACE_THEMES.filter((theme) => theme.mode === mode).map((theme) => (
                  <label className="workspace-theme-label" key={theme.id}>
                    <input
                      type="radio"
                      name="workspace-theme"
                      value={theme.id}
                      checked={selected.id === theme.id}
                      onChange={() => setSelected(selectWorkspaceTheme(theme.id))}
                      className="sr-only"
                    />
                    <span className="workspace-theme-option">
                      <span
                        className="workspace-theme-swatches"
                        data-theme={theme.id}
                        data-theme-mode={theme.mode}
                        aria-hidden="true"
                      >
                        <span className="bg-ui-accent-strong" />
                        <span className="bg-ui-accent-soft" />
                        <span className="bg-ui-canvas" />
                        <span className="bg-ui-elevated" />
                      </span>
                      <span className="flex items-center justify-between gap-1.5 text-xs font-extrabold">
                        {theme.name}
                        {selected.id === theme.id && <Check className="h-4 w-4 shrink-0 text-ui-accent" aria-hidden="true" />}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </fieldset>
    </section>
  );
}

function AccountSyncCard() {
  const auth = useAuth();
  const [hasLegacy, setHasLegacy] = useState(false);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!auth?.authEnabled || !auth.user) return;
    let active = true;
    hasLegacyLocalTrackerData().then((exists) => {
      if (active) setHasLegacy(exists);
    });
    return () => { active = false; };
  }, [auth?.authEnabled, auth?.user]);

  if (!auth?.authEnabled || !auth.user) return null;

  return (
    <section className="surface-card overflow-hidden" aria-labelledby="account-sync-heading">
      <div className="surface-header flex flex-wrap items-center justify-between gap-2 px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <Cloud className="h-5 w-5 text-ui-accent" aria-hidden="true" />
          <div>
            <h2 id="account-sync-heading" className="text-sm font-extrabold">Account &amp; Cloud Sync</h2>
            <p className="text-xs text-ui-copy">
              Signed in as <span className="font-semibold text-ui-ink">{auth.user.email}</span> · {auth.syncStatus?.message || 'Synced to cloud'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setStatus('');
              const ok = await auth.syncNow();
              setStatus(ok ? 'All changes synced to your cloud account.' : 'Sync failed — local cache preserved.');
              setBusy(false);
            }}
            className="btn-pastel px-3 py-1.5 text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Sync Now
          </button>
          <button
            type="button"
            onClick={auth.signOut}
            className="btn-pastel px-3 py-1.5 text-xs text-ui-danger-ink"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      <div className="space-y-3 p-5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ui-line bg-ui-panel/60 p-3.5">
          <div className="flex items-center gap-2.5">
            <FolderOpen className="h-4 w-4 shrink-0 text-ui-accent" />
            <div>
              <div className="font-bold text-ui-ink">Study Mode Local Space</div>
              <div className="text-[11px] text-ui-copy">
                {auth.localSpace?.folder
                  ? `${auth.localSpace.folder.root.name} / SDE Prep Workspace (${auth.localSpace.permission === 'granted' ? 'Connected' : 'Needs unlock'})`
                  : 'Using browser local storage (IndexedDB)'}
              </div>
            </div>
          </div>
          {auth.localSpace?.supported && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setStatus('');
                try {
                  if (auth.localSpace.folder && auth.localSpace.permission !== 'granted') {
                    await auth.unlockLocalFolder();
                  } else {
                    await auth.connectLocalFolder();
                  }
                  setStatus('Local Study Mode folder connected.');
                } catch (err) {
                  if (err?.name !== 'AbortError') setStatus(err?.message || 'Could not access local folder.');
                } finally {
                  setBusy(false);
                }
              }}
              className="btn-pastel px-3 py-1.5 text-xs"
            >
              {auth.localSpace.folder && auth.localSpace.permission !== 'granted'
                ? 'Unlock Folder'
                : auth.localSpace.folder
                  ? 'Change Folder'
                  : 'Connect Local Folder'}
            </button>
          )}
        </div>

        {hasLegacy && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ui-accent-border bg-ui-accent-soft/50 p-3.5">
            <div>
              <div className="font-bold text-ui-accent-ink">Previous Offline Browser Progress Found</div>
              <div className="text-[11px] text-ui-copy">
                Import your earlier unauthenticated local tracker progress into this cloud account.
              </div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setStatus('');
                try {
                  await auth.importLegacyLocalProgress();
                  setStatus('Imported previous offline progress and synced to cloud.');
                } catch (err) {
                  setStatus(err?.message || 'Import failed.');
                } finally {
                  setBusy(false);
                }
              }}
              className="btn-primary px-3 py-1.5 text-xs"
            >
              <Upload className="h-3.5 w-3.5" />
              Import Offline Data
            </button>
          </div>
        )}

        {status && <p role="status" className="text-xs font-medium text-ui-copy">{status}</p>}
      </div>
    </section>
  );
}

export function SettingsPage({ onOpenImportExport }) {
  const { settings, today, dashboardMetrics } = useDerivedData();
  const updateSettings = usePrepStore((s) => s.updateSettings);
  const resetAllDataToSeed = usePrepStore((s) => s.resetAllDataToSeed);

  const [planStart, setPlanStart] = useState(settings.planStartDate);
  const [consistencyStart, setConsistencyStart] = useState(settings.consistencyStartDate || today);
  const [levels, setLevels] = useState(settings.learningLevels);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  React.useEffect(() => {
    setPlanStart(settings.planStartDate);
    setConsistencyStart(settings.consistencyStartDate || today);
    setLevels(settings.learningLevels);
  }, [settings, today]);

  const handleIntervalChange = (idx, raw) => {
    const val = Math.max(1, Math.floor(Number(raw) || 1));
    setLevels((prev) => prev.map((item, i) => (i === idx ? { ...item, intervalDays: val } : item)));
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    await updateSettings({
      planStartDate: planStart,
      consistencyStartDate: consistencyStart,
      learningLevels: levels,
    });
  };

  const handleRestoreDefaultIntervals = () => {
    setLevels(
      LEARNING_LEVEL_OPTIONS.map((o) => ({
        level: o.value,
        intervalDays: o.defaultInterval,
        meaning: o.meaning,
      }))
    );
  };

  return (
    <div className="max-w-4xl space-y-6">
      <AccountSyncCard />
      <WorkspaceThemePicker />
      <form onSubmit={handleSaveSettings} className="space-y-6">
        {/* Preparation Calendar */}
        <section className="surface-card overflow-hidden">
          <div className="surface-header flex items-center gap-2.5 px-5 py-3.5">
            <SoftIconBadge name="calendar" tone="blue" size="sm" />
            <h2 className="font-display text-sm font-bold text-ui-ink">Preparation Calendar</h2>
          </div>

          <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-ui-copy mb-1">
                12-Week Plan Start Date
              </label>
              <input
                type="date"
                value={planStart}
                onChange={(e) => setPlanStart(e.target.value)}
                className="surface-input w-full px-3 py-1.5"
              />
              <p className="mt-1 text-[11px] text-ui-copy">
                Workbook default: Dec 14, 2026. Updates all 12-week start/end dates.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ui-copy mb-1">
                Consistency Tracker Day 1
              </label>
              <input
                type="date"
                value={consistencyStart}
                onChange={(e) => setConsistencyStart(e.target.value)}
                className="surface-input w-full px-3 py-1.5"
              />
              <p className="mt-1 text-[11px] text-ui-copy">
                Anchor date for Day 1 of the 30-day grid.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ui-copy mb-1">
                As-of Date (Automatic)
              </label>
              <div className="rounded-xl border border-ui-accent-border bg-ui-accent-soft/60 px-3 py-1.5 text-xs font-semibold text-ui-accent-ink">
                {formatDisplayDate(today, 'EEE, MMM d, yyyy')}
              </div>
              <p className="mt-1 text-[11px] text-ui-copy">
                Always uses today&rsquo;s calendar date for overdue/due checks.
              </p>
            </div>
          </div>
        </section>

        {/* Learning Levels & Revision Intervals */}
        <section className="surface-card overflow-hidden">
          <div className="surface-header flex flex-wrap items-center justify-between gap-2 px-5 py-3.5">
            <div className="flex items-start gap-2.5">
              <SoftIconBadge name="settings" tone="lavender" size="sm" />
              <div>
                <h2 className="font-display text-sm font-bold text-ui-ink">
                  Learning Levels &amp; Spaced Revision Intervals
                </h2>
                <p className="text-xs text-ui-copy">
                  Customize revision intervals (in days). Next revision date = Last revision (or First study) + interval.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRestoreDefaultIntervals}
              className="btn-pastel px-2.5 py-1.5 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5 text-ui-muted" />
              Default Intervals
            </button>
          </div>

          <div className="p-5 space-y-4">
            <div className="overflow-x-auto rounded-xl border border-ui-line">
              <table className="min-w-full divide-y divide-ui-divider text-xs">
                <thead className="bg-ui-panel text-[11px] font-bold uppercase tracking-wide text-ui-copy">
                  <tr>
                    <th className="px-3.5 py-2.5 text-left">Level</th>
                    <th className="px-3.5 py-2.5 text-left w-36">Interval (Days)</th>
                    <th className="px-3.5 py-2.5 text-left">Meaning (Workbook Definition)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ui-divider">
                  {levels.map((lvl, idx) => (
                    <tr key={lvl.level} className="hover:bg-ui-hover/75">
                      <td className="px-3.5 py-2.5 font-bold text-ui-ink">{lvl.level}</td>
                      <td className="px-3.5 py-2.5">
                        <input
                          type="number"
                          min="1"
                          max="365"
                          value={lvl.intervalDays}
                          onChange={(e) => handleIntervalChange(idx, e.target.value)}
                          className="surface-input w-24 px-2 py-1 font-semibold tabular-nums"
                        />
                      </td>
                      <td className="px-3.5 py-2.5 text-ui-copy">{lvl.meaning}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="btn-primary px-4 py-2 text-xs"
              >
                <Save className="h-3.5 w-3.5" />
                Save Settings
              </button>
            </div>
          </div>
        </section>
      </form>

      {/* Data & Backup (Excel Import / Export & JSON Backup) */}
      <section className="surface-card overflow-hidden">
        <div className="surface-header flex items-center gap-2.5 px-5 py-3.5">
          <SoftIconBadge name="archive" tone="plum" size="sm" />
          <div>
            <h2 className="font-display text-sm font-bold text-ui-ink">
              Data &amp; Backup (Excel Import / Export &amp; JSON)
            </h2>
            <p className="text-xs text-ui-copy">
              All changes are automatically persisted locally in IndexedDB ({dashboardMetrics.totalSubjects} subjects,{' '}
              {dashboardMetrics.totalTopics.toLocaleString()} active topics).
            </p>
          </div>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => onOpenImportExport('import-excel')}
              className="surface-sub flex items-center gap-3 p-3.5 text-left hover:border-ui-accent-border hover:bg-ui-accent-soft/40 transition-colors"
            >
              <SoftIconBadge name="upload" tone="blue" size="md" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-ui-ink">Import Excel</div>
                <div className="text-[11px] text-ui-copy truncate">Upload .xlsx workbook</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenImportExport('export-excel')}
              className="surface-sub flex items-center gap-3 p-3.5 text-left hover:border-ui-success-border hover:bg-ui-success-soft/40 transition-colors"
            >
              <SoftIconBadge name="download" tone="mint" size="md" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-ui-ink">Export Excel</div>
                <div className="text-[11px] text-ui-copy truncate">Download syllabus .xlsx</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenImportExport('json-backup')}
              className="surface-sub flex items-center gap-3 p-3.5 text-left hover:border-ui-plum-border hover:bg-ui-plum-soft/50 transition-colors"
            >
              <SoftIconBadge name="archive" tone="lavender" size="md" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-ui-ink">JSON Backup</div>
                <div className="text-[11px] text-ui-copy truncate">Export or restore backup</div>
              </div>
            </button>
          </div>

          <div className="border-t border-ui-line pt-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-ui-danger-ink">
                Reset to Original Excel Workbook
              </div>
              <p className="text-[11px] text-ui-copy">
                Replaces all local changes with the clean 29-subject, 1,988-topic baseline.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="rounded-xl border border-ui-danger-border bg-ui-danger-soft px-3 py-1.5 text-xs font-semibold text-ui-danger-ink hover:bg-ui-danger-soft"
            >
              Reset All Data
            </button>
          </div>
        </div>
      </section>

      <ConfirmDialog
        open={confirmResetOpen}
        destructive
        title="Reset All Progress to Workbook Defaults"
        message="This will clear your custom topics, assessments, notes, consistency history, and weekly logs, restoring the original 29 subjects and 1,988 topics. Export a JSON backup first if you want to keep a copy."
        confirmLabel="Yes, Reset Data"
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={async () => {
          await resetAllDataToSeed();
          setConfirmResetOpen(false);
        }}
      />
    </div>
  );
}
