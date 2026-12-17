import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, ChevronDown, Minus, Pencil, Plus, Target, Trash2, X } from 'lucide-react';
import { LEARNING_LEVEL_OPTIONS } from '../domain/constants';
import { useDerivedData } from '../store/useDerivedData';
import { usePrepStore } from '../store/usePrepStore';

export function WorkspaceGoals({ hidden, switchTool, activeSubjectId = '', activeSubjectName = '' }) {
  const { activeSubjects, subjectsById, derivedTopicsById, todayStudyMetrics, today } = useDerivedData();

  const addDailyGoal = usePrepStore((s) => s.addDailyGoal);
  const updateDailyGoal = usePrepStore((s) => s.updateDailyGoal);
  const incrementDailyGoalProgress = usePrepStore((s) => s.incrementDailyGoalProgress);
  const toggleDailyGoalComplete = usePrepStore((s) => s.toggleDailyGoalComplete);
  const deleteDailyGoal = usePrepStore((s) => s.deleteDailyGoal);
  const updateDailyTaskStatus = usePrepStore((s) => s.updateDailyTaskStatus);
  const updateTopic = usePrepStore((s) => s.updateTopic);

  const [subjectFilter, setSubjectFilter] = useState('all'); // 'all' | 'current' | subjectId
  const [composerOpen, setComposerOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubjectId, setNewSubjectId] = useState(activeSubjectId || '');
  const [newMode, setNewMode] = useState('auto');
  const [newModule, setNewModule] = useState('');
  const [newTarget, setNewTarget] = useState(3);
  const [newUnit, setNewUnit] = useState('topics');
  const [newRecurrence, setNewRecurrence] = useState('none');

  const [editingGoalId, setEditingGoalId] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editTarget, setEditTarget] = useState(1);

  const composerSubject = subjectsById.get(newSubjectId);
  const composerModules = composerSubject?.modules || [];

  function openComposerForSubject(subjId = activeSubjectId || '') {
    setNewSubjectId(subjId);
    setNewModule('');
    setComposerOpen(true);
  }

  async function handleCreateGoal(event) {
    event.preventDefault();
    if (!newTitle.trim()) return;
    await addDailyGoal({
      date: today,
      title: newTitle,
      goalMode: newMode,
      targetCount: newMode === 'module' ? 1 : Math.max(1, Number(newTarget) || 1),
      unitLabel: newUnit.trim() || 'topics',
      subjectId: newSubjectId,
      module: newMode === 'module' ? newModule : '',
      recurrence: newRecurrence,
    });
    setNewTitle('');
    setComposerOpen(false);
  }

  function startEditing(goal) {
    setEditingGoalId(goal.id);
    setEditTitle(goal.title);
    setEditTarget(goal.targetCount || 1);
  }

  async function saveGoalEdit(event, goal) {
    event.preventDefault();
    const title = editTitle.trim();
    if (!title) return;
    await updateDailyGoal(goal.id, {
      title,
      ...(goal.goalMode !== 'module' ? { targetCount: Math.max(1, Number(editTarget) || 1) } : {}),
    });
    setEditingGoalId('');
  }

  const subjectGroups = useMemo(() => {
    const map = new Map();
    const ensureGroup = (rawId) => {
      const key = rawId || '__general__';
      if (!map.has(key)) {
        const subject = rawId ? subjectsById.get(rawId) || null : null;
        map.set(key, {
          key,
          subjectId: rawId || '',
          subject,
          name: subject ? subject.name : 'General Goals & Tasks',
          order: subject ? subject.order ?? 0 : 9999,
          isCurrent: Boolean(activeSubjectId && rawId === activeSubjectId),
          goals: [],
          tasks: [],
        });
      }
      return map.get(key);
    };

    if (activeSubjectId && subjectsById.has(activeSubjectId)) {
      ensureGroup(activeSubjectId);
    }

    for (const goal of todayStudyMetrics.goalsForDate) {
      ensureGroup(goal.subjectId || '').goals.push(goal);
    }

    for (const task of todayStudyMetrics.tasksForDate) {
      const resolvedSubj = task.resolvedSubjectId || task.subjectId || '';
      ensureGroup(resolvedSubj).tasks.push(task);
    }

    let groups = [...map.values()].map((grp) => ({
      ...grp,
      achievedGoals: grp.goals.filter((g) => g.isAchieved).length,
      completedTasks: grp.tasks.filter((t) => t.status === 'completed').length,
    }));

    if (subjectFilter === 'current' && activeSubjectId) {
      groups = groups.filter((grp) => grp.subjectId === activeSubjectId);
    } else if (subjectFilter !== 'all' && subjectFilter !== 'current') {
      groups = groups.filter((grp) => grp.subjectId === subjectFilter);
    }

    return groups.sort((a, b) => {
      if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
      const aHasWork = a.goals.length + a.tasks.length > 0;
      const bHasWork = b.goals.length + b.tasks.length > 0;
      if (aHasWork !== bHasWork) return aHasWork ? -1 : 1;
      return a.order - b.order;
    });
  }, [activeSubjectId, subjectFilter, subjectsById, todayStudyMetrics.goalsForDate, todayStudyMetrics.tasksForDate]);

  const filterSubjects = useMemo(() => {
    const ids = new Set();
    for (const g of todayStudyMetrics.goalsForDate) if (g.subjectId) ids.add(g.subjectId);
    for (const t of todayStudyMetrics.tasksForDate) {
      const sid = t.resolvedSubjectId || t.subjectId;
      if (sid) ids.add(sid);
    }
    if (activeSubjectId) ids.add(activeSubjectId);
    return activeSubjects.filter((s) => ids.has(s.id));
  }, [activeSubjectId, activeSubjects, todayStudyMetrics.goalsForDate, todayStudyMetrics.tasksForDate]);

  return (
    <section className="focus-goals" aria-label="Daily Goals" hidden={hidden}>
      <div className="focus-panel-heading">
        <h2 tabIndex={-1} data-study-tool-heading><Target size={16} aria-hidden="true" /> Daily Goals</h2>
        <div className="focus-icon-group">
          <button
            type="button"
            className="focus-small-button"
            aria-expanded={composerOpen}
            onClick={() => composerOpen ? setComposerOpen(false) : openComposerForSubject(activeSubjectId || '')}
          >
            {composerOpen ? <X size={13} /> : <Plus size={13} />}
            {composerOpen ? 'Close' : 'Goal'}
          </button>
          {switchTool}
        </div>
      </div>

      <div className="focus-goals-toolbar">
        <div className="focus-goals-summary-row">
          <span className="focus-goals-summary-text">
            Today: {todayStudyMetrics.goalsAchievedCount}/{todayStudyMetrics.goalsTotalCount} goals · {todayStudyMetrics.completedCount}/{todayStudyMetrics.plannedCount} tasks
          </span>
        </div>
        <select
          aria-label="Filter daily goals by subject"
          className="surface-input w-full px-2 py-1.5"
          value={subjectFilter}
          onChange={(event) => setSubjectFilter(event.target.value)}
        >
          <option value="all">All Subjects (Subject-wise)</option>
          {activeSubjectId && (
            <option value="current">Current: {activeSubjectName || subjectsById.get(activeSubjectId)?.name || 'Subject'}</option>
          )}
          {filterSubjects.map((subj) => (
            <option key={subj.id} value={subj.id}>{subj.name}</option>
          ))}
        </select>
      </div>

      {composerOpen && (
        <form onSubmit={handleCreateGoal} className="focus-goals-form">
          <input
            aria-label="New goal title"
            className="surface-input w-full px-2 py-1.5"
            placeholder="e.g. Revise 3 OS scheduling topics"
            value={newTitle}
            onChange={(event) => setNewTitle(event.target.value)}
            required
            autoFocus
          />
          <select
            aria-label="Goal subject"
            className="surface-input w-full px-2 py-1.5"
            value={newSubjectId}
            onChange={(event) => { setNewSubjectId(event.target.value); setNewModule(''); }}
          >
            <option value="">General (All subjects)</option>
            {activeSubjects.map((subj) => (
              <option key={subj.id} value={subj.id}>{subj.name}</option>
            ))}
          </select>

          <div className="focus-goals-form-row">
            <select
              aria-label="Goal tracking mode"
              className="surface-input w-full px-2 py-1.5"
              value={newMode}
              onChange={(event) => setNewMode(event.target.value)}
            >
              <option value="auto">Auto (tasks/sessions)</option>
              <option value="manual">Manual (+1 counter)</option>
              <option value="module">Module completion</option>
            </select>
            <select
              aria-label="Goal recurrence"
              className="surface-input w-full px-2 py-1.5"
              value={newRecurrence}
              onChange={(event) => setNewRecurrence(event.target.value)}
            >
              <option value="none">Today only</option>
              <option value="daily">Daily</option>
              <option value="weekdays">Weekdays</option>
            </select>
          </div>

          {newMode === 'module' ? (
            <select
              aria-label="Target module"
              className="surface-input w-full px-2 py-1.5"
              value={newModule}
              onChange={(event) => setNewModule(event.target.value)}
              required
            >
              <option value="">Choose module…</option>
              {composerModules.map((mod) => (
                <option key={mod} value={mod}>{mod}</option>
              ))}
            </select>
          ) : (
            <div className="focus-goals-form-row">
              <input
                aria-label="Goal target count"
                type="number"
                min="1"
                max="100"
                className="surface-input w-full px-2 py-1.5"
                value={newTarget}
                onChange={(event) => setNewTarget(event.target.value)}
              />
              <input
                aria-label="Goal unit label"
                className="surface-input w-full px-2 py-1.5"
                placeholder="topics / problems"
                value={newUnit}
                onChange={(event) => setNewUnit(event.target.value)}
              />
            </div>
          )}

          <div className="flex justify-end gap-1.5">
            <button type="button" className="btn-pastel px-2.5 py-1 text-xs" onClick={() => setComposerOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary px-2.5 py-1 text-xs">Add Goal</button>
          </div>
        </form>
      )}

      <div className="focus-goals-scroll">
        {subjectGroups.length === 0 ? (
          <div className="focus-onboarding-tip">
            <strong>No daily goals for today yet</strong>
            <p>Create subject-wise goals to track topics, practice problems, or revisions while studying.</p>
            <button
              type="button"
              className="btn-primary mt-2 px-3 py-1.5 text-xs"
              onClick={() => openComposerForSubject(activeSubjectId || '')}
            >
              <Plus size={13} /> Add Today’s Goal
            </button>
          </div>
        ) : (
          subjectGroups.map((group) => (
            <details
              key={group.key}
              className="focus-goal-group"
              open={group.isCurrent || group.goals.length > 0 || group.tasks.length > 0}
            >
              <summary className="focus-goal-group-summary">
                <span className="flex min-w-0 items-center gap-1.5 truncate">
                  <ChevronDown size={14} className="shrink-0 text-ui-muted" aria-hidden="true" />
                  <span className="truncate">{group.name}</span>
                  {group.isCurrent && <span className="focus-goal-badge">Current</span>}
                </span>
                <span className="shrink-0 text-[11px] font-bold text-ui-muted tabular-nums">
                  {group.goals.length > 0 && `${group.achievedGoals}/${group.goals.length}g`}
                  {group.goals.length > 0 && group.tasks.length > 0 && ' · '}
                  {group.tasks.length > 0 && `${group.completedTasks}/${group.tasks.length}t`}
                </span>
              </summary>

              <div className="focus-goal-group-body">
                {group.goals.length === 0 ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-ui-line p-2 text-[11px] text-ui-copy">
                    <span>No goals set for {group.name}.</span>
                    <button
                      type="button"
                      className="focus-small-button"
                      onClick={() => openComposerForSubject(group.subjectId)}
                    >
                      <Plus size={12} /> Add goal
                    </button>
                  </div>
                ) : (
                  group.goals.map((goal) => {
                    const isEditing = editingGoalId === goal.id;
                    const countLabel = goal.goalMode === 'module'
                      ? `${goal.moduleDone || 0}/${goal.moduleTotal || 0} module topics`
                      : `${goal.currentCount}/${goal.targetCount} ${goal.unitLabel || 'tasks'}`;
                    return (
                      <article key={goal.id} className="focus-goal-card" data-achieved={goal.isAchieved}>
                        {isEditing ? (
                          <form onSubmit={(event) => saveGoalEdit(event, goal)} className="grid gap-1.5">
                            <input
                              aria-label="Edit goal title"
                              className="surface-input w-full px-2 py-1 text-xs"
                              value={editTitle}
                              onChange={(event) => setEditTitle(event.target.value)}
                              required
                            />
                            {goal.goalMode !== 'module' && (
                              <label className="flex items-center gap-2 text-[11px]">
                                <span>Target:</span>
                                <input
                                  aria-label="Edit goal target"
                                  type="number"
                                  min="1"
                                  max="100"
                                  className="surface-input w-20 px-2 py-1 text-xs"
                                  value={editTarget}
                                  onChange={(event) => setEditTarget(event.target.value)}
                                />
                              </label>
                            )}
                            <div className="flex justify-end gap-1">
                              <button type="button" className="focus-small-button" onClick={() => setEditingGoalId('')}>Cancel</button>
                              <button type="submit" className="btn-primary px-2 py-1 text-xs">Save</button>
                            </div>
                          </form>
                        ) : (
                          <>
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-bold text-ui-ink break-words">{goal.title}</div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-ui-muted">
                                  <span>{goal.goalMode === 'manual' ? 'Manual' : goal.goalMode === 'module' ? 'Module' : 'Auto'}</span>
                                  {goal.recurrence && goal.recurrence !== 'none' && <span>· {goal.recurrence}</span>}
                                  {goal.module && <span>· {goal.module}</span>}
                                </div>
                              </div>
                              <span className="shrink-0 text-[11px] font-extrabold tabular-nums text-ui-ink">
                                {countLabel}
                              </span>
                            </div>

                            <div className="focus-goal-progress-track" aria-hidden="true">
                              <div className="focus-goal-progress-fill" style={{ width: `${Math.round(goal.pct || 0)}%` }} />
                            </div>

                            <div className="focus-goal-controls">
                              {goal.goalMode !== 'module' && (
                                <>
                                  <button
                                    type="button"
                                    className="focus-icon"
                                    title="Decrease manual count"
                                    aria-label={`Decrease progress for ${goal.title}`}
                                    disabled={(goal.manualCompletedCount || 0) <= 0}
                                    onClick={() => incrementDailyGoalProgress(goal.id, today, -1)}
                                  >
                                    <Minus size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    className="focus-small-button"
                                    title="Add +1 progress"
                                    aria-label={`Increment progress for ${goal.title}`}
                                    onClick={() => incrementDailyGoalProgress(goal.id, today, 1)}
                                  >
                                    <Plus size={12} /> 1
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                className="focus-small-button"
                                aria-pressed={goal.isAchieved}
                                onClick={() => toggleDailyGoalComplete(goal.id, today)}
                              >
                                <Check size={12} /> {goal.isAchieved ? 'Achieved' : 'Done'}
                              </button>
                              <button
                                type="button"
                                className="focus-icon ml-auto"
                                title="Edit goal"
                                aria-label={`Edit ${goal.title}`}
                                onClick={() => startEditing(goal)}
                              >
                                <Pencil size={12} />
                              </button>
                              <button
                                type="button"
                                className="focus-icon text-ui-danger-ink"
                                title="Delete goal"
                                aria-label={`Delete ${goal.title}`}
                                onClick={() => deleteDailyGoal(goal.id)}
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </>
                        )}
                      </article>
                    );
                  })
                )}

                {group.tasks.length > 0 && (
                  <div className="grid gap-1 pt-1">
                    <div className="px-0.5 text-[10px] font-extrabold uppercase tracking-wide text-ui-muted">
                      Today’s tasks ({group.completedTasks}/{group.tasks.length})
                    </div>
                    {group.tasks.map((task) => {
                      const topic = task.topicId ? derivedTopicsById.get(task.topicId) : null;
                      const done = task.status === 'completed';
                      return (
                        <div key={task.id} className="focus-goal-task-row">
                          <div className="flex items-start gap-2">
                            <button
                              type="button"
                              className="focus-icon"
                              aria-pressed={done}
                              aria-label={done ? `Reopen "${task.title}"` : `Mark "${task.title}" completed`}
                              title={done ? 'Mark pending' : 'Mark completed'}
                              onClick={() => updateDailyTaskStatus(task.id, done ? 'pending' : 'completed')}
                            >
                              <CheckCircle2
                                size={15}
                                className={done ? 'text-ui-success' : 'text-ui-muted'}
                                fill={done ? 'currentColor' : 'none'}
                              />
                            </button>
                            <div className="min-w-0 flex-1">
                              <div className={`font-semibold break-words ${done ? 'line-through text-ui-muted' : 'text-ui-ink'}`}>
                                {task.title}
                              </div>
                              <div className="text-[10px] text-ui-muted">
                                {task.activityTag || 'Learning'}{task.resolvedModule ? ` · ${task.resolvedModule}` : ''}
                              </div>
                            </div>
                          </div>
                          {topic && (
                            <label className="flex items-center justify-between gap-2 pl-8 text-[10px] text-ui-copy">
                              <span>Mastery level</span>
                              <select
                                aria-label={`Learning level for ${topic.name}`}
                                className="surface-input min-w-[94px] px-1.5 py-0.5 text-[11px]"
                                value={topic.learningLevel || 'Unassessed'}
                                onChange={(event) => updateTopic(topic.id, { learningLevel: event.target.value })}
                              >
                                {LEARNING_LEVEL_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>{opt.value}</option>
                                ))}
                              </select>
                            </label>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </details>
          ))
        )}
      </div>
    </section>
  );
}
