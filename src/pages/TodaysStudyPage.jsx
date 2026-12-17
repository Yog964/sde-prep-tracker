import React, { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Focus } from 'lucide-react';
import {
  BookOpen,
  CalendarCheck,
  Check,
  ChevronRight,
  ClipboardList,
  CodeXml,
  Forward,
  Layers,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  RefreshCw,
  Sunrise,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import {
  addDaysISO,
  computeDailyStudyMetrics,
  formatDisplayDate,
} from '../domain/calculations';
import {
  INTERVIEW_STATUSES,
  LEARNING_LEVEL_OPTIONS,
  PRACTICAL_STATUSES,
  THEORY_STATUSES,
} from '../domain/constants';
import { useDerivedData } from '../store/useDerivedData';
import { usePrepStore } from '../store/usePrepStore';
import { Badge } from '../components/Badge';
import { DailyGoalsDialog } from '../components/DailyGoalsDialog';
import { ProgressBar } from '../components/ProgressBar';
import { SoftIcon } from '../components/SoftIcon';

const STUDY_SUBJECT_ICONS = {
  'sub-02': CodeXml,
  'sub-12': LayoutGrid,
};

function getStudySubjectHue(subject) {
  return ((subject?.number ?? 0) * 137.508 + 305) % 360;
}

export function TodaysStudyPage() {
  const { state } = useLocation();
  const {
    activeSubjects,
    subjectsById,
    derivedTopics,
    derivedTopicsById,
    dailyTasks,
    dailyGoals,
    studySessions,
    today,
  } = useDerivedData();

  const scheduleTopicsToDate = usePrepStore((s) => s.scheduleTopicsToDate);
  const addCustomDailyTask = usePrepStore((s) => s.addCustomDailyTask);
  const updateDailyTask = usePrepStore((s) => s.updateDailyTask);
  const updateDailyTaskStatus = usePrepStore((s) => s.updateDailyTaskStatus);
  const moveDailyTask = usePrepStore((s) => s.moveDailyTask);
  const carryForwardUnfinishedTasks = usePrepStore((s) => s.carryForwardUnfinishedTasks);
  const removeDailyTask = usePrepStore((s) => s.removeDailyTask);
  const updateTopic = usePrepStore((s) => s.updateTopic);
  const recordRevisionToday = usePrepStore((s) => s.recordRevisionToday);
  const toggleDailyGoalComplete = usePrepStore((s) => s.toggleDailyGoalComplete);
  const incrementDailyGoalProgress = usePrepStore((s) => s.incrementDailyGoalProgress);
  const openTopicDrawer = usePrepStore((s) => s.openTopicDrawer);

  const [selectedDate, setSelectedDate] = useState(today);
  const [expandedSubjectKey, setExpandedSubjectKey] = useState(null);
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [expandedTaskIds, setExpandedTaskIds] = useState(() => new Set());

  const [bucketPickerOpen, setBucketPickerOpen] = useState(() => state?.openTaskPicker === true);
  const [bucketMode, setBucketMode] = useState('syllabus'); // 'syllabus' | 'custom'
  const [pickerSubjectId, setPickerSubjectId] = useState(activeSubjects[0]?.id || '');
  const [pickerModule, setPickerModule] = useState('all');
  const [pickerSearch, setPickerSearch] = useState('');

  const [customTitle, setCustomTitle] = useState('');
  const [customSubjectId, setCustomSubjectId] = useState('');
  const [editingTaskId, setEditingTaskId] = useState(null);
  const [editingTaskTitle, setEditingTaskTitle] = useState('');

  const metrics = useMemo(
    () =>
      computeDailyStudyMetrics(
        selectedDate,
        dailyTasks,
        dailyGoals,
        studySessions,
        derivedTopics,
        derivedTopicsById,
        subjectsById
      ),
    [selectedDate, dailyTasks, dailyGoals, studySessions, derivedTopics, derivedTopicsById, subjectsById]
  );

  // Build subject summaries & module-grouped tasks for the selected date
  const tasksGroupedBySubject = useMemo(() => {
    const map = new Map();
    for (const task of metrics.tasksForDate) {
      const key = task.resolvedSubjectId || '__general__';
      if (!map.has(key)) {
        map.set(key, {
          key,
          subject: task.subject || null,
          name: task.subject ? task.subject.name : 'General / Custom Tasks',
          order: task.subject ? task.subject.order : 9999,
          tasks: [],
          moduleMap: new Map(),
        });
      }
      const grp = map.get(key);
      grp.tasks.push(task);

      const modName = task.resolvedModule || (task.subject ? 'General' : 'Custom Tasks');
      if (!grp.moduleMap.has(modName)) grp.moduleMap.set(modName, []);
      grp.moduleMap.get(modName).push(task);
    }

    return [...map.values()]
      .sort((a, b) => a.order - b.order)
      .map((grp) => {
        const completedCount = grp.tasks.filter((t) => t.status === 'completed').length;
        const totalCount = grp.tasks.length;

        // Preserve subject's natural module order when available
        const orderedModNames = [];
        const subjModules = grp.subject?.modules || [];
        for (const m of subjModules) {
          if (grp.moduleMap.has(m)) orderedModNames.push(m);
        }
        for (const m of grp.moduleMap.keys()) {
          if (!orderedModNames.includes(m)) orderedModNames.push(m);
        }

        const modules = orderedModNames.map((modName) => {
          const list = grp.moduleMap.get(modName);
          return {
            moduleName: modName,
            tasks: list,
            completedCount: list.filter((t) => t.status === 'completed').length,
          };
        });

        return {
          key: grp.key,
          subject: grp.subject,
          name: grp.name,
          modules,
          completedCount,
          totalCount,
        };
      });
  }, [metrics.tasksForDate]);

  const expandedSubject = tasksGroupedBySubject.find((group) => group.key === expandedSubjectKey);
  const focusGroup =
    expandedSubject ??
    tasksGroupedBySubject.find((group) => group.completedCount < group.totalCount) ??
    tasksGroupedBySubject[0];

  function changeStudyDate(date) {
    if (!date || date === selectedDate) return;
    setSelectedDate(date);
    setExpandedSubjectKey(null);
  }

  function toggleStudySubject(key) {
    setExpandedSubjectKey((prev) => prev === key ? null : key);
  }

  const toggleTaskExpanded = (taskId) => {
    setExpandedTaskIds((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  };

  const pickerSubject = subjectsById.get(pickerSubjectId) || activeSubjects[0];
  const pickerModules = pickerSubject?.modules || [];
  const scheduledTodayTopicIds = useMemo(() => {
    const set = new Set();
    for (const t of metrics.tasksForDate) {
      if (t.topicId) set.add(t.topicId);
    }
    return set;
  }, [metrics.tasksForDate]);

  const pickerTopics = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return derivedTopics
      .filter((t) => {
        if (t.archived) return false;
        if (pickerSubject && t.subjectId !== pickerSubject.id) return false;
        if (pickerModule !== 'all' && t.module !== pickerModule) return false;
        if (q && !`${t.id} ${t.name} ${t.module}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .slice(0, 60);
  }, [derivedTopics, pickerSubject, pickerModule, pickerSearch]);

  const handleAddCustomTask = async (e) => {
    e.preventDefault();
    if (!customTitle.trim()) return;
    await addCustomDailyTask({
      date: selectedDate,
      title: customTitle,
      subjectId: customSubjectId,
      activityTag: 'Learning',
      priority: 'Important',
    });
    setCustomTitle('');
  };

  return (
    <div className="today-workspace">
      <section className="today-header surface-card p-3.5" aria-label="Daily study summary">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <input
            type="date"
            aria-label="Select study date"
            value={selectedDate}
            onChange={(event) => changeStudyDate(event.target.value)}
            className="surface-input min-h-9 min-w-0 px-2.5 font-bold"
          />
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Link to="/focus" className="btn-pastel min-h-9 px-3 text-xs font-bold">
              <Focus className="h-4 w-4" aria-hidden="true" /> Focus Mode
            </Link>
            <button
              type="button"
              onClick={() => setBucketPickerOpen((open) => !open)}
              aria-expanded={bucketPickerOpen}
              aria-controls="today-task-picker"
              className="btn-primary min-h-9 px-3 text-xs"
            >
              {bucketPickerOpen ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {bucketPickerOpen ? 'Close Add Task' : 'Add Task'}
            </button>
          </div>
        </div>
        {selectedDate !== today && (
          <button
            type="button"
            onClick={() => changeStudyDate(today)}
            className="mt-2 text-xs font-semibold text-ui-accent hover:underline"
          >
            Jump to Today
          </button>
        )}
        <div className="mt-3">
          <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-bold">
            <span>Daily progress</span>
            <span className="tabular-nums text-ui-accent-ink">
              {metrics.completedCount}/{metrics.plannedCount} done · {metrics.completionPct.toFixed(0)}%
            </span>
          </div>
          <ProgressBar value={metrics.completedCount} max={metrics.plannedCount} size="sm" />
        </div>
      </section>

      <div className="today-tasks min-w-0 space-y-3.5">
        {/* Single Available Syllabus Bucket Panel (+ Optional Custom Task Mode) */}
        {bucketPickerOpen && (
          <div
            id="today-task-picker"
            aria-label="Available Syllabus Bucket"
            className="surface-card space-y-3 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl border border-ui-line bg-ui-surface p-1">
                <button
                  type="button"
                  onClick={() => setBucketMode('syllabus')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    bucketMode === 'syllabus'
                      ? 'bg-ui-accent-soft text-ui-accent-ink'
                      : 'text-ui-copy hover:text-ui-ink'
                  }`}
                >
                  <SoftIcon name="book" className="h-3.5 w-3.5" />
                  Available Syllabus Bucket
                </button>
                <button
                  type="button"
                  onClick={() => setBucketMode('custom')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    bucketMode === 'custom'
                      ? 'bg-ui-accent-soft text-ui-accent-ink'
                      : 'text-ui-copy hover:text-ui-ink'
                  }`}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Custom Task
                </button>
              </div>

              <span className="text-[11px] font-medium text-ui-copy">
                Adding to {selectedDate === today ? 'Today' : formatDisplayDate(selectedDate, 'EEE, MMM d')}
              </span>
            </div>

            {bucketMode === 'syllabus' ? (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <select
                    aria-label="Bucket subject"
                    value={pickerSubject?.id || ''}
                    onChange={(e) => {
                      setPickerSubjectId(e.target.value);
                      setPickerModule('all');
                    }}
                    className="surface-input px-2.5 py-1.5 font-semibold"
                  >
                    {activeSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {String(s.number).padStart(2, '0')}. {s.name}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Bucket module"
                    value={pickerModule}
                    onChange={(e) => setPickerModule(e.target.value)}
                    className="surface-input px-2.5 py-1.5"
                  >
                    <option value="all">All modules ({pickerModules.length})</option>
                    {pickerModules.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>

                  <div className="relative">
                    <span className="pointer-events-none absolute left-2.5 top-2 text-ui-muted">
                      <SoftIcon name="search" className="h-3.5 w-3.5" />
                    </span>
                    <input
                      type="text"
                      value={pickerSearch}
                      onChange={(e) => setPickerSearch(e.target.value)}
                      placeholder="Search topics..."
                      className="surface-input w-full py-1.5 pl-8 pr-2.5"
                    />
                  </div>
                </div>

                <div className="max-h-56 overflow-y-auto divide-y divide-ui-divider rounded-xl border border-ui-line bg-ui-surface">
                  {pickerTopics.length === 0 ? (
                    <div className="p-4 text-center text-xs text-ui-muted">
                      No matching topics found in this filter.
                    </div>
                  ) : (
                    pickerTopics.map((t) => {
                      const alreadyAdded = scheduledTodayTopicIds.has(t.id);
                      return (
                        <div
                          key={t.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-ui-hover/75"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-ui-ink truncate">
                              <span className="mr-1.5 font-mono text-[10px] text-ui-muted">
                                {t.id}
                              </span>
                              {t.name}
                            </div>
                            <div className="text-[11px] text-ui-muted truncate">
                              {t.module} ·{' '}
                              {t.learningLevel === 'Unassessed'
                                ? 'Unassessed'
                                : `${t.learningLevel} · ${t.readiness}`}
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={alreadyAdded}
                            onClick={() =>
                              scheduleTopicsToDate({
                                topicIds: [t.id],
                                date: selectedDate,
                                activityTag: 'Learning',
                              })
                            }
                            className={`rounded-xl px-2.5 py-1 text-[11px] font-semibold shrink-0 transition-colors ${
                              alreadyAdded
                                ? 'bg-ui-success-soft text-ui-success-ink border border-ui-success-border cursor-default'
                                : 'btn-primary'
                            }`}
                          >
                            {alreadyAdded ? 'Added' : '+ Add'}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleAddCustomTask}
                className="flex flex-wrap items-center gap-2"
              >
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="Enter custom study task (e.g., Revise 5 tree problems)..."
                  className="surface-input flex-1 min-w-[200px] px-3 py-1.5"
                />
                <select
                  aria-label="Custom task subject"
                  value={customSubjectId}
                  onChange={(e) => setCustomSubjectId(e.target.value)}
                  className="surface-input max-w-[180px] px-2.5 py-1.5"
                >
                  <option value="">General</option>
                  {activeSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="btn-primary px-3 py-1.5 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Custom Task
                </button>
              </form>
            )}
          </div>
        )}

        <section className="surface-card p-3 sm:p-4" aria-labelledby="study-tasks-title">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="study-tasks-title" className="flex items-center gap-2 text-sm font-extrabold sm:text-base">
              <Sunrise className="h-5 w-5 shrink-0 text-ui-warning" aria-hidden="true" />
              {selectedDate === today ? 'Today’s Tasks' : 'Planned Tasks'} ({metrics.plannedCount})
            </h2>
            <Link to="/planner" className="text-xs font-bold text-ui-accent hover:underline">
              Weekly Planner →
            </Link>
          </div>
          {metrics.tasksForDate.length === 0 ? (
            <div className="rounded-xl border bg-ui-panel p-6 text-center">
              <p className="text-xs font-semibold text-ui-copy">
                No tasks planned for {formatDisplayDate(selectedDate, 'MMM d, yyyy')} yet.
              </p>
              <p className="mt-1 text-xs text-ui-muted">
                Click &ldquo;Add Task&rdquo; to pick topics from the Available Syllabus Bucket or plan from your Weekly Planner.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {tasksGroupedBySubject.map((group) => {
                const isOpen = expandedSubject?.key === group.key;
                const panelId = `study-tasks-${group.key}`;
                const SubjectIcon = STUDY_SUBJECT_ICONS[group.key] || Layers;
                return (
                  <article key={group.key} className="today-subject" style={{ '--study-hue': getStudySubjectHue(group.subject) }}>
                    <h3>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() => toggleStudySubject(group.key)}
                        className="today-subject-heading"
                      >
                        <ChevronRight
                          className={`h-4 w-4 shrink-0 transition-transform ${isOpen ? 'rotate-90' : ''}`}
                          aria-hidden="true"
                        />
                        <SubjectIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 flex-1 break-words text-sm font-extrabold">{group.name}</span>
                        <span className="today-subject-count">
                          {group.completedCount}/{group.totalCount} done
                        </span>
                      </button>
                    </h3>

                    <div
                      id={panelId}
                      role="region"
                      aria-label={`Planned tasks for ${group.name}`}
                      hidden={!isOpen}
                      className="space-y-2 px-2.5 pb-2.5 pt-2"
                    >
                      {isOpen && group.modules.map((mod) => (
                        <details key={mod.moduleName} className="today-module group rounded-xl border border-ui-line">
                          <summary className="today-module-heading flex cursor-pointer list-none items-center gap-2 rounded-[inherit] px-2.5 py-2">
                            <ChevronRight className="h-4 w-4 shrink-0 transition-transform group-open:rotate-90" aria-hidden="true" />
                            <span className="min-w-0 flex-1 text-xs font-bold uppercase">
                              {mod.moduleName}
                            </span>
                            <span className="shrink-0 text-xs font-bold tabular-nums">
                              {mod.completedCount} / {mod.tasks.length}
                            </span>
                          </summary>

                          <div className="divide-y divide-ui-divider">
                            {mod.tasks.map((task) => {
                              const isDone = task.status === 'completed';
                              const topic = task.liveTopic;
                              const isExpanded = expandedTaskIds.has(task.id);

                              return (
                                <div
                                  key={task.id}
                                  className={`px-2.5 py-1.5 transition-colors sm:px-3 ${
                                    isDone ? 'bg-ui-success-soft/25' : 'hover:bg-ui-panel'
                                  }`}
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                                    <div className="flex min-w-0 flex-1 basis-full items-center gap-2.5 sm:basis-auto">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateDailyTaskStatus(
                                            task.id,
                                            isDone ? 'pending' : 'completed'
                                          )
                                        }
                                        aria-label={`Mark "${task.resolvedTitle}" ${isDone ? 'pending' : 'completed'}`}
                                        aria-pressed={isDone}
                                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                                          isDone
                                            ? 'border-ui-success bg-ui-success-strong text-white'
                                            : 'border-ui-line-strong bg-ui-surface hover:border-ui-accent'
                                        }`}
                                      >
                                        {isDone && <Check className="h-3 w-3" />}
                                      </button>

                                      <div className="min-w-0 flex-1">
                                        {editingTaskId === task.id && !task.isLinkedTopic ? (
                                          <form
                                            onSubmit={async (e) => {
                                              e.preventDefault();
                                              const trimmed = editingTaskTitle.trim();
                                              if (trimmed)
                                                await updateDailyTask(task.id, { title: trimmed });
                                              setEditingTaskId(null);
                                            }}
                                            className="flex flex-wrap items-center gap-1.5"
                                          >
                                            <input
                                              type="text"
                                              value={editingTaskTitle}
                                              onChange={(e) => setEditingTaskTitle(e.target.value)}
                                              autoFocus
                                              className="surface-input min-w-0 flex-1 px-2 py-0.5"
                                            />
                                            <button
                                              type="submit"
                                              className="btn-primary px-2 py-0.5 text-[11px]"
                                            >
                                              Save
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => setEditingTaskId(null)}
                                              className="btn-pastel px-2 py-0.5 text-[11px]"
                                            >
                                              Cancel
                                            </button>
                                          </form>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => toggleTaskExpanded(task.id)}
                                            className="w-full text-left flex items-center gap-2 min-w-0"
                                          >
                                            {task.topicId && (
                                              <span className="font-mono text-[11px] font-medium text-ui-muted shrink-0">
                                                {task.topicId}
                                              </span>
                                            )}
                                            <span
                                              className={`min-w-0 text-xs font-semibold sm:text-sm ${
                                                isDone
                                                  ? 'line-through text-ui-muted'
                                                  : 'text-ui-ink hover:text-ui-accent'
                                              }`}
                                            >
                                              {task.resolvedTitle}
                                            </span>
                                          </button>
                                        )}
                                      </div>
                                    </div>

                                    {/* Compact Status Indicators + Expand Toggle */}
                                    <div className="flex flex-wrap items-center gap-1.5 pl-7 sm:pl-0">
                                      {topic ? (
                                        <>
                                          {topic.learningLevel !== 'Unassessed' && (
                                            <Badge variant="level" value={topic.learningLevel} />
                                          )}
                                          <Badge variant="readiness" value={topic.readiness} />
                                        </>
                                      ) : (
                                        <span className="rounded-lg border border-ui-line bg-ui-hover px-2 py-0.5 text-[10px] font-semibold text-ui-muted">
                                          Custom
                                        </span>
                                      )}

                                      <button
                                        type="button"
                                        onClick={() => toggleTaskExpanded(task.id)}
                                        aria-expanded={isExpanded}
                                        aria-label={`Expand options for ${task.resolvedTitle}`}
                                        className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                          isExpanded
                                            ? 'border-ui-accent-border bg-ui-accent-soft text-ui-accent-ink'
                                            : 'border-ui-line bg-ui-surface text-ui-copy hover:bg-ui-hover hover:text-ui-ink'
                                        }`}
                                      >
                                        <List className="h-3.5 w-3.5 text-ui-accent" aria-hidden="true" />
                                        {topic ? 'Assess' : 'Options'}
                                      </button>
                                    </div>
                                  </div>

                                  {/* Expanded Topic Learning Assessment & Task Actions */}
                                  {isExpanded && (
                                    <div className="surface-sub mt-2.5 space-y-2.5 p-3 sm:ml-7">
                                      {topic && (
                                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                          <div>
                                            <label className="block text-[10px] font-bold uppercase tracking-wide text-ui-copy mb-0.5">
                                              Level
                                            </label>
                                            <select
                                              aria-label={`Learning level for ${topic.name}`}
                                              value={topic.learningLevel}
                                              onChange={(e) =>
                                                updateTopic(topic.id, {
                                                  learningLevel: e.target.value,
                                                  firstStudyDate:
                                                    topic.firstStudyDate ||
                                                    (selectedDate <= today ? selectedDate : null),
                                                })
                                              }
                                              className="surface-input w-full bg-ui-surface px-2 py-1 font-semibold"
                                            >
                                              {LEARNING_LEVEL_OPTIONS.map((o) => (
                                                <option key={o.value} value={o.value}>
                                                  {o.value}
                                                </option>
                                              ))}
                                            </select>
                                          </div>

                                          <div>
                                            <label className="block text-[10px] font-bold uppercase tracking-wide text-ui-copy mb-0.5">
                                              Theory
                                            </label>
                                            <select
                                              aria-label={`Theory status for ${topic.name}`}
                                              value={topic.theoryStatus}
                                              onChange={(e) =>
                                                updateTopic(topic.id, {
                                                  theoryStatus: e.target.value,
                                                })
                                              }
                                              className="surface-input w-full bg-ui-surface px-2 py-1 font-medium"
                                            >
                                              {THEORY_STATUSES.map((s) => (
                                                <option key={s} value={s}>
                                                  {s}
                                                </option>
                                              ))}
                                            </select>
                                          </div>

                                          <div>
                                            <label className="block text-[10px] font-bold uppercase tracking-wide text-ui-copy mb-0.5">
                                              Practical
                                            </label>
                                            <select
                                              aria-label={`Practical status for ${topic.name}`}
                                              value={topic.practicalStatus}
                                              onChange={(e) =>
                                                updateTopic(topic.id, {
                                                  practicalStatus: e.target.value,
                                                })
                                              }
                                              className="surface-input w-full bg-ui-surface px-2 py-1 font-medium"
                                            >
                                              {PRACTICAL_STATUSES.map((s) => (
                                                <option key={s} value={s}>
                                                  {s}
                                                </option>
                                              ))}
                                            </select>
                                          </div>

                                          <div>
                                            <label className="block text-[10px] font-bold uppercase tracking-wide text-ui-copy mb-0.5">
                                              Interview Qs
                                            </label>
                                            <select
                                              aria-label={`Interview practice status for ${topic.name}`}
                                              value={topic.interviewStatus}
                                              onChange={(e) =>
                                                updateTopic(topic.id, {
                                                  interviewStatus: e.target.value,
                                                })
                                              }
                                              className="surface-input w-full bg-ui-surface px-2 py-1 font-medium"
                                            >
                                              {INTERVIEW_STATUSES.map((s) => (
                                                <option key={s} value={s}>
                                                  {s}
                                                </option>
                                              ))}
                                            </select>
                                          </div>
                                        </div>
                                      )}

                                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-ui-line">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <input
                                            type="date"
                                            aria-label={`Reschedule ${task.resolvedTitle}`}
                                            value={task.date}
                                            onChange={(e) => {
                                              if (e.target.value && e.target.value !== task.date) {
                                                moveDailyTask(
                                                  task.id,
                                                  e.target.value,
                                                  e.target.value > task.date && !isDone
                                                );
                                              }
                                            }}
                                            title="Reschedule task to another date"
                                            className="surface-input bg-ui-surface px-2 py-1"
                                          />

                                          {!isDone && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                moveDailyTask(
                                                  task.id,
                                                  addDaysISO(selectedDate, 1),
                                                  true
                                                )
                                              }
                                              className="btn-pastel px-2.5 py-1 text-[11px]"
                                            >
                                              Tomorrow →
                                            </button>
                                          )}

                                          {task.isLinkedTopic ? (
                                            <button
                                              type="button"
                                              onClick={() => openTopicDrawer(task.topicId, true)}
                                              className="rounded-xl border border-ui-accent-border bg-ui-accent-soft px-2.5 py-1 text-[11px] font-semibold text-ui-accent-ink hover:bg-ui-accent-soft"
                                            >
                                              Topic Notes &amp; Details →
                                            </button>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setEditingTaskId(task.id);
                                                setEditingTaskTitle(task.resolvedTitle);
                                              }}
                                              className="btn-pastel px-2.5 py-1 text-[11px]"
                                            >
                                              <Pencil className="h-3 w-3" />
                                              Rename
                                            </button>
                                          )}
                                        </div>

                                        <button
                                          type="button"
                                          onClick={() => removeDailyTask(task.id)}
                                          className="inline-flex items-center gap-1 rounded-xl border border-ui-danger-border bg-ui-danger-soft px-2.5 py-1 text-[11px] font-semibold text-ui-danger-ink hover:bg-ui-danger-soft"
                                        >
                                          <Trash2 className="h-3 w-3" />
                                          Remove
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </details>
                      ))}
                      {isOpen && group.subject && (
                        <Link to={`/subjects/${group.subject.id}`} className="inline-block px-1 text-xs font-semibold text-ui-accent hover:underline">
                          Open subject →
                        </Link>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Unfinished Tasks from Previous Days */}
        {metrics.unfinishedPreviousTasks.length > 0 && (
          <div className="surface-card overflow-hidden border-ui-warning-border">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ui-warning-border bg-ui-warning-soft px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="text-ui-warning">
                  <SoftIcon name="alert" className="h-4 w-4" />
                </span>
                <h3 className="font-display text-sm font-bold text-ui-warning-ink">
                  Unfinished Tasks from Previous Days ({metrics.unfinishedPreviousTasks.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() =>
                  carryForwardUnfinishedTasks({
                    beforeDate: selectedDate,
                    targetDate: selectedDate,
                  })
                }
                className="inline-flex items-center gap-1 rounded-xl bg-ui-warning-strong px-2.5 py-1 text-xs font-semibold text-white hover:bg-ui-warning-strong"
              >
                <Forward className="h-3.5 w-3.5" />
                Move All to {selectedDate === today ? 'Today' : formatDisplayDate(selectedDate, 'MMM d')}
              </button>
            </div>

            <div className="divide-y divide-ui-divider">
              {metrics.unfinishedPreviousTasks.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs hover:bg-ui-warning-soft/60"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-ui-ink">{t.resolvedTitle}</div>
                    <div className="text-[11px] text-ui-copy">
                      Originally planned for {formatDisplayDate(t.date, 'EEE, MMM d')}
                      {t.subject ? ` · ${t.subject.name}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateDailyTaskStatus(t.id, 'completed')}
                      className="rounded-xl border border-ui-success-border bg-ui-success-soft px-2.5 py-1 text-[11px] font-semibold text-ui-success-ink hover:bg-ui-success-soft"
                    >
                      Mark Done
                    </button>
                    <button
                      type="button"
                      onClick={() => moveDailyTask(t.id, selectedDate, true)}
                      className="rounded-xl border border-ui-accent-border bg-ui-accent-soft px-2.5 py-1 text-[11px] font-semibold text-ui-accent-ink hover:bg-ui-accent-soft"
                    >
                      Bring to Day
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <aside className="today-rail min-w-0 space-y-3.5" aria-label="Study support">
        <section className="surface-card p-3.5" aria-labelledby="daily-focus-title">
          <h3 id="daily-focus-title" className="flex items-center gap-2 text-sm font-extrabold">
            <Target className="h-4 w-4 text-ui-accent" aria-hidden="true" />
            Daily Focus
          </h3>
          {focusGroup ? (
            <button
              type="button"
              aria-expanded={expandedSubject?.key === focusGroup.key}
              aria-controls={`study-tasks-${focusGroup.key}`}
              onClick={() => toggleStudySubject(focusGroup.key)}
              className="today-focus-subject"
              style={{ '--study-hue': getStudySubjectHue(focusGroup.subject) }}
            >
              <BookOpen className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold">
                  {expandedSubject ? 'Current subject' : 'Suggested subject'}
                </span>
                <span className="mt-0.5 block break-words text-sm font-extrabold leading-snug">{focusGroup.name}</span>
                <span className="mt-0.5 block text-xs tabular-nums">
                  {focusGroup.totalCount - focusGroup.completedCount} remaining · {focusGroup.totalCount} planned
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
          ) : (
            <p className="mt-2 text-xs text-ui-copy">No subject planned for this date.</p>
          )}
        </section>

        {/* Card 1: Daily Goals for Selected Date */}
        <div className="surface-card overflow-hidden">
          <div className="surface-header flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="text-ui-success">
                <SoftIcon name="target" className="h-4 w-4" />
              </span>
              <h3 className="font-display text-sm font-bold text-ui-ink">
                Daily Goals ({metrics.goalsAchievedCount}/{metrics.goalsTotalCount})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setGoalsOpen(true)}
              className="text-xs font-semibold text-ui-accent hover:underline"
              aria-haspopup="dialog"
            >
              Manage →
            </button>
          </div>

          <div className="p-4">
            {metrics.goalsForDate.length === 0 ? (
              <div className="space-y-2 text-center">
                <ClipboardList className="mx-auto h-7 w-7 text-ui-accent" aria-hidden="true" />
                <p className="text-xs text-ui-copy">No daily goals for this date.</p>
                <button
                  type="button"
                  onClick={() => setGoalsOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-ui-accent-border bg-ui-accent-soft px-3 py-1.5 text-xs font-semibold text-ui-accent-ink hover:bg-ui-accent-soft"
                  aria-haspopup="dialog"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Create Goal
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {metrics.goalsForDate.map((g) => (
                  <div
                    key={g.id}
                    className={`rounded-xl border p-3 space-y-2 ${
                      g.isAchieved
                        ? 'border-ui-success-border bg-ui-success-soft/55'
                        : 'border-ui-line bg-ui-panel'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => toggleDailyGoalComplete(g.id, selectedDate)}
                        className="flex items-start gap-2 text-left min-w-0"
                      >
                        <span
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-md border ${
                            g.isAchieved
                              ? 'border-ui-success bg-ui-success-strong text-white'
                              : 'border-ui-line-strong bg-ui-surface'
                          }`}
                        >
                          {g.isAchieved && <Check className="h-3 w-3" />}
                        </span>
                        <span
                          className={`text-xs font-bold ${
                            g.isAchieved ? 'line-through text-ui-muted' : 'text-ui-ink'
                          }`}
                        >
                          {g.title}
                        </span>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-xs font-bold tabular-nums text-ui-accent">
                          {g.currentCount}/{g.targetCount}
                        </span>
                        <button
                          type="button"
                          onClick={() => incrementDailyGoalProgress(g.id, selectedDate, 1)}
                          className="btn-pastel px-1.5 py-0.5 text-[10px]"
                        >
                          +1
                        </button>
                      </div>
                    </div>
                    <ProgressBar
                      value={g.currentCount}
                      max={g.targetCount}
                      size="sm"
                      tone={g.isAchieved ? 'emerald' : 'indigo'}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Card 2: Due & Overdue Revisions */}
        <div className="surface-card overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-ui-danger-border bg-ui-danger-soft px-4 py-3">
            <div className="flex items-center gap-2">
              <RefreshCw className="h-4 w-4 shrink-0 text-ui-danger" aria-hidden="true" />
              <h3 className="font-display text-sm font-bold text-ui-ink">
                Due &amp; Overdue Revisions ({metrics.dueRevisions.length})
              </h3>
            </div>
            <Link
              to="/revisions"
              className="text-xs font-semibold text-ui-accent hover:underline"
            >
              Queue →
            </Link>
          </div>

          <div className="p-3.5">
            {metrics.dueRevisions.length === 0 ? (
              <div className="space-y-2 py-1 text-center text-xs text-ui-copy">
                <CalendarCheck className="mx-auto h-8 w-8 text-ui-accent" aria-hidden="true" />
                <p>All scheduled revisions are up to date!</p>
              </div>
            ) : (
              <div className="divide-y divide-ui-divider max-h-96 overflow-y-auto">
                {metrics.dueRevisions.slice(0, 12).map((t) => {
                  const subj = subjectsById.get(t.subjectId);
                  const inDayPlan = scheduledTodayTopicIds.has(t.id);
                  return (
                    <div key={t.id} className="py-2.5 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => openTopicDrawer(t.id)}
                          className="min-w-0 text-left"
                        >
                          <div className="text-xs font-bold text-ui-ink hover:text-ui-accent truncate">
                            {t.name}
                          </div>
                          <div className="text-[11px] text-ui-muted truncate">
                            {subj?.name} · Due {formatDisplayDate(t.nextRevisionDate, 'MMM d')}
                          </div>
                        </button>
                        <Badge variant="revision" value={t.revisionStatus} />
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => recordRevisionToday(t.id)}
                          className="rounded-xl border border-ui-success-border bg-ui-success-soft px-2 py-0.5 text-[10px] font-bold text-ui-success-ink hover:bg-ui-success-soft"
                        >
                          Record Revision Today
                        </button>
                        {!inDayPlan && (
                          <button
                            type="button"
                            onClick={() =>
                              scheduleTopicsToDate({
                                topicIds: [t.id],
                                date: selectedDate,
                                activityTag: 'Revision',
                              })
                            }
                            className="rounded-xl border border-ui-accent-border bg-ui-accent-soft px-2 py-0.5 text-[10px] font-bold text-ui-accent-ink hover:bg-ui-accent-soft"
                          >
                            + Add to Day
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </aside>

      {goalsOpen && (
        <DailyGoalsDialog
          selectedDate={selectedDate}
          onSelectDate={changeStudyDate}
          dayMetrics={metrics}
          onClose={() => setGoalsOpen(false)}
        />
      )}
    </div>
  );
}
