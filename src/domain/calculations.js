import { addDays, format, parseISO, isValid, startOfWeek, getDay } from 'date-fns';
import {
  DAY_OF_WEEK_LABELS,
  DAY_OF_WEEK_SHORT,
  LEARNING_LEVEL_OPTIONS,
  PRIORITY_WEIGHT,
} from './constants';

/**
 * Returns local calendar date formatted as YYYY-MM-DD.
 */
export function getTodayISO(now = new Date()) {
  return format(now, 'yyyy-MM-dd');
}

/**
 * Checks whether a string is a valid YYYY-MM-DD calendar date.
 */
export function isValidISODate(value) {
  if (!value || typeof value !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = parseISO(value);
  return isValid(parsed) && format(parsed, 'yyyy-MM-dd') === value;
}

/**
 * Adds `days` calendar days to a YYYY-MM-DD ISO string and returns YYYY-MM-DD.
 */
export function addDaysISO(isoDate, days) {
  if (!isValidISODate(isoDate)) return null;
  const parsed = parseISO(isoDate);
  return format(addDays(parsed, Number(days) || 0), 'yyyy-MM-dd');
}

/**
 * Formats an ISO date string cleanly for UI display.
 */
export function formatDisplayDate(isoDate, pattern = 'MMM d, yyyy') {
  if (!isValidISODate(isoDate)) return '—';
  return format(parseISO(isoDate), pattern);
}

/**
 * Builds a lookup map of learning level -> interval days from settings.
 */
export function getIntervalMap(settings) {
  const map = {};
  for (const item of LEARNING_LEVEL_OPTIONS) {
    map[item.level] = item.defaultInterval;
  }
  const configured = settings?.learningLevels;
  if (Array.isArray(configured)) {
    for (const item of configured) {
      if (item?.level && Number(item.intervalDays) >= 1) {
        map[item.level] = Math.floor(Number(item.intervalDays));
      }
    }
  }
  return map;
}

/**
 * Validates firstStudyDate and lastRevisionDate against workbook rules:
 * - No future actual dates (> today)
 * - No lastRevisionDate without firstStudyDate
 * - No lastRevisionDate earlier than firstStudyDate
 */
export function validateTopicDates(firstStudyDate, lastRevisionDate, today = getTodayISO()) {
  const errors = {};
  if (firstStudyDate) {
    if (!isValidISODate(firstStudyDate)) {
      errors.firstStudyDate = 'Invalid first study date format.';
    } else if (firstStudyDate > today) {
      errors.firstStudyDate = 'First study date cannot be in the future.';
    }
  }
  if (lastRevisionDate) {
    if (!isValidISODate(lastRevisionDate)) {
      errors.lastRevisionDate = 'Invalid last revision date format.';
    } else {
      if (lastRevisionDate > today) {
        errors.lastRevisionDate = 'Last revision date cannot be in the future.';
      } else if (!firstStudyDate) {
        errors.lastRevisionDate = 'Enter a first study date before recording a revision date.';
      } else if (isValidISODate(firstStudyDate) && lastRevisionDate < firstStudyDate) {
        errors.lastRevisionDate = 'Last revision date cannot be earlier than first study date.';
      }
    }
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Computes readiness, nextRevisionDate, and revisionStatus matching the Excel formulas:
 * - Column M (Next revision date)
 * - Column Q (Readiness)
 * - Column R (Revision status)
 */
export function computeTopicDerived(topic, settings, today = getTodayISO()) {
  const intervals = getIntervalMap(settings);
  const lvl = topic.learningLevel || 'Unassessed';
  const theory = topic.theoryStatus || 'Unassessed';
  const practical = topic.practicalStatus || 'Unassessed';
  const interview = topic.interviewStatus || 'Unassessed';
  const firstStudy = topic.firstStudyDate || null;
  const lastRev = topic.lastRevisionDate || null;

  // Readiness formula (Column Q):
  // =IF(AND(OR(G="L4",G="L5"),H="Done",OR(I="Done",I="N/A"),J="Done"),"Ready",IF(OR(G="Unassessed",G=""),"Unassessed","Pending"))
  let readiness = 'Pending';
  if (
    (lvl === 'L4' || lvl === 'L5') &&
    theory === 'Done' &&
    (practical === 'Done' || practical === 'N/A') &&
    interview === 'Done'
  ) {
    readiness = 'Ready';
  } else if (!lvl || lvl === 'Unassessed') {
    readiness = 'Unassessed';
  }

  // Next revision date formula (Column M):
  // =IF(OR(K="",K>TODAY,AND(L<>"",OR(L<K,L>TODAY))),"",IF(L="",K,L)+IF(G="",C11,VLOOKUP(G,B11:C17,2,FALSE)))
  const datesInvalid =
    !firstStudy ||
    !isValidISODate(firstStudy) ||
    firstStudy > today ||
    (lastRev && (!isValidISODate(lastRev) || lastRev < firstStudy || lastRev > today));

  let nextRevisionDate = null;
  if (!datesInvalid) {
    const baseDate = lastRev || firstStudy;
    const interval = intervals[lvl] ?? intervals.Unassessed ?? 1;
    nextRevisionDate = addDaysISO(baseDate, interval);
  }

  // Revision status formula (Column R):
  // =IF(K="",IF(L<>"","Missing first study",IF(G="Unassessed","Unassessed","No study date")),IF(M="","Check dates",IF(M<TODAY,"Overdue",IF(M=TODAY,"Due today",IF(M<=TODAY+7,"Due within 7 days","Scheduled")))))
  let revisionStatus = 'Unassessed';
  if (!firstStudy) {
    if (lastRev) {
      revisionStatus = 'Missing first study';
    } else if (!lvl || lvl === 'Unassessed') {
      revisionStatus = 'Unassessed';
    } else {
      revisionStatus = 'No study date';
    }
  } else if (!nextRevisionDate) {
    revisionStatus = 'Check dates';
  } else if (nextRevisionDate < today) {
    revisionStatus = 'Overdue';
  } else if (nextRevisionDate === today) {
    revisionStatus = 'Due today';
  } else {
    const sevenDaysAhead = addDaysISO(today, 7);
    if (nextRevisionDate <= sevenDaysAhead) {
      revisionStatus = 'Due within 7 days';
    } else {
      revisionStatus = 'Scheduled';
    }
  }

  const isAssessed = lvl.startsWith('L');
  const isReady = readiness === 'Ready';
  const isUnassessed = readiness === 'Unassessed';
  const isPending = !isReady; // Matches workbook G13 = Total - Ready (Pending includes Unassessed)
  const isDueToday = revisionStatus === 'Due today';
  const isOverdue = revisionStatus === 'Overdue';
  const isDueOrOverdue = isOverdue || isDueToday;
  const isDueNext7Days = revisionStatus === 'Due within 7 days';
  const hasDateIssue = revisionStatus === 'Check dates' || revisionStatus === 'Missing first study';

  return {
    ...topic,
    learningLevel: lvl,
    theoryStatus: theory,
    practicalStatus: practical,
    interviewStatus: interview,
    confidence: topic.confidence || 'Unassessed',
    priority: topic.priority || 'Important',
    nextRevisionDate,
    readiness,
    revisionStatus,
    isAssessed,
    isReady,
    isPending,
    isUnassessed,
    isDueToday,
    isOverdue,
    isDueOrOverdue,
    isDueNext7Days,
    hasDateIssue,
  };
}

/**
 * Computes subject-level metrics matching Dashboard rows 13..41.
 */
export function computeSubjectMetrics(subject, subjectTopics) {
  const activeTopics = subjectTopics.filter((t) => !t.archived);
  const totalTopics = activeTopics.length;
  let assessedCount = 0;
  let readyCount = 0;
  let unassessedCount = 0;
  let theoryDoneCount = 0;
  let practicalDoneCount = 0;
  let interviewDoneCount = 0;
  let dueTodayCount = 0;
  let overdueCount = 0;
  let dueNext7DaysCount = 0;
  let dateIssuesCount = 0;
  let criticalTotal = 0;
  let criticalReady = 0;
  let earliestRevisionDate = null;

  const moduleStatsMap = new Map();

  for (const t of activeTopics) {
    if (t.isAssessed) assessedCount += 1;
    if (t.isReady) readyCount += 1;
    if (t.isUnassessed) unassessedCount += 1;
    if (t.theoryStatus === 'Done') theoryDoneCount += 1;
    if (t.practicalStatus === 'Done' || t.practicalStatus === 'N/A') practicalDoneCount += 1;
    if (t.interviewStatus === 'Done') interviewDoneCount += 1;
    if (t.isDueToday) dueTodayCount += 1;
    if (t.isOverdue) overdueCount += 1;
    if (t.isDueNext7Days) dueNext7DaysCount += 1;
    if (t.hasDateIssue) dateIssuesCount += 1;
    if (t.priority === 'Critical') {
      criticalTotal += 1;
      if (t.isReady) criticalReady += 1;
    }
    if (t.nextRevisionDate && (!earliestRevisionDate || t.nextRevisionDate < earliestRevisionDate)) {
      earliestRevisionDate = t.nextRevisionDate;
    }

    const modName = t.module || 'General';
    if (!moduleStatsMap.has(modName)) {
      moduleStatsMap.set(modName, {
        name: modName,
        total: 0,
        ready: 0,
        pending: 0,
        unassessed: 0,
        assessed: 0,
        dueOrOverdue: 0,
      });
    }
    const mStat = moduleStatsMap.get(modName);
    mStat.total += 1;
    if (t.isReady) mStat.ready += 1;
    else mStat.pending += 1;
    if (t.isUnassessed) mStat.unassessed += 1;
    if (t.isAssessed) mStat.assessed += 1;
    if (t.isDueOrOverdue) mStat.dueOrOverdue += 1;
  }

  const pendingCount = totalTopics - readyCount;
  const readyPct = totalTopics > 0 ? (readyCount / totalTopics) * 100 : 0;
  const dueOrOverdueCount = overdueCount + dueTodayCount;

  return {
    subjectId: subject.id,
    totalTopics,
    assessedCount,
    readyCount,
    pendingCount,
    unassessedCount,
    inProgressPendingCount: Math.max(0, pendingCount - unassessedCount),
    readyPct,
    theoryDoneCount,
    practicalDoneCount,
    interviewDoneCount,
    dueTodayCount,
    overdueCount,
    dueOrOverdueCount,
    dueNext7DaysCount,
    dateIssuesCount,
    criticalTotal,
    criticalReady,
    earliestRevisionDate,
    moduleStatsMap,
  };
}

/**
 * Computes global dashboard metrics matching Dashboard row 7 and TOTAL row 42.
 */
export function computeDashboardMetrics(subjects, derivedTopics) {
  const activeSubjects = subjects.filter((s) => !s.archived);
  const activeSubjectIds = new Set(activeSubjects.map((s) => s.id));
  const activeTopics = derivedTopics.filter((t) => !t.archived && activeSubjectIds.has(t.subjectId));

  const topicsBySubject = new Map();
  for (const s of activeSubjects) {
    topicsBySubject.set(s.id, []);
  }
  for (const t of activeTopics) {
    if (topicsBySubject.has(t.subjectId)) {
      topicsBySubject.get(t.subjectId).push(t);
    }
  }

  const subjectMetrics = new Map();
  let totalTopics = 0;
  let assessedCount = 0;
  let readyCount = 0;
  let unassessedCount = 0;
  let dueTodayCount = 0;
  let overdueCount = 0;
  let dueNext7DaysCount = 0;
  let dateIssuesCount = 0;
  let criticalTotal = 0;
  let criticalReady = 0;

  for (const s of activeSubjects) {
    const metrics = computeSubjectMetrics(s, topicsBySubject.get(s.id) || []);
    subjectMetrics.set(s.id, metrics);
    totalTopics += metrics.totalTopics;
    assessedCount += metrics.assessedCount;
    readyCount += metrics.readyCount;
    unassessedCount += metrics.unassessedCount;
    dueTodayCount += metrics.dueTodayCount;
    overdueCount += metrics.overdueCount;
    dueNext7DaysCount += metrics.dueNext7DaysCount;
    dateIssuesCount += metrics.dateIssuesCount;
    criticalTotal += metrics.criticalTotal;
    criticalReady += metrics.criticalReady;
  }

  const pendingCount = totalTopics - readyCount;
  const overallReadinessPct = totalTopics > 0 ? (readyCount / totalTopics) * 100 : 0;
  const criticalReadinessPct = criticalTotal > 0 ? (criticalReady / criticalTotal) * 100 : 0;

  return {
    totalSubjects: activeSubjects.length,
    totalTopics,
    assessedCount,
    readyCount,
    pendingCount,
    unassessedCount,
    inProgressPendingCount: Math.max(0, pendingCount - unassessedCount),
    overallReadinessPct,
    criticalTotal,
    criticalReady,
    criticalReadinessPct,
    dueTodayCount,
    overdueCount,
    dueOrOverdueCount: overdueCount + dueTodayCount,
    dueNext7DaysCount,
    dateIssuesCount,
    subjectMetrics,
  };
}

/**
 * Computes 12-week plan metrics matching the `12 Week Plan` worksheet formulas.
 */
export function computeWeeklyPlanMetrics(
  weeklyPlan,
  derivedTopics,
  subjects,
  planStartDate,
  dailyTasks = []
) {
  const activeSubjectIds = new Set(subjects.filter((s) => !s.archived).map((s) => s.id));
  const activeTopics = derivedTopics.filter((t) => !t.archived && activeSubjectIds.has(t.subjectId));

  const validStart = isValidISODate(planStartDate) ? planStartDate : null;

  const weeks = weeklyPlan.map((week) => {
    const startDate = validStart ? addDaysISO(validStart, 7 * (week.weekNumber - 1)) : null;
    const endDate = startDate ? addDaysISO(startDate, 6) : null;

    const assignedTopics = activeTopics.filter((t) => Number(t.plannedWeek) === week.weekNumber);
    const plannedCount = assignedTopics.length;
    const readyInPlan = assignedTopics.filter((t) => t.isReady).length;
    const pendingInPlan = plannedCount - readyInPlan;
    const planReadyPct = plannedCount > 0 ? (readyInPlan / plannedCount) * 100 : 0;

    let firstStudiedInWeek = 0;
    if (startDate && endDate) {
      firstStudiedInWeek = activeTopics.filter(
        (t) => t.firstStudyDate && t.firstStudyDate >= startDate && t.firstStudyDate <= endDate
      ).length;
    }

    const weekTasks = dailyTasks.filter((task) => {
      if (startDate && endDate && task.date >= startDate && task.date <= endDate) return true;
      return Number(task.weekNumber) === week.weekNumber;
    });
    const plannedTasks = weekTasks.length;
    const completedTasks = weekTasks.filter((t) => t.status === 'completed').length;
    const pendingTasks = plannedTasks - completedTasks;
    const taskCompletionPct = plannedTasks > 0 ? (completedTasks / plannedTasks) * 100 : 0;

    return {
      ...week,
      startDate,
      endDate,
      assignedTopics,
      plannedTopics: plannedCount,
      readyInPlan,
      pendingInPlan,
      firstStudiedInWeek,
      planReadyPct,
      plannedTasks,
      completedTasks,
      pendingTasks,
      taskCompletionPct,
    };
  });

  const assignedTotal = weeks.reduce((sum, w) => sum + w.plannedTopics, 0);
  const unassignedTopics = activeTopics.filter(
    (t) => !t.plannedWeek || t.plannedWeek < 1 || t.plannedWeek > 12
  );

  const totals = {
    plannedTopics: assignedTotal,
    readyInPlan: weeks.reduce((sum, w) => sum + w.readyInPlan, 0),
    pendingInPlan: weeks.reduce((sum, w) => sum + w.pendingInPlan, 0),
    firstStudiedInWeek: weeks.reduce((sum, w) => sum + w.firstStudiedInWeek, 0),
    plannedTasks: weeks.reduce((sum, w) => sum + w.plannedTasks, 0),
    completedTasks: weeks.reduce((sum, w) => sum + w.completedTasks, 0),
    pendingTasks: weeks.reduce((sum, w) => sum + w.pendingTasks, 0),
    dsaNew: weeks.reduce((sum, w) => sum + (Number(w.dsaNew) || 0), 0),
    dsaRevised: weeks.reduce((sum, w) => sum + (Number(w.dsaRevised) || 0), 0),
    sqlSolved: weeks.reduce((sum, w) => sum + (Number(w.sqlSolved) || 0), 0),
    mocks: weeks.reduce((sum, w) => sum + (Number(w.mocks) || 0), 0),
  };
  totals.planReadyPct = totals.plannedTopics > 0 ? (totals.readyInPlan / totals.plannedTopics) * 100 : 0;
  totals.taskCompletionPct =
    totals.plannedTasks > 0 ? (totals.completedTasks / totals.plannedTasks) * 100 : 0;

  return {
    weeks,
    unassignedTopics,
    unassignedCount: unassignedTopics.length,
    totals,
  };
}

/**
 * Generates a unique Topic ID for a subject (e.g., 01-235 or 30-001).
 */
export function generateUniqueTopicId(subject, allTopics) {
  const existingIds = new Set(allTopics.map((t) => String(t.id)));
  const subjectPrefixMatch = String(subject?.sheetName || subject?.number || '').match(/^(\d{2})/);
  const prefix = subjectPrefixMatch
    ? subjectPrefixMatch[1]
    : String(subject?.number || '99').padStart(2, '0');

  let maxNum = 0;
  const regex = new RegExp(`^${prefix}-(\\d+)$`);
  for (const id of existingIds) {
    const m = id.match(regex);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }

  let candidateNum = maxNum + 1;
  let candidate = `${prefix}-${String(candidateNum).padStart(3, '0')}`;
  while (existingIds.has(candidate)) {
    candidateNum += 1;
    candidate = `${prefix}-${String(candidateNum).padStart(3, '0')}`;
  }
  return candidate;
}

/**
 * Sorts subjects by given key.
 */
export function sortSubjects(subjects, subjectMetrics, sortBy = 'order') {
  const list = [...subjects];
  switch (sortBy) {
    case 'priority':
      return list.sort((a, b) => {
        const diff = (PRIORITY_WEIGHT[a.defaultPriority] ?? 9) - (PRIORITY_WEIGHT[b.defaultPriority] ?? 9);
        return diff !== 0 ? diff : a.order - b.order;
      });
    case 'progress-desc':
      return list.sort((a, b) => {
        const ma = subjectMetrics.get(a.id)?.readyPct ?? 0;
        const mb = subjectMetrics.get(b.id)?.readyPct ?? 0;
        return mb !== ma ? mb - ma : a.order - b.order;
      });
    case 'progress-asc':
      return list.sort((a, b) => {
        const ma = subjectMetrics.get(a.id)?.readyPct ?? 0;
        const mb = subjectMetrics.get(b.id)?.readyPct ?? 0;
        return ma !== mb ? ma - mb : a.order - b.order;
      });
    case 'name':
      return list.sort((a, b) => a.name.localeCompare(b.name));
    case 'revision':
      return list.sort((a, b) => {
        const ma = subjectMetrics.get(a.id);
        const mb = subjectMetrics.get(b.id);
        const da = ma?.dueOrOverdueCount ?? 0;
        const db = mb?.dueOrOverdueCount ?? 0;
        if (db !== da) return db - da;
        const ea = ma?.earliestRevisionDate || '9999-12-31';
        const eb = mb?.earliestRevisionDate || '9999-12-31';
        if (ea !== eb) return ea.localeCompare(eb);
        return a.order - b.order;
      });
    case 'order':
    default:
      return list.sort((a, b) => a.order - b.order);
  }
}

/**
 * Builds the 30-day grid cells (1..30) from an anchor start date (`startDate`).
 */
export function build30DayCells(startDate, subjectConsistency = {}, today = getTodayISO()) {
  const base = isValidISODate(startDate) ? startDate : today;
  const cells = [];
  for (let i = 0; i < 30; i++) {
    const date = addDaysISO(base, i);
    cells.push({
      dayNumber: i + 1,
      date,
      completed: Boolean(subjectConsistency[date]),
      isToday: date === today,
      isFuture: date > today,
    });
  }
  return cells;
}

/**
 * Computes current and longest streaks for a single subject consistency map.
 */
export function computeSubjectStreak(subjectConsistency = {}, today = getTodayISO()) {
  const activeDates = Object.keys(subjectConsistency)
    .filter((d) => subjectConsistency[d] && isValidISODate(d))
    .sort();

  let currentStreak = 0;
  let cursor = subjectConsistency[today] ? today : addDaysISO(today, -1);
  while (cursor && subjectConsistency[cursor]) {
    currentStreak += 1;
    cursor = addDaysISO(cursor, -1);
  }

  let longestStreak = 0;
  let run = 0;
  let prev = null;
  for (const d of activeDates) {
    if (prev && addDaysISO(prev, 1) === d) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prev = d;
  }

  return { currentStreak, longestStreak };
}

/**
 * Builds an activity series over the last `days` calendar days ending at `today`.
 */
export function buildActivitySeries(dateTotals = {}, days = 30, today = getTodayISO()) {
  const count = Math.max(1, Number(days) || 30);
  const start = addDaysISO(today, -(count - 1));
  const series = [];
  for (let i = 0; i < count; i++) {
    const date = addDaysISO(start, i);
    series.push({
      dayNumber: i + 1,
      date,
      label: formatDisplayDate(date, 'MMM d'),
      subjectsStudied: dateTotals[date] || 0,
    });
  }
  return series;
}

/**
 * Computes overall consistency statistics across all subjects for the dedicated Consistency Tracker page.
 */
export function computeConsistencySummary(consistencyBySubject, subjects, today = getTodayISO()) {
  const activeSubjects = subjects.filter((s) => !s.archived);
  const dateTotals = {};
  const last30Start = addDaysISO(today, -29);
  let subjectsWithActivityLast30 = 0;

  for (const subj of activeSubjects) {
    const record = consistencyBySubject[subj.id] || {};
    let hasLast30 = false;
    for (const [date, done] of Object.entries(record)) {
      if (done && isValidISODate(date)) {
        dateTotals[date] = (dateTotals[date] || 0) + 1;
        if (date >= last30Start && date <= today) hasLast30 = true;
      }
    }
    if (hasLast30) subjectsWithActivityLast30 += 1;
  }
  const dailyRecord = consistencyBySubject.__daily__ || {};
  for (const [date, done] of Object.entries(dailyRecord)) {
    if (done && isValidISODate(date) && !dateTotals[date]) {
      dateTotals[date] = 1;
    }
  }

  const last30Days = buildActivitySeries(dateTotals, 30, today);
  const activeDaysLast30 = last30Days.filter((d) => d.subjectsStudied > 0).length;
  const totalCheckinsLast30 = last30Days.reduce((s, d) => s + d.subjectsStudied, 0);

  // Current streak up to today (or yesterday if today not yet logged)
  let currentStreak = 0;
  let cursor = dateTotals[today] ? today : addDaysISO(today, -1);
  while (cursor && dateTotals[cursor] > 0) {
    currentStreak += 1;
    cursor = addDaysISO(cursor, -1);
  }

  // Longest streak across all recorded dates
  const sortedActiveDates = Object.keys(dateTotals)
    .filter((d) => dateTotals[d] > 0)
    .sort();
  let longestStreak = 0;
  let run = 0;
  let prev = null;
  for (const d of sortedActiveDates) {
    if (prev && addDaysISO(prev, 1) === d) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prev = d;
  }

  return {
    last30Days,
    activeDaysLast30,
    totalCheckinsLast30,
    subjectsWithActivityLast30,
    totalActiveSubjects: activeSubjects.length,
    consistencyPct: Math.round((activeDaysLast30 / 30) * 100),
    currentStreak,
    longestStreak,
    dateTotals,
  };
}

/**
 * Returns the Monday YYYY-MM-DD of the week containing `isoDate` (Mon..Sun).
 */
export function getMondayOfWeekISO(isoDate = getTodayISO()) {
  const base = isValidISODate(isoDate) ? parseISO(isoDate) : new Date();
  const monday = startOfWeek(base, { weekStartsOn: 1 });
  return format(monday, 'yyyy-MM-dd');
}

/**
 * Builds 7 day descriptors (Monday through Sunday) starting from `weekStartISO`.
 */
export function getWeekDaysArray(weekStartISO) {
  const base = isValidISODate(weekStartISO) ? weekStartISO : getMondayOfWeekISO();
  return DAY_OF_WEEK_LABELS.map((dayName, idx) => ({
    dayIndex: idx,
    dayName,
    shortName: DAY_OF_WEEK_SHORT[idx],
    date: addDaysISO(base, idx),
  }));
}

/**
 * Finds planned week number (1..12) containing `dateISO`, or null if outside range.
 */
export function findWeekNumberForDate(dateISO, planStartDate) {
  if (!isValidISODate(dateISO) || !isValidISODate(planStartDate)) return null;
  for (let w = 1; w <= 12; w++) {
    const s = addDaysISO(planStartDate, 7 * (w - 1));
    const e = addDaysISO(s, 6);
    if (dateISO >= s && dateISO <= e) return w;
  }
  return null;
}

/**
 * Resolves a daily task against live topics/subjects without duplicating topic records.
 */
export function resolveDailyTaskDisplay(task, derivedTopicsById, subjectsById) {
  const liveTopic = task.topicId ? derivedTopicsById.get(task.topicId) : null;
  const resolvedSubjectId = liveTopic?.subjectId || task.subjectId || '';
  const subject = resolvedSubjectId ? subjectsById.get(resolvedSubjectId) : null;

  return {
    ...task,
    isLinkedTopic: Boolean(liveTopic),
    liveTopic,
    subject,
    resolvedSubjectId,
    resolvedTitle: liveTopic?.name || task.title || 'Untitled Task',
    resolvedModule: liveTopic?.module || task.module || '',
    resolvedPriority: liveTopic?.priority || task.priority || 'Important',
    topicReadiness: liveTopic?.readiness || null,
    topicLearningLevel: liveTopic?.learningLevel || null,
    topicTheoryStatus: liveTopic?.theoryStatus || null,
    topicPracticalStatus: liveTopic?.practicalStatus || null,
    topicInterviewStatus: liveTopic?.interviewStatus || null,
    topicRevisionStatus: liveTopic?.revisionStatus || null,
    isTopicReady: Boolean(liveTopic?.isReady),
  };
}

/**
 * Determines whether a daily goal applies on `date` (supporting one-time & recurring rules).
 */
export function isGoalActiveOnDate(goal, date) {
  if (!isValidISODate(date)) return false;
  const anchor = isValidISODate(goal.date) ? goal.date : date;
  const recurrence = goal.recurrence || 'none';
  if (recurrence === 'daily') {
    return date >= anchor;
  }
  if (recurrence === 'weekdays') {
    if (date < anchor) return false;
    const dow = getDay(parseISO(date)); // 0 Sun, 1 Mon..5 Fri, 6 Sat
    return dow >= 1 && dow <= 5;
  }
  return anchor === date;
}

/**
 * Computes progress of a single goal on a given date without double-counting topics.
 */
export function computeGoalProgressForDate(
  goal,
  date,
  dailyTasks = [],
  studySessions = [],
  derivedTopics = [],
  derivedTopicsById = new Map()
) {
  const activeOnDate = isGoalActiveOnDate(goal, date);
  const targetCount = Math.max(1, Number(goal.targetCount) || 1);
  const goalMode = goal.goalMode || 'auto';

  const dateProgress = goal.perDateProgress?.[date] || (date === goal.date ? {
    manualCompletedCount: goal.manualCompletedCount || 0,
    completed: Boolean(goal.completed),
  } : { manualCompletedCount: 0, completed: false });

  const manualBase = Number(dateProgress.manualCompletedCount) || 0;
  const linkedTopicSet = new Set(goal.linkedTopicIds || []);

  if (goalMode === 'module' && goal.subjectId && goal.module) {
    const modTopics = derivedTopics.filter(
      (t) => !t.archived && t.subjectId === goal.subjectId && t.module === goal.module
    );
    const doneTopicIds = new Set();
    for (const t of modTopics) {
      if (t.isReady) doneTopicIds.add(t.id);
    }
    for (const task of dailyTasks) {
      if (task.status === 'completed' && task.date <= date && task.topicId && task.subjectId === goal.subjectId) {
        const lt = derivedTopicsById.get(task.topicId);
        if ((lt?.module || task.module) === goal.module) {
          doneTopicIds.add(task.topicId);
        }
      }
    }
    for (const sess of studySessions) {
      if (sess.completionStatus === 'Completed' && sess.date <= date && sess.subjectId === goal.subjectId) {
        for (const tid of sess.topicIds || []) {
          const lt = derivedTopicsById.get(tid);
          if ((lt?.module || sess.module) === goal.module) {
            doneTopicIds.add(tid);
          }
        }
      }
    }
    const moduleTotal = modTopics.length;
    const moduleDone = doneTopicIds.size;
    const moduleComplete = (moduleTotal > 0 && moduleDone >= moduleTotal) || Boolean(dateProgress.completed);
    const currentCount = moduleComplete ? targetCount : manualBase > 0 ? Math.min(targetCount, manualBase) : 0;
    const pct = moduleTotal > 0
      ? Math.min(100, (moduleDone / moduleTotal) * 100)
      : moduleComplete
        ? 100
        : 0;

    return {
      ...goal,
      activeOnDate,
      currentCount,
      targetCount,
      moduleDone,
      moduleTotal,
      pct,
      isAchieved: moduleComplete,
      manualCompletedCount: manualBase,
      explicitCompleted: Boolean(dateProgress.completed),
    };
  }

  if (goalMode === 'manual') {
    const linkedCompletedTaskIds = new Set();
    for (const task of dailyTasks) {
      if (task.date === date && task.status === 'completed' && task.goalId === goal.id) {
        linkedCompletedTaskIds.add(task.topicId ? `topic:${task.topicId}` : `task:${task.id}`);
      }
    }
    let currentCount = manualBase + linkedCompletedTaskIds.size;
    if (dateProgress.completed && currentCount < targetCount) {
      currentCount = targetCount;
    }
    const clamped = Math.min(targetCount, currentCount);
    const pct = Math.min(100, (clamped / targetCount) * 100);
    return {
      ...goal,
      activeOnDate,
      currentCount: clamped,
      targetCount,
      pct,
      isAchieved: clamped >= targetCount || Boolean(dateProgress.completed),
      manualCompletedCount: manualBase,
      explicitCompleted: Boolean(dateProgress.completed),
    };
  }

  // 'auto' mode: deduplicates matching topic completions across daily tasks & study sessions for `date`
  const matchedUnits = new Set();
  const actFilter = goal.activityFilter || 'Any';

  for (const task of dailyTasks) {
    if (task.date !== date || task.status !== 'completed') continue;
    const lt = task.topicId ? derivedTopicsById.get(task.topicId) : null;
    const taskSubjectId = lt?.subjectId || task.subjectId || '';
    const taskModule = lt?.module || task.module || '';
    const explicitMatch = task.goalId === goal.id;

    if (!explicitMatch) {
      if (goal.subjectId && taskSubjectId !== goal.subjectId) continue;
      if (goal.module && taskModule !== goal.module) continue;
      if (linkedTopicSet.size > 0 && (!task.topicId || !linkedTopicSet.has(task.topicId))) continue;
      if (actFilter !== 'Any' && (task.activityTag || 'Learning') !== actFilter) continue;
    }
    matchedUnits.add(task.topicId ? `topic:${task.topicId}` : `task:${task.id}`);
  }

  for (const sess of studySessions) {
    if (sess.date !== date || sess.completionStatus !== 'Completed') continue;
    if (goal.subjectId && sess.subjectId !== goal.subjectId) continue;
    if (goal.module && sess.module !== goal.module) continue;
    if (actFilter !== 'Any' && sess.activityType !== actFilter) continue;

    if (sess.topicIds?.length) {
      for (const tid of sess.topicIds) {
        if (linkedTopicSet.size > 0 && !linkedTopicSet.has(tid)) continue;
        matchedUnits.add(`topic:${tid}`);
      }
    } else if (linkedTopicSet.size === 0) {
      matchedUnits.add(`session:${sess.id}`);
    }
  }

  let currentCount = matchedUnits.size + manualBase;
  if (dateProgress.completed && currentCount < targetCount) {
    currentCount = targetCount;
  }
  const pct = Math.min(100, (currentCount / targetCount) * 100);
  return {
    ...goal,
    activeOnDate,
    currentCount,
    targetCount,
    autoCount: matchedUnits.size,
    pct,
    isAchieved: currentCount >= targetCount || Boolean(dateProgress.completed),
    manualCompletedCount: manualBase,
    explicitCompleted: Boolean(dateProgress.completed),
  };
}

/**
 * Computes Today's Study / date-specific metrics using completed tasks / total planned tasks.
 */
export function computeDailyStudyMetrics(
  date,
  dailyTasks = [],
  dailyGoals = [],
  studySessions = [],
  derivedTopics = [],
  derivedTopicsById = new Map(),
  subjectsById = new Map()
) {
  const tasksForDate = dailyTasks
    .filter((t) => t.date === date)
    .sort((a, b) => (a.order || 0) - (b.order || 0))
    .map((t) => resolveDailyTaskDisplay(t, derivedTopicsById, subjectsById));

  const plannedCount = tasksForDate.length;
  const completedCount = tasksForDate.filter((t) => t.status === 'completed').length;
  const inProgressCount = tasksForDate.filter((t) => t.status === 'in_progress').length;
  const pendingCount = tasksForDate.filter((t) => t.status === 'pending').length;
  const completionPct = plannedCount > 0 ? (completedCount / plannedCount) * 100 : 0;

  const unfinishedPreviousTasks = dailyTasks
    .filter((t) => t.date < date && t.status !== 'completed')
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (a.order || 0) - (b.order || 0))
    .map((t) => resolveDailyTaskDisplay(t, derivedTopicsById, subjectsById));

  const dueRevisions = derivedTopics
    .filter((t) => !t.archived && !subjectsById.get(t.subjectId)?.archived && t.isDueOrOverdue)
    .sort((a, b) => {
      if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
      return (a.nextRevisionDate || '').localeCompare(b.nextRevisionDate || '');
    });

  const goalsForDate = dailyGoals
    .filter((g) => isGoalActiveOnDate(g, date))
    .map((g) =>
      computeGoalProgressForDate(g, date, dailyTasks, studySessions, derivedTopics, derivedTopicsById)
    );

  const goalsAchievedCount = goalsForDate.filter((g) => g.isAchieved).length;

  const sessionsForDate = studySessions.filter((s) => s.date === date);

  return {
    date,
    tasksForDate,
    plannedCount,
    completedCount,
    inProgressCount,
    pendingCount,
    completionPct,
    unfinishedPreviousTasks,
    dueRevisions,
    goalsForDate,
    goalsTotalCount: goalsForDate.length,
    goalsAchievedCount,
    sessionsForDate,
  };
}

/**
 * Computes Monday–Sunday goal-based planning workspace metrics for any week starting `weekStartISO`.
 */
export function computeWeeklyWorkspaceMetrics(
  weekStartISO,
  dailyTasks = [],
  dailyGoals = [],
  studySessions = [],
  derivedTopics = [],
  derivedTopicsById = new Map(),
  subjectsById = new Map()
) {
  const daysMeta = getWeekDaysArray(weekStartISO);
  const startDate = daysMeta[0]?.date;
  const endDate = daysMeta[6]?.date;

  const days = daysMeta.map((meta) => {
    const dayTasks = dailyTasks
      .filter((t) => t.date === meta.date)
      .sort((a, b) => (a.order || 0) - (b.order || 0))
      .map((t) => resolveDailyTaskDisplay(t, derivedTopicsById, subjectsById));

    const plannedCount = dayTasks.length;
    const completedCount = dayTasks.filter((t) => t.status === 'completed').length;
    const inProgressCount = dayTasks.filter((t) => t.status === 'in_progress').length;
    const pendingCount = dayTasks.filter((t) => t.status === 'pending').length;
    const completionPct = plannedCount > 0 ? (completedCount / plannedCount) * 100 : 0;

    const goals = dailyGoals
      .filter((g) => isGoalActiveOnDate(g, meta.date))
      .map((g) =>
        computeGoalProgressForDate(
          g,
          meta.date,
          dailyTasks,
          studySessions,
          derivedTopics,
          derivedTopicsById
        )
      );

    return {
      ...meta,
      tasks: dayTasks,
      plannedCount,
      completedCount,
      inProgressCount,
      pendingCount,
      completionPct,
      goals,
      goalsAchieved: goals.filter((g) => g.isAchieved).length,
    };
  });

  const plannedTasks = days.reduce((s, d) => s + d.plannedCount, 0);
  const completedTasks = days.reduce((s, d) => s + d.completedCount, 0);
  const inProgressTasks = days.reduce((s, d) => s + d.inProgressCount, 0);
  const pendingTasks = days.reduce((s, d) => s + d.pendingCount, 0);
  const completionPct = plannedTasks > 0 ? (completedTasks / plannedTasks) * 100 : 0;

  return {
    startDate,
    endDate,
    days,
    plannedTasks,
    completedTasks,
    inProgressTasks,
    pendingTasks,
    completionPct,
  };
}
