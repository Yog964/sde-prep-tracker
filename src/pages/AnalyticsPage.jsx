import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { LEARNING_LEVEL_OPTIONS } from '../domain/constants';
import { useDerivedData } from '../store/useDerivedData';
import { Badge } from '../components/Badge';
import { ProgressBar } from '../components/ProgressBar';
import { SoftIconBadge } from '../components/SoftIcon';

export function AnalyticsPage() {
  const { activeSubjects, subjectsById, derivedTopics, dashboardMetrics } = useDerivedData();

  const activeTopics = useMemo(
    () => derivedTopics.filter((t) => !t.archived && !subjectsById.get(t.subjectId)?.archived),
    [derivedTopics, subjectsById]
  );

  const levelData = useMemo(() => {
    const counts = {};
    for (const opt of LEARNING_LEVEL_OPTIONS) counts[opt.value] = 0;
    for (const t of activeTopics) {
      counts[t.learningLevel] = (counts[t.learningLevel] || 0) + 1;
    }
    return LEARNING_LEVEL_OPTIONS.map((opt) => ({
      level: opt.value === 'Unassessed' ? 'Unass.' : opt.value,
      fullLevel: opt.value,
      count: counts[opt.value] || 0,
    }));
  }, [activeTopics]);

  const componentTotals = useMemo(() => {
    let theoryDone = 0;
    let practicalDone = 0;
    let interviewDone = 0;
    for (const t of activeTopics) {
      if (t.theoryStatus === 'Done') theoryDone += 1;
      if (t.practicalStatus === 'Done' || t.practicalStatus === 'N/A') practicalDone += 1;
      if (t.interviewStatus === 'Done') interviewDone += 1;
    }
    return {
      total: activeTopics.length,
      theoryDone,
      practicalDone,
      interviewDone,
    };
  }, [activeTopics]);

  const subjectRows = useMemo(() => {
    return [...activeSubjects]
      .map((s) => ({
        subject: s,
        metrics: dashboardMetrics.subjectMetrics.get(s.id),
      }))
      .sort((a, b) => (b.metrics?.criticalTotal ?? 0) - (a.metrics?.criticalTotal ?? 0));
  }, [activeSubjects, dashboardMetrics.subjectMetrics]);

  return (
    <div className="space-y-5">
      <div className="surface-card p-4 sm:p-5">
        <div className="flex items-center gap-2.5">
          <SoftIconBadge name="chart" tone="blue" size="sm" />
          <h2 className="font-display text-lg font-bold text-ui-ink">Preparation Analytics</h2>
        </div>
        <p className="mt-0.5 text-xs text-ui-copy">
          Live breakdown across all {componentTotals.total.toLocaleString()} active syllabus topics.
        </p>

        {/* Component Completion Bars */}
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="surface-sub p-3.5">
            <div className="flex justify-between text-xs mb-1.5">
              <span className="font-semibold text-ui-copy">Theory Done</span>
              <span className="font-bold tabular-nums text-ui-ink">
                {componentTotals.theoryDone} / {componentTotals.total}
              </span>
            </div>
            <ProgressBar value={componentTotals.theoryDone} max={componentTotals.total} size="md" />
          </div>

          <div className="surface-sub p-3.5">
            <div className="flex justify-between text-xs mb-1.5">
              <span className="font-semibold text-ui-copy">Practical Done / N/A</span>
              <span className="font-bold tabular-nums text-ui-ink">
                {componentTotals.practicalDone} / {componentTotals.total}
              </span>
            </div>
            <ProgressBar
              value={componentTotals.practicalDone}
              max={componentTotals.total}
              size="md"
              tone="emerald"
            />
          </div>

          <div className="surface-sub p-3.5">
            <div className="flex justify-between text-xs mb-1.5">
              <span className="font-semibold text-ui-copy">Interview Practice Done</span>
              <span className="font-bold tabular-nums text-ui-ink">
                {componentTotals.interviewDone} / {componentTotals.total}
              </span>
            </div>
            <ProgressBar
              value={componentTotals.interviewDone}
              max={componentTotals.total}
              size="md"
            />
          </div>
        </div>
      </div>

      {/* Learning Level Distribution Chart */}
      <div className="surface-card overflow-hidden">
        <div className="surface-header px-4 py-3">
          <h3 className="font-display text-sm font-bold text-ui-ink">
            Learning Level Distribution (Unassessed &amp; L0–L5)
          </h3>
          <p className="text-xs text-ui-copy mt-0.5">
            Topics in L4 and L5 qualify for interview readiness once Theory, Practical, and Interview Practice are complete.
          </p>
        </div>
        <div className="p-4">
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={levelData} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-subtle)" />
                <XAxis
                  dataKey="level"
                  tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                  tickLine={false}
                  axisLine={{ stroke: 'var(--border-subtle)' }}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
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
                <Bar
                  dataKey="count"
                  name="Topics"
                  fill="var(--accent-blue-mid)"
                  radius={[8, 8, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Subject-by-Subject Readiness Matrix */}
      <div className="surface-card overflow-hidden">
        <div className="surface-header px-4 py-3">
          <h3 className="font-display text-sm font-bold text-ui-ink">
            Subject Readiness &amp; Pillar Breakdown
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-ui-divider text-left text-xs">
            <thead className="bg-ui-panel text-[11px] font-bold uppercase tracking-wide text-ui-copy">
              <tr>
                <th className="px-4 py-3">Subject</th>
                <th className="px-3 py-3">Priority</th>
                <th className="px-3 py-3 text-right">Topics</th>
                <th className="px-3 py-3 text-right">Theory Done</th>
                <th className="px-3 py-3 text-right">Practice Done</th>
                <th className="px-3 py-3 text-right">Interview Done</th>
                <th className="px-3 py-3 text-right">Ready</th>
                <th className="px-4 py-3 w-36">Ready %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ui-divider">
              {subjectRows.map(({ subject, metrics }) => (
                <tr key={subject.id} className="hover:bg-ui-hover/75 transition-colors">
                  <td className="px-4 py-2.5 font-semibold text-ui-ink">
                    <Link to={`/subjects/${subject.id}`} className="hover:text-ui-accent">
                      {String(subject.number).padStart(2, '0')} · {subject.name}
                    </Link>
                  </td>
                  <td className="px-3 py-2.5">
                    <Badge variant="priority" value={subject.defaultPriority} />
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-ui-copy">{metrics?.totalTopics ?? 0}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-ui-copy">
                    {metrics?.theoryDoneCount ?? 0}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-ui-copy">
                    {metrics?.practicalDoneCount ?? 0}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-ui-copy">
                    {metrics?.interviewDoneCount ?? 0}
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold tabular-nums text-ui-success-ink">
                    {metrics?.readyCount ?? 0}
                  </td>
                  <td className="px-4 py-2.5">
                    <ProgressBar
                      value={metrics?.readyCount ?? 0}
                      max={metrics?.totalTopics ?? 0}
                      showLabel
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
