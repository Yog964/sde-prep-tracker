import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  MoreVertical,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { Badge } from './Badge';
import { ProgressBar } from './ProgressBar';
import { SoftIcon } from './SoftIcon';

const PREVIEW_LIMIT = 5;

export function ModuleCard({
  moduleName,
  moduleNumber,
  topics,
  isExpanded,
  forceShowAll = false,
  onToggleExpand,
  onOpenTopic,
  onOpenAssessment,
  onAddTopicInModule,
  onRenameModule,
  onReorderModule,
  onDeleteModule,
  onReorderTopic,
  isFirst,
  isLast,
  bulkSelectMode,
  selectedTopicIds,
  onToggleTopicSelect,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draftName, setDraftName] = useState(moduleName);
  const [showAllTopics, setShowAllTopics] = useState(false);

  const totalCount = topics.length;
  const readyCount = topics.filter((t) => t.isReady).length;
  const pct = totalCount > 0 ? Math.round((readyCount / totalCount) * 100) : 0;

  const canTogglePreview = !forceShowAll && !bulkSelectMode && totalCount > PREVIEW_LIMIT;
  const shouldTruncate = canTogglePreview && !showAllTopics;
  const displayedTopics = shouldTruncate ? topics.slice(0, PREVIEW_LIMIT) : topics;
  const remainingCount = topics.length - displayedTopics.length;

  const commitRename = async (e) => {
    e.preventDefault();
    if (draftName.trim() && draftName.trim() !== moduleName) {
      await onRenameModule(moduleName, draftName.trim());
    }
    setRenaming(false);
  };

  return (
    <div
      className="surface-card subject-module-card flex min-w-0 flex-col transition-colors hover:shadow-card-hover"
      data-tone={moduleNumber > 0 && moduleNumber % 2 === 0 ? 'mint' : 'blue'}
    >
      {/* Module Header */}
      <div className={`surface-header p-3.5 ${isExpanded ? 'rounded-t-2xl' : 'rounded-2xl border-b-0'}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={onToggleExpand}
              className="subject-module-icon mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition-colors"
              aria-label={isExpanded ? `Collapse ${moduleName}` : `Expand ${moduleName}`}
              aria-expanded={isExpanded}
            >
              <SoftIcon name="folder" className="h-4 w-4" />
            </button>

            {renaming ? (
              <form onSubmit={commitRename} className="flex items-center gap-1 flex-1">
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  onBlur={commitRename}
                  autoFocus
                  className="surface-input w-full px-2 py-0.5 font-semibold"
                />
              </form>
            ) : (
              <button
                type="button"
                onClick={onToggleExpand}
                className="text-left min-w-0 flex-1"
              >
                <h3 className="font-display text-[13.5px] font-bold text-ui-ink leading-snug break-words">
                  {moduleNumber ? `${moduleNumber}. ` : ''}
                  {moduleName}
                </h3>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <span className="rounded-lg border border-ui-line bg-ui-surface px-2 py-0.5 text-[11px] font-bold tabular-nums text-ui-copy">
              {readyCount}/{totalCount}
            </span>

            <button
              type="button"
              onClick={onToggleExpand}
              className="rounded-lg p-1 text-ui-muted hover:bg-ui-hover hover:text-ui-ink"
              aria-label={isExpanded ? 'Collapse module' : 'Expand module'}
            >
              {isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                className="rounded-lg p-1 text-ui-muted hover:bg-ui-hover hover:text-ui-ink"
                aria-label={`Module actions for ${moduleName}`}
                aria-expanded={menuOpen}
              >
                <MoreVertical className="h-3.5 w-3.5" />
              </button>
              {menuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 top-full z-20 mt-1 w-40 rounded-xl border border-ui-line bg-ui-surface py-1 shadow-popover text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onAddTopicInModule(moduleName);
                      }}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-ui-accent hover:bg-ui-hover"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Topic
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setDraftName(moduleName);
                        setRenaming(true);
                      }}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-ui-copy hover:bg-ui-hover"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Rename module
                    </button>
                    <button
                      type="button"
                      disabled={isFirst}
                      onClick={() => {
                        setMenuOpen(false);
                        onReorderModule(moduleName, 'up');
                      }}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-ui-copy hover:bg-ui-hover disabled:opacity-40"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                      Move earlier
                    </button>
                    <button
                      type="button"
                      disabled={isLast}
                      onClick={() => {
                        setMenuOpen(false);
                        onReorderModule(moduleName, 'down');
                      }}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-ui-copy hover:bg-ui-hover disabled:opacity-40"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                      Move later
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onDeleteModule(moduleName);
                      }}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-ui-danger-ink hover:bg-ui-danger-soft/70"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete module
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex items-center gap-2">
          <ProgressBar value={readyCount} max={totalCount} size="sm" />
          <span className="shrink-0 text-[11px] font-bold tabular-nums text-ui-copy">
            {pct}%
          </span>
        </div>
      </div>

      {/* Topic Checklist with soft tree guide */}
      {isExpanded && (
        <div className="flex-1 px-3.5 py-2">
          {displayedTopics.length === 0 ? (
            <div className="py-4 text-center text-xs text-ui-muted">No topics match filters.</div>
          ) : (
            <div className="tree-guide divide-y divide-ui-divider">
              {displayedTopics.map((topic, idx) => {
                const isSelected = selectedTopicIds?.has(topic.id);
                return (
                  <div
                    key={topic.id}
                    className="group relative -mx-1 flex items-start gap-2.5 rounded-xl px-2 py-2 transition-colors hover:bg-ui-hover/75"
                  >
                    {bulkSelectMode ? (
                      <input
                        type="checkbox"
                        checked={Boolean(isSelected)}
                        onChange={() => onToggleTopicSelect(topic.id)}
                        className="mt-0.5 h-3.5 w-3.5 rounded border-ui-line-strong text-ui-accent focus:ring-ui-accent-mid"
                        aria-label={`Select ${topic.name}`}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenAssessment(topic.id)}
                        title={
                          topic.isReady
                            ? 'Interview Ready (click to review or edit assessment)'
                            : 'Click to open assessment controls (Ready requires L4/L5 + Theory + Practical/N/A + Interview)'
                        }
                        aria-label={`Readiness status for ${topic.name}: ${topic.readiness}`}
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-md border transition-colors ${
                          topic.isReady
                            ? 'border-ui-success bg-ui-success-strong text-white'
                            : topic.learningLevel !== 'Unassessed'
                              ? 'border-ui-warning bg-ui-warning-soft hover:border-ui-accent'
                              : 'border-ui-line-strong bg-ui-surface hover:border-ui-accent'
                        }`}
                      >
                        {topic.isReady && <Check className="h-3 w-3 stroke-[3]" />}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onOpenTopic(topic.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`text-[12.5px] font-semibold leading-snug ${
                            topic.isReady
                              ? 'text-ui-muted line-through decoration-ui-line-strong'
                              : 'text-ui-ink group-hover:text-ui-accent'
                          }`}
                        >
                          {topic.name}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {(topic.isOverdue || topic.isDueToday) && (
                            <Badge variant="revision" value={topic.revisionStatus} />
                          )}
                          <Badge variant="level" value={topic.learningLevel} />
                        </div>
                      </div>
                      {topic.description && (
                        <p className="mt-0.5 text-[11.5px] leading-snug text-ui-muted line-clamp-1">
                          {topic.description}
                        </p>
                      )}
                    </button>

                    <div className="hidden group-hover:flex flex-col gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onReorderTopic(topic.id, 'up')}
                        title="Move topic up"
                        className="rounded p-0.5 text-ui-muted hover:bg-ui-hover hover:text-ui-ink disabled:opacity-20"
                      >
                        <ArrowUp className="h-2.5 w-2.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === totalCount - 1}
                        onClick={() => onReorderTopic(topic.id, 'down')}
                        title="Move topic down"
                        className="rounded p-0.5 text-ui-muted hover:bg-ui-hover hover:text-ui-ink disabled:opacity-20"
                      >
                        <ArrowDown className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {remainingCount > 0 && (
            <button
              type="button"
              onClick={() => setShowAllTopics(true)}
              className="w-full py-2 pl-4 text-left text-[11px] font-semibold text-ui-accent hover:text-ui-accent-ink"
            >
              + {remainingCount} more topic{remainingCount === 1 ? '' : 's'}
            </button>
          )}
          {showAllTopics && canTogglePreview && (
            <button
              type="button"
              onClick={() => setShowAllTopics(false)}
              className="w-full py-1.5 pl-4 text-left text-[11px] font-medium text-ui-muted hover:text-ui-ink"
            >
              Show 5 topics
            </button>
          )}
        </div>
      )}

    </div>
  );
}
