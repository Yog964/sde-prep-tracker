import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Columns3, FileText } from 'lucide-react';
import {
  CONFIDENCE_LEVELS,
  INTERVIEW_STATUSES,
  LEARNING_LEVEL_OPTIONS,
  PRACTICAL_STATUSES,
  PRIORITIES,
  THEORY_STATUSES,
} from '../domain/constants';
import { formatDisplayDate, getTodayISO } from '../domain/calculations';
import { Badge } from './Badge';

const ALL_COLUMNS = [
  { key: 'id', label: 'ID', defaultVisible: false },
  { key: 'name', label: 'Topic name', defaultVisible: true },
  { key: 'module', label: 'Module', defaultVisible: true },
  { key: 'priority', label: 'Priority', defaultVisible: true },
  { key: 'learningLevel', label: 'Level', defaultVisible: true },
  { key: 'theoryStatus', label: 'Theory', defaultVisible: true },
  { key: 'practicalStatus', label: 'Practical', defaultVisible: true },
  { key: 'interviewStatus', label: 'Interview', defaultVisible: true },
  { key: 'confidence', label: 'Confidence', defaultVisible: true },
  { key: 'firstStudyDate', label: 'First study', defaultVisible: false },
  { key: 'lastRevisionDate', label: 'Last revision', defaultVisible: false },
  { key: 'nextRevisionDate', label: 'Next revision', defaultVisible: true },
  { key: 'revisionStatus', label: 'Rev. status', defaultVisible: false },
  { key: 'plannedWeek', label: 'Week', defaultVisible: false },
  { key: 'readiness', label: 'Readiness', defaultVisible: true },
];

export function TopicTable({
  topics,
  modules,
  onOpenTopic,
  onUpdateTopic,
  selectedTopicIds,
  onToggleSelect,
  onToggleSelectAll,
}) {
  const [sortKey, setSortKey] = useState('order');
  const [sortDir, setSortDir] = useState('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [tableDateError, setTableDateError] = useState('');
  const today = getTodayISO();
  const [visibleCols, setVisibleCols] = useState(() => {
    const initial = {};
    for (const c of ALL_COLUMNS) initial[c.key] = c.defaultVisible;
    return initial;
  });

  const handleSort = (key) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
    setPage(1);
  };

  const sortedTopics = useMemo(() => {
    const list = [...topics];
    list.sort((a, b) => {
      let va = a[sortKey] ?? '';
      let vb = b[sortKey] ?? '';
      if (typeof va === 'number' && typeof vb === 'number') {
        return sortDir === 'asc' ? va - vb : vb - va;
      }
      const cmp = String(va).localeCompare(String(vb));
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [topics, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedTopics.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageTopics = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedTopics.slice(start, start + pageSize);
  }, [sortedTopics, safePage, pageSize]);

  const allOnPageSelected =
    pageTopics.length > 0 && pageTopics.every((t) => selectedTopicIds.has(t.id));

  const toggleColumn = (key) => {
    setVisibleCols((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderSortIcon = (key) => {
    if (sortKey !== key) return <ArrowUpDown className="h-3 w-3 text-ui-muted" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-ui-accent" />
    ) : (
      <ArrowDown className="h-3 w-3 text-ui-accent" />
    );
  };

  return (
    <div className="surface-card overflow-hidden">
      {tableDateError && (
        <div className="flex items-center justify-between border-b border-ui-danger-border bg-ui-danger-soft px-3.5 py-2 text-xs text-ui-danger-ink">
          <span>{tableDateError}</span>
          <button
            type="button"
            onClick={() => setTableDateError('')}
            className="font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}
      {/* Table Controls Bar */}
      <div className="surface-header flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
        <div className="text-xs text-ui-copy">
          Showing <strong className="text-ui-ink">{pageTopics.length}</strong> of{' '}
          <strong className="text-ui-ink">{sortedTopics.length}</strong> topics
        </div>

        <div className="flex items-center gap-2">
          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
            className="surface-input px-2 py-1"
            aria-label="Rows per page"
          >
            <option value={25}>25 / page</option>
            <option value={50}>50 / page</option>
            <option value={100}>100 / page</option>
            <option value={500}>500 / page</option>
          </select>

          <div className="relative">
            <button
              type="button"
              onClick={() => setColMenuOpen((o) => !o)}
              className="btn-pastel px-2.5 py-1 text-xs"
            >
              <Columns3 className="h-3.5 w-3.5 text-ui-muted" />
              Columns
            </button>
            {colMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setColMenuOpen(false)}
                  aria-hidden="true"
                />
                <div className="absolute right-0 top-full z-20 mt-1 w-48 rounded-xl border border-ui-line bg-ui-surface p-2 shadow-popover space-y-1">
                  {ALL_COLUMNS.map((c) => (
                    <label
                      key={c.key}
                      className="flex items-center gap-2 rounded-lg px-2 py-1 text-xs text-ui-copy hover:bg-ui-hover cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(visibleCols[c.key])}
                        onChange={() => toggleColumn(c.key)}
                        className="rounded border-ui-line-strong text-ui-accent"
                      />
                      <span>{c.label}</span>
                    </label>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-ui-divider text-left text-xs">
          <thead className="bg-ui-panel text-[11px] font-bold uppercase tracking-wide text-ui-copy">
            <tr>
              <th className="px-2 py-2.5 w-7">
                <input
                  type="checkbox"
                  checked={allOnPageSelected}
                  onChange={() => onToggleSelectAll(pageTopics.map((t) => t.id), !allOnPageSelected)}
                  className="rounded border-ui-line-strong text-ui-accent"
                  aria-label="Select all topics on page"
                />
              </th>
              {ALL_COLUMNS.filter((c) => visibleCols[c.key]).map((c) => (
                <th key={c.key} className="px-1.5 py-2.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort(c.key)}
                    className="inline-flex items-center gap-1 hover:text-ui-ink"
                  >
                    <span>{c.label}</span>
                    {renderSortIcon(c.key)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-ui-divider">
            {pageTopics.length === 0 ? (
              <tr>
                <td colSpan={16} className="px-4 py-8 text-center text-ui-muted">
                  No topics match the current filters.
                </td>
              </tr>
            ) : (
              pageTopics.map((topic) => (
                <tr key={topic.id} className="hover:bg-ui-hover/70 transition-colors">
                  <td className="px-2 py-2">
                    <input
                      type="checkbox"
                      checked={selectedTopicIds.has(topic.id)}
                      onChange={() => onToggleSelect(topic.id)}
                      className="rounded border-ui-line-strong text-ui-accent"
                      aria-label={`Select ${topic.name}`}
                    />
                  </td>

                  {visibleCols.id && (
                    <td className="px-1.5 py-2 font-mono text-[11px] text-ui-muted whitespace-nowrap">
                      {topic.id}
                    </td>
                  )}

                  {visibleCols.name && (
                    <td className="px-1.5 py-2 min-w-[140px] max-w-[190px]">
                      <button
                        type="button"
                        onClick={() => onOpenTopic(topic.id)}
                        className="flex items-center gap-1.5 text-left font-semibold text-ui-ink hover:text-ui-accent w-full"
                      >
                        <span className="truncate">{topic.name}</span>
                        {topic.notes && (
                          <FileText className="h-3 w-3 shrink-0 text-ui-accent" title="Has notes" />
                        )}
                      </button>
                      {topic.description && (
                        <div className="truncate text-[11px] text-ui-muted">{topic.description}</div>
                      )}
                    </td>
                  )}

                  {visibleCols.module && (
                    <td className="px-1.5 py-2">
                      <select
                        value={topic.module}
                        onChange={(e) => onUpdateTopic(topic.id, { module: e.target.value })}
                        className="surface-input max-w-[110px] px-1 py-1 text-[11px]"
                      >
                        {modules.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </td>
                  )}

                  {visibleCols.priority && (
                    <td className="px-1.5 py-2">
                      <select
                        value={topic.priority}
                        onChange={(e) => onUpdateTopic(topic.id, { priority: e.target.value })}
                        className="surface-input max-w-[92px] px-1 py-1 text-[11px]"
                      >
                        {PRIORITIES.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </td>
                  )}

                  {visibleCols.learningLevel && (
                    <td className="px-1.5 py-2">
                      <select
                        value={topic.learningLevel}
                        onChange={(e) => onUpdateTopic(topic.id, { learningLevel: e.target.value })}
                        className="surface-input max-w-[92px] px-1 py-1 text-[11px]"
                      >
                        {LEARNING_LEVEL_OPTIONS.map((l) => (
                          <option key={l.value} value={l.value}>
                            {l.value}
                          </option>
                        ))}
                      </select>
                    </td>
                  )}

                  {visibleCols.theoryStatus && (
                    <td className="px-1.5 py-2">
                      <select
                        value={topic.theoryStatus}
                        onChange={(e) => onUpdateTopic(topic.id, { theoryStatus: e.target.value })}
                        className="surface-input max-w-[92px] px-1 py-1 text-[11px]"
                      >
                        {THEORY_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                  )}

                  {visibleCols.practicalStatus && (
                    <td className="px-1.5 py-2">
                      <select
                        value={topic.practicalStatus}
                        onChange={(e) =>
                          onUpdateTopic(topic.id, { practicalStatus: e.target.value })
                        }
                        className="surface-input max-w-[92px] px-1 py-1 text-[11px]"
                      >
                        {PRACTICAL_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                  )}

                  {visibleCols.interviewStatus && (
                    <td className="px-1.5 py-2">
                      <select
                        value={topic.interviewStatus}
                        onChange={(e) =>
                          onUpdateTopic(topic.id, { interviewStatus: e.target.value })
                        }
                        className="surface-input max-w-[92px] px-1 py-1 text-[11px]"
                      >
                        {INTERVIEW_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                  )}

                  {visibleCols.confidence && (
                    <td className="px-1.5 py-2">
                      <select
                        value={topic.confidence}
                        onChange={(e) => onUpdateTopic(topic.id, { confidence: e.target.value })}
                        className="surface-input max-w-[92px] px-1 py-1 text-[11px]"
                      >
                        {CONFIDENCE_LEVELS.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </td>
                  )}

                  {visibleCols.firstStudyDate && (
                    <td className="px-1.5 py-2">
                      <input
                        type="date"
                        max={today}
                        value={topic.firstStudyDate || ''}
                        onChange={async (e) => {
                          const res = await onUpdateTopic(topic.id, {
                            firstStudyDate: e.target.value || null,
                          });
                          if (res && !res.ok) {
                            setTableDateError(
                              res.errors?.firstStudyDate ||
                                res.errors?.lastRevisionDate ||
                                'Invalid study date.'
                            );
                          } else {
                            setTableDateError('');
                          }
                        }}
                        className="surface-input px-1 py-1 text-[11px]"
                      />
                    </td>
                  )}

                  {visibleCols.lastRevisionDate && (
                    <td className="px-1.5 py-2">
                      <input
                        type="date"
                        min={topic.firstStudyDate || undefined}
                        max={today}
                        value={topic.lastRevisionDate || ''}
                        onChange={async (e) => {
                          const res = await onUpdateTopic(topic.id, {
                            lastRevisionDate: e.target.value || null,
                          });
                          if (res && !res.ok) {
                            setTableDateError(
                              res.errors?.lastRevisionDate ||
                                res.errors?.firstStudyDate ||
                                'Invalid revision date.'
                            );
                          } else {
                            setTableDateError('');
                          }
                        }}
                        className="surface-input px-1 py-1 text-[11px]"
                      />
                    </td>
                  )}

                  {visibleCols.nextRevisionDate && (
                    <td className="px-1.5 py-2 whitespace-nowrap tabular-nums text-ui-copy">
                      {formatDisplayDate(topic.nextRevisionDate, 'MMM d, yyyy')}
                    </td>
                  )}

                  {visibleCols.revisionStatus && (
                    <td className="px-1.5 py-2">
                      <Badge variant="revision" value={topic.revisionStatus} />
                    </td>
                  )}

                  {visibleCols.plannedWeek && (
                    <td className="px-1.5 py-2">
                      <select
                        value={topic.plannedWeek ?? ''}
                        onChange={(e) =>
                          onUpdateTopic(topic.id, {
                            plannedWeek: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        className="surface-input px-1 py-1 text-[11px]"
                      >
                        <option value="">—</option>
                        {Array.from({ length: 12 }, (_, i) => i + 1).map((w) => (
                          <option key={w} value={w}>
                            W{w}
                          </option>
                        ))}
                      </select>
                    </td>
                  )}

                  {visibleCols.readiness && (
                    <td className="px-1.5 py-2">
                      <Badge variant="readiness" value={topic.readiness} />
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-ui-line bg-ui-hover px-3.5 py-2.5 text-xs text-ui-copy">
          <span>
            Page {safePage} of {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="btn-pastel px-2.5 py-1 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="btn-pastel px-2.5 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
