import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { formatDisplayDate } from '../domain/calculations';
import {
  ACTIVITY_TYPE_BADGE_STYLES,
  LEARNING_LEVEL_OPTIONS,
  SESSION_STATUSES,
  SESSION_STATUS_BADGE_STYLES,
  STUDY_ACTIVITY_TYPES,
} from '../domain/constants';
import { useDerivedData } from '../store/useDerivedData';
import { usePrepStore } from '../store/usePrepStore';
import { Badge } from '../components/Badge';
import { SoftIcon, SoftIconBadge } from '../components/SoftIcon';

export function StudySessionsPage() {
  const {
    activeSubjects,
    subjectsById,
    derivedTopics,
    derivedTopicsById,
    studySessions,
    today,
  } = useDerivedData();

  const addStudySession = usePrepStore((s) => s.addStudySession);
  const updateStudySession = usePrepStore((s) => s.updateStudySession);
  const deleteStudySession = usePrepStore((s) => s.deleteStudySession);
  const openTopicDrawer = usePrepStore((s) => s.openTopicDrawer);

  // Record session form state (Strictly date-wise, ZERO timers/hours)
  const [date, setDate] = useState(today);
  const [subjectId, setSubjectId] = useState(activeSubjects[0]?.id || '');
  const [moduleName, setModuleName] = useState('all');
  const [selectedTopicIds, setSelectedTopicIds] = useState([]);
  const [topicFilter, setTopicFilter] = useState('');
  const [activityType, setActivityType] = useState('Learning');
  const [completionStatus, setCompletionStatus] = useState('Completed');
  const [learningAssessment, setLearningAssessment] = useState('L2');
  const [notes, setNotes] = useState('');
  const [syncTopics, setSyncTopics] = useState(true);

  // History filter state
  const [historySearch, setHistorySearch] = useState('');
  const [historySubjectId, setHistorySubjectId] = useState('all');
  const [historyActivity, setHistoryActivity] = useState('all');
  const [historyStatus, setHistoryStatus] = useState('all');

  const activeSubject = subjectsById.get(subjectId) || activeSubjects[0];
  const subjectModules = activeSubject?.modules || [];

  const availableTopics = useMemo(() => {
    const q = topicFilter.trim().toLowerCase();
    return derivedTopics
      .filter((t) => {
        if (t.archived) return false;
        if (activeSubject && t.subjectId !== activeSubject.id) return false;
        if (moduleName !== 'all' && t.module !== moduleName) return false;
        if (q && !`${t.id} ${t.name} ${t.module}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => a.order - b.order);
  }, [derivedTopics, activeSubject, moduleName, topicFilter]);

  const toggleTopicId = (tid) => {
    setSelectedTopicIds((prev) =>
      prev.includes(tid) ? prev.filter((id) => id !== tid) : [...prev, tid]
    );
  };

  const handleSelectAllVisible = () => {
    const visibleIds = availableTopics.map((t) => t.id);
    const allIncluded = visibleIds.length > 0 && visibleIds.every((id) => selectedTopicIds.includes(id));
    if (allIncluded) {
      const visSet = new Set(visibleIds);
      setSelectedTopicIds((prev) => prev.filter((id) => !visSet.has(id)));
    } else {
      setSelectedTopicIds((prev) => [...new Set([...prev, ...visibleIds])]);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!activeSubject) return;
    await addStudySession({
      date,
      subjectId: activeSubject.id,
      module: moduleName === 'all' ? '' : moduleName,
      topicIds: selectedTopicIds,
      activityType,
      completionStatus,
      learningAssessment,
      notes,
      syncTopicStatuses: syncTopics,
    });
    setSelectedTopicIds([]);
    setNotes('');
  };

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return studySessions.filter((s) => {
      if (historySubjectId !== 'all' && s.subjectId !== historySubjectId) return false;
      if (historyActivity !== 'all' && s.activityType !== historyActivity) return false;
      if (historyStatus !== 'all' && s.completionStatus !== historyStatus) return false;
      if (q) {
        const subj = subjectsById.get(s.subjectId)?.name || '';
        const tNames = (s.topicIds || [])
          .map((id) => derivedTopicsById.get(id)?.name || id)
          .join(' ');
        const hay = `${s.date} ${subj} ${s.module} ${tNames} ${s.notes} ${s.activityType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    studySessions,
    historySubjectId,
    historyActivity,
    historyStatus,
    historySearch,
    subjectsById,
    derivedTopicsById,
  ]);

  // Group history date-wise (descending)
  const groupedByDate = useMemo(() => {
    const map = new Map();
    for (const s of filteredHistory) {
      if (!map.has(s.date)) map.set(s.date, []);
      map.get(s.date).push(s);
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [filteredHistory]);

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[440px_1fr] items-start">
      {/* LEFT PANEL: Record Date-Wise Study Session */}
      <form
        onSubmit={handleSubmit}
        className="surface-card overflow-hidden xl:sticky xl:top-20"
      >
        <div className="surface-header px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <SoftIconBadge name="document" tone="blue" size="sm" />
            <h2 className="font-display text-base font-bold text-ui-ink">
              Record Study Session
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-ui-copy">
            Log what was studied, revised, or practised by calendar date — no timers or study hours.
          </p>
        </div>

        <div className="p-4 space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ui-copy mb-1">Study Date</label>
              <input
                type="date"
                max={today}
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="surface-input w-full px-2.5 py-1.5 font-semibold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ui-copy mb-1">
                Activity Type
              </label>
              <select
                aria-label="Session activity type"
                value={activityType}
                onChange={(e) => setActivityType(e.target.value)}
                className="surface-input w-full px-2.5 py-1.5 font-semibold"
              >
                {STUDY_ACTIVITY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ui-copy mb-1">Subject</label>
              <select
                aria-label="Session subject"
                value={activeSubject?.id || ''}
                onChange={(e) => {
                  setSubjectId(e.target.value);
                  setModuleName('all');
                  setSelectedTopicIds([]);
                }}
                className="surface-input w-full px-2.5 py-1.5 font-medium"
              >
                {activeSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {String(s.number).padStart(2, '0')}. {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ui-copy mb-1">Module</label>
              <select
                aria-label="Session module"
                value={moduleName}
                onChange={(e) => setModuleName(e.target.value)}
                className="surface-input w-full px-2.5 py-1.5 font-medium"
              >
                <option value="all">All Modules</option>
                {subjectModules.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Topics Covered Multi-Selector */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-ui-copy">
                Topics Covered ({selectedTopicIds.length} selected)
              </label>
              <button
                type="button"
                onClick={handleSelectAllVisible}
                className="text-[11px] font-semibold text-ui-accent hover:underline"
              >
                Toggle All Visible
              </button>
            </div>

            <div className="relative">
              <span className="pointer-events-none absolute left-2.5 top-2 text-ui-muted">
                <SoftIcon name="search" className="h-3.5 w-3.5" />
              </span>
              <input
                type="text"
                value={topicFilter}
                onChange={(e) => setTopicFilter(e.target.value)}
                placeholder="Filter syllabus topics..."
                className="surface-input w-full rounded-b-none border-b-0 py-1.5 pl-8 pr-2.5"
              />
            </div>

            <div className="max-h-44 overflow-y-auto rounded-b-xl border border-ui-line bg-ui-surface divide-y divide-ui-divider">
              {availableTopics.length === 0 ? (
                <div className="p-3 text-center text-xs text-ui-muted">
                  No topics match this module filter.
                </div>
              ) : (
                availableTopics.slice(0, 80).map((t) => {
                  const checked = selectedTopicIds.includes(t.id);
                  return (
                    <label
                      key={t.id}
                      className={`flex items-center justify-between gap-2 px-3 py-1.5 text-xs cursor-pointer ${
                        checked ? 'bg-ui-accent-soft/65' : 'hover:bg-ui-hover/75'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTopicId(t.id)}
                          className="h-3.5 w-3.5 rounded border-ui-line-strong text-ui-accent"
                        />
                        <span className="truncate font-medium text-ui-ink">{t.name}</span>
                      </span>
                      <Badge variant="level" value={t.learningLevel} />
                    </label>
                  );
                })
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ui-copy mb-1">
                Completion Status
              </label>
              <select
                aria-label="Session completion status"
                value={completionStatus}
                onChange={(e) => setCompletionStatus(e.target.value)}
                className="surface-input w-full px-2.5 py-1.5 font-semibold"
              >
                {SESSION_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ui-copy mb-1">
                Learning Assessment
              </label>
              <select
                aria-label="Session learning assessment"
                value={learningAssessment}
                onChange={(e) => setLearningAssessment(e.target.value)}
                className="surface-input w-full px-2.5 py-1.5 font-semibold"
              >
                {LEARNING_LEVEL_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.value} — {o.meaning.slice(0, 26)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ui-copy mb-1">
              Personal Notes &amp; Key Takeaways
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Concepts understood, tricky edge cases, interview takeaways, or follow-ups..."
              className="surface-input w-full p-2.5"
            />
          </div>

          <label className="surface-sub flex items-start gap-2 p-2.5 text-xs text-ui-copy cursor-pointer">
            <input
              type="checkbox"
              checked={syncTopics}
              onChange={(e) => setSyncTopics(e.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 rounded border-ui-line-strong text-ui-accent"
            />
            <span>
              Automatically update topic assessment level, study/revision dates, Today&rsquo;s planned tasks, Daily Goals &amp; Consistency Tracker.
            </span>
          </label>

          <button
            type="submit"
            className="btn-primary w-full py-2 text-xs font-bold"
          >
            <Plus className="h-4 w-4" />
            Save Study Session
          </button>
        </div>
      </form>

      {/* RIGHT PANEL: Date-Wise Study History */}
      <div className="space-y-4">
        {/* Filter Header */}
        <div className="surface-card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-ui-ink">
                Date-Wise Study History ({filteredHistory.length})
              </h3>
              <p className="text-xs text-ui-copy">
                Chronological learning activity log across subjects, revisions, coding, and interview prep.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            <div className="relative">
              <span className="pointer-events-none absolute left-2.5 top-2 text-ui-muted">
                <SoftIcon name="search" className="h-3.5 w-3.5" />
              </span>
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search history..."
                className="surface-input w-full py-1.5 pl-8 pr-2.5"
              />
            </div>

            <select
              value={historySubjectId}
              onChange={(e) => setHistorySubjectId(e.target.value)}
              className="surface-input px-2.5 py-1.5"
            >
              <option value="all">All Subjects</option>
              {activeSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              value={historyActivity}
              onChange={(e) => setHistoryActivity(e.target.value)}
              className="surface-input px-2.5 py-1.5"
            >
              <option value="all">All Activity Types</option>
              {STUDY_ACTIVITY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <select
              value={historyStatus}
              onChange={(e) => setHistoryStatus(e.target.value)}
              className="surface-input px-2.5 py-1.5"
            >
              <option value="all">All Statuses</option>
              {SESSION_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Grouped Date Entries */}
        {groupedByDate.length === 0 ? (
          <div className="surface-card p-10 text-center">
            <span className="mx-auto flex justify-center text-ui-muted">
              <SoftIcon name="book" className="h-8 w-8" />
            </span>
            <h3 className="mt-2 font-display text-sm font-bold text-ui-ink">
              No Study Sessions Recorded Yet
            </h3>
            <p className="mt-1 text-xs text-ui-copy">
              Use the form on the left to record topics you studied, revised, coded, or practised today.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {groupedByDate.map(([sessionDate, items]) => (
              <section
                key={sessionDate}
                className="surface-card overflow-hidden"
              >
                <div className="surface-header flex items-center justify-between px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-ui-accent">
                      <SoftIcon name="calendar" className="h-3.5 w-3.5" />
                    </span>
                    <span className="font-display text-xs font-bold text-ui-ink">
                      {formatDisplayDate(sessionDate, 'EEEE, MMM d, yyyy')}
                    </span>
                    {sessionDate === today && (
                      <span className="rounded-full bg-ui-accent-strong px-2 py-0.5 text-[10px] font-bold text-white">
                        Today
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-semibold text-ui-copy">
                    {items.length} session{items.length === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="divide-y divide-ui-divider">
                  {items.map((sess) => {
                    const subj = subjectsById.get(sess.subjectId);
                    return (
                      <div key={sess.id} className="p-4 space-y-2 hover:bg-ui-hover/65">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {subj && (
                                <Link
                                  to={`/subjects/${subj.id}`}
                                  className="font-display text-sm font-bold text-ui-ink hover:text-ui-accent"
                                >
                                  {subj.name}
                                </Link>
                              )}
                              {sess.module && (
                                <span className="text-xs font-medium text-ui-copy">
                                  · {sess.module}
                                </span>
                              )}
                              <span
                                className={`rounded-lg border px-2 py-0.5 text-[10px] ${
                                  ACTIVITY_TYPE_BADGE_STYLES[sess.activityType] ||
                                  ACTIVITY_TYPE_BADGE_STYLES.Learning
                                }`}
                              >
                                {sess.activityType}
                              </span>
                              <Badge variant="level" value={sess.learningAssessment} />
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <select
                              aria-label="Update session completion status"
                              value={sess.completionStatus}
                              onChange={(e) =>
                                updateStudySession(sess.id, { completionStatus: e.target.value })
                              }
                              className={`rounded-xl border px-2 py-0.5 text-[11px] ${
                                SESSION_STATUS_BADGE_STYLES[sess.completionStatus]
                              }`}
                            >
                              {SESSION_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => deleteStudySession(sess.id)}
                              className="rounded-xl p-1 text-ui-muted hover:bg-ui-danger-soft hover:text-ui-danger-ink"
                              title="Delete session"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {sess.topicIds?.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {sess.topicIds.map((tid) => {
                              const t = derivedTopicsById.get(tid);
                              return (
                                <button
                                  key={tid}
                                  type="button"
                                  onClick={() => t && openTopicDrawer(tid)}
                                  className="inline-flex items-center gap-1 rounded-xl border border-ui-accent-border bg-ui-accent-soft/65 px-2.5 py-0.5 text-[11px] font-semibold text-ui-accent-ink hover:bg-ui-accent-soft"
                                >
                                  <CheckCircle2 className="h-3 w-3 text-ui-success" />
                                  {t ? t.name : tid}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {sess.notes && (
                          <p className="surface-sub px-3 py-2 text-xs text-ui-copy whitespace-pre-wrap">
                            {sess.notes}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
