import Dexie from 'dexie';
import seedWorkbook from '../data/seedWorkbook.json';
import { getTodayISO } from '../domain/calculations';

export class SdePrepDatabase extends Dexie {
  constructor(name = 'SdePrepTrackerDB') {
    super(name);
    this.version(1).stores({
      meta: 'key',
      settings: 'id',
      subjects: 'id, order, archived',
      topics: 'id, subjectId, module, plannedWeek, archived, order',
      weeklyPlan: 'weekNumber',
      consistency: '[subjectId+date], subjectId, date',
    });
    this.version(2).stores({
      meta: 'key',
      settings: 'id',
      subjects: 'id, order, archived',
      topics: 'id, subjectId, module, plannedWeek, archived, order',
      weeklyPlan: 'weekNumber',
      consistency: '[subjectId+date], subjectId, date',
      dailyTasks: 'id, date, weekNumber, topicId, subjectId, status, goalId, order',
      dailyGoals: 'id, date, subjectId, module, recurrence, goalMode',
      studySessions: 'id, date, subjectId, activityType, completionStatus',
    });
  }
}

export function buildInitialSeedState(today = getTodayISO()) {
  return {
    settings: {
      id: 'default',
      planStartDate: seedWorkbook.settings.planStartDate,
      consistencyStartDate: today,
      learningLevels: seedWorkbook.settings.learningLevels,
    },
    subjects: seedWorkbook.subjects.map((s) => ({ ...s })),
    topics: seedWorkbook.topics.map((t) => ({ ...t })),
    weeklyPlan: seedWorkbook.weeklyPlan.map(({ targetHours, actualHours, ...rest }) => ({ ...rest })),
    consistency: {},
    dailyTasks: [],
    dailyGoals: [],
    studySessions: [],
  };
}

/**
 * Storage abstraction backed by Dexie.js (IndexedDB).
 * Can be swapped for an HTTP/backend adapter without changing store or UI logic.
 */
export function createDexieStorage(dbInstance = new SdePrepDatabase()) {
  return {
    db: dbInstance,

    async loadOrInitialize() {
      const initialized = await dbInstance.meta.get('initialized');
      const subjectCount = await dbInstance.subjects.count();

      if (!initialized || subjectCount === 0) {
        const seed = buildInitialSeedState();
        await this.replaceAllData(seed);
        return seed;
      }

      const [
        settingsRow,
        subjects,
        topics,
        weeklyPlan,
        consistencyRows,
        dailyTasks,
        dailyGoals,
        studySessions,
      ] = await Promise.all([
        dbInstance.settings.get('default'),
        dbInstance.subjects.orderBy('order').toArray(),
        dbInstance.topics.toArray(),
        dbInstance.weeklyPlan.orderBy('weekNumber').toArray(),
        dbInstance.consistency.toArray(),
        dbInstance.dailyTasks.toArray(),
        dbInstance.dailyGoals.toArray(),
        dbInstance.studySessions.toArray(),
      ]);

      const consistency = {};
      for (const row of consistencyRows) {
        if (row.completed) {
          if (!consistency[row.subjectId]) consistency[row.subjectId] = {};
          consistency[row.subjectId][row.date] = true;
        }
      }

      const fallback = buildInitialSeedState();
      return {
        settings: settingsRow || fallback.settings,
        subjects: subjects.length ? subjects : fallback.subjects,
        topics: topics.sort((a, b) => a.order - b.order),
        weeklyPlan: weeklyPlan.length ? weeklyPlan : fallback.weeklyPlan,
        consistency,
        dailyTasks: dailyTasks.sort((a, b) => (a.order || 0) - (b.order || 0)),
        dailyGoals: dailyGoals.sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || ''))),
        studySessions: studySessions.sort((a, b) =>
          (b.date || '').localeCompare(a.date || '') ||
          String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
        ),
      };
    },

    async replaceAllData(data) {
      const consistencyRows = [];
      for (const [subjectId, datesMap] of Object.entries(data.consistency || {})) {
        for (const [date, completed] of Object.entries(datesMap || {})) {
          if (completed) {
            consistencyRows.push({ subjectId, date, completed: true });
          }
        }
      }

      await dbInstance.transaction(
        'rw',
        [
          dbInstance.meta,
          dbInstance.settings,
          dbInstance.subjects,
          dbInstance.topics,
          dbInstance.weeklyPlan,
          dbInstance.consistency,
          dbInstance.dailyTasks,
          dbInstance.dailyGoals,
          dbInstance.studySessions,
        ],
        async () => {
          await Promise.all([
            dbInstance.settings.clear(),
            dbInstance.subjects.clear(),
            dbInstance.topics.clear(),
            dbInstance.weeklyPlan.clear(),
            dbInstance.consistency.clear(),
            dbInstance.dailyTasks.clear(),
            dbInstance.dailyGoals.clear(),
            dbInstance.studySessions.clear(),
          ]);

          await dbInstance.settings.put({ id: 'default', ...data.settings });
          if (data.subjects?.length) await dbInstance.subjects.bulkPut(data.subjects);
          if (data.topics?.length) await dbInstance.topics.bulkPut(data.topics);
          if (data.weeklyPlan?.length) await dbInstance.weeklyPlan.bulkPut(data.weeklyPlan);
          if (consistencyRows.length) await dbInstance.consistency.bulkPut(consistencyRows);
          if (data.dailyTasks?.length) await dbInstance.dailyTasks.bulkPut(data.dailyTasks);
          if (data.dailyGoals?.length) await dbInstance.dailyGoals.bulkPut(data.dailyGoals);
          if (data.studySessions?.length) await dbInstance.studySessions.bulkPut(data.studySessions);
          await dbInstance.meta.put({ key: 'initialized', value: true, updatedAt: new Date().toISOString() });
        }
      );
    },

    async saveSettings(settings) {
      await dbInstance.settings.put({ id: 'default', ...settings });
    },

    async saveSubject(subject) {
      await dbInstance.subjects.put(subject);
    },

    async saveSubjects(subjects) {
      if (subjects.length) await dbInstance.subjects.bulkPut(subjects);
    },

    async deleteSubject(subjectId) {
      await dbInstance.transaction('rw', [dbInstance.subjects, dbInstance.topics, dbInstance.consistency], async () => {
        await dbInstance.subjects.delete(subjectId);
        await dbInstance.topics.where('subjectId').equals(subjectId).delete();
        await dbInstance.consistency.where('subjectId').equals(subjectId).delete();
      });
    },

    async saveTopic(topic) {
      await dbInstance.topics.put(topic);
    },

    async saveTopics(topics) {
      if (topics.length) await dbInstance.topics.bulkPut(topics);
    },

    async deleteTopics(topicIds) {
      if (topicIds.length) await dbInstance.topics.bulkDelete(topicIds);
    },

    async saveWeeklyPlan(weeks) {
      if (weeks.length) await dbInstance.weeklyPlan.bulkPut(weeks);
    },

    async setConsistencyDay(subjectId, date, completed) {
      if (completed) {
        await dbInstance.consistency.put({ subjectId, date, completed: true });
      } else {
        await dbInstance.consistency.delete([subjectId, date]);
      }
    },

    async saveDailyTask(task) {
      await dbInstance.dailyTasks.put(task);
    },

    async saveDailyTasks(tasks) {
      if (tasks.length) await dbInstance.dailyTasks.bulkPut(tasks);
    },

    async deleteDailyTasks(taskIds) {
      if (taskIds.length) await dbInstance.dailyTasks.bulkDelete(taskIds);
    },

    async saveDailyGoal(goal) {
      await dbInstance.dailyGoals.put(goal);
    },

    async deleteDailyGoal(goalId) {
      await dbInstance.dailyGoals.delete(goalId);
    },

    async saveStudySession(session) {
      await dbInstance.studySessions.put(session);
    },

    async deleteStudySession(sessionId) {
      await dbInstance.studySessions.delete(sessionId);
    },
  };
}

export async function hasLegacyLocalTrackerData() {
  if (typeof indexedDB === 'undefined') return false;
  const legacyDb = new SdePrepDatabase('SdePrepTrackerDB');
  try {
    const initialized = await legacyDb.meta.get('initialized');
    const topicCount = await legacyDb.topics.count();
    return Boolean(initialized && topicCount > 0);
  } catch {
    return false;
  } finally {
    legacyDb.close();
  }
}

export async function readLegacyLocalTrackerData() {
  const legacyDb = new SdePrepDatabase('SdePrepTrackerDB');
  try {
    const legacyStorage = createDexieStorage(legacyDb);
    return await legacyStorage.loadOrInitialize();
  } finally {
    legacyDb.close();
  }
}

export const defaultStorage = createDexieStorage();
