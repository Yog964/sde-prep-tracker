import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Line,
  LineChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Grid, LayoutGrid } from 'lucide-react';
import {
  build30DayCells,
  buildActivitySeries,
  formatDisplayDate,
} from '../domain/calculations';
import { useDerivedData } from '../store/useDerivedData';
import { usePrepStore } from '../store/usePrepStore';
import { ConsistencyGrid } from '../components/ConsistencyGrid';
import { SoftIcon, SoftIconBadge } from '../components/SoftIcon';

function OverviewDonut({ activeDays }) {
  const total = 30;
  const missed = Math.max(0, total - activeDays);
  const pct = Math.round((activeDays / total) * 100);
  const r = 40;
  const circ = 2 * Math.PI * r;
  const studiedLen = (activeDays / total) * circ;

  return (
    <div className="flex items-center gap-5">
      <div className="relative h-28 w-28 shrink-0">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
          <circle cx="50" cy="50" r={r} fill="none" stroke="var(--progress-track)" strokeWidth="10" />
          {studiedLen > 0 && (
            <circle
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke="var(--accent-mint)"
              strokeWidth="10"
              strokeDasharray={`${studiedLen} ${circ}`}
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-base font-bold tabular-nums text-ui-ink">{pct}%</span>
          <span className="text-[10px] font-medium text-ui-muted">({activeDays} / 30)</span>
        </div>
      </div>

      <div className="flex-1 space-y-2.5 text-xs min-w-0">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-2 text-ui-copy whitespace-nowrap">
            <span className="h-2.5 w-2.5 rounded-full bg-ui-success-strong shrink-0" />
            Studied Days
          </span>
          <strong className="tabular-nums text-ui-ink">{activeDays}</strong>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-2 text-ui-copy whitespace-nowrap">
            <span className="h-2.5 w-2.5 rounded-full bg-ui-accent shrink-0" />
            Missed Days
          </span>
          <strong className="tabular-nums text-ui-ink">{missed}</strong>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-2 text-ui-copy whitespace-nowrap">
            <span className="h-2.5 w-2.5 rounded-full bg-ui-track shrink-0" />
            Total Days
          </span>
          <strong className="tabular-nums text-ui-ink">{total}</strong>
        </div>
      </div>
    </div>
  );
}

export function ConsistencyTrackerPage() {
  const { activeSubjects, consistency, consistencySummary, dailyTasks, studySessions, settings, today } = useDerivedData();
  const toggleConsistencyDay = usePrepStore((s) => s.toggleConsistencyDay);
  const updateSettings = usePrepStore((s) => s.updateSettings);

  const [periodDays, setPeriodDays] = useState(30);
  const [activityMetric, setActivityMetric] = useState('tasks');
  const [chartType, setChartType] = useState('area');
  const [matrixView, setMatrixView] = useState('matrix');
  const [selectedSubjectId, setSelectedSubjectId] = useState(activeSubjects[0]?.id || '');
  const selectedSubject =
    activeSubjects.find((s) => s.id === selectedSubjectId) || activeSubjects[0];

  const anchorDate = settings.consistencyStartDate || today;

  const activityNames = {
    tasks: 'Tasks completed',
    sessions: 'Study sessions',
    subjects: 'Subjects studied',
  };
  const activitySeries = useMemo(() => {
    const series = buildActivitySeries(consistencySummary.dateTotals, periodDays, today);
    const completedTasks = new Map();
    const sessions = new Map();
    const subjectsByDate = new Map();

    for (const task of dailyTasks) {
      if (task.status !== 'completed') continue;
      const date = String(task.completedAt || task.date || '').slice(0, 10);
      if (!date || date > today) continue;
      completedTasks.set(date, (completedTasks.get(date) || 0) + 1);
    }
    for (const session of studySessions) {
      if (session.completionStatus !== 'Completed' || !session.date || session.date > today) continue;
      sessions.set(session.date, (sessions.get(session.date) || 0) + 1);
    }
    for (const subject of activeSubjects) {
      for (const [date, done] of Object.entries(consistency[subject.id] || {})) {
        if (!done || date > today) continue;
        if (!subjectsByDate.has(date)) subjectsByDate.set(date, new Set());
        subjectsByDate.get(date).add(subject.id);
      }
    }

    return series.map((day) => {
      const subjectsStudied = subjectsByDate.get(day.date)?.size || day.subjectsStudied || 0;
      const completedTaskCount = completedTasks.get(day.date) || 0;
      const studySessionCount = sessions.get(day.date) || 0;
      return {
        ...day,
        subjectsStudied,
        completedTasks: completedTaskCount,
        studySessions: studySessionCount,
        value: activityMetric === 'sessions' ? studySessionCount
          : activityMetric === 'subjects' ? subjectsStudied
            : completedTaskCount,
      };
    });
  }, [consistencySummary.dateTotals, consistency, dailyTasks, studySessions, activeSubjects, periodDays, today, activityMetric]);

  const axisTicks = useMemo(() => {
    if (!activitySeries.length) return [];
    const n = activitySeries.length;
    if (n <= 7) return activitySeries.map((d) => d.label);
    const idxs = [0, Math.floor(n * 0.25), Math.floor(n * 0.5), Math.floor(n * 0.75), n - 1];
    return [...new Set(idxs.map((i) => activitySeries[i]?.label).filter(Boolean))];
  }, [activitySeries]);

  const subjectRows = useMemo(() => {
    return activeSubjects.map((s) => {
      const record = consistency[s.id] || {};
      const cells = build30DayCells(anchorDate, record, today);
      const countInWindow = cells.filter((c) => c.completed).length;
      return { subject: s, cells, countInWindow };
    });
  }, [activeSubjects, consistency, anchorDate, today]);

  return (
    <div className="space-y-5">
      {/* Row 1: 5 KPI Stat Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-ui-accent-border bg-ui-hover p-4 shadow-card flex items-center gap-3">
          <SoftIconBadge name="calendar" tone="blue" size="lg" />
          <div>
            <div className="text-xs font-semibold text-ui-copy">Active Days (30d)</div>
            <div className="font-display text-xl font-bold tabular-nums text-ui-accent-ink">
              {consistencySummary.activeDaysLast30} / 30
            </div>
          </div>
        </div>

        <div className="surface-card p-4 flex items-center gap-3">
          <SoftIconBadge name="layers" tone="lavender" size="lg" />
          <div>
            <div className="text-xs font-semibold text-ui-copy">Subjects Studied (30d)</div>
            <div className="font-display text-xl font-bold tabular-nums text-ui-ink">
              {consistencySummary.subjectsWithActivityLast30} /{' '}
              {consistencySummary.totalActiveSubjects}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-ui-warning-border bg-ui-warning-soft p-4 shadow-card flex items-center gap-3">
          <SoftIconBadge name="flame" tone="butter" size="lg" />
          <div>
            <div className="text-xs font-semibold text-ui-copy">Current Streak</div>
            <div className="font-display text-xl font-bold tabular-nums text-ui-warning-ink">
              {consistencySummary.currentStreak} day
              {consistencySummary.currentStreak === 1 ? '' : 's'}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-ui-warning-border bg-ui-warning-soft p-4 shadow-card flex items-center gap-3">
          <SoftIconBadge name="trophy" tone="butter" size="lg" />
          <div>
            <div className="text-xs font-semibold text-ui-copy">Longest Streak</div>
            <div className="font-display text-xl font-bold tabular-nums text-ui-warning-ink">
              {consistencySummary.longestStreak} day
              {consistencySummary.longestStreak === 1 ? '' : 's'}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-ui-success-border bg-ui-success-soft p-4 shadow-card flex items-center gap-3">
          <SoftIconBadge name="target" tone="mint" size="lg" />
          <div>
            <div className="text-xs font-semibold text-ui-copy">Consistency</div>
            <div className="font-display text-xl font-bold tabular-nums text-ui-success-ink">
              {consistencySummary.consistencyPct}%
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Daily Study Activity Chart + 30-Day Overview Donut */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8 surface-card overflow-hidden">
          <div className="surface-header flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex items-start gap-2">
              <span className="mt-0.5 text-ui-accent">
                <SoftIcon name="chart" className="h-4 w-4" />
              </span>
              <div>
                <h2 className="font-display text-sm font-bold text-ui-ink">
                  Daily Study Activity (Last {periodDays} Days)
                </h2>
                <p className="text-xs text-ui-copy">
                  {activityNames[activityMetric]} per day. Daily task completions count on their completion date.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <select aria-label="Activity metric" value={activityMetric} onChange={(event) => setActivityMetric(event.target.value)}
                className="surface-input bg-ui-surface px-2 py-1.5 text-xs font-semibold">
                <option value="tasks">Tasks completed</option>
                <option value="sessions">Study sessions</option>
                <option value="subjects">Subjects studied</option>
              </select>
              <div className="inline-flex rounded-xl border border-ui-line bg-ui-surface p-1 text-xs shadow-pill" role="group" aria-label="Chart style">
                {['area', 'line', 'bar'].map((type) => (
                  <button key={type} type="button" aria-pressed={chartType === type} onClick={() => setChartType(type)}
                    className={`rounded-lg px-2 py-1 font-semibold capitalize transition-colors ${chartType === type ? 'bg-ui-accent-soft text-ui-accent-ink' : 'text-ui-copy hover:text-ui-ink'}`}>
                    {type}
                  </button>
                ))}
              </div>
              <div className="inline-flex rounded-xl border border-ui-line bg-ui-surface p-1 text-xs shadow-pill">
                {[7, 30, 90].map((d) => (
                  <button key={d} type="button" onClick={() => setPeriodDays(d)}
                    className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${periodDays === d ? 'bg-ui-accent-soft text-ui-accent-ink' : 'text-ui-copy hover:text-ui-ink'}`}>
                    {d === 7 ? 'Last 7 Days' : `${d} Days`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="p-4">
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                {(() => {
                  const Chart = chartType === 'line' ? LineChart : chartType === 'bar' ? BarChart : AreaChart;
                  return <Chart
                  data={activitySeries}
                  margin={{ top: 8, right: 12, left: -20, bottom: 0 }}
                >
                  {chartType === 'area' && <defs>
                    <linearGradient id="consistencyArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--accent-blue)" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="var(--accent-blue)" stopOpacity={0} />
                    </linearGradient>
                  </defs>}
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-subtle)" />
                  <XAxis
                    dataKey="label"
                    ticks={axisTicks}
                    tick={{ fontSize: 10, fill: 'var(--text-secondary)' }}
                    tickLine={false}
                    axisLine={{ stroke: 'var(--border-subtle)' }}
                  />
                  <YAxis
                    allowDecimals={false}
                    domain={[0, (dataMax) => Math.max(4, dataMax + 1)]}
                    tick={{ fontSize: 10, fill: 'var(--text-secondary)' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      fontSize: '12px',
                      borderRadius: '12px',
                      border: '1px solid var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  {chartType === 'area' && <Area type="monotone" dataKey="value" name={activityNames[activityMetric]}
                    stroke="var(--accent-blue)" strokeWidth={2} fill="url(#consistencyArea)"
                    dot={{ r: periodDays <= 30 ? 2.5 : 0, fill: 'var(--bg-surface)', stroke: 'var(--accent-blue)', strokeWidth: 1.5 }}
                    activeDot={{ r: 4, fill: 'var(--accent-blue)' }} isAnimationActive={false} />}
                  {chartType === 'line' && <Line type="monotone" dataKey="value" name={activityNames[activityMetric]}
                    stroke="var(--accent-blue)" strokeWidth={2} dot={{ r: periodDays <= 30 ? 2.5 : 0 }}
                    activeDot={{ r: 4 }} isAnimationActive={false} />}
                  {chartType === 'bar' && <Bar dataKey="value" name={activityNames[activityMetric]}
                    fill="var(--accent-blue)" radius={[4, 4, 0, 0]} isAnimationActive={false} />}
                </Chart>;
                })()}
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 surface-card overflow-hidden flex flex-col justify-between">
          <div className="surface-header flex items-center justify-between gap-2 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="text-ui-accent">
                <SoftIcon name="clock" className="h-4 w-4" />
              </span>
              <h2 className="font-display text-sm font-bold text-ui-ink">30-Day Overview</h2>
            </div>
          </div>

          <div className="p-4 flex-1 flex items-center">
            <OverviewDonut activeDays={consistencySummary.activeDaysLast30} />
          </div>

          <div className="border-t border-ui-line bg-ui-panel px-4 py-2.5 flex items-center justify-between text-[11px]">
            <label htmlFor="anchor-date" className="font-semibold text-ui-copy">
              Cycle Day 1 Anchor:
            </label>
            <input
              id="anchor-date"
              type="date"
              value={anchorDate}
              onChange={(e) => {
                if (e.target.value) updateSettings({ consistencyStartDate: e.target.value });
              }}
              className="surface-input bg-ui-surface px-2 py-0.5 text-[11px] font-medium"
            />
          </div>
        </div>
      </div>

      {/* Row 3: Subject 10x3 Consistency Grid */}
      {selectedSubject && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="consistency-subject-select"
              className="text-xs font-bold text-ui-ink"
            >
              Inspect / Log Subject 30-Day Grid:
            </label>
            <select
              id="consistency-subject-select"
              value={selectedSubject.id}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="surface-input bg-ui-surface px-3 py-1.5 font-semibold shadow-card"
            >
              {activeSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {String(s.number).padStart(2, '0')}. {s.name}
                </option>
              ))}
            </select>
          </div>
          <ConsistencyGrid
            subjectId={selectedSubject.id}
            subjectName={selectedSubject.name}
            subjectConsistency={consistency[selectedSubject.id] || {}}
            anchorStartDate={anchorDate}
            onToggleDay={toggleConsistencyDay}
          />
        </div>
      )}

      {/* Row 4: Subject-Wise 30-Day Consistency Matrix / Heatmap */}
      <div className="surface-card overflow-hidden">
        <div className="surface-header px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-bold text-ui-ink">
              Subject-Wise 30-Day Consistency Matrix
            </h3>
            <p className="text-xs text-ui-copy">
              Cycle starting {formatDisplayDate(anchorDate)}. Click any square to toggle study/revision activity for that subject and date.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="font-medium text-ui-copy">View:</span>
            <div className="inline-flex rounded-xl border border-ui-line bg-ui-surface p-1 shadow-pill">
              <button
                type="button"
                onClick={() => setMatrixView('matrix')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  matrixView === 'matrix'
                    ? 'bg-ui-accent-soft text-ui-accent-ink'
                    : 'text-ui-copy hover:text-ui-ink'
                }`}
              >
                <Grid className="h-3 w-3" />
                Matrix
              </button>
              <button
                type="button"
                onClick={() => setMatrixView('heatmap')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  matrixView === 'heatmap'
                    ? 'bg-ui-accent-soft text-ui-accent-ink'
                    : 'text-ui-copy hover:text-ui-ink'
                }`}
              >
                <LayoutGrid className="h-3 w-3" />
                Heatmap
              </button>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-ui-divider text-xs">
            <thead className="bg-ui-panel text-[10px] font-bold uppercase tracking-wide text-ui-copy">
              <tr>
                <th className="sticky left-0 bg-ui-panel px-3 py-2.5 text-left w-10">#</th>
                <th className="sticky left-10 bg-ui-panel px-2 py-2.5 text-left min-w-[190px]">
                  Subject
                </th>
                <th className="px-2 py-2.5 text-right">Cycle</th>
                {Array.from({ length: 30 }, (_, i) => i + 1).map((d) => (
                  <th key={d} className="px-1 py-2.5 text-center w-6 tabular-nums">
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ui-divider">
              {subjectRows.map(({ subject, cells, countInWindow }) => (
                <tr key={subject.id} className="hover:bg-ui-hover/70 transition-colors">
                  <td className="sticky left-0 bg-ui-surface px-3 py-2 font-mono text-ui-muted">
                    {String(subject.number).padStart(2, '0')}
                  </td>
                  <td className="sticky left-10 bg-ui-surface px-2 py-2 font-semibold text-ui-ink">
                    <Link
                      to={`/subjects/${subject.id}`}
                      className="hover:text-ui-accent truncate block max-w-[190px]"
                    >
                      {subject.name}
                    </Link>
                  </td>
                  <td className="px-2 py-2 text-right font-bold tabular-nums text-ui-copy">
                    {countInWindow}/30
                  </td>
                  {cells.map((cell) => {
                    const heatmapActive =
                      matrixView === 'heatmap'
                        ? cell.completed
                          ? 'border-ui-accent-border bg-ui-accent hover:bg-ui-accent-strong'
                          : cell.isToday
                            ? 'border-ui-accent-border bg-ui-accent-soft hover:bg-ui-accent-soft'
                            : 'border-ui-line bg-ui-hover hover:bg-ui-hover'
                        : cell.completed
                          ? 'border-ui-success bg-ui-success-strong hover:bg-ui-success-strong'
                          : cell.isToday
                            ? 'border-ui-accent-border bg-ui-accent-soft hover:bg-ui-accent-soft'
                            : 'border-ui-line bg-ui-hover hover:bg-ui-hover';

                    return (
                      <td key={cell.date} className="p-0.5 text-center">
                        <button
                          type="button"
                          onClick={() => toggleConsistencyDay(subject.id, cell.date)}
                          title={`${subject.name} · Day ${cell.dayNumber} (${formatDisplayDate(cell.date)})`}
                          aria-label={`${subject.name} Day ${cell.dayNumber}`}
                          className={`h-5 w-5 rounded-md border transition-colors ${heatmapActive}`}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
