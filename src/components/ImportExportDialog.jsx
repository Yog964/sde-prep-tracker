import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FolderArchive,
  Upload,
  X,
} from 'lucide-react';
import { getTodayISO } from '../domain/calculations';
import { usePrepStore } from '../store/usePrepStore';
import {
  applyExcelImport,
  buildExcelImportPreview,
  buildExcelWorkbook,
  buildJsonBackup,
  parseExcelWorkbook,
  parseJsonBackup,
  triggerExcelDownload,
} from '../utils/excelIO';

export function ImportExportDialog({ open, initialTab = 'import-excel', onClose }) {
  const settings = usePrepStore((s) => s.settings);
  const subjects = usePrepStore((s) => s.subjects);
  const topics = usePrepStore((s) => s.topics);
  const weeklyPlan = usePrepStore((s) => s.weeklyPlan);
  const consistency = usePrepStore((s) => s.consistency);
  const dailyTasks = usePrepStore((s) => s.dailyTasks);
  const dailyGoals = usePrepStore((s) => s.dailyGoals);
  const studySessions = usePrepStore((s) => s.studySessions);
  const applyImportedData = usePrepStore((s) => s.applyImportedData);

  const [tab, setTab] = useState(initialTab);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Excel import preview state
  const [excelFileName, setExcelFileName] = useState('');
  const [excelPreview, setExcelPreview] = useState(null);
  const [conflictMode, setConflictMode] = useState('skip-duplicates');
  const [importSettingsFlag, setImportSettingsFlag] = useState(false);
  const [importWeeklyFlag, setImportWeeklyFlag] = useState(false);

  // JSON restore preview state
  const [jsonFileName, setJsonFileName] = useState('');
  const [jsonPreview, setJsonPreview] = useState(null);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setError('');
    setSuccessMsg('');
    setExcelPreview(null);
    setExcelFileName('');
    setJsonPreview(null);
    setJsonFileName('');
  }, [open, initialTab]);

  if (!open) return null;

  const handleExcelFileSelected = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setSuccessMsg('');
    try {
      const buf = await file.arrayBuffer();
      const parsed = parseExcelWorkbook(buf);
      if (!parsed.subjects.length && !parsed.topics.length) {
        throw new Error(
          'No syllabus topic tables were detected in this Excel file. Ensure columns include Topic name / Topic ID.'
        );
      }
      const preview = buildExcelImportPreview(parsed, { subjects, topics });
      setExcelFileName(file.name);
      setExcelPreview(preview);
      setConflictMode('skip-duplicates');
      setImportSettingsFlag(false);
      setImportWeeklyFlag(false);
    } catch (err) {
      setExcelPreview(null);
      setError(err?.message || 'Failed to read Excel file.');
    }
  };

  const handleApplyExcelImport = async () => {
    if (!excelPreview) return;
    const result = applyExcelImport(
      excelPreview,
      { settings, subjects, topics, weeklyPlan },
      {
        mode: conflictMode,
        importSettings: importSettingsFlag,
        importWeeklyPlan: importWeeklyFlag,
      }
    );
    await applyImportedData({
      ...result,
      consistency,
      message: `Imported ${excelFileName} (${result.topics.length} total topics)`,
    });
    setExcelPreview(null);
    setSuccessMsg('Excel import applied successfully.');
    onClose();
  };

  const handleExportExcel = () => {
    const wb = buildExcelWorkbook(
      { settings, subjects, topics, weeklyPlan, dailyTasks },
      getTodayISO()
    );
    triggerExcelDownload(wb, `SDE_Prep_Tracker_${getTodayISO()}.xlsx`);
    setSuccessMsg('Excel workbook downloaded.');
  };

  const handleDownloadJson = () => {
    const json = buildJsonBackup({
      settings,
      subjects,
      topics,
      weeklyPlan,
      consistency,
      dailyTasks,
      dailyGoals,
      studySessions,
    });
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sde_prep_backup_${getTodayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setSuccessMsg('JSON backup downloaded.');
  };

  const handleJsonFileSelected = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setSuccessMsg('');
    try {
      const text = await file.text();
      const parsed = parseJsonBackup(text);
      setJsonFileName(file.name);
      setJsonPreview(parsed);
    } catch (err) {
      setJsonPreview(null);
      setError(err?.message || 'Invalid JSON backup file.');
    }
  };

  const handleApplyJsonRestore = async () => {
    if (!jsonPreview) return;
    await applyImportedData({
      settings: jsonPreview.settings,
      subjects: jsonPreview.subjects,
      topics: jsonPreview.topics,
      weeklyPlan: jsonPreview.weeklyPlan,
      consistency: jsonPreview.consistency,
      dailyTasks: jsonPreview.dailyTasks,
      dailyGoals: jsonPreview.dailyGoals,
      studySessions: jsonPreview.studySessions,
      message: `Restored backup from ${jsonFileName}`,
    });
    setJsonPreview(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ui-overlay/30 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-export-title"
    >
      <div className="surface-card w-full max-w-2xl shadow-popover overflow-hidden">
        {/* Header */}
        <div className="surface-header flex items-center justify-between px-5 py-3.5">
          <div>
            <h2 id="import-export-title" className="text-sm font-bold text-ui-ink">
              Excel Import / Export &amp; JSON Backup
            </h2>
            <p className="text-xs text-ui-copy">
              Preview changes before importing. Existing progress is protected by default.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1 text-ui-muted hover:bg-ui-hover hover:text-ui-ink"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-ui-line bg-ui-hover px-5 pt-2 gap-1">
          <button
            type="button"
            onClick={() => {
              setTab('import-excel');
              setError('');
              setSuccessMsg('');
            }}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold ${
              tab === 'import-excel'
                ? 'border-ui-accent text-ui-accent-ink'
                : 'border-transparent text-ui-muted hover:text-ui-ink'
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            Import Excel
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('export-excel');
              setError('');
              setSuccessMsg('');
            }}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold ${
              tab === 'export-excel'
                ? 'border-ui-accent text-ui-accent-ink'
                : 'border-transparent text-ui-muted hover:text-ui-ink'
            }`}
          >
            <Download className="h-3.5 w-3.5" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('json-backup');
              setError('');
              setSuccessMsg('');
            }}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold ${
              tab === 'json-backup'
                ? 'border-ui-accent text-ui-accent-ink'
                : 'border-transparent text-ui-muted hover:text-ui-ink'
            }`}
          >
            <FolderArchive className="h-3.5 w-3.5" />
            JSON Backup &amp; Restore
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-ui-danger-border bg-ui-danger-soft p-3 text-xs text-ui-danger-ink">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-ui-success-border bg-ui-success-soft p-3 text-xs text-ui-success-ink">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* TAB 1: IMPORT EXCEL */}
          {tab === 'import-excel' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-dashed border-ui-line-strong bg-ui-panel/70 p-4 text-center">
                <FileSpreadsheet className="mx-auto h-7 w-7 text-ui-accent" />
                <div className="mt-2 text-xs font-semibold text-ui-ink">
                  Select an Excel (.xlsx or .xls) file to preview
                </div>
                <p className="mt-0.5 text-[11px] text-ui-copy">
                  Supports the SDE Master Tracker workbook or additional custom topic sheets.
                </p>
                <label className="btn-pastel mt-3 cursor-pointer px-3.5 py-1.5 text-xs">
                  <Upload className="h-3.5 w-3.5" />
                  Choose Excel File
                  <input
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={handleExcelFileSelected}
                    className="hidden"
                  />
                </label>
              </div>

              {excelPreview && (
                <div className="surface-card p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-semibold text-ui-ink">
                      Preview: {excelFileName}
                    </div>
                    <span className="text-[11px] text-ui-muted">
                      {excelPreview.parsed.subjects.length} sheet(s),{' '}
                      {excelPreview.parsed.topics.length} row(s)
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-center">
                    <div className="rounded-xl border border-ui-line bg-ui-panel p-2">
                      <div className="text-[10px] text-ui-muted uppercase">New Subjects</div>
                      <div className="text-sm font-bold text-ui-accent">
                        {excelPreview.newSubjects.length}
                      </div>
                    </div>
                    <div className="rounded-xl border border-ui-line bg-ui-panel p-2">
                      <div className="text-[10px] text-ui-muted uppercase">Matched Subjects</div>
                      <div className="text-sm font-bold text-ui-ink">
                        {excelPreview.matchedSubjects.length}
                      </div>
                    </div>
                    <div className="rounded-xl border border-ui-line bg-ui-panel p-2">
                      <div className="text-[10px] text-ui-muted uppercase">New Topics</div>
                      <div className="text-sm font-bold text-ui-success-ink">
                        {excelPreview.newTopics.length}
                      </div>
                    </div>
                    <div className="rounded-xl border border-ui-line bg-ui-panel p-2">
                      <div className="text-[10px] text-ui-muted uppercase">Duplicate IDs</div>
                      <div className="text-sm font-bold text-ui-warning-ink">
                        {excelPreview.duplicateTopics.length}
                      </div>
                    </div>
                  </div>

                  {excelPreview.internalDuplicateIds.length > 0 && (
                    <div className="surface-callout-butter p-2.5 text-[11px]">
                      Warning: The uploaded file contains duplicate Topic IDs internally (
                      {excelPreview.internalDuplicateIds.slice(0, 5).join(', ')}
                      {excelPreview.internalDuplicateIds.length > 5 ? '...' : ''}). Conflicting IDs will be deduplicated automatically if added.
                    </div>
                  )}

                  {excelPreview.duplicateTopics.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-ui-ink">
                        Duplicate Topic ID Handling ({excelPreview.duplicateTopics.length} matching IDs)
                      </div>
                      <div className="space-y-1.5 text-xs text-ui-copy">
                        <label className="flex items-start gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="conflictMode"
                            checked={conflictMode === 'skip-duplicates'}
                            onChange={() => setConflictMode('skip-duplicates')}
                            className="mt-0.5 text-ui-accent"
                          />
                          <span>
                            <strong>Skip duplicates (Recommended)</strong> — Keep existing topics and progress untouched; only add {excelPreview.newTopics.length} new topic(s).
                          </span>
                        </label>
                        <label className="flex items-start gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="conflictMode"
                            checked={conflictMode === 'merge-metadata'}
                            onChange={() => setConflictMode('merge-metadata')}
                            className="mt-0.5 text-ui-accent"
                          />
                          <span>
                            <strong>Update syllabus metadata only</strong> — Update topic names, modules, descriptions, and priorities while preserving your existing learning levels, dates, and notes.
                          </span>
                        </label>
                        <label className="flex items-start gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="conflictMode"
                            checked={conflictMode === 'keep-both'}
                            onChange={() => setConflictMode('keep-both')}
                            className="mt-0.5 text-ui-accent"
                          />
                          <span>
                            <strong>Import duplicates with new unique IDs</strong> — Keep all existing topics and add incoming rows with new generated IDs.
                          </span>
                        </label>
                        <label className="flex items-start gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="conflictMode"
                            checked={conflictMode === 'overwrite-matching'}
                            onChange={() => setConflictMode('overwrite-matching')}
                            className="mt-0.5 text-ui-accent"
                          />
                          <span className="text-ui-danger-ink">
                            <strong>Overwrite matching topics</strong> — Replace existing progress and notes for matching Topic IDs with values from this file.
                          </span>
                        </label>
                      </div>
                    </div>
                  )}

                  {(excelPreview.hasSettings || excelPreview.hasWeeklyPlan) && (
                    <div className="flex flex-wrap gap-4 border-t border-ui-line pt-3 text-xs text-ui-copy">
                      {excelPreview.hasSettings && (
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={importSettingsFlag}
                            onChange={(e) => setImportSettingsFlag(e.target.checked)}
                            className="rounded border-ui-line-strong text-ui-accent"
                          />
                          Also import Settings (start date &amp; intervals)
                        </label>
                      )}
                      {excelPreview.hasWeeklyPlan && (
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={importWeeklyFlag}
                            onChange={(e) => setImportWeeklyFlag(e.target.checked)}
                            className="rounded border-ui-line-strong text-ui-accent"
                          />
                          Also import 12-Week Plan entries
                        </label>
                      )}
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setExcelPreview(null)}
                      className="btn-pastel px-3 py-1.5 text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleApplyExcelImport}
                      className="btn-primary px-4 py-1.5 text-xs"
                    >
                      Apply Import
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: EXPORT EXCEL */}
          {tab === 'export-excel' && (
            <div className="space-y-4">
              <div className="surface-sub p-4 space-y-2">
                <h3 className="text-xs font-bold text-ui-ink">
                  Export Full Syllabus &amp; Progress (.xlsx)
                </h3>
                <p className="text-xs text-ui-copy leading-relaxed">
                  Downloads a complete Excel workbook containing the Dashboard summary, 12 Week Plan, Settings, and all{' '}
                  <strong>{subjects.filter((s) => !s.archived).length}</strong> active subject worksheets (
                  <strong>{topics.filter((t) => !t.archived).length.toLocaleString()}</strong> topics) with your current learning levels, study/revision dates, notes, and calculated readiness statuses.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleExportExcel}
                    className="btn-primary px-4 py-2 text-xs"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Excel Workbook (.xlsx)
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: JSON BACKUP & RESTORE */}
          {tab === 'json-backup' && (
            <div className="space-y-4">
              <div className="surface-sub p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-bold text-ui-ink">Export Complete JSON Backup</h3>
                  <p className="mt-0.5 text-[11px] text-ui-copy">
                    Preserves every subject, topic, note, date, weekly log, setting, and 30-day consistency history.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="btn-primary px-3.5 py-1.5 text-xs"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export JSON
                </button>
              </div>

              <div className="rounded-2xl border border-dashed border-ui-line-strong bg-ui-surface p-4 space-y-3">
                <div>
                  <h3 className="text-xs font-bold text-ui-ink">Restore from JSON Backup</h3>
                  <p className="mt-0.5 text-[11px] text-ui-copy">
                    Select a previously exported JSON backup to preview and restore.
                  </p>
                </div>
                <label className="btn-pastel cursor-pointer px-3.5 py-1.5 text-xs">
                  <Upload className="h-3.5 w-3.5" />
                  Choose JSON Backup
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={handleJsonFileSelected}
                    className="hidden"
                  />
                </label>

                {jsonPreview && (
                  <div className="rounded-xl border border-ui-accent-border bg-ui-accent-soft/45 p-3 space-y-2 text-xs">
                    <div className="font-semibold text-ui-ink">Backup Preview: {jsonFileName}</div>
                    <div className="text-ui-copy">
                      Subjects: <strong>{jsonPreview.subjects.length}</strong> · Topics:{' '}
                      <strong>{jsonPreview.topics.length}</strong> · Consistency subjects:{' '}
                      <strong>{Object.keys(jsonPreview.consistency || {}).length}</strong>
                    </div>
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setJsonPreview(null)}
                        className="btn-pastel px-2.5 py-1 text-xs"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleApplyJsonRestore}
                        className="btn-primary px-3 py-1 text-xs"
                      >
                        Restore Backup
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
