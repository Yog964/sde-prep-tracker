import { useMemo } from 'react';
import { usePrepStore } from './usePrepStore';
import {
  computeConsistencySummary,
  computeDailyStudyMetrics,
  computeDashboardMetrics,
  computeTopicDerived,
  computeWeeklyPlanMetrics,
  getTodayISO,
} from '../domain/calculations';

export function useDerivedData() {
  const settings = usePrepStore((s) => s.settings);
  const subjects = usePrepStore((s) => s.subjects);
  const topics = usePrepStore((s) => s.topics);
  const weeklyPlan = usePrepStore((s) => s.weeklyPlan);
  const consistency = usePrepStore((s) => s.consistency);
  const dailyTasks = usePrepStore((s) => s.dailyTasks);
  const dailyGoals = usePrepStore((s) => s.dailyGoals);
  const studySessions = usePrepStore((s) => s.studySessions);

  const today = getTodayISO();

  const subjectsById = useMemo(() => {
    const map = new Map();
    for (const s of subjects) map.set(s.id, s);
    return map;
  }, [subjects]);

  const sortedSubjects = useMemo(
    () => [...subjects].sort((a, b) => a.order - b.order),
    [subjects]
  );

  const activeSubjects = useMemo(
    () => sortedSubjects.filter((s) => !s.archived),
    [sortedSubjects]
  );

  const derivedTopics = useMemo(
    () => topics.map((t) => computeTopicDerived(t, settings, today)),
    [topics, settings, today]
  );

  const derivedTopicsById = useMemo(() => {
    const map = new Map();
    for (const t of derivedTopics) map.set(t.id, t);
    return map;
  }, [derivedTopics]);

  const dashboardMetrics = useMemo(
    () => computeDashboardMetrics(sortedSubjects, derivedTopics),
    [sortedSubjects, derivedTopics]
  );

  const weeklyMetrics = useMemo(
    () =>
      computeWeeklyPlanMetrics(
        weeklyPlan,
        derivedTopics,
        sortedSubjects,
        settings.planStartDate,
        dailyTasks
      ),
    [weeklyPlan, derivedTopics, sortedSubjects, settings.planStartDate, dailyTasks]
  );

  const consistencySummary = useMemo(
    () => computeConsistencySummary(consistency, sortedSubjects, today),
    [consistency, sortedSubjects, today]
  );

  const todayStudyMetrics = useMemo(
    () =>
      computeDailyStudyMetrics(
        today,
        dailyTasks,
        dailyGoals,
        studySessions,
        derivedTopics,
        derivedTopicsById,
        subjectsById
      ),
    [today, dailyTasks, dailyGoals, studySessions, derivedTopics, derivedTopicsById, subjectsById]
  );

  return {
    today,
    settings,
    subjects: sortedSubjects,
    activeSubjects,
    subjectsById,
    derivedTopics,
    derivedTopicsById,
    dashboardMetrics,
    weeklyMetrics,
    consistency,
    consistencySummary,
    dailyTasks,
    dailyGoals,
    studySessions,
    todayStudyMetrics,
  };
}
