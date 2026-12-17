import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  PanelLeftOpen,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  addDaysISO,
  computeWeeklyWorkspaceMetrics,
  formatDisplayDate,
  getMondayOfWeekISO,
} from '../domain/calculations';
import { useDerivedData } from '../store/useDerivedData';
import { usePrepStore } from '../store/usePrepStore';
import { Badge } from '../components/Badge';
import { ProgressBar } from '../components/ProgressBar';
import { SoftIcon, SoftIconBadge } from '../components/SoftIcon';

const DAY_SUBJECT_VISUALS = {
  'sub-01': { name: 'layers', tone: 'butter' },
  'sub-02': { name: 'code', tone: 'blue' },
  'sub-03': { name: 'database', tone: 'plum' },
  'sub-04': { name: 'database', tone: 'blue' },
  'sub-05': { name: 'settings', tone: 'plum' },
  'sub-06': { name: 'roadmap', tone: 'mint' },
  'sub-12': { name: 'layers', tone: 'plum' },
};

function groupDayTasks(tasks) {
  const subjects = new Map();
  for (const task of tasks) {
    const subjectKey = task.resolvedSubjectId || '__general__';
    if (!subjects.has(subjectKey)) {
      subjects.set(subjectKey, {
        key: subjectKey,
        subject: task.subject,
        modules: new Map(),
        completed: 0,
        total: 0,
      });
    }
    const group = subjects.get(subjectKey);
    const moduleName = task.resolvedModule || 'General';
    if (!group.modules.has(moduleName)) group.modules.set(moduleName, []);
    group.modules.get(moduleName).push(task);
    group.total += 1;
    if (task.status === 'completed') group.completed += 1;
  }
  return [...subjects.values()];
}

export function WeeklyPlannerPage() {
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

  const openTopicDrawer = usePrepStore((s) => s.openTopicDrawer);
  const scheduleTopicsToDate = usePrepStore((s) => s.scheduleTopicsToDate);
  const addCustomDailyTask = usePrepStore((s) => s.addCustomDailyTask);
  const updateDailyTask = usePrepStore((s) => s.updateDailyTask);
  const updateDailyTaskStatus = usePrepStore((s) => s.updateDailyTaskStatus);
  const moveDailyTask = usePrepStore((s) => s.moveDailyTask);
  const removeDailyTask = usePrepStore((s) => s.removeDailyTask);

  // Week navigation
  const [weekStartISO, setWeekStartISO] = useState(() => getMondayOfWeekISO(today));
  const [selectedDayDate, setSelectedDayDate] = useState(today);

  // Collapsible Syllabus Bucket
  const [bucketOpen, setBucketOpen] = useState(true);
  const [bucketView, setBucketView] = useState('subjects');
  const [bucketSearch, setBucketSearch] = useState('');
  const [expandedSubjectId, setExpandedSubjectId] = useState(undefined);
  const [expandedMods, setExpandedMods] = useState({});
  const [selectedTopicIds, setSelectedTopicIds] = useState(() => new Set());
  const [dragOverDate, setDragOverDate] = useState(null);

  // Optional custom task form
  const [customFormOpen, setCustomFormOpen] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customDate, setCustomDate] = useState(today);
  const [customSubjectId, setCustomSubjectId] = useState('');

  // Inline task editing (title / reschedule)
  const [editingTaskId, setEditingTaskId] = useState(null);
  const [editingTaskTitle, setEditingTaskTitle] = useState('');
  const searchingBucket = Boolean(bucketSearch.trim());

  const workspace = useMemo(
    () =>
      computeWeeklyWorkspaceMetrics(
        weekStartISO,
        dailyTasks,
        dailyGoals,
        studySessions,
        derivedTopics,
        derivedTopicsById,
        subjectsById
      ),
    [weekStartISO, dailyTasks, dailyGoals, studySessions, derivedTopics, derivedTopicsById, subjectsById]
  );

  const validSelectedDay = workspace.days.some((d) => d.date === selectedDayDate)
    ? selectedDayDate
    : workspace.days.some((d) => d.date === today)
      ? today
      : workspace.days[0]?.date || today;

  // Map topicId -> first scheduled date in visible week (subtle indicator)
  const scheduledInWeekMap = useMemo(() => {
    const map = new Map();
    const weekDates = new Set(workspace.days.map((d) => d.date));
    for (const dt of dailyTasks) {
      if (dt.topicId && weekDates.has(dt.date)) {
        map.set(dt.topicId, dt.date);
      }
    }
    return map;
  }, [dailyTasks, workspace.days]);

  // Subject -> Module -> Topic hierarchy filtered only by single search bar
  const bucketTree = useMemo(() => {
    const q = bucketSearch.trim().toLowerCase();
    const groups = [];

    for (const subj of activeSubjects) {
      const subjTopics = derivedTopics.filter((t) => {
        if (t.archived || t.subjectId !== subj.id) return false;
        if (!q) return true;
        return `${t.id} ${t.name} ${t.module} ${subj.name}`.toLowerCase().includes(q);
      });
      if (!subjTopics.length) continue;

      const byModule = new Map();
      for (const m of subj.modules || []) byModule.set(m, []);
      for (const t of subjTopics) {
        const modName = t.module || 'General';
        if (!byModule.has(modName)) byModule.set(modName, []);
        byModule.get(modName).push(t);
      }

      const modules = [];
      for (const [modName, list] of byModule.entries()) {
        if (list.length > 0) {
          modules.push({ moduleName: modName, topics: list.sort((a, b) => a.order - b.order) });
        }
      }

      if (modules.length > 0) {
        groups.push({ subject: subj, totalCount: subjTopics.length, modules });
      }
    }
    return groups;
  }, [activeSubjects, derivedTopics, bucketSearch]);

  const openSubjectId = expandedSubjectId === undefined && searchingBucket
    ? bucketTree[0]?.subject.id
    : expandedSubjectId;

  const toggleTopicSelected = (topicId) => {
    setSelectedTopicIds((prev) => {
      const next = new Set(prev);
      if (next.has(topicId)) next.delete(topicId);
      else next.add(topicId);
      return next;
    });
  };

  const toggleModuleSelected = (moduleTopics) => {
    const ids = moduleTopics.map((t) => t.id);
    setSelectedTopicIds((prev) => {
      const allSelected = ids.length > 0 && ids.every((id) => prev.has(id));
      const next = new Set(prev);
      for (const id of ids) {
        if (allSelected) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  };

  const handleAddToPlan = async () => {
    const ids = [...selectedTopicIds];
    if (!ids.length) return;
    await scheduleTopicsToDate({
      topicIds: ids,
      date: validSelectedDay,
      activityTag: 'Learning',
    });
    setSelectedTopicIds(new Set());
  };

  const handleSubmitCustomTask = async (e) => {
    e.preventDefault();
    if (!customTitle.trim()) return;
    await addCustomDailyTask({
      date: workspace.days.some((d) => d.date === customDate) ? customDate : validSelectedDay,
      title: customTitle,
      subjectId: customSubjectId,
      activityTag: 'Learning',
      priority: 'Important',
    });
    setCustomTitle('');
    setCustomFormOpen(false);
  };

  const handleSaveTaskTitle = async (taskId) => {
    const trimmed = editingTaskTitle.trim();
    if (trimmed) {
      await updateDailyTask(taskId, { title: trimmed });
    }
    setEditingTaskId(null);
    setEditingTaskTitle('');
  };

  const handleDragStartTopics = (e, topicIds) => {
    e.dataTransfer.setData(
      'application/json',
      JSON.stringify({ kind: 'schedule-topics', topicIds })
    );
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleDragStartTask = (e, task) => {
    e.dataTransfer.setData(
      'application/json',
      JSON.stringify({ kind: 'move-task', taskId: task.id, fromDate: task.date })
    );
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDropOnDay = async (e, targetDate) => {
    e.preventDefault();
    setDragOverDate(null);
    const raw = e.dataTransfer.getData('application/json');
    if (!raw) return;
    try {
      const payload = JSON.parse(raw);
      if (payload.kind === 'schedule-topics' && Array.isArray(payload.topicIds)) {
        await scheduleTopicsToDate({
          topicIds: payload.topicIds,
          date: targetDate,
          activityTag: 'Learning',
        });
        setSelectedTopicIds(new Set());
      } else if (payload.kind === 'move-task' && payload.taskId) {
        await moveDailyTask(payload.taskId, targetDate, targetDate > payload.fromDate);
      }
    } catch {
      // Ignore malformed drop payload
    }
  };

  const renderBucketModule = (subject, { moduleName, topics }, showSubject = false) => {
    const key = `${subject.id}::${moduleName}`;
    const isOpen = expandedMods[key] ?? searchingBucket;

    return (
      <div key={key} className={showSubject ? 'px-2' : 'pl-3 pr-2'}>
        <div
          draggable
          onDragStart={(event) => handleDragStartTopics(event, topics.map((topic) => topic.id))}
          className="flex items-center gap-1 rounded-lg px-1.5 py-1.5 hover:bg-ui-hover"
        >
          <input
            type="checkbox"
            checked={topics.every((topic) => selectedTopicIds.has(topic.id))}
            onChange={() => toggleModuleSelected(topics)}
            aria-label={`Select module ${moduleName}`}
            className="h-3.5 w-3.5 shrink-0 accent-ui-accent-strong"
          />
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={() => setExpandedMods((prev) => ({ ...prev, [key]: !isOpen }))}
            className="flex min-w-0 flex-1 items-center gap-1 text-left"
          >
            <ChevronRight className={`h-3.5 w-3.5 shrink-0 text-ui-muted ${isOpen ? 'rotate-90' : ''}`} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-bold" title={moduleName}>{moduleName}</span>
              {showSubject && <span className="block truncate text-[11px] text-ui-copy">{subject.name}</span>}
            </span>
            <span className="planner-count">{topics.length}</span>
          </button>
        </div>

        {isOpen && (
          <div className="space-y-0.5 pb-1 pl-3">
            {topics.map((topic) => {
              const checked = selectedTopicIds.has(topic.id);
              const plannedOn = scheduledInWeekMap.get(topic.id);
              return (
                <div
                  key={topic.id}
                  draggable
                  onDragStart={(event) =>
                    handleDragStartTopics(event, checked ? [...selectedTopicIds] : [topic.id])
                  }
                  className={`flex items-center gap-2 rounded-lg px-2 py-1 text-xs ${checked ? 'bg-ui-accent-soft' : 'hover:bg-ui-hover'}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleTopicSelected(topic.id)}
                    aria-label={`Select ${topic.name}`}
                    className="h-3.5 w-3.5 shrink-0 accent-ui-accent-strong"
                  />
                  <button
                    type="button"
                    onClick={() => openTopicDrawer(topic.id)}
                    className="min-w-0 flex-1 truncate text-left font-medium hover:text-ui-accent"
                    title={`${topic.id}: ${topic.name}`}
                  >
                    {topic.name}
                  </button>
                  {plannedOn && (
                    <span className="planner-count" title={`Planned for ${formatDisplayDate(plannedOn, 'EEE, MMM d')}`}>
                      {formatDisplayDate(plannedOn, 'EEE')}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Compact Header Bar: Week Navigation + Overall Weekly Progress + Optional Custom Task */}
      <div className="surface-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
          {/* Left: Bucket Toggle & Week Navigation */}
          <div className="flex flex-wrap items-center gap-2.5">
            {!bucketOpen && (
              <button
                type="button"
                onClick={() => setBucketOpen(true)}
                className="btn-pastel px-3 py-1.5 text-xs"
              >
                <PanelLeftOpen className="h-3.5 w-3.5 text-ui-accent" />
                Show Syllabus Bucket
              </button>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setWeekStartISO(addDaysISO(weekStartISO, -7))}
                aria-label="Previous week"
                className="btn-pastel px-2.5 py-1.5 text-xs text-ui-copy"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">Previous Week</span>
              </button>

              <span className="inline-flex items-center gap-1.5 px-2 font-display text-sm font-bold text-ui-ink whitespace-nowrap">
                <span className="text-ui-accent">
                  <SoftIcon name="calendar" className="h-4 w-4" />
                </span>
                {formatDisplayDate(workspace.startDate, 'MMM d')} –{' '}
                {formatDisplayDate(workspace.endDate, 'MMM d, yyyy')}
              </span>

              <button
                type="button"
                onClick={() => setWeekStartISO(addDaysISO(weekStartISO, 7))}
                aria-label="Next week"
                className="btn-pastel px-2.5 py-1.5 text-xs text-ui-copy"
              >
                <span className="hidden xl:inline">Next Week</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setWeekStartISO(getMondayOfWeekISO(today));
                  setSelectedDayDate(today);
                }}
                className="rounded-xl border border-ui-accent-border bg-ui-accent-soft px-2.5 py-1.5 text-xs font-semibold text-ui-accent-ink hover:bg-ui-accent-soft"
              >
                This Week
              </button>
            </div>
          </div>

          {/* Right: Overall Weekly Completion Progress + Optional Custom Task */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="surface-sub flex items-center gap-3 px-3 py-1.5">
              <div className="text-xs font-semibold text-ui-copy whitespace-nowrap">
                Weekly progress{' '}
                <strong className="text-ui-ink tabular-nums">
                  {workspace.completedTasks}/{workspace.plannedTasks}
                </strong>{' '}
                tasks
              </div>
              <div className="hidden w-20 sm:block">
                <ProgressBar
                  value={workspace.completedTasks}
                  max={workspace.plannedTasks}
                  size="sm"
                  tone={
                    workspace.completionPct >= 100 && workspace.plannedTasks > 0
                      ? 'emerald'
                      : 'indigo'
                  }
                />
              </div>
              <span className="font-display text-xs font-bold tabular-nums text-ui-accent">
                {workspace.completionPct.toFixed(0)}%
              </span>
            </div>
          </div>
        </div>

        {/* Optional Custom Task Inline Drawer */}
        {customFormOpen && (
          <form
            onSubmit={handleSubmitCustomTask}
            className="border-t border-ui-line bg-ui-panel px-4 py-3 sm:px-5 flex flex-wrap items-center gap-2"
          >
            <input
              type="text"
              required
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              aria-label="Custom task title"
              placeholder="Custom task title"
              autoFocus
              className="surface-input min-w-0 flex-1 basis-full bg-ui-surface px-3 py-1.5 sm:basis-48"
            />
            <select
              aria-label="Custom task day"
              value={workspace.days.some((d) => d.date === customDate) ? customDate : validSelectedDay}
              onChange={(e) => setCustomDate(e.target.value)}
              className="surface-input max-w-full bg-ui-surface px-2.5 py-1.5 font-semibold"
            >
              {workspace.days.map((d) => (
                <option key={d.date} value={d.date}>
                  {d.dayName} ({formatDisplayDate(d.date, 'MMM d')})
                </option>
              ))}
            </select>
            <select
              aria-label="Custom task subject"
              value={customSubjectId}
              onChange={(e) => setCustomSubjectId(e.target.value)}
              className="surface-input bg-ui-surface px-2.5 py-1.5"
            >
              <option value="">General (No Subject)</option>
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
              Add Task
            </button>
            <button
              type="button"
              onClick={() => setCustomFormOpen(false)}
              className="btn-pastel px-2.5 py-1.5 text-xs"
            >
              Cancel
            </button>
          </form>
        )}
      </div>

      <div className="planner-workspace" data-bucket-open={bucketOpen}>
        {bucketOpen && (
          <section
            aria-label="Available syllabus bucket"
            className="surface-card planner-bucket flex min-w-0 flex-col overflow-hidden"
          >
            <div className="space-y-2.5 border-b border-ui-line p-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-sm font-extrabold">
                  <SoftIcon name="layers" className="h-5 w-5 text-ui-accent" />
                  Available Syllabus Bucket
                </h2>
                <button
                  type="button"
                  onClick={() => setBucketOpen(false)}
                  className="rounded-lg p-1 text-ui-copy hover:bg-ui-plum-soft"
                  aria-label="Collapse syllabus bucket"
                >
                  <ChevronDown className="h-4 w-4 rotate-180" />
                </button>
              </div>
              <div className="relative">
                <SoftIcon name="search" className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-ui-muted" />
                <input
                  type="search"
                  value={bucketSearch}
                  onChange={(event) => {
                    setBucketSearch(event.target.value);
                    setExpandedSubjectId(undefined);
                  }}
                  aria-label="Search the syllabus bucket"
                  placeholder="Search subjects, modules, topics…"
                  className="surface-input w-full bg-ui-surface py-1.5 pl-7 pr-2"
                />
              </div>
              <div role="group" aria-label="Group syllabus by" className="grid grid-cols-2 gap-1 rounded-xl border p-0.5">
                <button
                  type="button"
                  aria-pressed={bucketView === 'subjects'}
                  onClick={() => setBucketView('subjects')}
                  className="planner-bucket-view"
                >
                  Subjects
                </button>
                <button
                  type="button"
                  aria-pressed={bucketView === 'modules'}
                  onClick={() => setBucketView('modules')}
                  className="planner-bucket-view"
                >
                  Modules
                </button>
              </div>
            </div>

            <div className="planner-bucket-list min-h-0 flex-1 overflow-y-auto py-1">
              {bucketTree.length === 0 ? (
                <p className="p-5 text-center text-xs text-ui-muted">No matching topics found.</p>
              ) : bucketView === 'modules' ? (
                bucketTree.flatMap(({ subject, modules }) =>
                  modules.map((module) => renderBucketModule(subject, module, true))
                )
              ) : (
                bucketTree.map(({ subject, totalCount, modules }) => {
                  const isOpen = openSubjectId === subject.id;
                  return (
                    <div key={subject.id}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setExpandedSubjectId(isOpen ? null : subject.id)}
                        className="flex w-full items-center gap-1.5 px-2.5 py-1.5 text-left hover:bg-ui-plum-soft"
                        title={subject.name}
                      >
                        <SoftIcon name="folder" className="h-3.5 w-3.5 text-ui-accent" />
                        <span className="font-mono text-[10px] font-bold text-ui-muted">
                          {String(subject.number).padStart(2, '0')}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-xs font-extrabold">{subject.name}</span>
                        <span className="planner-count">{totalCount}</span>
                        <ChevronRight className={`h-3.5 w-3.5 shrink-0 text-ui-muted ${isOpen ? 'rotate-90' : ''}`} />
                      </button>
                      {isOpen && modules.map((module) => renderBucketModule(subject, module))}
                    </div>
                  );
                })
              )}
            </div>

            <div className="shrink-0 border-t border-ui-line bg-ui-accent-soft p-2.5">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-xs font-bold tabular-nums text-ui-accent-ink" aria-live="polite">
                  {selectedTopicIds.size} {selectedTopicIds.size === 1 ? 'topic' : 'topics'} selected
                </span>
                {selectedTopicIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedTopicIds(new Set())}
                    className="text-xs font-semibold text-ui-accent hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <select
                  aria-label="Choose day to add selected topics"
                  value={validSelectedDay}
                  onChange={(event) => setSelectedDayDate(event.target.value)}
                  className="surface-input min-w-0 border-ui-accent-border bg-ui-surface px-1.5 py-1.5 font-semibold"
                >
                  {workspace.days.map((day) => (
                    <option key={day.date} value={day.date}>
                      {formatDisplayDate(day.date, 'EEE, MMM d')}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={selectedTopicIds.size === 0}
                  onClick={handleAddToPlan}
                  className="btn-primary whitespace-nowrap px-2.5 py-1.5 text-xs disabled:opacity-50"
                >
                  <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                  Add to Plan
                </button>
              </div>
            </div>
          </section>
        )}

        <section aria-label="Weekly calendar" className="surface-card min-w-0 p-2">
          <div
            role="region"
            aria-label="Monday to Sunday columns"
            tabIndex={0}
            className="planner-board-scroll overflow-x-auto px-0.5 pb-2 pt-0.5"
          >
            <div className="planner-board">
              {workspace.days.map((day) => {
                const isToday = day.date === today;
                const isSelected = day.date === validSelectedDay;
                const dayLabel = formatDisplayDate(day.date, 'EEEE, MMM d');
                return (
                  <article
                    key={day.date}
                    aria-label={dayLabel}
                    data-today={isToday}
                    data-selected={isSelected}
                    data-drop-target={dragOverDate === day.date}
                    className="planner-day"
                    onDragOver={(event) => {
                      event.preventDefault();
                      setDragOverDate(day.date);
                    }}
                    onDragLeave={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget)) {
                        setDragOverDate(null);
                      }
                    }}
                    onDrop={(event) => handleDropOnDay(event, day.date)}
                  >
                    <button
                      type="button"
                      aria-label={`Select ${dayLabel}`}
                      aria-current={isToday ? 'date' : undefined}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedDayDate(day.date)}
                      className="planner-day-heading"
                    >
                      <SoftIconBadge name="calendar" size="xs" />
                      <span className="min-w-0">
                        <span className="block text-xs font-extrabold">{day.shortName}</span>
                        <time dateTime={day.date} className="block text-[11px] text-ui-copy">
                          {formatDisplayDate(day.date, 'MMM d')}
                        </time>
                      </span>
                    </button>

                    <div
                      className="planner-day-progress"
                      aria-label={`${day.completedCount} of ${day.plannedCount} tasks completed`}
                    >
                      {day.completedCount} / {day.plannedCount}
                    </div>

                    <div className="planner-day-tasks min-h-0 flex-1 space-y-2 overflow-y-auto p-1.5">
                      {groupDayTasks(day.tasks).map((group) => {
                        const name = group.subject?.name || 'General';
                        const shortName = group.subject?.sheetName?.match(/^\d+\s+([A-Z]{2,6})$/)?.[1] || name;
                        return (
                          <details key={group.key} className="planner-day-subject group">
                            <summary className="flex list-none cursor-pointer items-center gap-1 rounded-lg bg-ui-hover px-1 py-1.5" title={name}>
                              <SoftIconBadge {...(DAY_SUBJECT_VISUALS[group.key] ?? { name: 'layers' })} size="xs" />
                              <span className="min-w-0 flex-1 text-[11px] font-extrabold leading-tight">
                                <span className="block break-words">{shortName}</span>
                                <span className="mt-0.5 block font-semibold tabular-nums text-ui-copy">
                                  {group.completed} / {group.total}
                                </span>
                              </span>
                              <ChevronRight className="h-3 w-3 shrink-0 group-open:rotate-90" aria-hidden="true" />
                            </summary>
                            {[...group.modules].map(([moduleName, tasks]) => (
                              <div key={moduleName} className="mt-2 space-y-1">
                                <h3 className="break-words px-0.5 text-[11px] font-extrabold leading-tight">{moduleName}</h3>
                                {tasks.map((task) => {
                                  const isDone = task.status === 'completed';
                                  const isEditingTitle = editingTaskId === task.id;
                                  return (
                                    <div
                                      key={task.id}
                                      draggable={!isEditingTitle}
                                      onDragStart={(event) => handleDragStartTask(event, task)}
                                      className="relative rounded-md py-1 text-[11px] leading-snug hover:bg-ui-hover"
                                    >
                                      <div className="flex items-start gap-1.5 pr-3.5">
                                        <button
                                          type="button"
                                          onClick={() => updateDailyTaskStatus(task.id, isDone ? 'pending' : 'completed')}
                                          aria-label={`Mark ${task.resolvedTitle} ${isDone ? 'pending' : 'completed'}`}
                                          aria-pressed={isDone}
                                          className={`mt-px grid h-3.5 w-3.5 shrink-0 place-items-center rounded border ${
                                            isDone ? 'border-ui-success bg-ui-success-strong text-white' : 'border-ui-line-strong bg-ui-elevated'
                                          }`}
                                        >
                                          {isDone && <Check className="h-2.5 w-2.5" aria-hidden="true" />}
                                        </button>
                                        {task.isLinkedTopic ? (
                                          <button
                                            type="button"
                                            onClick={() => openTopicDrawer(task.topicId, true)}
                                            className={`min-w-0 break-words text-left font-semibold hover:text-ui-accent ${isDone ? 'text-ui-muted line-through' : ''}`}
                                          >
                                            {task.resolvedTitle}
                                          </button>
                                        ) : (
                                          <span className={`min-w-0 break-words font-semibold ${isDone ? 'text-ui-muted line-through' : ''}`}>
                                            {task.resolvedTitle}
                                          </span>
                                        )}
                                      </div>

                                      <details className="planner-task-options">
                                        <summary
                                          className="absolute right-0 top-1 cursor-pointer list-none rounded text-ui-copy hover:bg-ui-accent-soft"
                                          aria-label={`Task options for ${task.resolvedTitle}`}
                                        >
                                          <Ellipsis className="h-3.5 w-3.5" aria-hidden="true" />
                                        </summary>
                                        <div className="mt-1.5 space-y-1.5 rounded-lg border bg-ui-hover p-1.5">
                                          {(task.topicReadiness || task.topicLearningLevel) && (
                                            <div className="flex flex-wrap gap-1">
                                              {task.topicReadiness && <Badge variant="readiness" value={task.topicReadiness} />}
                                              {task.topicLearningLevel && task.topicLearningLevel !== 'Unassessed' && (
                                                <Badge variant="level" value={task.topicLearningLevel} />
                                              )}
                                            </div>
                                          )}
                                          {isEditingTitle ? (
                                            <form
                                              onSubmit={(event) => {
                                                event.preventDefault();
                                                handleSaveTaskTitle(task.id);
                                              }}
                                              className="space-y-1.5"
                                            >
                                              <input
                                                type="text"
                                                value={editingTaskTitle}
                                                onChange={(event) => setEditingTaskTitle(event.target.value)}
                                                aria-label="Edit task title"
                                                autoFocus
                                                className="surface-input w-full px-1.5 py-1"
                                              />
                                              <div className="flex flex-wrap gap-1">
                                                <button type="submit" className="btn-primary px-1.5 py-0.5">Save</button>
                                                <button type="button" onClick={() => setEditingTaskId(null)} className="btn-pastel px-1.5 py-0.5">
                                                  Cancel
                                                </button>
                                              </div>
                                            </form>
                                          ) : task.isLinkedTopic ? (
                                            <button
                                              type="button"
                                              onClick={() => openTopicDrawer(task.topicId, true)}
                                              className="btn-pastel px-1.5 py-0.5"
                                            >
                                              <SlidersHorizontal className="h-3 w-3 text-ui-accent" />
                                              Assess
                                            </button>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setEditingTaskId(task.id);
                                                setEditingTaskTitle(task.resolvedTitle);
                                              }}
                                              className="btn-pastel px-1.5 py-0.5"
                                            >
                                              <Pencil className="h-3 w-3" />
                                              Edit
                                            </button>
                                          )}
                                          <select
                                            aria-label={`Reschedule ${task.resolvedTitle}`}
                                            value={day.date}
                                            onChange={(event) =>
                                              moveDailyTask(task.id, event.target.value, event.target.value > day.date && !isDone)
                                            }
                                            className="surface-input w-full px-1 py-0.5"
                                          >
                                            {workspace.days.map((option) => (
                                              <option key={option.date} value={option.date}>
                                                {option.shortName} ({formatDisplayDate(option.date, 'M/d')})
                                              </option>
                                            ))}
                                          </select>
                                          <button
                                            type="button"
                                            onClick={() => removeDailyTask(task.id)}
                                            aria-label={`Delete ${task.resolvedTitle}`}
                                            className="inline-flex items-center gap-1 rounded px-1 py-0.5 font-semibold text-ui-danger-ink hover:bg-ui-danger-soft"
                                          >
                                            <Trash2 className="h-3 w-3" />
                                            Delete
                                          </button>
                                        </div>
                                      </details>
                                    </div>
                                  );
                                })}
                              </div>
                            ))}
                          </details>
                        );
                      })}
                    </div>

                    <div className="shrink-0 p-1.5 pb-3 text-center">
                      <button
                        type="button"
                        aria-label={`Add Task for ${dayLabel}`}
                        onClick={() => {
                          setSelectedDayDate(day.date);
                          setCustomDate(day.date);
                          setCustomFormOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-ui-accent-border bg-ui-surface px-2 py-1 text-[11px] font-bold text-ui-accent hover:bg-ui-accent-soft"
                      >
                        <Plus className="h-3 w-3 shrink-0" aria-hidden="true" />
                        Add Task
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
