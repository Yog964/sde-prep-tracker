import React, { useEffect, useState } from 'react';
import { ListPlus, Plus, X } from 'lucide-react';
import { PRIORITIES } from '../domain/constants';
import { usePrepStore } from '../store/usePrepStore';

export function AddTopicModal({
  open,
  onClose,
  initialSubjectId = '',
  initialModule = '',
  initialMode = 'single',
}) {
  const subjects = usePrepStore((s) => s.subjects);
  const addTopic = usePrepStore((s) => s.addTopic);
  const bulkAddTopics = usePrepStore((s) => s.bulkAddTopics);

  const activeSubjects = [...subjects]
    .filter((s) => !s.archived)
    .sort((a, b) => a.order - b.order);

  const [mode, setMode] = useState('single'); // 'single' | 'bulk'
  const [subjectId, setSubjectId] = useState(initialSubjectId || activeSubjects[0]?.id || '');
  const [moduleChoice, setModuleChoice] = useState(initialModule || '');
  const [customModule, setCustomModule] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('Important');
  const [bulkLines, setBulkLines] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setMode(initialMode || 'single');
    const defaultSubjId = initialSubjectId || activeSubjects[0]?.id || '';
    const subj = activeSubjects.find((s) => s.id === defaultSubjId);
    setSubjectId(defaultSubjId);
    const defaultMod = initialModule || subj?.modules?.[0] || 'General';
    setModuleChoice(defaultMod);
    setCustomModule('');
    setName('');
    setDescription('');
    setPriority(subj?.defaultPriority || 'Important');
    setBulkLines('');
    setError('');
  }, [open, initialSubjectId, initialModule, initialMode]);

  if (!open) return null;

  const selectedSubject = activeSubjects.find((s) => s.id === subjectId);
  const existingModules = selectedSubject?.modules || ['General'];
  const isCreatingNewModule = moduleChoice === '__new__';
  const resolvedModule = isCreatingNewModule ? customModule.trim() : moduleChoice;

  const handleSubjectChange = (newSubjId) => {
    setSubjectId(newSubjId);
    const subj = activeSubjects.find((s) => s.id === newSubjId);
    setModuleChoice(subj?.modules?.[0] || 'General');
    setCustomModule('');
    if (subj?.defaultPriority) setPriority(subj.defaultPriority);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!subjectId) {
      setError('Please select a subject.');
      return;
    }
    if (!resolvedModule) {
      setError('Please choose or enter a module name.');
      return;
    }

    if (mode === 'single') {
      if (!name.trim()) {
        setError('Topic name is required.');
        return;
      }
      await addTopic({
        subjectId,
        module: resolvedModule,
        name: name.trim(),
        description: description.trim(),
        priority,
      });
      onClose();
    } else {
      const lines = bulkLines
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (!lines.length) {
        setError('Enter at least one topic line.');
        return;
      }
      await bulkAddTopics({
        subjectId,
        module: resolvedModule,
        priority,
        linesText: bulkLines,
      });
      onClose();
    }
  };

  const parsedBulkCount = bulkLines
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ui-overlay/30 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-topic-title"
    >
      <div className="surface-card w-full max-w-lg overflow-hidden shadow-popover">
        <div className="surface-header flex items-center justify-between px-5 py-3.5">
          <div>
            <h2 id="add-topic-title" className="text-sm font-bold text-ui-ink">
              Add Syllabus Topic
            </h2>
            <p className="text-xs text-ui-copy">
              Unique Topic ID and default tracking fields are assigned automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1 text-ui-muted hover:bg-ui-hover hover:text-ui-ink"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switch */}
        <div className="flex border-b border-ui-line bg-ui-hover px-5 pt-2 gap-1">
          <button
            type="button"
            onClick={() => setMode('single')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
              mode === 'single'
                ? 'border-ui-accent text-ui-accent-ink'
                : 'border-transparent text-ui-muted hover:text-ui-ink'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            Single Topic
          </button>
          <button
            type="button"
            onClick={() => setMode('bulk')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
              mode === 'bulk'
                ? 'border-ui-accent text-ui-accent-ink'
                : 'border-transparent text-ui-muted hover:text-ui-ink'
            }`}
          >
            <ListPlus className="h-3.5 w-3.5" />
            Bulk Add (Multiline)
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-ui-danger-border bg-ui-danger-soft px-3 py-2 text-xs font-medium text-ui-danger-ink">
              {error}
            </div>
          )}

          {/* 1. Subject */}
          <div>
            <label className="block text-xs font-semibold text-ui-copy mb-1">Subject</label>
            <select
              value={subjectId}
              onChange={(e) => handleSubjectChange(e.target.value)}
              className="surface-input w-full px-3 py-2"
            >
              {activeSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.number}. {s.name}
                </option>
              ))}
            </select>
          </div>

          {/* 2. Module */}
          <div>
            <label className="block text-xs font-semibold text-ui-copy mb-1">Module</label>
            <select
              value={moduleChoice}
              onChange={(e) => setModuleChoice(e.target.value)}
              className="surface-input w-full px-3 py-2"
            >
              {existingModules.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
              <option value="__new__">+ Create new module...</option>
            </select>
            {isCreatingNewModule && (
              <input
                type="text"
                value={customModule}
                onChange={(e) => setCustomModule(e.target.value)}
                placeholder="Enter new module name"
                className="surface-input mt-2 w-full px-3 py-2"
              />
            )}
          </div>

          {mode === 'single' ? (
            <>
              {/* 3. Topic name */}
              <div>
                <label className="block text-xs font-semibold text-ui-copy mb-1">Topic name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Consistent Hashing with Virtual Nodes"
                  autoFocus
                  className="surface-input w-full px-3 py-2"
                />
              </div>

              {/* 4. Revision description */}
              <div>
                <label className="block text-xs font-semibold text-ui-copy mb-1">
                  Revision description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Key points, formulas, or edge cases to recall during revision..."
                  className="surface-input w-full px-3 py-2"
                />
              </div>
            </>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-ui-copy">
                  Topics (one per line)
                </label>
                <span className="text-[11px] font-medium text-ui-muted">{parsedBulkCount} topic(s)</span>
              </div>
              <textarea
                rows={6}
                value={bulkLines}
                onChange={(e) => setBulkLines(e.target.value)}
                placeholder={
                  'Topic name | Optional revision description\nMonotonic Stack | Nearest smaller/greater bounds\nSegment Tree | Range query and point update'
                }
                className="surface-input w-full px-3 py-2 font-mono"
              />
              <p className="mt-1 text-[11px] text-ui-muted">
                Use <code className="rounded bg-ui-plum-soft px-1 text-ui-copy">|</code> to optionally separate topic
                name and revision description.
              </p>
            </div>
          )}

          {/* 5. Priority */}
          <div>
            <label className="block text-xs font-semibold text-ui-copy mb-1">Priority</label>
            <div className="grid grid-cols-3 gap-2">
              {PRIORITIES.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriority(p)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    priority === p
                      ? 'border-ui-accent-border bg-ui-accent-soft text-ui-accent-ink'
                      : 'border-ui-line bg-ui-surface text-ui-copy hover:bg-ui-panel'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-ui-line">
            <button
              type="button"
              onClick={onClose}
              className="btn-pastel px-3.5 py-1.5 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary px-4 py-1.5 text-xs"
            >
              {mode === 'single'
                ? 'Add Topic'
                : `Add ${parsedBulkCount || ''} Topic${parsedBulkCount === 1 ? '' : 's'}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
