import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  CalendarCheck,
  CheckCircle2,
  Circle,
  Copy,
  Eye,
  Pencil,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  CONFIDENCE_LEVELS,
  INTERVIEW_STATUSES,
  PRACTICAL_STATUSES,
  PRIORITIES,
  THEORY_STATUSES,
} from '../domain/constants';
import { formatDisplayDate, validateTopicDates } from '../domain/calculations';
import { useDerivedData } from '../store/useDerivedData';
import { usePrepStore } from '../store/usePrepStore';
import { Badge } from './Badge';
import { ConfirmDialog } from './ConfirmDialog';
import { LearningLevelSelector } from './LearningLevelSelector';

export function TopicDetailsDrawer() {
  const selectedTopicId = usePrepStore((s) => s.selectedTopicId);
  const focusAssessmentInDrawer = usePrepStore((s) => s.focusAssessmentInDrawer);
  const closeTopicDrawer = usePrepStore((s) => s.closeTopicDrawer);
  const updateTopic = usePrepStore((s) => s.updateTopic);
  const recordStudyToday = usePrepStore((s) => s.recordStudyToday);
  const recordRevisionToday = usePrepStore((s) => s.recordRevisionToday);
  const scheduleTopicsToDate = usePrepStore((s) => s.scheduleTopicsToDate);
  const duplicateTopic = usePrepStore((s) => s.duplicateTopic);
  const deleteTopics = usePrepStore((s) => s.deleteTopics);

  const { derivedTopicsById, subjects, subjectsById, settings, today } = useDerivedData();

  const topic = selectedTopicId ? derivedTopicsById.get(selectedTopicId) : null;
  const subject = topic ? subjectsById.get(topic.subjectId) : null;

  const [editingMeta, setEditingMeta] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [descDraft, setDescDraft] = useState('');
  const [notesDraft, setNotesDraft] = useState('');
  const [notesPreview, setNotesPreview] = useState(false);
  const [movingOpen, setMovingOpen] = useState(false);
  const [moveSubjectId, setMoveSubjectId] = useState('');
  const [moveModule, setMoveModule] = useState('');
  const [newMoveModule, setNewMoveModule] = useState('');
  const [dateError, setDateError] = useState({});
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const assessmentRef = useRef(null);

  useEffect(() => {
    if (!topic) return;
    setEditingMeta(false);
    setNameDraft(topic.name);
    setDescDraft(topic.description || '');
    setNotesDraft(topic.notes || '');
    setNotesPreview(false);
    setMovingOpen(false);
    setMoveSubjectId(topic.subjectId);
    setMoveModule(topic.module);
    setNewMoveModule('');
    setDateError({});
  }, [topic?.id]);

  useEffect(() => {
    if (topic && focusAssessmentInDrawer && assessmentRef.current) {
      assessmentRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [topic?.id, focusAssessmentInDrawer]);

  useEffect(() => {
    if (!topic) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !confirmDeleteOpen) {
        closeTopicDrawer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [topic, confirmDeleteOpen, closeTopicDrawer]);

  if (!topic) return null;

  const activeSubjects = subjects.filter((s) => !s.archived);
  const targetMoveSubject = subjectsById.get(moveSubjectId) || subject;
  const targetModules = targetMoveSubject?.modules || ['General'];

  const handleDateChange = async (field, value) => {
    const nextFirst = field === 'firstStudyDate' ? value || null : topic.firstStudyDate;
    const nextLast = field === 'lastRevisionDate' ? value || null : topic.lastRevisionDate;
    const check = validateTopicDates(nextFirst, nextLast, today);
    if (!check.valid) {
      setDateError(check.errors);
      return;
    }
    setDateError({});
    await updateTopic(topic.id, { [field]: value || null });
  };

  const handleSaveMeta = async (e) => {
    e.preventDefault();
    if (!nameDraft.trim()) return;
    await updateTopic(topic.id, {
      name: nameDraft.trim(),
      description: descDraft.trim(),
    });
    setEditingMeta(false);
  };

  const handleMoveSubmit = async (e) => {
    e.preventDefault();
    const finalModule = moveModule === '__new__' ? newMoveModule.trim() : moveModule;
    if (!moveSubjectId || !finalModule) return;
    await updateTopic(
      topic.id,
      { subjectId: moveSubjectId, module: finalModule },
      `Move "${topic.name}"`
    );
    setMovingOpen(false);
  };

  const handleNotesBlur = async () => {
    if (notesDraft !== (topic.notes || '')) {
      await updateTopic(topic.id, { notes: notesDraft }, `Update notes for "${topic.name}"`);
    }
  };

  const readinessChecklist = [
    {
      label: 'Learning level is L4 or L5',
      met: topic.learningLevel === 'L4' || topic.learningLevel === 'L5',
    },
    {
      label: 'Theory completion is Done',
      met: topic.theoryStatus === 'Done',
    },
    {
      label: 'Practical implementation is Done or N/A',
      met: topic.practicalStatus === 'Done' || topic.practicalStatus === 'N/A',
    },
    {
      label: 'Interview question practice is Done',
      met: topic.interviewStatus === 'Done',
    },
  ];

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div
        className="fixed inset-0 bg-ui-overlay/25 backdrop-blur-[1px]"
        onClick={closeTopicDrawer}
        aria-hidden="true"
      />

      <aside
        className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-ui-line bg-ui-surface shadow-popover"
        role="dialog"
        aria-modal="true"
        aria-label={`Topic details: ${topic.name}`}
      >
        {/* Top Header */}
        <div className="surface-header flex items-start justify-between gap-3 px-5 py-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-lg border border-ui-line bg-ui-surface px-2 py-0.5 font-mono text-[11px] font-medium text-ui-copy">
                {topic.id}
              </span>
              <Badge variant="readiness" value={topic.readiness} />
              <Badge variant="revision" value={topic.revisionStatus} />
              <Badge variant="priority" value={topic.priority} />
            </div>

            {editingMeta ? (
              <form onSubmit={handleSaveMeta} className="mt-2.5 space-y-2">
                <input
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  className="surface-input w-full px-2.5 py-1.5 text-sm font-semibold"
                  autoFocus
                />
                <textarea
                  rows={2}
                  value={descDraft}
                  onChange={(e) => setDescDraft(e.target.value)}
                  className="surface-input w-full px-2.5 py-1.5"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="btn-primary px-3 py-1 text-xs"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingMeta(false)}
                    className="btn-pastel px-3 py-1 text-xs"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <>
                <h2 className="mt-1.5 font-display text-[17px] font-bold text-ui-ink leading-snug">
                  {topic.name}
                </h2>
                <p className="mt-0.5 text-xs font-medium text-ui-copy">
                  {subject?.name} · {topic.module}
                </p>
                {topic.description && (
                  <p className="mt-2.5 rounded-xl border border-ui-line bg-ui-surface px-3 py-2 text-xs leading-relaxed text-ui-copy">
                    {topic.description}
                  </p>
                )}
              </>
            )}
          </div>

          <button
            type="button"
            onClick={closeTopicDrawer}
            className="rounded-xl p-1.5 text-ui-muted hover:bg-ui-hover hover:text-ui-ink"
            aria-label="Close topic details"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto bg-ui-canvas px-5 py-4 space-y-4">
          {/* Quick Actions Bar */}
          <div className="surface-card p-3.5 space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-ui-copy">
              Quick Actions
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => updateTopic(topic.id, { theoryStatus: 'Done' }, 'Mark theory Done')}
                className={`rounded-xl border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  topic.theoryStatus === 'Done'
                    ? 'border-ui-success-border bg-ui-success-soft text-ui-success-ink'
                    : 'border-ui-line bg-ui-surface text-ui-copy hover:bg-ui-hover'
                }`}
              >
                Mark Theory Done
              </button>
              <button
                type="button"
                onClick={() =>
                  updateTopic(topic.id, { practicalStatus: 'Done' }, 'Mark practical Done')
                }
                className={`rounded-xl border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  topic.practicalStatus === 'Done'
                    ? 'border-ui-success-border bg-ui-success-soft text-ui-success-ink'
                    : 'border-ui-line bg-ui-surface text-ui-copy hover:bg-ui-hover'
                }`}
              >
                Mark Practical Done
              </button>
              <button
                type="button"
                onClick={() =>
                  updateTopic(topic.id, { interviewStatus: 'Done' }, 'Mark interview Done')
                }
                className={`rounded-xl border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  topic.interviewStatus === 'Done'
                    ? 'border-ui-success-border bg-ui-success-soft text-ui-success-ink'
                    : 'border-ui-line bg-ui-surface text-ui-copy hover:bg-ui-hover'
                }`}
              >
                Mark Interview Done
              </button>
              <button
                type="button"
                onClick={() => recordStudyToday(topic.id)}
                className="inline-flex items-center gap-1 rounded-xl border border-ui-accent-border bg-ui-accent-soft px-2.5 py-1 text-xs font-semibold text-ui-accent-ink hover:bg-ui-accent-soft"
              >
                <CalendarCheck className="h-3.5 w-3.5" />
                Record Study Today
              </button>
              <button
                type="button"
                onClick={() => recordRevisionToday(topic.id)}
                className="inline-flex items-center gap-1 rounded-xl border border-ui-success-border bg-ui-success-soft px-2.5 py-1 text-xs font-semibold text-ui-success-ink hover:bg-ui-success-soft"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Record Revision Today
              </button>
              <button
                type="button"
                onClick={() =>
                  scheduleTopicsToDate({
                    topicIds: [topic.id],
                    date: today,
                    activityTag: 'Learning',
                  })
                }
                className="inline-flex items-center gap-1 rounded-xl border border-ui-accent-border bg-ui-surface px-2.5 py-1 text-xs font-semibold text-ui-accent hover:bg-ui-accent-soft/60"
              >
                + Plan for Today
              </button>
            </div>
          </div>

          {/* Calculated Readiness Criteria */}
          <div className="surface-card p-3.5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-ui-ink">
                Interview Readiness Rules
              </span>
              <Badge variant="readiness" value={topic.readiness} />
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {readinessChecklist.map((item) => (
                <div key={item.label} className="flex items-center gap-1.5 text-xs">
                  {item.met ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-ui-success" />
                  ) : (
                    <Circle className="h-3.5 w-3.5 shrink-0 text-ui-muted" />
                  )}
                  <span className={item.met ? 'text-ui-ink font-semibold' : 'text-ui-copy'}>
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Learning Level Assessment */}
          <div
            ref={assessmentRef}
            className={`space-y-2 rounded-2xl p-3.5 border shadow-card ${
              focusAssessmentInDrawer
                ? 'border-ui-accent-border bg-ui-accent-soft/40 ring-2 ring-ui-accent-mid/30'
                : 'border-ui-line bg-ui-surface'
            }`}
          >
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-ui-ink">
                Learning Level Assessment
              </label>
              <Badge variant="level" value={topic.learningLevel} />
            </div>
            <LearningLevelSelector
              value={topic.learningLevel}
              learningLevels={settings.learningLevels}
              onChange={(lvl) => updateTopic(topic.id, { learningLevel: lvl })}
            />
          </div>

          {/* Theory / Practical / Interview / Priority / Confidence / Week */}
          <div className="surface-card p-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ui-copy mb-1">
                Theory completion
              </label>
              <select
                value={topic.theoryStatus}
                onChange={(e) => updateTopic(topic.id, { theoryStatus: e.target.value })}
                className="surface-input w-full px-2.5 py-1.5 font-medium"
              >
                {THEORY_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ui-copy mb-1">
                Practical implementation
              </label>
              <select
                value={topic.practicalStatus}
                onChange={(e) => updateTopic(topic.id, { practicalStatus: e.target.value })}
                className="surface-input w-full px-2.5 py-1.5 font-medium"
              >
                {PRACTICAL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[10px] text-ui-muted">
                Use N/A only where implementation is genuinely not applicable.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ui-copy mb-1">
                Interview question practice
              </label>
              <select
                value={topic.interviewStatus}
                onChange={(e) => updateTopic(topic.id, { interviewStatus: e.target.value })}
                className="surface-input w-full px-2.5 py-1.5 font-medium"
              >
                {INTERVIEW_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ui-copy mb-1">Confidence</label>
              <select
                value={topic.confidence}
                onChange={(e) => updateTopic(topic.id, { confidence: e.target.value })}
                className="surface-input w-full px-2.5 py-1.5 font-medium"
              >
                {CONFIDENCE_LEVELS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ui-copy mb-1">Priority</label>
              <select
                value={topic.priority}
                onChange={(e) => updateTopic(topic.id, { priority: e.target.value })}
                className="surface-input w-full px-2.5 py-1.5 font-medium"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ui-copy mb-1">Planned week</label>
              <select
                value={topic.plannedWeek ?? ''}
                onChange={(e) =>
                  updateTopic(topic.id, {
                    plannedWeek: e.target.value ? Number(e.target.value) : null,
                  })
                }
                className="surface-input w-full px-2.5 py-1.5 font-medium"
              >
                <option value="">Unassigned</option>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((w) => (
                  <option key={w} value={w}>
                    Week {w}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Study & Revision Dates */}
          <div className="surface-card overflow-hidden">
            <div className="surface-header flex items-center justify-between px-3.5 py-2.5">
              <span className="text-xs font-bold text-ui-ink">
                Study &amp; Automatic Revision Schedule
              </span>
              <Badge variant="revision" value={topic.revisionStatus} />
            </div>

            <div className="grid grid-cols-1 gap-3 p-3.5 sm:grid-cols-3">
              <div>
                <label className="block text-[11px] font-semibold text-ui-copy mb-1">
                  First study date
                </label>
                <input
                  type="date"
                  max={today}
                  value={topic.firstStudyDate || ''}
                  onChange={(e) => handleDateChange('firstStudyDate', e.target.value)}
                  className="surface-input w-full px-2 py-1.5"
                />
                {dateError.firstStudyDate && (
                  <p className="mt-1 text-[11px] text-ui-danger-ink">{dateError.firstStudyDate}</p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-ui-copy mb-1">
                  Last revision date
                </label>
                <input
                  type="date"
                  min={topic.firstStudyDate || undefined}
                  max={today}
                  value={topic.lastRevisionDate || ''}
                  onChange={(e) => handleDateChange('lastRevisionDate', e.target.value)}
                  className="surface-input w-full px-2 py-1.5"
                />
                {dateError.lastRevisionDate && (
                  <p className="mt-1 text-[11px] text-ui-danger-ink">{dateError.lastRevisionDate}</p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-ui-copy mb-1">
                  Next revision (auto)
                </label>
                <div className="rounded-xl border border-ui-accent-border bg-ui-accent-soft/60 px-2.5 py-1.5 text-xs font-semibold text-ui-accent-ink">
                  {formatDisplayDate(topic.nextRevisionDate, 'MMM d, yyyy')}
                </div>
              </div>
            </div>
          </div>

          {/* Personal Notes */}
          <div className="surface-card p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-ui-ink">
                Personal Notes (concepts, interview Qs, mistakes, links)
              </label>
              <button
                type="button"
                onClick={() => setNotesPreview((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-ui-accent hover:underline"
              >
                <Eye className="h-3 w-3" />
                {notesPreview ? 'Edit' : 'Preview'}
              </button>
            </div>

            {notesPreview ? (
              <div className="min-h-[120px] whitespace-pre-wrap rounded-xl border border-ui-line bg-ui-input p-3 text-xs leading-relaxed text-ui-copy">
                {notesDraft || 'No notes recorded yet.'}
              </div>
            ) : (
              <textarea
                rows={5}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                onBlur={handleNotesBlur}
                placeholder="Write key concepts, tricky edge cases, interview questions, code notes, or resource links..."
                className="surface-input w-full p-3 leading-relaxed"
              />
            )}
            <div className="flex justify-between items-center text-[11px] text-ui-muted">
              <span>Auto-saves when you finish editing</span>
              {notesDraft !== (topic.notes || '') && (
                <button
                  type="button"
                  onClick={handleNotesBlur}
                  className="font-semibold text-ui-accent hover:underline"
                >
                  Save notes now
                </button>
              )}
            </div>
          </div>

          {/* Move Topic Panel */}
          {movingOpen && (
            <form
              onSubmit={handleMoveSubmit}
              className="surface-card border-ui-accent-border p-3.5 space-y-3"
            >
              <div className="text-xs font-bold text-ui-ink">Move Topic</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <select
                  value={moveSubjectId}
                  onChange={(e) => {
                    const sid = e.target.value;
                    setMoveSubjectId(sid);
                    const s = subjectsById.get(sid);
                    setMoveModule(s?.modules?.[0] || 'General');
                  }}
                  className="surface-input px-2.5 py-1.5"
                >
                  {activeSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.number}. {s.name}
                    </option>
                  ))}
                </select>
                <select
                  value={moveModule}
                  onChange={(e) => setMoveModule(e.target.value)}
                  className="surface-input px-2.5 py-1.5"
                >
                  {targetModules.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                  <option value="__new__">+ New module...</option>
                </select>
              </div>
              {moveModule === '__new__' && (
                <input
                  type="text"
                  value={newMoveModule}
                  onChange={(e) => setNewMoveModule(e.target.value)}
                  placeholder="New module name"
                  className="surface-input w-full px-2.5 py-1.5"
                />
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMovingOpen(false)}
                  className="btn-pastel px-2.5 py-1 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary px-3 py-1 text-xs"
                >
                  Move
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Footer Management Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ui-line bg-ui-panel px-5 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setEditingMeta((v) => !v)}
              className="btn-pastel px-2.5 py-1.5 text-xs"
            >
              <Pencil className="h-3.5 w-3.5 text-ui-muted" />
              Edit Topic
            </button>
            <button
              type="button"
              onClick={() => setMovingOpen((v) => !v)}
              className="btn-pastel px-2.5 py-1.5 text-xs"
            >
              <ArrowRightLeft className="h-3.5 w-3.5 text-ui-muted" />
              Move Topic
            </button>
            <button
              type="button"
              onClick={async () => {
                const copy = await duplicateTopic(topic.id);
                if (copy) usePrepStore.getState().openTopicDrawer(copy.id);
              }}
              className="btn-pastel px-2.5 py-1.5 text-xs"
            >
              <Copy className="h-3.5 w-3.5 text-ui-muted" />
              Duplicate
            </button>
          </div>

          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="inline-flex items-center gap-1 rounded-xl border border-ui-danger-border bg-ui-danger-soft px-2.5 py-1.5 text-xs font-semibold text-ui-danger-ink hover:bg-ui-danger-soft"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Topic
          </button>
        </div>
      </aside>

      <ConfirmDialog
        open={confirmDeleteOpen}
        destructive
        title="Delete Topic"
        message={`Delete "${topic.name}" (${topic.id})? You can undo right afterward from the notification bar.`}
        confirmLabel="Delete Topic"
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={async () => {
          setConfirmDeleteOpen(false);
          await deleteTopics([topic.id]);
        }}
      />
    </div>
  );
}
