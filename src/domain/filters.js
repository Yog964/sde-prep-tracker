export const DEFAULT_FILTERS = {
  search: '',
  subjectId: 'all',
  module: 'all',
  priority: 'all',
  learningLevel: 'all',
  readiness: 'all',
  confidence: 'all',
  revisionStatus: 'all',
  plannedWeek: 'all',
  quickFilter: 'all',
  includeArchived: false,
};

export const QUICK_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'not-started', label: 'Not Started' },
  { id: 'unassessed', label: 'Unassessed' },
  { id: 'pending', label: 'Pending' },
  { id: 'ready', label: 'Interview Ready' },
  { id: 'critical', label: 'Critical Topics' },
  { id: 'due-today', label: 'Due Today' },
  { id: 'overdue', label: 'Overdue' },
];

/**
 * Checks whether any non-default filters are active.
 */
export function hasActiveFilters(filters) {
  return Boolean(
    (filters.search && filters.search.trim() !== '') ||
      filters.subjectId !== 'all' ||
      filters.module !== 'all' ||
      filters.priority !== 'all' ||
      filters.learningLevel !== 'all' ||
      filters.readiness !== 'all' ||
      filters.confidence !== 'all' ||
      filters.revisionStatus !== 'all' ||
      filters.plannedWeek !== 'all' ||
      filters.quickFilter !== 'all'
  );
}

/**
 * Filters derived topics by search string, field filters, and quick filter pills.
 */
export function filterTopics(derivedTopics, filters = DEFAULT_FILTERS, subjectsById = new Map()) {
  const q = (filters.search || '').trim().toLowerCase();

  return derivedTopics.filter((topic) => {
    const subj = subjectsById.get(topic.subjectId);
    if (!filters.includeArchived) {
      if (topic.archived) return false;
      if (subj && subj.archived) return false;
    }

    if (filters.subjectId && filters.subjectId !== 'all' && topic.subjectId !== filters.subjectId) {
      return false;
    }
    if (filters.module && filters.module !== 'all' && topic.module !== filters.module) {
      return false;
    }
    if (filters.priority && filters.priority !== 'all' && topic.priority !== filters.priority) {
      return false;
    }
    if (
      filters.learningLevel &&
      filters.learningLevel !== 'all' &&
      topic.learningLevel !== filters.learningLevel
    ) {
      return false;
    }
    if (filters.readiness && filters.readiness !== 'all' && topic.readiness !== filters.readiness) {
      return false;
    }
    if (filters.confidence && filters.confidence !== 'all' && topic.confidence !== filters.confidence) {
      return false;
    }
    if (
      filters.revisionStatus &&
      filters.revisionStatus !== 'all' &&
      topic.revisionStatus !== filters.revisionStatus
    ) {
      return false;
    }
    if (filters.plannedWeek && filters.plannedWeek !== 'all') {
      if (filters.plannedWeek === 'unassigned') {
        if (topic.plannedWeek) return false;
      } else if (Number(topic.plannedWeek) !== Number(filters.plannedWeek)) {
        return false;
      }
    }

    if (filters.quickFilter && filters.quickFilter !== 'all') {
      switch (filters.quickFilter) {
        case 'not-started': {
          const isNotStarted =
            topic.learningLevel === 'L0' ||
            (topic.learningLevel === 'Unassessed' &&
              topic.theoryStatus === 'Unassessed' &&
              topic.practicalStatus === 'Unassessed' &&
              topic.interviewStatus === 'Unassessed') ||
            (topic.theoryStatus === 'Not started' &&
              (topic.practicalStatus === 'Not started' || topic.practicalStatus === 'N/A') &&
              topic.interviewStatus === 'Not started');
          if (!isNotStarted) return false;
          break;
        }
        case 'unassessed':
          if (topic.readiness !== 'Unassessed') return false;
          break;
        case 'pending':
          if (!topic.isPending) return false;
          break;
        case 'ready':
          if (!topic.isReady) return false;
          break;
        case 'critical':
          if (topic.priority !== 'Critical') return false;
          break;
        case 'due-today':
          if (!topic.isDueToday) return false;
          break;
        case 'overdue':
          if (!topic.isOverdue) return false;
          break;
        default:
          break;
      }
    }

    if (q) {
      const subjName = subj ? `${subj.name} ${subj.sheetName}` : '';
      const haystack = `${topic.id} ${topic.name} ${topic.module} ${topic.description} ${topic.notes || ''} ${subjName}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });
}
