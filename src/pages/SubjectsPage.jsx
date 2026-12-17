import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  Boxes,
  Braces,
  Cloud,
  Cpu,
  Database,
  Ellipsis,
  ExternalLink,
  Folder,
  Globe,
  Layers,
  Network,
  Pencil,
  Plus,
  Search,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react';
import { PRIORITIES } from '../domain/constants';
import { computeSubjectMetrics } from '../domain/calculations';
import { useDerivedData } from '../store/useDerivedData';
import { usePrepStore } from '../store/usePrepStore';
import { Badge } from '../components/Badge';
import { ProgressBar } from '../components/ProgressBar';
import { ConfirmDialog } from '../components/ConfirmDialog';

const SUBJECT_CATEGORIES = [
  { id: 'dsa', label: 'DSA & Problem Solving', hue: 216, icon: Network, subjects: [1, 9, 11] },
  { id: 'programming', label: 'Programming & OOP', hue: 270, icon: Braces, subjects: [2, 8, 10, 12, 26] },
  { id: 'databases', label: 'Databases & SQL', hue: 153, icon: Database, subjects: [3, 4, 18] },
  { id: 'os', label: 'Operating Systems', hue: 223, icon: Cpu, subjects: [5, 23, 24] },
  { id: 'networking', label: 'Networking & Security', hue: 190, icon: Globe, subjects: [6, 27] },
  { id: 'web', label: 'Web & Application', hue: 36, icon: Braces, subjects: [13, 19, 20, 21] },
  { id: 'design', label: 'System Design', hue: 328, icon: Boxes, subjects: [7, 15, 16, 22] },
  { id: 'cloud', label: 'Cloud & DevOps', hue: 81, icon: Cloud, subjects: [14, 17] },
  { id: 'other', label: 'Other', hue: 238, icon: Folder, subjects: [25, 28, 29] },
];

const categoryById = new Map(SUBJECT_CATEGORIES.map((category) => [category.id, category]));
const categoryBySeedSubject = new Map(SUBJECT_CATEGORIES.flatMap((category) =>
  category.subjects.map((number) => [`sub-${String(number).padStart(2, '0')}`, category])
));

function getSubjectCategory(subject) {
  return categoryById.get(subject?.category) ??
    categoryBySeedSubject.get(subject?.id) ??
    categoryById.get('other');
}

const PRIORITY_ICONS = {
  Critical: TriangleAlert,
  Important: ArrowUp,
  Supplementary: Layers,
};

function SubjectFormModal({ open, onClose, initialSubject = null, onSubmit }) {
  const [name, setName] = useState(initialSubject?.name || '');
  const [description, setDescription] = useState(initialSubject?.description || '');
  const [priority, setPriority] = useState(initialSubject?.defaultPriority || 'Important');
  const [category, setCategory] = useState(getSubjectCategory(initialSubject).id);
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (!open) return;
    setName(initialSubject?.name || '');
    setDescription(initialSubject?.description || '');
    setPriority(initialSubject?.defaultPriority || 'Important');
    setCategory(getSubjectCategory(initialSubject).id);
    setError('');
  }, [open, initialSubject]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Subject name is required.');
      return;
    }
    await onSubmit({
      name: name.trim(),
      description: description.trim(),
      defaultPriority: priority,
      category,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ui-overlay/30 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="surface-card w-full max-w-md overflow-hidden shadow-popover">
        <div className="surface-header flex items-center justify-between px-5 py-3.5">
          <h2 className="text-sm font-bold text-ui-ink">
            {initialSubject ? 'Edit Subject' : 'Add New Subject'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close subject form"
            className="rounded-xl p-1 text-ui-muted hover:bg-ui-hover hover:text-ui-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-ui-danger-border bg-ui-danger-soft px-3 py-2 text-xs font-medium text-ui-danger-ink">
              {error}
            </div>
          )}
          <div>
            <label htmlFor="subject-name" className="mb-1 block text-xs font-semibold text-ui-copy">Subject Name</label>
            <input
              id="subject-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Kubernetes and Platform Engineering"
              autoFocus
              className="surface-input w-full px-3 py-2"
            />
          </div>
          <div>
            <label htmlFor="subject-description" className="mb-1 block text-xs font-semibold text-ui-copy">
              Preparation Description
            </label>
            <textarea
              id="subject-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Current background, focus areas, and interview target..."
              className="surface-input w-full px-3 py-2"
            />
          </div>
          <div>
            <label htmlFor="subject-category" className="mb-1 block text-xs font-semibold text-ui-copy">Category</label>
            <select
              id="subject-category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="surface-input w-full px-3 py-2"
            >
              {SUBJECT_CATEGORIES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-ui-copy mb-1">Default Priority</label>
            <div className="grid grid-cols-3 gap-2">
              {PRIORITIES.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriority(p)}
                  aria-pressed={priority === p}
                  className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold ${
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
          <div className="flex justify-end gap-2 pt-3 border-t border-ui-line">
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
              {initialSubject ? 'Save Changes' : 'Add Subject'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function SubjectProgress({ ready, total, percent }) {
  return (
    <div className="min-w-0 text-xs tabular-nums">
      <div className="mb-1 flex items-center justify-between gap-1.5">
        <span className="whitespace-nowrap font-medium text-ui-copy">{ready}/{total} ready</span>
        <strong>{Number(percent.toFixed(1))}%</strong>
      </div>
      <ProgressBar value={ready} max={total} size="md" />
    </div>
  );
}

export function SubjectsPage() {
  const { subjects, derivedTopics, dashboardMetrics } = useDerivedData();
  const addSubject = usePrepStore((s) => s.addSubject);
  const updateSubject = usePrepStore((s) => s.updateSubject);
  const reorderSubject = usePrepStore((s) => s.reorderSubject);
  const toggleArchiveSubject = usePrepStore((s) => s.toggleArchiveSubject);
  const deleteSubject = usePrepStore((s) => s.deleteSubject);

  const [search, setSearch] = useState('');
  const [priority, setPriority] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [openActionsId, setOpenActionsId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const activeCount = subjects.filter((subject) => !subject.archived).length;
  const archivedCount = subjects.length - activeCount;
  const scopedSubjects = subjects.filter((subject) => Boolean(subject.archived) === showArchived);
  const priorityCounts = Object.fromEntries(PRIORITIES.map((value) => [
    value, scopedSubjects.filter((subject) => subject.defaultPriority === value).length,
  ]));
  const query = search.trim().toLowerCase();
  const hasFilters = Boolean(query || priority || categoryId);
  const visibleSubjects = scopedSubjects.filter((subject) =>
    (!priority || subject.defaultPriority === priority) &&
    (!categoryId || getSubjectCategory(subject).id === categoryId) &&
    (!query || [subject.name, subject.description, subject.sheetName].join(' ').toLowerCase().includes(query))
  );

  const archivedTopics = useMemo(() => {
    const grouped = new Map(subjects.filter((subject) => subject.archived).map((subject) => [subject.id, []]));
    for (const topic of derivedTopics) grouped.get(topic.subjectId)?.push(topic);
    return grouped;
  }, [derivedTopics, subjects]);

  function openSubjectForm(subject = null) {
    setEditingSubject(subject);
    setFormOpen(true);
  }

  function clearFilters() {
    setSearch('');
    setPriority('');
    setCategoryId('');
  }

  return (
    <div className="space-y-3.5">
      <section className="surface-card flex flex-wrap items-center gap-2.5 p-3" aria-label="Subject filters and actions">
        <h2 className="shrink-0 text-sm font-extrabold tabular-nums sm:text-base">
          {showArchived ? `${archivedCount} archived` : `${activeCount} active`} subjects
        </h2>
        <div className="relative min-w-0 flex-1 basis-40">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ui-copy" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Search subjects and descriptions"
            placeholder="Search subjects…"
            className="surface-input w-full min-w-0 py-2 pl-8 pr-2"
          />
        </div>
        <div role="group" aria-label="Filter by priority" className="flex flex-wrap items-center gap-1">
          <button type="button" aria-pressed={!priority} onClick={() => setPriority('')} className="subjects-filter">
            <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
            All ({scopedSubjects.length})
          </button>
          {PRIORITIES.map((value) => {
            const Icon = PRIORITY_ICONS[value];
            return (
              <button
                key={value}
                type="button"
                aria-pressed={priority === value}
                onClick={() => setPriority((current) => current === value ? '' : value)}
                className="subjects-filter"
              >
                <Icon className={`h-4 w-4 shrink-0 ${value === 'Critical' ? 'text-ui-danger' : ''}`} aria-hidden="true" />
                {value} ({priorityCounts[value]})
              </button>
            );
          })}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={showArchived}
            onClick={() => setShowArchived((current) => !current)}
            className="subjects-filter border-ui-accent-border"
          >
            <Archive className="h-4 w-4" aria-hidden="true" />
            Archived ({archivedCount})
          </button>
          <button type="button" onClick={() => openSubjectForm()} className="btn-primary whitespace-nowrap px-3 py-2 text-xs">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Subject
          </button>
        </div>
      </section>

      <div role="group" aria-label="Filter by subject category" className="surface-card subjects-categories flex items-center gap-1.5 p-2">
        <button
          type="button"
          aria-pressed={!categoryId}
          onClick={() => setCategoryId('')}
          className="subjects-category"
          style={{ '--subjects-hue': 215 }}
        >
          All Categories
        </button>
        {SUBJECT_CATEGORIES.map(({ id, label, hue, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={categoryId === id}
            onClick={() => setCategoryId((current) => current === id ? '' : id)}
            className="subjects-category"
            style={{ '--subjects-hue': hue }}
          >
            <span className="subjects-category-icon"><Icon className="h-3.5 w-3.5" aria-hidden="true" /></span>
            {label}
          </button>
        ))}
      </div>

      <section className="surface-card subjects-table-panel" aria-label={showArchived ? 'Archived subjects' : 'Active subjects'}>
        {visibleSubjects.length === 0 ? (
          <div className="space-y-2 p-7 text-center text-sm text-ui-copy">
            <p>{scopedSubjects.length === 0
              ? showArchived ? 'No archived subjects.' : 'No active subjects.'
              : 'No subjects match these filters.'}</p>
            {hasFilters && (
              <button type="button" onClick={clearFilters} className="font-bold text-ui-accent hover:underline">
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <table className="subjects-table w-full text-left text-xs">
            <thead>
              <tr className="text-[11px] font-extrabold uppercase tracking-wide text-ui-copy">
                <th scope="col" className="hidden w-12 px-3 py-3 sm:table-cell">#</th>
                <th scope="col" className="px-2.5 py-3 sm:px-3">Subject</th>
                <th scope="col" className="hidden px-2.5 py-3 lg:table-cell">Priority</th>
                <th scope="col" className="hidden px-2.5 py-3 text-right xl:table-cell">Topics</th>
                <th scope="col" className="hidden px-2.5 py-3 text-right xl:table-cell">Ready</th>
                <th scope="col" className="hidden px-2.5 py-3 text-right xl:table-cell">Pending</th>
                <th scope="col" className="hidden w-[8rem] px-2.5 py-3 sm:table-cell xl:w-[10rem]">Progress</th>
                <th scope="col" className="w-12 px-2.5 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {visibleSubjects.map((subject, index) => {
                const category = getSubjectCategory(subject);
                const Icon = category.icon;
                const metrics = dashboardMetrics.subjectMetrics.get(subject.id) ??
                  computeSubjectMetrics(subject, archivedTopics.get(subject.id) ?? []);
                const progress = { ready: metrics.readyCount, total: metrics.totalTopics, percent: metrics.readyPct };
                const orderIndex = subjects.indexOf(subject);
                const actionsOpen = openActionsId === subject.id;
                const actionId = `subject-actions-${subject.id}`;
                return (
                  <tr key={subject.id} className="subjects-row" style={{ '--subjects-hue': category.hue }}>
                    <td className="subjects-row-number hidden px-3 py-3 font-mono font-semibold text-ui-copy sm:table-cell">
                      {String(subject.number).padStart(2, '0')}
                    </td>
                    <th scope="row" className="subjects-row-name px-2.5 py-3 font-normal sm:px-3">
                      <div className="flex items-start gap-2.5">
                        <span className="subjects-row-icon" title={category.label}>
                          <Icon className="h-5 w-5" aria-hidden="true" />
                          <span className="sr-only">{category.label}</span>
                        </span>
                        <div className="min-w-0 flex-1">
                          <Link to={`/subjects/${subject.id}`} className="inline-flex max-w-full items-center gap-1.5 text-sm font-extrabold leading-snug hover:text-ui-accent hover:underline xl:text-base">
                            <span className="min-w-0 break-words">{subject.name}</span>
                            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-ui-accent" aria-hidden="true" />
                          </Link>
                          {subject.description && (
                            <p className="mt-0.5 line-clamp-1 text-xs text-ui-copy" title={subject.description}>
                              {subject.description}
                            </p>
                          )}
                          <div className="mt-1.5 lg:hidden"><Badge variant="priority" value={subject.defaultPriority} /></div>
                          <div className="mt-2 max-w-56 sm:hidden"><SubjectProgress {...progress} /></div>
                        </div>
                      </div>
                    </th>
                    <td className="hidden px-2.5 py-3 lg:table-cell">
                      <Badge variant="priority" value={subject.defaultPriority} />
                    </td>
                    <td className="hidden px-2.5 py-3 text-right text-sm font-bold tabular-nums xl:table-cell">{metrics.totalTopics}</td>
                    <td className="hidden px-2.5 py-3 text-right text-sm font-bold tabular-nums text-ui-success-ink xl:table-cell">{metrics.readyCount}</td>
                    <td className="hidden px-2.5 py-3 text-right text-sm font-bold tabular-nums text-ui-warning-ink xl:table-cell">{metrics.pendingCount}</td>
                    <td className="hidden px-2.5 py-3 sm:table-cell"><SubjectProgress {...progress} /></td>
                    <td className="px-2.5 py-3 text-right">
                      <div
                        className="relative inline-block"
                        onBlur={(event) => {
                          if (!event.currentTarget.contains(event.relatedTarget)) setOpenActionsId(null);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Escape' && actionsOpen) {
                            event.currentTarget.firstElementChild.focus();
                            setOpenActionsId(null);
                          }
                        }}
                      >
                        <button
                          type="button"
                          className="subjects-row-action"
                          aria-label={`Actions for ${subject.name}`}
                          aria-expanded={actionsOpen}
                          aria-controls={actionsOpen ? actionId : undefined}
                          onClick={() => setOpenActionsId(actionsOpen ? null : subject.id)}
                        >
                          <Ellipsis className="h-5 w-5" aria-hidden="true" />
                        </button>
                        {actionsOpen && (
                          <div
                            id={actionId}
                            className={`surface-card absolute right-0 z-10 w-40 p-1 text-left shadow-popover ${
                              index > 0 && index >= visibleSubjects.length - 2 ? 'bottom-full mb-1' : 'top-full mt-1'
                            }`}
                          >
                            {!showArchived && (
                              <>
                                <button type="button" className="subjects-menu-item" disabled={orderIndex === 0} onClick={() => {
                                  reorderSubject(subject.id, 'up');
                                  setOpenActionsId(null);
                                }}>
                                  <ArrowUp className="h-4 w-4" aria-hidden="true" /> Move up
                                </button>
                                <button type="button" className="subjects-menu-item" disabled={orderIndex === subjects.length - 1} onClick={() => {
                                  reorderSubject(subject.id, 'down');
                                  setOpenActionsId(null);
                                }}>
                                  <ArrowDown className="h-4 w-4" aria-hidden="true" /> Move down
                                </button>
                              </>
                            )}
                            <button type="button" className="subjects-menu-item" onClick={() => {
                              setOpenActionsId(null);
                              openSubjectForm(subject);
                            }}>
                              <Pencil className="h-4 w-4" aria-hidden="true" /> Edit subject
                            </button>
                            <button type="button" className="subjects-menu-item" onClick={() => {
                              toggleArchiveSubject(subject.id);
                              setOpenActionsId(null);
                            }}>
                              {subject.archived ? <ArchiveRestore className="h-4 w-4" aria-hidden="true" /> : <Archive className="h-4 w-4" aria-hidden="true" />}
                              {subject.archived ? 'Restore subject' : 'Archive subject'}
                            </button>
                            <button type="button" className="subjects-menu-item text-ui-danger-ink" onClick={() => {
                              setOpenActionsId(null);
                              setConfirmDelete(subject);
                            }}>
                              <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete subject
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <SubjectFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        initialSubject={editingSubject}
        onSubmit={async (values) => {
          if (editingSubject) {
            await updateSubject(editingSubject.id, values);
          } else {
            await addSubject(values);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        destructive
        title="Delete Subject"
        message={
          confirmDelete
            ? `Permanently delete "${confirmDelete.name}" and all its topics? You can undo right after or consider archiving instead.`
            : ''
        }
        confirmLabel="Delete Subject"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (confirmDelete) {
            await deleteSubject(confirmDelete.id);
          }
          setConfirmDelete(null);
        }}
      />
    </div>
  );
}
