import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ChevronRight } from 'lucide-react';
import { formatDisplayDate } from '../domain/calculations';
import { useDerivedData } from '../store/useDerivedData';
import { ProgressBar } from '../components/ProgressBar';
import { SoftIcon, SoftIconBadge } from '../components/SoftIcon';

const PHASES = [
  {
    title: 'Phase 1 · Core CS & DSA Foundations',
    weeks: [1, 2, 3],
    badge: 'bg-ui-accent-soft text-ui-accent-ink border-ui-accent-border',
  },
  {
    title: 'Phase 2 · Low-Level Design & Patterns',
    weeks: [4, 5],
    badge: 'bg-ui-success-soft text-ui-success-ink border-ui-success-border',
  },
  {
    title: 'Phase 3 · Full-Stack, APIs & DB Optimization',
    weeks: [6, 7],
    badge: 'bg-ui-sky-soft text-ui-sky border-ui-sky-border',
  },
  {
    title: 'Phase 4 · HLD, Microservices & Distributed Systems',
    weeks: [8, 9],
    badge: 'bg-ui-plum-soft text-ui-plum border-ui-plum-border',
  },
  {
    title: 'Phase 5 · Cloud, Infra, Testing & Security',
    weeks: [10, 11],
    badge: 'bg-ui-warning-soft text-ui-warning-ink border-ui-warning-border',
  },
  {
    title: 'Phase 6 · Final Mocks, Projects & Behavioral',
    weeks: [12],
    badge: 'bg-ui-danger-soft text-ui-danger-ink border-ui-danger-border',
  },
];

export function RoadmapPage() {
  const { weeklyMetrics, subjectsById, settings, today } = useDerivedData();

  const weekMap = useMemo(() => {
    const map = new Map();
    for (const w of weeklyMetrics.weeks) map.set(w.weekNumber, w);
    return map;
  }, [weeklyMetrics.weeks]);

  return (
    <div className="space-y-5">
      <div className="surface-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <SoftIconBadge name="roadmap" tone="blue" size="sm" />
            <h2 className="font-display text-lg font-bold text-ui-ink">12-Week Preparation Roadmap</h2>
          </div>
          <p className="mt-0.5 text-xs text-ui-copy">
            Milestone timeline starting {formatDisplayDate(settings.planStartDate)} across all 12 planned weeks.
          </p>
        </div>

        <Link
          to="/planner"
          className="btn-pastel px-3 py-1.5 text-xs text-ui-accent"
        >
          <SoftIcon name="calendar" className="h-3.5 w-3.5" />
          Open Detailed Weekly Planner
          <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="space-y-5">
        {PHASES.map((phase) => {
          const phaseWeeks = phase.weeks.map((n) => weekMap.get(n)).filter(Boolean);
          const totalInPhase = phaseWeeks.reduce((s, w) => s + w.plannedTopics, 0);
          const readyInPhase = phaseWeeks.reduce((s, w) => s + w.readyInPlan, 0);

          return (
            <section
              key={phase.title}
              className="surface-card overflow-hidden"
            >
              <div className="surface-header flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <span className={`rounded-xl border px-2.5 py-0.5 text-[11px] font-bold ${phase.badge}`}>
                    W{phase.weeks[0]}
                    {phase.weeks.length > 1 ? `–W${phase.weeks[phase.weeks.length - 1]}` : ''}
                  </span>
                  <h3 className="font-display text-sm font-bold text-ui-ink">{phase.title}</h3>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="font-medium text-ui-copy tabular-nums">
                    <strong className="text-ui-success-ink">{readyInPhase}</strong> / {totalInPhase} ready
                  </span>
                  <div className="w-28">
                    <ProgressBar value={readyInPhase} max={totalInPhase} size="sm" />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 p-4 md:grid-cols-2 lg:grid-cols-3">
                {phaseWeeks.map((week) => {
                  const isCurrent =
                    week.startDate && week.endDate && today >= week.startDate && today <= week.endDate;
                  const subjCounts = new Map();
                  for (const t of week.assignedTopics) {
                    subjCounts.set(t.subjectId, (subjCounts.get(t.subjectId) || 0) + 1);
                  }
                  const topSubjects = [...subjCounts.entries()]
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 4);

                  return (
                    <div
                      key={week.weekNumber}
                      className={`flex flex-col justify-between rounded-2xl border p-3.5 ${
                        isCurrent
                          ? 'border-ui-accent-border bg-ui-accent-soft/65 shadow-pill'
                          : 'border-ui-line bg-ui-input'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-xs font-bold text-ui-ink">
                            Week {week.weekNumber}
                          </span>
                          <span className="text-[11px] font-medium text-ui-copy">
                            {formatDisplayDate(week.startDate, 'MMM d')} –{' '}
                            {formatDisplayDate(week.endDate, 'MMM d')}
                          </span>
                        </div>

                        <p className="mt-1 text-xs font-semibold text-ui-copy">
                          {week.suggestedFocus}
                        </p>

                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {topSubjects.map(([sid, cnt]) => {
                            const subj = subjectsById.get(sid);
                            if (!subj) return null;
                            return (
                              <Link
                                key={sid}
                                to={`/subjects/${sid}`}
                                className="rounded-xl border border-ui-line bg-ui-surface px-2 py-0.5 text-[10px] font-semibold text-ui-copy hover:border-ui-accent-border hover:text-ui-accent"
                              >
                                {subj.name} ({cnt})
                              </Link>
                            );
                          })}
                        </div>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-ui-line flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1 font-medium text-ui-copy tabular-nums">
                          <CheckCircle2 className="h-3.5 w-3.5 text-ui-success" />
                          {week.readyInPlan}/{week.plannedTopics} ready
                        </span>
                        <span className="font-bold tabular-nums text-ui-ink">
                          {week.planReadyPct.toFixed(0)}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
