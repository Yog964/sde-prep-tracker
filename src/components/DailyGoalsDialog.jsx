import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Minus, Plus, Repeat, Trash2, X } from 'lucide-react';
import { formatDisplayDate } from '../domain/calculations';
import {
  GOAL_RECURRENCE_OPTIONS,
  GOAL_TEMPLATES,
  STUDY_ACTIVITY_TYPES,
} from '../domain/constants';
import { useDerivedData } from '../store/useDerivedData';
import { usePrepStore } from '../store/usePrepStore';
import { ProgressBar } from './ProgressBar';
import { SoftIconBadge } from './SoftIcon';

export function DailyGoalsDialog({ selectedDate, onSelectDate, dayMetrics, onClose }) {
  const {
    activeSubjects,
    subjectsById,
    derivedTopics,
    dailyGoals,
  } = useDerivedData();

  const addDailyGoal = usePrepStore((s) => s.addDailyGoal);
  const incrementDailyGoalProgress = usePrepStore((s) => s.incrementDailyGoalProgress);
  const toggleDailyGoalComplete = usePrepStore((s) => s.toggleDailyGoalComplete);
  const deleteDailyGoal = usePrepStore((s) => s.deleteDailyGoal);

  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog.open) dialog.showModal();
  }, []);

  function closeDialog() {
    dialogRef.current.close();
    onClose();
  }

  // Builder form state
  const [title, setTitle] = useState('');
  const [goalMode, setGoalMode] = useState('auto'); // 'auto' | 'module' | 'manual'
  const [targetCount, setTargetCount] = useState(5);
  const [unitLabel, setUnitLabel] = useState('topics');
  const [subjectId, setSubjectId] = useState('');
  const [moduleName, setModuleName] = useState('');
  const [activityFilter, setActivityFilter] = useState('Any');
  const [recurrence, setRecurrence] = useState('none');
  const [linkedTopicIds, setLinkedTopicIds] = useState([]);

  const selectedSubject = subjectsById.get(subjectId);
  const availableModules = selectedSubject?.modules || [];
  const availableTopicsForLink = useMemo(() => {
    if (!subjectId) return [];
    return derivedTopics
      .filter((t) => !t.archived && t.subjectId === subjectId && (!moduleName || t.module === moduleName))
      .slice(0, 60);
  }, [derivedTopics, subjectId, moduleName]);

  const otherGoals = useMemo(() => {
    const activeIds = new Set(dayMetrics.goalsForDate.map((g) => g.id));
    return dailyGoals.filter((g) => !activeIds.has(g.id));
  }, [dailyGoals, dayMetrics.goalsForDate]);

  const applyTemplate = (tpl) => {
    setTitle(tpl.title);
    setGoalMode(tpl.goalMode);
    setTargetCount(tpl.targetCount);
    setUnitLabel(tpl.unitLabel);
    setActivityFilter(tpl.activityFilter || 'Any');
    if (tpl.subjectMatch) {
      const matchSubj = activeSubjects.find(
        (s) => s.name.toLowerCase() === tpl.subjectMatch.toLowerCase() || s.name.toLowerCase().includes(tpl.subjectMatch.toLowerCase())
      );
      if (matchSubj) {
        setSubjectId(matchSubj.id);
        setModuleName(tpl.goalMode === 'module' ? matchSubj.modules?.[0] || '' : '');
      }
    } else {
      setSubjectId('');
      setModuleName('');
    }
    setLinkedTopicIds([]);
  };

  const handleSubmitGoal = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    await addDailyGoal({
      date: selectedDate,
      title,
      goalMode,
      targetCount: goalMode === 'module' ? 1 : Number(targetCount) || 1,
      unitLabel,
      subjectId,
      module: moduleName,
      linkedTopicIds,
      activityFilter,
      recurrence,
    });
    setTitle('');
    setLinkedTopicIds([]);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="daily-goals-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        closeDialog();
      }}
      className="surface-card m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-5xl overflow-y-auto text-ui-ink shadow-popover backdrop:bg-ui-overlay/40"
    >
      <div className="surface-header sticky top-0 z-10 flex items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <SoftIconBadge name="target" tone="mint" size="sm" />
          <div>
            <h2 id="daily-goals-dialog-title" className="text-base font-extrabold">Daily Goals</h2>
            <p className="text-xs font-medium text-ui-copy">{formatDisplayDate(selectedDate, 'EEEE, MMM d, yyyy')}</p>
          </div>
        </div>
        <button type="button" onClick={closeDialog} aria-label="Close Daily Goals" className="btn-pastel p-2">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="grid gap-3.5 p-3.5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <form
          onSubmit={handleSubmitGoal}
          className="surface-card overflow-hidden"
        >
          <div className="surface-header px-4 py-3">
            <h3 className="font-display text-sm font-bold text-ui-ink">
              Create Goal
            </h3>
          </div>

          <div className="space-y-3 p-4">
            <details className="rounded-xl border bg-ui-panel p-2.5">
              <summary className="cursor-pointer text-xs font-bold text-ui-copy">Goal templates</summary>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {GOAL_TEMPLATES.map((template) => (
                  <button
                    key={template.id}
                    type="button"
                    onClick={() => applyTemplate(template)}
                    className="btn-pastel px-2 py-1 text-xs text-ui-accent-ink"
                  >
                    {template.title}
                  </button>
                ))}
              </div>
            </details>
            <div>
              <label htmlFor="daily-goal-title" className="mb-1 block text-xs font-semibold text-ui-copy">Goal Title</label>
              <input
                id="daily-goal-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Complete 5 OOP topics"
                className="surface-input w-full px-3 py-1.5"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-ui-copy mb-1">
                  Tracking Mode
                </label>
                <select
                  aria-label="Goal tracking mode"
                  value={goalMode}
                  onChange={(e) => setGoalMode(e.target.value)}
                  className="surface-input w-full px-2 py-1.5 font-medium"
                >
                  <option value="auto">Auto (Tasks &amp; Sessions)</option>
                  <option value="module">Complete Entire Module</option>
                  <option value="manual">Manual / Custom Goal</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ui-copy mb-1">
                  Recurrence
                </label>
                <select
                  aria-label="Goal recurrence"
                  value={recurrence}
                  onChange={(e) => setRecurrence(e.target.value)}
                  className="surface-input w-full px-2 py-1.5 font-medium"
                >
                  {GOAL_RECURRENCE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {goalMode !== 'module' && (
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-ui-copy mb-1">
                    Target Count
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={targetCount}
                    onChange={(e) => setTargetCount(e.target.value)}
                    className="surface-input w-full px-2.5 py-1.5 font-semibold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ui-copy mb-1">
                    Unit Label
                  </label>
                  <input
                    type="text"
                    value={unitLabel}
                    onChange={(e) => setUnitLabel(e.target.value)}
                    placeholder="topics / queries / Qs"
                    className="surface-input w-full px-2.5 py-1.5"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-ui-copy mb-1">
                  Link Subject (Optional)
                </label>
                <select
                  aria-label="Goal subject"
                  value={subjectId}
                  onChange={(e) => {
                    setSubjectId(e.target.value);
                    setModuleName('');
                    setLinkedTopicIds([]);
                  }}
                  className="surface-input w-full px-2 py-1.5"
                >
                  <option value="">Any / General</option>
                  {activeSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              {goalMode === 'auto' && (
                <div>
                  <label className="block text-xs font-semibold text-ui-copy mb-1">
                    Activity Filter
                  </label>
                  <select
                    aria-label="Goal activity filter"
                    value={activityFilter}
                    onChange={(e) => setActivityFilter(e.target.value)}
                    className="surface-input w-full px-2 py-1.5"
                  >
                    <option value="Any">Any Activity</option>
                    {STUDY_ACTIVITY_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {goalMode === 'module' && (
                <div>
                  <label className="block text-xs font-semibold text-ui-copy mb-1">
                    Target Module
                  </label>
                  <select
                    aria-label="Goal target module"
                    required={goalMode === 'module'}
                    value={moduleName}
                    onChange={(e) => setModuleName(e.target.value)}
                    className="surface-input w-full px-2 py-1.5"
                  >
                    <option value="">Select module...</option>
                    {availableModules.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {goalMode === 'auto' && availableTopicsForLink.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-ui-copy mb-1">
                  Pin Specific Syllabus Topics (Optional · {linkedTopicIds.length} selected)
                </label>
                <div className="max-h-32 overflow-y-auto rounded-xl border border-ui-line bg-ui-hover divide-y divide-ui-divider">
                  {availableTopicsForLink.map((t) => {
                    const checked = linkedTopicIds.includes(t.id);
                    return (
                      <label
                        key={t.id}
                        className="flex items-center gap-2 px-2.5 py-1 text-[11px] cursor-pointer hover:bg-ui-hover"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setLinkedTopicIds((prev) =>
                              checked ? prev.filter((id) => id !== t.id) : [...prev, t.id]
                            )
                          }
                          className="h-3 w-3 rounded border-ui-line-strong text-ui-accent"
                        />
                        <span className="truncate text-ui-ink">{t.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-br from-ui-success-strong to-ui-success-strong px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95"
            >
              <Plus className="h-4 w-4" />
              Create Goal for {formatDisplayDate(selectedDate, 'MMM d')}
            </button>
          </div>
        </form>

        {/* Active Goals for Selected Date + Archive/Other Dates */}
        <div className="space-y-4">
          <div className="surface-card overflow-hidden">
            <div className="surface-header px-4 py-3">
              <h3 className="font-display text-sm font-bold text-ui-ink">
                Active Goals for {formatDisplayDate(selectedDate, 'EEEE, MMM d, yyyy')} (
                {dayMetrics.goalsForDate.length})
              </h3>
            </div>

            <div className="p-4">
              {dayMetrics.goalsForDate.length === 0 ? (
                <div className="py-8 text-center text-xs text-ui-copy">
                  No daily goals for this date.
                </div>
              ) : (
                <div className="space-y-3">
                  {dayMetrics.goalsForDate.map((g) => {
                    const subj = subjectsById.get(g.subjectId);
                    return (
                      <div
                        key={g.id}
                        className={`rounded-2xl border p-4 space-y-2.5 ${
                          g.isAchieved
                            ? 'border-ui-success-border bg-ui-success-soft/50'
                            : 'border-ui-line bg-ui-surface'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => toggleDailyGoalComplete(g.id, selectedDate)}
                              aria-label={`Toggle goal ${g.title}`}
                              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-lg border ${
                                g.isAchieved
                                  ? 'border-ui-success bg-ui-success-strong text-white'
                                  : 'border-ui-line-strong bg-ui-surface hover:border-ui-accent'
                              }`}
                            >
                              {g.isAchieved && <Check className="h-3.5 w-3.5" />}
                            </button>

                            <div className="min-w-0">
                              <div
                                className={`font-display text-sm font-bold ${
                                  g.isAchieved ? 'line-through text-ui-muted' : 'text-ui-ink'
                                }`}
                              >
                                {g.title}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                                {subj && (
                                  <span className="rounded-lg bg-ui-accent-soft px-2 py-0.5 font-semibold text-ui-accent-ink border border-ui-accent-border">
                                    {subj.name}
                                  </span>
                                )}
                                {g.module && (
                                  <span className="rounded-lg bg-ui-hover px-2 py-0.5 font-medium text-ui-copy">
                                    Module: {g.module}
                                  </span>
                                )}
                                {g.activityFilter && g.activityFilter !== 'Any' && (
                                  <span className="rounded-lg bg-ui-warning-soft px-2 py-0.5 font-semibold text-ui-warning-ink border border-ui-warning-border">
                                    {g.activityFilter}
                                  </span>
                                )}
                                {g.recurrence && g.recurrence !== 'none' && (
                                  <span className="inline-flex items-center gap-1 rounded-lg bg-ui-sky-soft px-2 py-0.5 font-semibold text-ui-sky border border-ui-sky-border">
                                    <Repeat className="h-3 w-3" />
                                    {g.recurrence === 'daily' ? 'Daily' : 'Weekdays'}
                                  </span>
                                )}
                                {g.goalMode === 'module' && typeof g.moduleTotal === 'number' && (
                                  <span className="font-semibold text-ui-copy">
                                    Module coverage: {g.moduleDone}/{g.moduleTotal} topics
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => incrementDailyGoalProgress(g.id, selectedDate, -1)}
                              className="btn-pastel p-1 text-ui-copy"
                              title="Decrease count"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="min-w-[54px] text-center text-xs font-bold tabular-nums text-ui-ink">
                              {g.currentCount} / {g.targetCount}
                            </span>
                            <button
                              type="button"
                              onClick={() => incrementDailyGoalProgress(g.id, selectedDate, 1)}
                              className="btn-pastel p-1 text-ui-copy"
                              title="Increase count"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteDailyGoal(g.id)}
                              className="rounded-xl p-1 text-ui-muted hover:bg-ui-danger-soft hover:text-ui-danger-ink"
                              aria-label={`Delete goal ${g.title}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <ProgressBar
                          value={g.currentCount}
                          max={g.targetCount}
                          size="sm"
                          showLabel
                          tone={g.isAchieved ? 'emerald' : 'indigo'}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {otherGoals.length > 0 && (
            <div className="surface-card overflow-hidden">
              <div className="surface-header px-4 py-2.5">
                <h3 className="font-display text-xs font-bold uppercase tracking-wide text-ui-copy">
                  Goals on Other Dates ({otherGoals.length})
                </h3>
              </div>
              <div className="divide-y divide-ui-divider">
                {otherGoals.map((g) => (
                  <div
                    key={g.id}
                    className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-ui-ink">{g.title}</div>
                      <div className="text-[11px] text-ui-muted">
                        Scheduled {formatDisplayDate(g.date, 'MMM d, yyyy')}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectDate(g.date)}
                        className="font-semibold text-ui-accent hover:underline"
                      >
                        Jump to Date
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteDailyGoal(g.id)}
                        aria-label={`Delete goal ${g.title}`}
                        className="text-ui-muted hover:text-ui-danger-ink"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
