import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpDown, Check, LayoutGrid, Plus, RefreshCw, Table2 } from 'lucide-react';
import { addDaysISO, formatDisplayDate, sortSubjects } from '../domain/calculations';
import { useDerivedData } from '../store/useDerivedData';
import { usePrepStore } from '../store/usePrepStore';
import { Badge } from '../components/Badge';
import { ProgressBar } from '../components/ProgressBar';
import { SoftIcon, SoftIconBadge } from '../components/SoftIcon';
import { SubjectCard } from '../components/SubjectCard';
import readinessArt from '../assets/interview-readiness.webp';

function ReadinessRing({ percent }) {
  return (
    <div className="dashboard-readiness-ring grid h-20 w-20 shrink-0 place-items-center rounded-full p-2 xl:h-28 xl:w-28" style={{ '--readiness': `${percent}%` }}>
      <div className="grid h-full w-full content-center justify-items-center rounded-full bg-ui-surface leading-tight">
        <span className="text-xl font-extrabold tabular-nums xl:text-2xl">{formatPercent(percent)}</span>
        <span className="text-[10px] font-medium text-ui-copy">Ready</span>
      </div>
    </div>
  );
}

function formatPercent(value) {
  return `${Number(value.toFixed(1))}%`;
}

function getShortSubjectTag(subject) {
  if (!subject) return '';
  const m = String(subject.sheetName || '').match(/^\d+\s+(.+)$/);
  const base = m ? m[1] : subject.name;
  return base.length > 10 ? base.split(/\s+/)[0] : base;
}

export function DashboardPage() {
  const {
    activeSubjects,
    subjectsById,
    derivedTopics,
    dashboardMetrics,
    consistency,
    todayStudyMetrics,
    settings,
    today,
  } = useDerivedData();
  const openTopicDrawer = usePrepStore((s) => s.openTopicDrawer);
  const recordRevisionToday = usePrepStore((s) => s.recordRevisionToday);
  const toggleConsistencyDay = usePrepStore((s) => s.toggleConsistencyDay);
  const updateDailyTaskStatus = usePrepStore((s) => s.updateDailyTaskStatus);
  const [consistencyHint, setConsistencyHint] = useState('');

  const [subjectSort, setSubjectSort] = useState('order');
  const [subjectsView, setSubjectsView] = useState('cards');

  const sortedSubjects = useMemo(
    () => sortSubjects(activeSubjects, dashboardMetrics.subjectMetrics, subjectSort),
    [activeSubjects, dashboardMetrics.subjectMetrics, subjectSort]
  );

  const dueOrOverdueTopics = useMemo(() => {
    return derivedTopics
      .filter((t) => !t.archived && !subjectsById.get(t.subjectId)?.archived && t.isDueOrOverdue)
      .sort((a, b) => (a.nextRevisionDate || '').localeCompare(b.nextRevisionDate || ''));
  }, [derivedTopics, subjectsById]);

  const anchorStart = settings.consistencyStartDate || today;
  const dashboard30Days = useMemo(() => {
    const cells = [];
    for (let i = 0; i < 30; i++) {
      const date = addDaysISO(anchorStart, i);
      const dailyChecked = Boolean(consistency.__daily__?.[date]);
      let subjectsCount = 0;
      for (const s of activeSubjects) {
        if (consistency[s.id]?.[date]) subjectsCount += 1;
      }
      cells.push({
        dayNumber: i + 1,
        date,
        completed: dailyChecked || subjectsCount > 0,
        subjectsCount,
        isToday: date === today,
      });
    }
    return cells;
  }, [anchorStart, consistency, activeSubjects, today]);

  const completedDashboardDays = dashboard30Days.filter((c) => c.completed).length;
  const preparation = [
    { label: 'Ready (L4/L5)', count: dashboardMetrics.readyCount, color: 'bg-ui-success-strong' },
    { label: 'In Progress (L0–L3)', count: dashboardMetrics.inProgressPendingCount, color: 'bg-ui-accent-strong' },
    { label: 'Unassessed', count: dashboardMetrics.unassessedCount, color: 'bg-ui-track' },
  ];
  const completion = formatPercent(todayStudyMetrics.completionPct);

  return (
    <div className="space-y-4">
      <section className="dashboard-hero relative isolate flex min-h-[92px] items-center overflow-hidden rounded-2xl border px-5 py-3.5 shadow-pill lg:min-h-[104px] lg:px-6">
        <div className="relative z-10 max-w-full lg:max-w-[68%]">
          <h2 className="text-[23px] font-extrabold leading-tight tracking-[-0.04em] text-ui-ink lg:text-[28px]">
            Build Your Interview Readiness
          </h2>
          <p className="mt-1.5 text-sm font-medium text-ui-copy lg:text-base">
            Track progress, plan study, revise consistently and reach your target.
          </p>
        </div>
        <img
          src={readinessArt}
          alt=""
          className="pointer-events-none absolute bottom-0.5 right-5 hidden h-[calc(100%-0.375rem)] max-w-[30%] object-contain object-right-bottom lg:block 2xl:right-9"
        />
      </section>

      <div className="dashboard-workspace grid min-w-0 items-start gap-4">
        <section aria-label="Subjects overview" className="dashboard-subject-region">
          <div className="surface-card mb-3 flex flex-wrap items-center justify-between gap-2.5 p-3">
            <div className="flex items-center gap-3">
              <SoftIconBadge name="layers" />
              <div>
                <h2 className="font-display text-xl font-extrabold lg:text-2xl">
                  Subjects ({sortedSubjects.length})
                </h2>
                <p className="text-sm text-ui-copy">
                  Track progress, revisions and consistency for each subject.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex rounded-xl border border-ui-line-strong bg-ui-surface shadow-pill">
                <button
                  type="button"
                  onClick={() => setSubjectsView('cards')}
                  aria-pressed={subjectsView === 'cards'}
                  className={`inline-flex items-center gap-1.5 rounded-[11px] px-3 py-2 text-sm font-semibold transition-colors ${
                    subjectsView === 'cards'
                      ? 'bg-ui-accent-strong text-white'
                      : 'text-ui-copy hover:text-ui-ink'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Cards
                </button>
                <button
                  type="button"
                  onClick={() => setSubjectsView('table')}
                  aria-pressed={subjectsView === 'table'}
                  className={`inline-flex items-center gap-1.5 rounded-[11px] px-3 py-2 text-sm font-semibold transition-colors ${
                    subjectsView === 'table'
                      ? 'bg-ui-accent-strong text-white'
                      : 'text-ui-copy hover:text-ui-ink'
                  }`}
                >
                  <Table2 className="h-3.5 w-3.5" />
                  Table
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <ArrowUpDown className="h-3.5 w-3.5 text-ui-muted" />
                <label htmlFor="dashboard-sort" className="text-xs font-medium text-ui-copy">
                  Sort by:
                </label>
                <select
                  id="dashboard-sort"
                  value={subjectSort}
                  onChange={(e) => setSubjectSort(e.target.value)}
                  className="surface-input px-3 py-2 font-semibold"
                >
                  <option value="order">Original Syllabus Order</option>
                  <option value="priority">Priority (Critical first)</option>
                  <option value="progress-desc">Progress (Highest first)</option>
                  <option value="progress-asc">Progress (Lowest first)</option>
                  <option value="name">Name (A–Z)</option>
                  <option value="revision">Upcoming / Due Revisions</option>
                </select>
              </div>
            </div>
          </div>

          {subjectsView === 'cards' ? (
          <div className="dashboard-subject-grid grid gap-2.5 lg:gap-x-3.5 lg:gap-y-4">
              {sortedSubjects.map((subject) => (
                <SubjectCard
                  key={subject.id}
                  subject={subject}
                  metrics={dashboardMetrics.subjectMetrics.get(subject.id)}
                />
              ))}
            </div>
          ) : (
            <div className="surface-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-ui-divider text-left text-xs">
                  <thead className="bg-ui-panel text-[11px] font-bold uppercase tracking-wide text-ui-copy">
                    <tr>
                      <th className="px-4 py-3">Subject</th>
                      <th className="px-3 py-3">Priority</th>
                      <th className="px-3 py-3 text-right">Total</th>
                      <th className="px-3 py-3 text-right">Assessed</th>
                      <th className="px-3 py-3 text-right">Ready</th>
                      <th className="px-3 py-3 text-right">Pending</th>
                      <th className="px-3 py-3 text-right">Due</th>
                      <th className="px-4 py-3 w-36">Ready %</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ui-divider">
                    {sortedSubjects.map((s) => {
                      const m = dashboardMetrics.subjectMetrics.get(s.id);
                      return (
                        <tr key={s.id} className="hover:bg-ui-hover/75 transition-colors">
                          <td className="px-4 py-2.5 font-semibold text-ui-ink">
                            <Link to={`/subjects/${s.id}`} className="hover:text-ui-accent">
                              <span className="mr-1.5 font-mono text-[11px] text-ui-muted">
                                {String(s.number).padStart(2, '0')}
                              </span>
                              {s.name}
                            </Link>
                          </td>
                          <td className="px-3 py-2.5">
                            <Badge variant="priority" value={s.defaultPriority} />
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-ui-copy">{m?.totalTopics ?? 0}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-ui-copy">{m?.assessedCount ?? 0}</td>
                          <td className="px-3 py-2.5 text-right font-bold tabular-nums text-ui-success-ink">
                            {m?.readyCount ?? 0}
                          </td>
                          <td className="px-3 py-2.5 text-right font-bold tabular-nums text-ui-warning-ink">
                            {m?.pendingCount ?? 0}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-ui-copy">
                            {m?.dueOrOverdueCount ?? 0}
                          </td>
                          <td className="px-4 py-2.5">
                            <ProgressBar value={m?.readyCount ?? 0} max={m?.totalTopics ?? 0} showLabel />
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <Link
                              to={`/subjects/${s.id}`}
                              className="font-semibold text-ui-accent hover:underline"
                            >
                              Open →
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        <aside className="dashboard-workspace-rail grid min-w-0 gap-3" aria-label="Preparation and study plan">
          <section className="surface-card min-w-0 overflow-hidden" aria-labelledby="preparation-summary-title">
            <div className="surface-header flex items-center gap-2.5 px-4 py-3">
              <SoftIconBadge name="chart" />
              <h2 id="preparation-summary-title" className="text-base font-extrabold xl:text-lg">Preparation Summary</h2>
            </div>
            <div className="space-y-3 p-3.5 xl:p-4">
              <div className="flex items-center gap-2.5 xl:gap-3">
                <ReadinessRing percent={dashboardMetrics.overallReadinessPct} />
                <ul className="min-w-0 flex-1 space-y-2 text-xs text-ui-copy">
                  {preparation.map(({ label, count, color }) => (
                    <li key={label} className="flex flex-wrap items-center justify-between gap-x-1.5 gap-y-0.5">
                      <span className="inline-flex items-center gap-1.5">
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${color}`} aria-hidden="true" />
                        {label}
                      </span>
                      <strong className="whitespace-nowrap tabular-nums text-ui-ink">
                        {count.toLocaleString()} ({formatPercent(dashboardMetrics.totalTopics ? count / dashboardMetrics.totalTopics * 100 : 0)})
                      </strong>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl border border-ui-line bg-ui-hover p-2.5">
                <div className="flex items-center gap-2">
                  <SoftIconBadge name="target" size="sm" />
                  <div>
                    <h3 className="text-sm font-extrabold">Overall Interview Readiness</h3>
                    <p className="mt-0.5 text-xs text-ui-copy">
                      Critical topics ready: {dashboardMetrics.criticalReady.toLocaleString()}/{dashboardMetrics.criticalTotal.toLocaleString()}
                    </p>
                  </div>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <ProgressBar value={dashboardMetrics.readyCount} max={dashboardMetrics.totalTopics} />
                  <strong className="shrink-0 text-xs tabular-nums">{formatPercent(dashboardMetrics.overallReadinessPct)}</strong>
                </div>
              </div>
            </div>
          </section>

          <section className="surface-card dashboard-study-summary min-w-0 overflow-hidden" aria-labelledby="today-study-title">
            <div className="surface-header flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div className="flex items-center gap-2.5">
                <SoftIconBadge name="calendar" />
                <h2 id="today-study-title" className="text-base font-extrabold xl:text-lg">Today’s Study Plan</h2>
              </div>
              {todayStudyMetrics.plannedCount > 0 && (
                <span className="shrink-0 rounded-full bg-ui-success-soft px-2 py-1 text-[11px] font-bold tabular-nums text-ui-success-ink">
                  {todayStudyMetrics.completedCount}/{todayStudyMetrics.plannedCount} done ({completion})
                </span>
              )}
            </div>

            {todayStudyMetrics.plannedCount > 0 ? (
              <ul className="divide-y divide-ui-divider px-3.5">
                {todayStudyMetrics.tasksForDate.slice(0, 4).map((task) => {
                  const isDone = task.status === 'completed';
                  return (
                    <li key={task.id} className="flex min-h-11 items-center gap-2.5 py-2 text-sm xl:min-h-12 xl:text-[15px]">
                      <button
                        type="button"
                        onClick={() => updateDailyTaskStatus(task.id, isDone ? 'pending' : 'completed')}
                        aria-label={`Toggle ${task.resolvedTitle}`}
                        aria-pressed={isDone}
                        className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border ${
                          isDone ? 'border-ui-success bg-ui-success-strong text-white' : 'border-ui-line-strong bg-ui-elevated hover:border-ui-accent'
                        }`}
                      >
                        {isDone && <Check className="h-3 w-3" aria-hidden="true" />}
                      </button>
                      {task.isLinkedTopic ? (
                        <button
                          type="button"
                          onClick={() => openTopicDrawer(task.topicId, true)}
                          className={`min-w-0 flex-1 break-words text-left font-semibold hover:text-ui-accent ${isDone ? 'text-ui-muted line-through' : ''}`}
                        >
                          {task.resolvedTitle}
                        </button>
                      ) : (
                        <span className={`min-w-0 flex-1 break-words font-semibold ${isDone ? 'text-ui-muted line-through' : ''}`}>
                          {task.resolvedTitle}
                        </span>
                      )}
                      {task.subject && (
                        <span className="max-w-[4.5rem] shrink-0 truncate rounded-full bg-ui-accent-soft px-2 py-0.5 text-[11px] font-bold text-ui-accent-ink">
                          {getShortSubjectTag(task.subject)}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="px-4 py-4 text-sm text-ui-copy">No tasks planned today.</p>
            )}

            <div className="flex items-center justify-between gap-2 border-t border-ui-line bg-ui-panel px-4 py-3">
              <Link
                to="/today"
                state={{ openTaskPicker: true }}
                className="inline-flex items-center gap-1 text-xs font-bold text-ui-accent hover:underline"
              >
                <Plus className="h-4 w-4" aria-hidden="true" /> Add Task
              </Link>
              <Link to="/today" className="inline-flex items-center gap-1 text-xs font-bold text-ui-accent hover:underline">
                Open Plan <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </section>
        </aside>
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div className="surface-card flex flex-col justify-between overflow-hidden">
          <div>
            <div className="surface-header flex items-center gap-2 px-4 py-3">
              <span className="text-ui-accent">
                <RefreshCw className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2 className="font-display text-sm font-bold text-ui-ink">Due &amp; Overdue Revisions</h2>
            </div>

            <div className="p-3.5">
              <div className="space-y-2">
                <div className="flex items-center justify-between rounded-xl border border-ui-danger-border bg-ui-danger-soft/85 px-3 py-2 text-xs">
                  <span className="flex items-center gap-2 font-semibold text-ui-danger-ink">
                    <SoftIcon name="alert" className="h-3.5 w-3.5" />
                    Overdue
                  </span>
                  <span className="font-bold tabular-nums text-ui-danger-ink">
                    {dashboardMetrics.overdueCount}
                  </span>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-ui-warning-border bg-ui-warning-soft/90 px-3 py-2 text-xs">
                  <span className="flex items-center gap-2 font-semibold text-ui-warning-ink">
                    <SoftIcon name="bell" className="h-3.5 w-3.5" />
                    Due Today
                  </span>
                  <span className="font-bold tabular-nums text-ui-warning-ink">
                    {dashboardMetrics.dueTodayCount}
                  </span>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-ui-accent-border bg-ui-accent-soft/80 px-3 py-2 text-xs">
                  <span className="flex items-center gap-2 font-semibold text-ui-accent-ink">
                    <SoftIcon name="clock" className="h-3.5 w-3.5" />
                    Due in 7 Days
                  </span>
                  <span className="font-bold tabular-nums text-ui-accent-ink">
                    {dashboardMetrics.dueNext7DaysCount}
                  </span>
                </div>
              </div>

              {dueOrOverdueTopics.length > 0 && (
                <div className="mt-3 space-y-1.5 border-t border-ui-line pt-2.5">
                  {dueOrOverdueTopics.slice(0, 2).map((t) => (
                    <div key={t.id} className="flex items-center justify-between gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => openTopicDrawer(t.id)}
                        className="truncate font-semibold text-ui-ink hover:text-ui-accent"
                      >
                        {t.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => recordRevisionToday(t.id)}
                        className="shrink-0 rounded-lg border border-ui-success-border bg-ui-success-soft px-2 py-0.5 text-[10px] font-semibold text-ui-success-ink hover:bg-ui-success-soft"
                      >
                        Revised
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-ui-line bg-ui-panel px-4 py-2.5 text-right">
            <Link
              to="/revisions"
              className="text-xs font-semibold text-ui-accent hover:text-ui-accent-ink hover:underline"
            >
              Open Revision Queue →
            </Link>
          </div>
        </div>
        <section className="surface-card overflow-hidden" aria-label="30-day consistency tracker">
          <div className="surface-header flex items-center justify-between gap-2 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="text-ui-accent">
                <SoftIcon name="calendar" className="h-4 w-4" />
              </span>
              <h2 className="font-display text-sm font-bold text-ui-ink">
                30-Day Consistency Tracker
              </h2>
            </div>
            <Link
              to="/consistency"
              className="text-xs font-semibold text-ui-accent hover:text-ui-accent-ink hover:underline"
            >
              Full Consistency View ({completedDashboardDays}/30) →
            </Link>
          </div>

          <div className="p-4">
            <div className="flex-1 min-w-0">
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                {dashboard30Days.map((cell) => (
                  <button
                    key={cell.date}
                    type="button"
                    onClick={() => {
                      if (cell.subjectsCount > 0 && !consistency.__daily__?.[cell.date]) {
                        setConsistencyHint(
                          `${formatDisplayDate(cell.date, 'MMM d')} already has ${cell.subjectsCount} subject check-in(s). Edit per-subject activity in Consistency Tracker.`
                        );
                        return;
                      }
                      setConsistencyHint('');
                      toggleConsistencyDay('__daily__', cell.date);
                    }}
                    aria-pressed={cell.completed}
                    title={`Day ${cell.dayNumber} · ${formatDisplayDate(cell.date)}${cell.subjectsCount > 0 ? ` (${cell.subjectsCount} subject(s) logged)` : ''}`}
                    className={`flex h-9 items-center justify-center rounded-xl border text-xs font-semibold tabular-nums transition-colors ${
                      cell.completed
                        ? 'border-ui-success bg-ui-success-strong text-white shadow-pill hover:bg-ui-success-strong'
                        : cell.isToday
                          ? 'border-ui-accent-border bg-ui-accent-soft text-ui-accent-ink ring-1 ring-ui-accent-mid/50 hover:bg-ui-accent-soft'
                          : 'border-ui-line bg-ui-hover text-ui-copy hover:border-ui-line-strong hover:bg-ui-hover'
                    }`}
                  >
                    {cell.dayNumber}
                  </button>
                ))}
              </div>
              {consistencyHint && (
                <p className="mt-2 text-[11px] font-medium text-ui-copy">{consistencyHint}</p>
              )}
            </div>

          </div>
        </section>
      </div>
    </div>
  );
}
