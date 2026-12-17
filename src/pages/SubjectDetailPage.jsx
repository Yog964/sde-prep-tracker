import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Focus } from 'lucide-react';
import {
  Archive,
  ArrowLeft,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  FolderPlus,
  GitBranch,
  Kanban,
  LayoutGrid,
  ListPlus,
  MoreHorizontal,
  Pencil,
  Plus,
  Table2,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  CONFIDENCE_LEVELS,
  INTERVIEW_STATUSES,
  LEARNING_LEVEL_OPTIONS,
  PRACTICAL_STATUSES,
  PRIORITIES,
  READINESS_STATES,
  THEORY_STATUSES,
} from '../domain/constants';
import {
  addDaysISO,
  build30DayCells,
  computeSubjectStreak,
  formatDisplayDate,
} from '../domain/calculations';
import { DEFAULT_FILTERS, filterTopics, hasActiveFilters } from '../domain/filters';
import { useDerivedData } from '../store/useDerivedData';
import { usePrepStore } from '../store/usePrepStore';
import { Badge } from '../components/Badge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ModuleCard } from '../components/ModuleCard';
import { ProgressBar } from '../components/ProgressBar';
import { SoftIcon, SoftIconBadge } from '../components/SoftIcon';
import { TopicTable } from '../components/TopicTable';

const SUBJECT_TABS = [
  { id: 'checklist', label: 'Checklist', icon: LayoutGrid },
  { id: 'table', label: 'Table', icon: Table2 },
  { id: 'board', label: 'Board', icon: Kanban },
  { id: 'tree', label: 'Tree', icon: GitBranch },
  { id: 'focus', label: 'Focus', icon: Zap },
];

export function SubjectDetailPage({ onOpenAddTopic }) {
  const { subjectId } = useParams();
  const {
    subjectsById,
    derivedTopics,
    dashboardMetrics,
    consistency,
    settings,
    today,
  } = useDerivedData();

  const updateSubject = usePrepStore((s) => s.updateSubject);
  const addModule = usePrepStore((s) => s.addModule);
  const renameModule = usePrepStore((s) => s.renameModule);
  const reorderModule = usePrepStore((s) => s.reorderModule);
  const deleteModule = usePrepStore((s) => s.deleteModule);
  const openTopicDrawer = usePrepStore((s) => s.openTopicDrawer);
  const updateTopic = usePrepStore((s) => s.updateTopic);
  const recordRevisionToday = usePrepStore((s) => s.recordRevisionToday);
  const reorderTopicInModule = usePrepStore((s) => s.reorderTopicInModule);
  const bulkUpdateTopics = usePrepStore((s) => s.bulkUpdateTopics);
  const deleteTopics = usePrepStore((s) => s.deleteTopics);
  const toggleConsistencyDay = usePrepStore((s) => s.toggleConsistencyDay);

  const subject = subjectsById.get(subjectId);

  const [viewMode, setViewMode] = useState('checklist'); // 'checklist' | 'table' | 'board' | 'tree' | 'focus'
  const [filters, setFilters] = useState({ ...DEFAULT_FILTERS });
  const [expandedModules, setExpandedModules] = useState({});
  const [forceShowAllModules, setForceShowAllModules] = useState(false);
  const [editingDesc, setEditingDesc] = useState(false);
  const [descDraft, setDescDraft] = useState('');
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  const [addModuleOpen, setAddModuleOpen] = useState(false);
  const [newModuleName, setNewModuleName] = useState('');
  const [confirmModuleDelete, setConfirmModuleDelete] = useState(null);

  const [bulkSelectMode, setBulkSelectMode] = useState(false);
  const [selectedTopicIds, setSelectedTopicIds] = useState(new Set());
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  const [consistencyOffset, setConsistencyOffset] = useState(0);

  useEffect(() => {
    setFilters({ ...DEFAULT_FILTERS });
    setSelectedTopicIds(new Set());
    setBulkSelectMode(false);
    setEditingDesc(false);
    setForceShowAllModules(false);
    setExpandedModules({});
    setConsistencyOffset(0);
  }, [subjectId]);

  const subjectTopicsAll = useMemo(() => {
    return derivedTopics
      .filter((t) => t.subjectId === subjectId && !t.archived)
      .sort((a, b) => a.order - b.order);
  }, [derivedTopics, subjectId]);

  const subjectModules = useMemo(() => {
    const base = subject?.modules ? [...subject.modules] : [];
    const seen = new Set(base);
    for (const t of subjectTopicsAll) {
      if (t.module && !seen.has(t.module)) {
        seen.add(t.module);
        base.push(t.module);
      }
    }
    return base;
  }, [subject, subjectTopicsAll]);

  const quickChipCounts = useMemo(() => {
    let notStarted = 0;
    let unassessed = 0;
    let pending = 0;
    let ready = 0;
    let critical = 0;
    let dueToday = 0;
    let overdue = 0;

    for (const t of subjectTopicsAll) {
      const isNS =
        t.learningLevel === 'L0' ||
        (t.learningLevel === 'Unassessed' &&
          t.theoryStatus === 'Unassessed' &&
          t.practicalStatus === 'Unassessed' &&
          t.interviewStatus === 'Unassessed') ||
        (t.theoryStatus === 'Not started' &&
          (t.practicalStatus === 'Not started' || t.practicalStatus === 'N/A') &&
          t.interviewStatus === 'Not started');
      if (isNS) notStarted += 1;
      if (t.readiness === 'Unassessed') unassessed += 1;
      if (t.isPending) pending += 1;
      if (t.isReady) ready += 1;
      if (t.priority === 'Critical') critical += 1;
      if (t.isDueToday) dueToday += 1;
      if (t.isOverdue) overdue += 1;
    }

    return {
      all: subjectTopicsAll.length,
      'not-started': notStarted,
      unassessed,
      pending,
      ready,
      critical,
      'due-today': dueToday,
      overdue,
    };
  }, [subjectTopicsAll]);

  const filteredTopics = useMemo(() => {
    return filterTopics(subjectTopicsAll, { ...filters, subjectId }, subjectsById);
  }, [subjectTopicsAll, filters, subjectId, subjectsById]);

  const topicsByModule = useMemo(() => {
    const map = new Map();
    for (const m of subjectModules) map.set(m, []);
    for (const t of filteredTopics) {
      const m = t.module || 'General';
      if (!map.has(m)) map.set(m, []);
      map.get(m).push(t);
    }
    return map;
  }, [subjectModules, filteredTopics]);

  const subjectUpcomingRevisions = useMemo(() => {
    return subjectTopicsAll
      .filter((t) => t.isDueOrOverdue || t.isDueNext7Days)
      .sort((a, b) => (a.nextRevisionDate || '').localeCompare(b.nextRevisionDate || ''))
      .slice(0, 5);
  }, [subjectTopicsAll]);

  const subjectConsistencyMap = consistency[subjectId] || {};
  const anchorStart = addDaysISO(settings.consistencyStartDate || today, consistencyOffset * 30) || today;
  const consistencyCells = useMemo(
    () => build30DayCells(anchorStart, subjectConsistencyMap, today),
    [anchorStart, subjectConsistencyMap, today]
  );
  const streaks = useMemo(
    () => computeSubjectStreak(subjectConsistencyMap, today),
    [subjectConsistencyMap, today]
  );

  if (!subject) {
    return (
      <div className="rounded-lg border border-ui-line bg-ui-elevated p-8 text-center">
        <h2 className="text-sm font-semibold text-ui-ink">Subject not found</h2>
        <p className="mt-1 text-xs text-ui-muted">
          This subject may have been deleted or the URL is incorrect.
        </p>
        <Link
          to="/subjects"
          className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-ui-accent-strong px-3 py-1.5 text-xs font-medium text-white hover:bg-ui-accent-hover"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to All Subjects
        </Link>
      </div>
    );
  }

  const metrics = dashboardMetrics.subjectMetrics.get(subject.id);
  const totalTopics = metrics?.totalTopics ?? 0;
  const readyTopics = metrics?.readyCount ?? 0;
  const pendingTopics = metrics?.pendingCount ?? 0;
  const readyPct = metrics?.readyPct ?? 0;

  const isModuleExpanded = (m) => expandedModules[m] !== false;

  const toggleAllModules = (expand) => {
    const next = {};
    for (const m of subjectModules) next[m] = expand;
    setExpandedModules(next);
    setForceShowAllModules(expand);
  };

  const handleToggleSelect = (id) => {
    setSelectedTopicIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleSelectAll = (ids, select) => {
    setSelectedTopicIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (select) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  };

  const handleAddModuleSubmit = async (e) => {
    e.preventDefault();
    if (!newModuleName.trim()) return;
    await addModule(subject.id, newModuleName.trim());
    setNewModuleName('');
    setAddModuleOpen(false);
  };

  const handleSaveDescription = async (e) => {
    e.preventDefault();
    await updateSubject(subject.id, { description: descDraft.trim() });
    setEditingDesc(false);
  };

  const filtersActive = hasActiveFilters(filters);
  const visibleModules = subjectModules.filter((m) => {
    const list = topicsByModule.get(m) || [];
    if (!filtersActive) return true;
    return filters.module === m || list.length > 0;
  });

  const selectedArray = Array.from(selectedTopicIds);

  const chipList = [
    { id: 'all', label: `All (${quickChipCounts.all})` },
    { id: 'not-started', label: `Not Started (${quickChipCounts['not-started']})` },
    { id: 'unassessed', label: `Unassessed (${quickChipCounts.unassessed})` },
    { id: 'pending', label: `Pending (${quickChipCounts.pending})` },
    { id: 'ready', label: `Interview Ready (${quickChipCounts.ready})` },
    { id: 'critical', label: `Critical (${quickChipCounts.critical})` },
    { id: 'due-today', label: `Due Today (${quickChipCounts['due-today']})` },
    { id: 'overdue', label: `Overdue (${quickChipCounts.overdue})` },
  ];

  // Board columns
  const boardColumns = [
    {
      id: 'Unassessed',
      title: 'Unassessed',
      items: filteredTopics.filter((t) => t.readiness === 'Unassessed'),
      headerCls: 'text-ui-copy bg-ui-hover',
    },
    {
      id: 'Pending',
      title: 'In Progress / Pending',
      items: filteredTopics.filter((t) => t.readiness === 'Pending'),
      headerCls: 'text-ui-warning-ink bg-ui-warning-soft',
    },
    {
      id: 'Ready',
      title: 'Interview Ready',
      items: filteredTopics.filter((t) => t.readiness === 'Ready'),
      headerCls: 'text-ui-success-ink bg-ui-success-soft',
    },
  ];

  // Focus view items (due/overdue first, then critical pending)
  const focusTopics = filteredTopics
    .filter((t) => !t.isReady)
    .sort((a, b) => {
      if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
      if (a.isDueToday !== b.isDueToday) return a.isDueToday ? -1 : 1;
      if (a.priority === 'Critical' && b.priority !== 'Critical') return -1;
      if (b.priority === 'Critical' && a.priority !== 'Critical') return 1;
      return a.order - b.order;
    });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/subjects"
          className="btn-pastel px-2.5 py-1 text-xs text-ui-copy"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Subjects
        </Link>
        <Link to={`/focus/${subject.id}`} className="btn-pastel px-2.5 py-1 text-xs font-bold">
          <Focus className="h-3.5 w-3.5" aria-hidden="true" /> Focus Mode
        </Link>
      </div>

      <div className="subject-workspace grid min-w-0 items-start gap-4">
        <div className="min-w-0 space-y-3.5">
          {/* Viewing Mode Tabs + Filters */}
          <div className="surface-card overflow-hidden">
            {/* Underline Tabs */}
            <div className="surface-header flex items-center gap-1 overflow-x-auto px-3 pt-1.5">
              {SUBJECT_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = viewMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setViewMode(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-t-xl border-b-2 px-3 py-2.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? 'border-ui-accent bg-ui-surface text-ui-accent-ink'
                        : 'border-transparent text-ui-muted hover:bg-ui-surface/50 hover:text-ui-ink'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Filter Chips & Dropdowns */}
            <div className="p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {chipList.map((chip) => {
                    const selected = filters.quickFilter === chip.id;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => setFilters({ ...filters, quickFilter: chip.id })}
                        className={`rounded-xl border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          selected
                            ? 'border-ui-accent-border bg-ui-accent-soft text-ui-accent-ink shadow-pill'
                            : 'border-ui-line bg-ui-panel text-ui-copy hover:bg-ui-hover'
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>

                {filtersActive && (
                  <button
                    type="button"
                    onClick={() => setFilters({ ...DEFAULT_FILTERS })}
                    className="text-[11px] font-semibold text-ui-accent hover:underline"
                  >
                    Clear filters
                  </button>
                )}
              </div>

                <div className="relative">
                  <span className="pointer-events-none absolute left-2.5 top-2 text-ui-muted">
                    <SoftIcon name="search" className="h-3.5 w-3.5" />
                  </span>
                  <input
                    type="text"
                    value={filters.search}
                    onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                    aria-label="Search subject topics"
                    placeholder="Search topic name, ID, or module…"
                    className="surface-input w-full py-1.5 pl-8 pr-3"
                  />
                </div>

              <details className="rounded-xl border bg-ui-input px-2.5 py-1.5">
                <summary className="cursor-pointer text-xs font-bold text-ui-copy">More filters</summary>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <select
                    aria-label="Filter by module"
                    value={filters.module}
                    onChange={(e) => setFilters({ ...filters, module: e.target.value })}
                    className="surface-input px-2 py-1.5 font-medium"
                  >
                    <option value="all">All Modules</option>
                    {subjectModules.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter by priority"
                    value={filters.priority}
                    onChange={(e) => setFilters({ ...filters, priority: e.target.value })}
                    className="surface-input px-2 py-1.5 font-medium"
                  >
                    <option value="all">All Priorities</option>
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter by learning level"
                    value={filters.learningLevel}
                    onChange={(e) => setFilters({ ...filters, learningLevel: e.target.value })}
                    className="surface-input px-2 py-1.5 font-medium"
                  >
                    <option value="all">All Levels</option>
                    {LEARNING_LEVEL_OPTIONS.map((l) => (
                      <option key={l.value} value={l.value}>
                        {l.value}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter by readiness"
                    value={filters.readiness}
                    onChange={(e) => setFilters({ ...filters, readiness: e.target.value })}
                    className="surface-input px-2 py-1.5 text-[11px] font-medium whitespace-nowrap"
                  >
                    <option value="all">Readiness: All</option>
                    {READINESS_STATES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter by confidence"
                    value={filters.confidence}
                    onChange={(e) => setFilters({ ...filters, confidence: e.target.value })}
                    className="surface-input px-2 py-1.5 text-[11px] font-medium whitespace-nowrap"
                  >
                    <option value="all">Confidence: All</option>
                    {CONFIDENCE_LEVELS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter by planned week"
                    value={filters.plannedWeek}
                    onChange={(e) => setFilters({ ...filters, plannedWeek: e.target.value })}
                    className="surface-input px-2 py-1.5 font-medium"
                  >
                    <option value="all">All Weeks</option>
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((w) => (
                      <option key={w} value={String(w)}>
                        Week {w}
                      </option>
                    ))}
                    <option value="unassigned">Unassigned</option>
                  </select>
                </div>
              </details>
            </div>
          </div>

          {/* Sub-controls Row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {viewMode === 'checklist' && (
                <>
                  <button
                    type="button"
                    onClick={() => toggleAllModules(true)}
                    className="btn-pastel px-2.5 py-1.5 text-xs"
                  >
                    <ChevronsUpDown className="h-3.5 w-3.5 text-ui-muted" />
                    Expand All
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleAllModules(false)}
                    className="btn-pastel px-2.5 py-1.5 text-xs"
                  >
                    <ChevronsDownUp className="h-3.5 w-3.5 text-ui-muted" />
                    Collapse All
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBulkSelectMode((v) => !v);
                      setSelectedTopicIds(new Set());
                    }}
                    className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold shadow-pill ${
                      bulkSelectMode
                        ? 'border-ui-accent-border bg-ui-accent-soft text-ui-accent-ink'
                        : 'btn-pastel'
                    }`}
                  >
                    <CheckSquare className="h-3.5 w-3.5" />
                    Bulk Select
                  </button>
                </>
              )}
            </div>

            <div className="text-xs font-medium text-ui-copy">
              Showing {filteredTopics.length} of {subjectTopicsAll.length} topics across{' '}
              {visibleModules.length} module{visibleModules.length === 1 ? '' : 's'}
            </div>
          </div>

          {/* Bulk Actions Toolbar */}
          {selectedArray.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-ui-accent-border bg-ui-accent-soft/65 px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-bold text-ui-accent-ink">
                  {selectedArray.length} selected
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedTopicIds(new Set())}
                  className="font-semibold text-ui-accent hover:underline"
                >
                  Clear
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (!e.target.value) return;
                    bulkUpdateTopics(selectedArray, { learningLevel: e.target.value });
                    e.target.value = '';
                  }}
                  className="surface-input bg-ui-surface px-2 py-1"
                >
                  <option value="">Set Level...</option>
                  {LEARNING_LEVEL_OPTIONS.map((l) => (
                    <option key={l.value} value={l.value}>
                      {l.value}
                    </option>
                  ))}
                </select>

                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (!e.target.value) return;
                    bulkUpdateTopics(selectedArray, { priority: e.target.value });
                    e.target.value = '';
                  }}
                  className="surface-input bg-ui-surface px-2 py-1"
                >
                  <option value="">Set Priority...</option>
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>

                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (!e.target.value) return;
                    bulkUpdateTopics(selectedArray, { theoryStatus: e.target.value });
                    e.target.value = '';
                  }}
                  className="surface-input bg-ui-surface px-2 py-1"
                >
                  <option value="">Theory...</option>
                  {THEORY_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (!e.target.value) return;
                    bulkUpdateTopics(selectedArray, { practicalStatus: e.target.value });
                    e.target.value = '';
                  }}
                  className="surface-input bg-ui-surface px-2 py-1"
                >
                  <option value="">Practical...</option>
                  {PRACTICAL_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (!e.target.value) return;
                    bulkUpdateTopics(selectedArray, { interviewStatus: e.target.value });
                    e.target.value = '';
                  }}
                  className="surface-input bg-ui-surface px-2 py-1"
                >
                  <option value="">Interview...</option>
                  {INTERVIEW_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (!e.target.value) return;
                    const val = e.target.value === 'none' ? null : Number(e.target.value);
                    bulkUpdateTopics(selectedArray, { plannedWeek: val });
                    e.target.value = '';
                  }}
                  className="surface-input bg-ui-surface px-2 py-1"
                >
                  <option value="">Move to Week...</option>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((w) => (
                    <option key={w} value={w}>
                      Week {w}
                    </option>
                  ))}
                  <option value="none">Unassigned</option>
                </select>

                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (!e.target.value) return;
                    bulkUpdateTopics(selectedArray, { module: e.target.value });
                    e.target.value = '';
                  }}
                  className="surface-input bg-ui-surface px-2 py-1"
                >
                  <option value="">Move to Module...</option>
                  {subjectModules.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={async () => {
                    await bulkUpdateTopics(
                      selectedArray,
                      { archived: true },
                      `Archive ${selectedArray.length} topics`
                    );
                    setSelectedTopicIds(new Set());
                  }}
                  className="btn-pastel px-2 py-1 text-xs"
                >
                  <Archive className="h-3 w-3" />
                  Archive
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmBulkDelete(true)}
                  className="inline-flex items-center gap-1 rounded-xl border border-ui-danger-border bg-ui-danger-soft px-2 py-1 text-xs font-semibold text-ui-danger-ink hover:bg-ui-danger-soft"
                >
                  <Trash2 className="h-3 w-3" />
                  Delete
                </button>
              </div>
            </div>
          )}

          {/* VIEW 1: CHECKLIST */}
          {viewMode === 'checklist' && (
            <div className="grid grid-cols-1 items-start gap-3 min-[900px]:grid-cols-2">
              {visibleModules.map((modName, idx) => (
                <ModuleCard
                  key={`${subject.id}:${modName}`}
                  moduleName={modName}
                  moduleNumber={subjectModules.indexOf(modName) + 1}
                  topics={topicsByModule.get(modName) || []}
                  isExpanded={isModuleExpanded(modName)}
                  forceShowAll={forceShowAllModules || filtersActive}
                  onToggleExpand={() =>
                    setExpandedModules((prev) => ({
                      ...prev,
                      [modName]: !isModuleExpanded(modName),
                    }))
                  }
                  onOpenTopic={(id) => openTopicDrawer(id, false)}
                  onOpenAssessment={(id) => openTopicDrawer(id, true)}
                  onAddTopicInModule={(m) => onOpenAddTopic(subject.id, m, 'single')}
                  onRenameModule={(oldN, newN) => renameModule(subject.id, oldN, newN)}
                  onReorderModule={(m, dir) => reorderModule(subject.id, m, dir)}
                  onDeleteModule={(m) => setConfirmModuleDelete(m)}
                  onReorderTopic={(id, dir) => reorderTopicInModule(id, dir)}
                  isFirst={idx === 0}
                  isLast={idx === visibleModules.length - 1}
                  bulkSelectMode={bulkSelectMode}
                  selectedTopicIds={selectedTopicIds}
                  onToggleTopicSelect={handleToggleSelect}
                />
              ))}
            </div>
          )}

          {/* VIEW 2: TABLE (ADVANCED SPREADSHEET) */}
          {viewMode === 'table' && (
            <TopicTable
              topics={filteredTopics}
              modules={subjectModules}
              onOpenTopic={(id) => openTopicDrawer(id, false)}
              onUpdateTopic={updateTopic}
              selectedTopicIds={selectedTopicIds}
              onToggleSelect={handleToggleSelect}
              onToggleSelectAll={handleToggleSelectAll}
            />
          )}

          {/* VIEW 3: BOARD (KANBAN BY READINESS) */}
          {viewMode === 'board' && (
            <div className="grid grid-cols-1 items-start gap-3 min-[1450px]:grid-cols-3">
              {boardColumns.map((col) => (
                <div key={col.id} className="surface-card overflow-hidden">
                  <div
                    className={`flex items-center justify-between border-b border-ui-line px-3.5 py-2.5 text-xs font-bold ${col.headerCls}`}
                  >
                    <span>{col.title}</span>
                    <span className="rounded-full border border-ui-line bg-ui-surface px-2 py-0.5 text-[11px] font-bold tabular-nums">
                      {col.items.length}
                    </span>
                  </div>
                  <div className="max-h-[520px] overflow-y-auto divide-y divide-ui-divider p-2">
                    {col.items.length === 0 ? (
                      <div className="py-6 text-center text-xs text-ui-muted">
                        No topics in this stage.
                      </div>
                    ) : (
                      col.items.slice(0, 60).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => openTopicDrawer(t.id, true)}
                          className="flex w-full items-start justify-between gap-2 rounded-xl p-2.5 text-left hover:bg-ui-hover/75 transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-ui-ink">{t.name}</div>
                            <div className="text-[11px] text-ui-copy truncate">{t.module}</div>
                          </div>
                          <Badge variant="level" value={t.learningLevel} />
                        </button>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* VIEW 4: TREE (OUTLINE) */}
          {viewMode === 'tree' && (
            <div className="surface-card overflow-hidden divide-y divide-ui-divider">
              {visibleModules.map((modName) => {
                const mTopics = topicsByModule.get(modName) || [];
                const mReady = mTopics.filter((t) => t.isReady).length;
                return (
                  <div key={modName} className="p-4">
                    <div className="flex items-center justify-between text-xs font-bold text-ui-ink mb-2">
                      <span className="inline-flex items-center gap-2">
                        <span className="text-ui-accent">
                          <SoftIcon name="folder" className="h-4 w-4" />
                        </span>
                        {subjectModules.indexOf(modName) + 1}. {modName}
                      </span>
                      <span className="rounded-full bg-ui-panel px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-ui-copy">
                        {mReady}/{mTopics.length}
                      </span>
                    </div>
                    <div className="tree-guide ml-2 space-y-1">
                      {mTopics.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => openTopicDrawer(t.id, false)}
                          className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs hover:bg-ui-hover/75 transition-colors"
                        >
                          <span className="inline-flex items-center gap-2 truncate font-medium text-ui-ink">
                            <span className="text-ui-muted">
                              <SoftIcon name="document" className="h-3.5 w-3.5" />
                            </span>
                            <span className="font-mono text-[10px] text-ui-muted">
                              {t.id}
                            </span>
                            {t.name}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <Badge variant="level" value={t.learningLevel} />
                            <Badge variant="readiness" value={t.readiness} />
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* VIEW 5: FOCUS (NEXT ACTIONS) */}
          {viewMode === 'focus' && (
            <div className="surface-card overflow-hidden divide-y divide-ui-divider">
              <div className="surface-header px-4 py-3 flex items-center justify-between">
                <span className="font-display text-xs font-bold text-ui-ink">
                  Priority Focus Queue ({focusTopics.length} remaining)
                </span>
                <span className="text-[11px] font-medium text-ui-copy">
                  Ordered by Overdue / Due Today → Critical → Syllabus Order
                </span>
              </div>
              {focusTopics.length === 0 ? (
                <div className="p-8 text-center text-xs text-ui-success-ink font-semibold">
                  All filtered topics in {subject.name} are Interview Ready!
                </div>
              ) : (
                focusTopics.slice(0, 50).map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-ui-hover/75 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => openTopicDrawer(t.id, true)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] font-semibold text-ui-muted">{t.id}</span>
                        <span className="text-xs font-semibold text-ui-ink hover:text-ui-accent">
                          {t.name}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-ui-copy truncate">
                        {t.module} · {t.description}
                      </p>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Badge variant="priority" value={t.priority} />
                      <Badge variant="level" value={t.learningLevel} />
                      <Badge variant="revision" value={t.revisionStatus} />
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        <aside aria-label="Subject overview" className="min-w-0 space-y-3">
          <section aria-label="Subject readiness" className="surface-card p-3">
            <div className="grid grid-cols-3 gap-1.5">
              <div className="rounded-xl bg-ui-accent-soft px-2 py-2 text-ui-accent-ink">
                <div className="text-[11px] font-bold">Total Topics</div>
                <div className="text-lg font-extrabold tabular-nums">{totalTopics}</div>
              </div>
              <div className="rounded-xl bg-ui-success-soft px-2 py-2 text-ui-success-ink">
                <div className="text-[11px] font-bold">Ready</div>
                <div className="text-lg font-extrabold tabular-nums">{readyTopics}</div>
              </div>
              <div className="rounded-xl bg-ui-warning-soft px-2 py-2 text-ui-warning-ink">
                <div className="text-[11px] font-bold">Pending</div>
                <div className="text-lg font-extrabold tabular-nums">{pendingTopics}</div>
              </div>
            </div>
            <div className="mt-3">
              <div className="mb-1 flex items-center justify-between text-xs font-bold text-ui-copy">
                <span>Readiness</span>
                <span className="tabular-nums text-ui-accent">{readyPct.toFixed(1)}%</span>
              </div>
              <ProgressBar value={readyTopics} max={totalTopics} size="sm" />
            </div>
          </section>
          <div className="surface-card p-3">
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-ui-line">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-ui-accent">
                  <SoftIcon name="calendar" className="h-3.5 w-3.5" />
                </span>
                <h3 className="font-display text-xs font-bold text-ui-ink truncate">
                  Upcoming Revisions
                </h3>
              </div>
              <Link
                to="/revisions"
                className="text-[11px] font-semibold text-ui-accent hover:underline shrink-0"
              >
                View All
              </Link>
            </div>

            <div className="flex-1 flex flex-col justify-center pt-1.5">
              {subjectUpcomingRevisions.length === 0 ? (
                <div className="py-2 text-center text-[11px] text-ui-copy leading-snug">
                  <div className="font-semibold text-ui-copy">No revisions due soon.</div>
                </div>
              ) : (
                <div className="divide-y divide-ui-divider">
                  {subjectUpcomingRevisions.slice(0, 3).map((t) => (
                    <div key={t.id} className="flex items-center justify-between gap-1.5 py-1 text-[11px]">
                      <button
                        type="button"
                        onClick={() => openTopicDrawer(t.id)}
                        className="min-w-0 text-left flex-1"
                      >
                        <div className="truncate font-semibold text-ui-ink hover:text-ui-accent">
                          {t.name}
                        </div>
                        <div className="text-[10px] text-ui-muted">
                          {formatDisplayDate(t.nextRevisionDate, 'MMM d')}
                        </div>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <Badge variant="revision" value={t.revisionStatus} />
                        {t.isDueOrOverdue && (
                          <button
                            type="button"
                            onClick={() => recordRevisionToday(t.id)}
                            className="rounded-lg border border-ui-success-border bg-ui-success-soft px-1.5 py-0.5 text-[10px] font-semibold text-ui-success-ink hover:bg-ui-success-soft"
                          >
                            Done
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="surface-card p-3">
            <div className="flex flex-wrap items-center justify-between gap-1.5 pb-1.5">
              <div className="flex items-center gap-1.5">
                <span className="text-ui-accent">
                  <SoftIcon name="target" className="h-3.5 w-3.5" />
                </span>
                <h3 className="font-display text-xs font-bold text-ui-ink">
                  30-Day Consistency
                </h3>
              </div>

              <div className="flex items-center gap-1.5 text-[10px] font-bold">
                <span
                  className="inline-flex items-center gap-0.5 rounded-lg bg-ui-warning-soft border border-ui-warning-border px-1.5 py-0.5 text-ui-warning-ink tabular-nums"
                  title="Current Streak"
                >
                  <SoftIcon name="flame" className="h-2.5 w-2.5" />
                  {streaks.currentStreak}d
                </span>
                <span
                  className="inline-flex items-center gap-0.5 rounded-lg bg-ui-warning-soft border border-ui-warning-border px-1.5 py-0.5 text-ui-warning-ink tabular-nums"
                  title="Longest Streak"
                >
                  <SoftIcon name="trophy" className="h-2.5 w-2.5" />
                  {streaks.longestStreak}d
                </span>
                <div className="flex items-center gap-0.5 ml-1">
                  <button
                    type="button"
                    onClick={() => setConsistencyOffset((c) => c - 1)}
                    className="rounded-lg border border-ui-line bg-ui-panel p-0.5 text-ui-copy hover:bg-ui-hover"
                    title="Previous 30 days"
                  >
                    <ChevronLeft className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConsistencyOffset((c) => c + 1)}
                    className="rounded-lg border border-ui-line bg-ui-panel p-0.5 text-ui-copy hover:bg-ui-hover"
                    title="Next 30 days"
                  >
                    <ChevronRight className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>

            {/* Exact 10 columns x 3 rows grid */}
            <div className="grid grid-cols-10 gap-1">
              {consistencyCells.map((cell) => (
                <button
                  key={cell.date}
                  type="button"
                  onClick={() => toggleConsistencyDay(subject.id, cell.date)}
                  aria-pressed={cell.completed}
                  aria-label={`Day ${cell.dayNumber} (${formatDisplayDate(cell.date)})`}
                  title={`Day ${cell.dayNumber} · ${formatDisplayDate(cell.date, 'EEE, MMM d, yyyy')}`}
                  className={`flex h-6 items-center justify-center rounded-lg border text-[10px] font-semibold tabular-nums transition-colors ${
                    cell.completed
                      ? 'border-ui-success bg-ui-success-strong text-white hover:bg-ui-success-strong'
                      : cell.isToday
                        ? 'border-ui-accent-border bg-ui-accent-soft text-ui-accent-ink ring-1 ring-ui-accent-mid/50'
                        : 'border-ui-line bg-ui-hover text-ui-copy hover:border-ui-line-strong hover:bg-ui-hover'
                  }`}
                >
                  {cell.dayNumber}
                </button>
              ))}
            </div>

            <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-ui-muted">
              <span className="truncate font-medium">
                {formatDisplayDate(consistencyCells[0]?.date, 'MMM d')} –{' '}
                {formatDisplayDate(consistencyCells[29]?.date, 'MMM d, yyyy')}
              </span>
              <div className="flex items-center gap-2 shrink-0 font-medium text-ui-copy">
                <span className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-ui-success-strong" />
                  Studied
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded border border-ui-accent-border bg-ui-accent-soft" />
                  Today
                </span>
              </div>
            </div>
          </div>
          <div className="surface-card flex min-w-0 flex-col gap-3 p-3">
            <div className="flex items-start gap-3 min-w-0">
              <SoftIconBadge name="folder" tone="blue" size="lg" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-sm font-extrabold text-ui-ink leading-tight">
                    {subject.name}
                  </h2>
                  <Badge variant="priority" value={subject.defaultPriority} />
                </div>

                {editingDesc ? (
                  <form onSubmit={handleSaveDescription} className="mt-2 flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={descDraft}
                      onChange={(e) => setDescDraft(e.target.value)}
                      className="surface-input flex-1 min-w-0 bg-ui-surface px-2.5 py-1"
                      autoFocus
                    />
                    <button
                      type="submit"
                      className="btn-primary px-2.5 py-1 text-xs"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingDesc(false)}
                      className="btn-pastel px-2.5 py-1 text-xs"
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <div className="mt-1 flex items-start gap-1.5">
                    <p className="text-xs text-ui-copy line-clamp-2 leading-relaxed">
                      {subject.description || 'No preparation description added yet.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setDescDraft(subject.description || '');
                        setEditingDesc(true);
                      }}
                      title="Edit preparation description"
                      className="rounded-lg p-1 text-ui-muted hover:bg-ui-surface hover:text-ui-ink shrink-0"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAddModuleOpen((v) => !v)}
                  className="btn-pastel px-2.5 py-1.5 text-xs"
                >
                  <FolderPlus className="h-3.5 w-3.5 text-ui-accent" />
                  Add Module
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAddTopic(subject.id, subjectModules[0] || '', 'single')}
                  className="btn-primary px-3 py-1.5 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Topic
                </button>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setMoreMenuOpen((o) => !o)}
                    className="btn-pastel p-1.5 text-ui-copy"
                    aria-label="More subject actions"
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                  {moreMenuOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-10"
                        onClick={() => setMoreMenuOpen(false)}
                        aria-hidden="true"
                      />
                      <div className="absolute left-0 sm:right-0 sm:left-auto top-full z-20 mt-1 w-44 rounded-xl border border-ui-line bg-ui-surface py-1 shadow-popover text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setMoreMenuOpen(false);
                            onOpenAddTopic(subject.id, subjectModules[0] || '', 'bulk');
                          }}
                          className="flex w-full items-center gap-2 px-3 py-1.5 text-left font-medium text-ui-copy hover:bg-ui-hover"
                        >
                          <ListPlus className="h-3.5 w-3.5 text-ui-accent" />
                          Bulk Add Topics
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMoreMenuOpen(false);
                            setDescDraft(subject.description || '');
                            setEditingDesc(true);
                          }}
                          className="flex w-full items-center gap-2 px-3 py-1.5 text-left font-medium text-ui-copy hover:bg-ui-hover"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit Description
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {addModuleOpen && (
                <form
                  onSubmit={handleAddModuleSubmit}
                  className="flex flex-wrap items-center gap-2 rounded-xl border border-ui-accent-border bg-ui-accent-soft/60 p-2"
                >
                  <input
                    type="text"
                    value={newModuleName}
                    onChange={(e) => setNewModuleName(e.target.value)}
                    placeholder="New module name..."
                    autoFocus
                    className="surface-input flex-1 min-w-[160px] bg-ui-surface px-2.5 py-1"
                  />
                  <button
                    type="submit"
                    className="btn-primary px-2.5 py-1 text-xs"
                  >
                    Create
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddModuleOpen(false)}
                    className="btn-pastel px-2 py-1 text-xs"
                  >
                    Cancel
                  </button>
                </form>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Confirmations */}
      <ConfirmDialog
        open={Boolean(confirmModuleDelete)}
        destructive
        title="Delete Module"
        message={
          confirmModuleDelete
            ? `Delete module "${confirmModuleDelete}" and all ${(topicsByModule.get(confirmModuleDelete) || []).length} topics inside it? You can undo right afterward.`
            : ''
        }
        confirmLabel="Delete Module"
        onCancel={() => setConfirmModuleDelete(null)}
        onConfirm={async () => {
          if (confirmModuleDelete) {
            await deleteModule(subject.id, confirmModuleDelete);
          }
          setConfirmModuleDelete(null);
        }}
      />

      <ConfirmDialog
        open={confirmBulkDelete}
        destructive
        title="Delete Selected Topics"
        message={`Permanently delete ${selectedArray.length} selected topic(s)? You can undo this action from the notification bar.`}
        confirmLabel={`Delete ${selectedArray.length} Topic(s)`}
        onCancel={() => setConfirmBulkDelete(false)}
        onConfirm={async () => {
          await deleteTopics(selectedArray);
          setSelectedTopicIds(new Set());
          setConfirmBulkDelete(false);
        }}
      />
    </div>
  );
}
