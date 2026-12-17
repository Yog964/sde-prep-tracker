import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, RefreshCw } from 'lucide-react';
import { PRIORITIES } from '../domain/constants';
import { formatDisplayDate } from '../domain/calculations';
import { useDerivedData } from '../store/useDerivedData';
import { usePrepStore } from '../store/usePrepStore';
import { Badge } from '../components/Badge';
import { SoftIcon } from '../components/SoftIcon';

const QUEUE_TABS = [
  { id: 'actionable', label: 'Due & Overdue' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'due-today', label: 'Due Today' },
  { id: 'upcoming-7', label: 'Upcoming 7 Days' },
  { id: 'issues', label: 'Date Issues' },
  { id: 'scheduled', label: 'Scheduled' },
];

export function RevisionQueuePage() {
  const { activeSubjects, subjectsById, derivedTopics } = useDerivedData();
  const openTopicDrawer = usePrepStore((s) => s.openTopicDrawer);
  const recordRevisionToday = usePrepStore((s) => s.recordRevisionToday);

  const [tab, setTab] = useState('actionable');
  const [subjectId, setSubjectId] = useState('all');
  const [priority, setPriority] = useState('all');
  const [search, setSearch] = useState('');

  const activeTopics = useMemo(() => {
    return derivedTopics.filter((t) => !t.archived && !subjectsById.get(t.subjectId)?.archived);
  }, [derivedTopics, subjectsById]);

  const counts = useMemo(() => {
    let overdue = 0;
    let dueToday = 0;
    let upcoming7 = 0;
    let issues = 0;
    let scheduled = 0;
    for (const t of activeTopics) {
      if (t.isOverdue) overdue += 1;
      else if (t.isDueToday) dueToday += 1;
      else if (t.isDueNext7Days) upcoming7 += 1;
      else if (t.hasDateIssue) issues += 1;
      else if (t.revisionStatus === 'Scheduled') scheduled += 1;
    }
    return {
      actionable: overdue + dueToday,
      overdue,
      'due-today': dueToday,
      'upcoming-7': upcoming7,
      issues,
      scheduled,
    };
  }, [activeTopics]);

  const filteredQueue = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeTopics
      .filter((t) => {
        if (tab === 'actionable' && !t.isDueOrOverdue) return false;
        if (tab === 'overdue' && !t.isOverdue) return false;
        if (tab === 'due-today' && !t.isDueToday) return false;
        if (tab === 'upcoming-7' && !t.isDueNext7Days) return false;
        if (tab === 'issues' && !t.hasDateIssue) return false;
        if (tab === 'scheduled' && t.revisionStatus !== 'Scheduled') return false;
        if (subjectId !== 'all' && t.subjectId !== subjectId) return false;
        if (priority !== 'all' && t.priority !== priority) return false;
        if (q) {
          const sName = subjectsById.get(t.subjectId)?.name || '';
          const hay = `${t.id} ${t.name} ${t.module} ${sName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const da = a.nextRevisionDate || '9999-12-31';
        const db = b.nextRevisionDate || '9999-12-31';
        if (da !== db) return da.localeCompare(db);
        return a.order - b.order;
      });
  }, [activeTopics, tab, subjectId, priority, search, subjectsById]);

  return (
    <div className="space-y-4">
      {/* Summary Header */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-ui-danger-border bg-ui-danger-soft p-4 shadow-card">
          <div className="text-xs font-semibold text-ui-copy">Overdue</div>
          <div className="mt-1 font-display text-2xl font-bold tabular-nums text-ui-danger-ink">
            {counts.overdue}
          </div>
        </div>
        <div className="rounded-2xl border border-ui-warning-border bg-ui-warning-soft p-4 shadow-card">
          <div className="text-xs font-semibold text-ui-copy">Due Today</div>
          <div className="mt-1 font-display text-2xl font-bold tabular-nums text-ui-warning-ink">
            {counts['due-today']}
          </div>
        </div>
        <div className="rounded-2xl border border-ui-accent-border bg-ui-hover p-4 shadow-card">
          <div className="text-xs font-semibold text-ui-copy">Due Within 7 Days</div>
          <div className="mt-1 font-display text-2xl font-bold tabular-nums text-ui-accent-ink">
            {counts['upcoming-7']}
          </div>
        </div>
        <div className="rounded-2xl border border-ui-success-border bg-ui-success-soft p-4 shadow-card">
          <div className="text-xs font-semibold text-ui-copy">Scheduled (&gt; 7 days)</div>
          <div className="mt-1 font-display text-2xl font-bold tabular-nums text-ui-success-ink">
            {counts.scheduled}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="surface-card p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {QUEUE_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === t.id
                  ? 'border-ui-accent-border bg-ui-accent-soft text-ui-accent-ink shadow-pill'
                  : 'border-ui-line bg-ui-panel text-ui-copy hover:bg-ui-hover'
              }`}
            >
              <span>{t.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                  tab === t.id
                    ? 'bg-ui-accent-strong text-white'
                    : 'bg-ui-surface text-ui-copy border border-ui-line'
                }`}
              >
                {counts[t.id]}
              </span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="relative">
            <span className="pointer-events-none absolute left-2.5 top-2 text-ui-muted">
              <SoftIcon name="search" className="h-3.5 w-3.5" />
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search revision queue..."
              className="surface-input w-full py-1.5 pl-8 pr-3"
            />
          </div>

          <select
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            className="surface-input px-2.5 py-1.5 font-medium"
          >
            <option value="all">All Subjects</option>
            {activeSubjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.number}. {s.name}
              </option>
            ))}
          </select>

          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            className="surface-input px-2.5 py-1.5 font-medium"
          >
            <option value="all">All Priorities</option>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Queue List */}
      <div className="surface-card overflow-hidden">
        {filteredQueue.length === 0 ? (
          <div className="p-10 text-center">
            <span className="mx-auto flex justify-center text-ui-muted">
              <SoftIcon name="clock" className="h-8 w-8" />
            </span>
            <h3 className="mt-2 font-display text-sm font-bold text-ui-ink">
              No topics in this revision bucket
            </h3>
            <p className="mt-1 text-xs text-ui-copy">
              Record a First Study Date on any topic inside a subject page to start automatic spaced revision scheduling.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-ui-divider text-left text-xs">
              <thead className="bg-ui-panel text-[11px] font-bold uppercase tracking-wide text-ui-copy">
                <tr>
                  <th className="px-4 py-3">Topic</th>
                  <th className="px-3 py-3">Subject / Module</th>
                  <th className="px-3 py-3">Priority</th>
                  <th className="px-3 py-3">Level</th>
                  <th className="px-3 py-3">Last Revision</th>
                  <th className="px-3 py-3">Next Revision</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ui-divider">
                {filteredQueue.map((topic) => {
                  const subj = subjectsById.get(topic.subjectId);
                  return (
                    <tr key={topic.id} className="hover:bg-ui-hover/75 transition-colors">
                      <td className="px-4 py-3 max-w-xs">
                        <button
                          type="button"
                          onClick={() => openTopicDrawer(topic.id)}
                          className="text-left font-semibold text-ui-ink hover:text-ui-accent"
                        >
                          <span className="mr-1.5 font-mono text-[11px] text-ui-muted">
                            {topic.id}
                          </span>
                          {topic.name}
                        </button>
                      </td>
                      <td className="px-3 py-3 text-ui-copy">
                        {subj && (
                          <Link
                            to={`/subjects/${subj.id}`}
                            className="font-semibold text-ui-ink hover:text-ui-accent"
                          >
                            {subj.name}
                          </Link>
                        )}
                        <div className="text-[11px] text-ui-muted">{topic.module}</div>
                      </td>
                      <td className="px-3 py-3">
                        <Badge variant="priority" value={topic.priority} />
                      </td>
                      <td className="px-3 py-3">
                        <Badge variant="level" value={topic.learningLevel} />
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-ui-copy tabular-nums">
                        {formatDisplayDate(topic.lastRevisionDate || topic.firstStudyDate)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap font-semibold text-ui-ink tabular-nums">
                        {formatDisplayDate(topic.nextRevisionDate)}
                      </td>
                      <td className="px-3 py-3">
                        <Badge variant="revision" value={topic.revisionStatus} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => recordRevisionToday(topic.id)}
                          className="inline-flex items-center gap-1 rounded-xl border border-ui-success-border bg-ui-success-soft px-2.5 py-1 text-[11px] font-semibold text-ui-success-ink hover:bg-ui-success-soft"
                        >
                          {topic.hasDateIssue ? (
                            <>
                              <CalendarCheck className="h-3 w-3" />
                              Fix / Log Today
                            </>
                          ) : (
                            <>
                              <RefreshCw className="h-3 w-3" />
                              Record Revision Today
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
