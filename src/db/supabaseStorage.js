import { SdePrepDatabase, buildInitialSeedState, createDexieStorage } from './storage';

const PAGE_SIZE = 1000;
const CHUNK_SIZE = 500;
const CLOUD_TIMEOUT_MS = 12000;

function withTimeout(promise, ms = CLOUD_TIMEOUT_MS, label = 'Cloud request timed out') {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(label)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

async function fetchAllPaginated(supabase, table, userId, columns = '*', orderCols = []) {
  const buildQuery = (from, to, withCount = false) => {
    let query = supabase
      .from(table)
      .select(columns, withCount ? { count: 'exact' } : undefined)
      .eq('user_id', userId);

    for (const col of orderCols) {
      query = query.order(col, { ascending: true });
    }
    return query.range(from, to);
  };

  const first = await withTimeout(buildQuery(0, PAGE_SIZE - 1, true));
  if (first.error) throw first.error;
  const rows = [...(first.data || [])];
  if (rows.length < PAGE_SIZE) return rows;

  const total = typeof first.count === 'number' ? first.count : 0;
  if (total > PAGE_SIZE) {
    const pageRequests = [];
    for (let from = PAGE_SIZE; from < total; from += PAGE_SIZE) {
      pageRequests.push(withTimeout(buildQuery(from, from + PAGE_SIZE - 1, false)));
    }
    const pages = await Promise.all(pageRequests);
    for (const page of pages) {
      if (page.error) throw page.error;
      if (page.data?.length) rows.push(...page.data);
    }
    return rows;
  }

  for (let from = PAGE_SIZE; ; from += PAGE_SIZE) {
    const next = await withTimeout(buildQuery(from, from + PAGE_SIZE - 1, false));
    if (next.error) throw next.error;
    if (!next.data?.length) break;
    rows.push(...next.data);
    if (next.data.length < PAGE_SIZE) break;
  }
  return rows;
}

async function upsertInChunks(supabase, table, rows, onConflict) {
  if (!rows.length) return;
  const tasks = [];
  for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
    const chunk = rows.slice(i, i + CHUNK_SIZE);
    tasks.push(
      supabase.from(table).upsert(chunk, { onConflict }).then(({ error }) => {
        if (error) throw error;
      })
    );
  }
  await Promise.all(tasks);
}

async function deleteIdsInChunks(supabase, table, userId, idCol, ids) {
  if (!ids.length) return;
  const tasks = [];
  for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
    const chunk = ids.slice(i, i + CHUNK_SIZE);
    tasks.push(
      supabase
        .from(table)
        .delete()
        .eq('user_id', userId)
        .in(idCol, chunk)
        .then(({ error }) => {
          if (error) throw error;
        })
    );
  }
  await Promise.all(tasks);
}

function toSubjectRow(userId, subject) {
  return {
    user_id: userId,
    id: subject.id,
    sort_order: subject.order ?? 0,
    archived: Boolean(subject.archived),
    data: subject,
    updated_at: new Date().toISOString(),
  };
}

function toTopicRow(userId, topic) {
  return {
    user_id: userId,
    id: topic.id,
    subject_id: topic.subjectId || '',
    sort_order: topic.order ?? 0,
    data: topic,
    updated_at: new Date().toISOString(),
  };
}

function toWeeklyRow(userId, week) {
  return {
    user_id: userId,
    week_number: week.weekNumber,
    data: week,
    updated_at: new Date().toISOString(),
  };
}

function toDailyTaskRow(userId, task) {
  return {
    user_id: userId,
    id: task.id,
    date: task.date || '',
    data: task,
    updated_at: new Date().toISOString(),
  };
}

function toDailyGoalRow(userId, goal) {
  return {
    user_id: userId,
    id: goal.id,
    data: goal,
    updated_at: new Date().toISOString(),
  };
}

function toStudySessionRow(userId, session) {
  return {
    user_id: userId,
    id: session.id,
    date: session.date || '',
    data: session,
    updated_at: new Date().toISOString(),
  };
}

function flattenConsistency(userId, consistency) {
  const rows = [];
  for (const [subjectId, datesMap] of Object.entries(consistency || {})) {
    for (const [date, completed] of Object.entries(datesMap || {})) {
      if (completed) {
        rows.push({
          user_id: userId,
          subject_id: subjectId,
          date,
          completed: true,
          updated_at: new Date().toISOString(),
        });
      }
    }
  }
  return rows;
}

function snapshotsMatch(a, b) {
  if (!a || !b) return false;
  if (
    a.subjects?.length !== b.subjects?.length ||
    a.topics?.length !== b.topics?.length ||
    a.weeklyPlan?.length !== b.weeklyPlan?.length ||
    (a.dailyTasks?.length || 0) !== (b.dailyTasks?.length || 0) ||
    (a.dailyGoals?.length || 0) !== (b.dailyGoals?.length || 0) ||
    (a.studySessions?.length || 0) !== (b.studySessions?.length || 0)
  ) {
    return false;
  }
  try {
    return (
      JSON.stringify(a.settings) === JSON.stringify(b.settings) &&
      JSON.stringify(a.consistency) === JSON.stringify(b.consistency) &&
      JSON.stringify(a.subjects) === JSON.stringify(b.subjects) &&
      JSON.stringify(a.topics) === JSON.stringify(b.topics) &&
      JSON.stringify(a.weeklyPlan) === JSON.stringify(b.weeklyPlan) &&
      JSON.stringify(a.dailyTasks || []) === JSON.stringify(b.dailyTasks || []) &&
      JSON.stringify(a.dailyGoals || []) === JSON.stringify(b.dailyGoals || []) &&
      JSON.stringify(a.studySessions || []) === JSON.stringify(b.studySessions || [])
    );
  } catch {
    return false;
  }
}

/**
 * Hybrid IndexedDB + Supabase cloud storage adapter.
 * Uses instant local-first boot when cached locally and syncs with Supabase in the background.
 */
export function createHybridCloudStorage(userId, supabase, onSyncStatus = () => {}, options = {}) {
  const dbInstance = new SdePrepDatabase(`SdePrepTrackerDB_${userId}`);
  const local = createDexieStorage(dbInstance);
  const { onRemoteData } = options;

  let queue = Promise.resolve();
  let dirtyPending = false;
  let activeOps = 0;
  let localMutationSeq = 0;

  const emitStatus = (state, message = '') => {
    onSyncStatus({ state, message, dirty: dirtyPending, updatedAt: new Date().toISOString() });
  };

  async function pushSnapshotToCloud(data, { skipDeleteCheck = false } = {}) {
    const now = new Date().toISOString();
    const { error: settingsErr } = await withTimeout(
      supabase.from('tracker_settings').upsert(
        {
          user_id: userId,
          settings: { id: 'default', ...data.settings },
          updated_at: now,
        },
        { onConflict: 'user_id' }
      )
    );
    if (settingsErr) throw settingsErr;

    const subjectRows = (data.subjects || []).map((s) => toSubjectRow(userId, s));
    const topicRows = (data.topics || []).map((t) => toTopicRow(userId, t));
    const weekRows = (data.weeklyPlan || []).map((w) => toWeeklyRow(userId, w));
    const consistencyRows = flattenConsistency(userId, data.consistency);
    const taskRows = (data.dailyTasks || []).map((t) => toDailyTaskRow(userId, t));
    const goalRows = (data.dailyGoals || []).map((g) => toDailyGoalRow(userId, g));
    const sessionRows = (data.studySessions || []).map((s) => toStudySessionRow(userId, s));

    await Promise.all([
      upsertInChunks(supabase, 'tracker_subjects', subjectRows, 'user_id,id'),
      upsertInChunks(supabase, 'tracker_topics', topicRows, 'user_id,id'),
      upsertInChunks(supabase, 'tracker_weekly_plan', weekRows, 'user_id,week_number'),
      upsertInChunks(supabase, 'tracker_consistency', consistencyRows, 'user_id,subject_id,date'),
      upsertInChunks(supabase, 'tracker_daily_tasks', taskRows, 'user_id,id'),
      upsertInChunks(supabase, 'tracker_daily_goals', goalRows, 'user_id,id'),
      upsertInChunks(supabase, 'tracker_study_sessions', sessionRows, 'user_id,id'),
    ]);

    if (skipDeleteCheck) return;

    const [existingSubjects, existingTopics, existingTasks, existingGoals, existingSessions, existingConsistency] =
      await Promise.all([
        fetchAllPaginated(supabase, 'tracker_subjects', userId, 'id', ['id']),
        fetchAllPaginated(supabase, 'tracker_topics', userId, 'id', ['id']),
        fetchAllPaginated(supabase, 'tracker_daily_tasks', userId, 'id', ['id']),
        fetchAllPaginated(supabase, 'tracker_daily_goals', userId, 'id', ['id']),
        fetchAllPaginated(supabase, 'tracker_study_sessions', userId, 'id', ['id']),
        fetchAllPaginated(supabase, 'tracker_consistency', userId, 'subject_id,date', ['subject_id', 'date']),
      ]);

    const subjectIdSet = new Set((data.subjects || []).map((s) => s.id));
    const topicIdSet = new Set((data.topics || []).map((t) => t.id));
    const taskIdSet = new Set((data.dailyTasks || []).map((t) => t.id));
    const goalIdSet = new Set((data.dailyGoals || []).map((g) => g.id));
    const sessionIdSet = new Set((data.studySessions || []).map((s) => s.id));
    const consistencyKeySet = new Set(consistencyRows.map((c) => `${c.subject_id}::${c.date}`));

    await Promise.all([
      deleteIdsInChunks(
        supabase,
        'tracker_subjects',
        userId,
        'id',
        existingSubjects.map((r) => r.id).filter((id) => !subjectIdSet.has(id))
      ),
      deleteIdsInChunks(
        supabase,
        'tracker_topics',
        userId,
        'id',
        existingTopics.map((r) => r.id).filter((id) => !topicIdSet.has(id))
      ),
      deleteIdsInChunks(
        supabase,
        'tracker_daily_tasks',
        userId,
        'id',
        existingTasks.map((r) => r.id).filter((id) => !taskIdSet.has(id))
      ),
      deleteIdsInChunks(
        supabase,
        'tracker_daily_goals',
        userId,
        'id',
        existingGoals.map((r) => r.id).filter((id) => !goalIdSet.has(id))
      ),
      deleteIdsInChunks(
        supabase,
        'tracker_study_sessions',
        userId,
        'id',
        existingSessions.map((r) => r.id).filter((id) => !sessionIdSet.has(id))
      ),
    ]);

    const staleConsistency = existingConsistency.filter(
      (r) => !consistencyKeySet.has(`${r.subject_id}::${r.date}`)
    );
    for (const row of staleConsistency) {
      const { error } = await supabase
        .from('tracker_consistency')
        .delete()
        .eq('user_id', userId)
        .eq('subject_id', row.subject_id)
        .eq('date', row.date);
      if (error) throw error;
    }
  }

  function runCloudOp(fn) {
    queue = queue.then(async () => {
      activeOps += 1;
      emitStatus('syncing', 'Saving to cloud…');
      try {
        if (dirtyPending) {
          const snapshot = await local.loadOrInitialize();
          await pushSnapshotToCloud(snapshot);
          dirtyPending = false;
        }
        await fn();
        if (activeOps === 1) emitStatus('synced', 'Saved to cloud');
      } catch (err) {
        dirtyPending = true;
        const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
        emitStatus(
          offline ? 'offline' : 'error',
          offline ? 'Offline — cached locally' : err?.message || 'Cloud sync paused (saved locally)'
        );
      } finally {
        activeOps = Math.max(0, activeOps - 1);
      }
    });
    return queue;
  }

  async function fetchCloudSnapshotOnly() {
    const { data: settingsRow, error: settingsErr } = await withTimeout(
      supabase
        .from('tracker_settings')
        .select('settings')
        .eq('user_id', userId)
        .maybeSingle()
    );

    if (settingsErr) throw settingsErr;
    if (!settingsRow) return null;

    const [
      subjectRows,
      topicRows,
      weekRows,
      consistencyRows,
      taskRows,
      goalRows,
      sessionRows,
    ] = await Promise.all([
      fetchAllPaginated(supabase, 'tracker_subjects', userId, 'data', ['sort_order', 'id']),
      fetchAllPaginated(supabase, 'tracker_topics', userId, 'data', ['sort_order', 'id']),
      fetchAllPaginated(supabase, 'tracker_weekly_plan', userId, 'data', ['week_number']),
      fetchAllPaginated(supabase, 'tracker_consistency', userId, 'subject_id,date,completed', ['subject_id', 'date']),
      fetchAllPaginated(supabase, 'tracker_daily_tasks', userId, 'data', ['date', 'id']),
      fetchAllPaginated(supabase, 'tracker_daily_goals', userId, 'data', ['id']),
      fetchAllPaginated(supabase, 'tracker_study_sessions', userId, 'data', ['date', 'id']),
    ]);

    const consistency = {};
    for (const row of consistencyRows) {
      if (row.completed) {
        if (!consistency[row.subject_id]) consistency[row.subject_id] = {};
        consistency[row.subject_id][row.date] = true;
      }
    }

    const fallback = buildInitialSeedState();
    const subjects = subjectRows.map((r) => r.data).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const topics = topicRows.map((r) => r.data).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const weeklyPlan = weekRows.map((r) => r.data).sort((a, b) => a.weekNumber - b.weekNumber);
    const dailyTasks = taskRows.map((r) => r.data).sort((a, b) => (a.order || 0) - (b.order || 0));
    const dailyGoals = goalRows
      .map((r) => r.data)
      .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
    const studySessions = sessionRows
      .map((r) => r.data)
      .sort(
        (a, b) =>
          (b.date || '').localeCompare(a.date || '') ||
          String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
      );

    return {
      settings: settingsRow.settings || fallback.settings,
      subjects: subjects.length ? subjects : fallback.subjects,
      topics: topics.length ? topics : fallback.topics,
      weeklyPlan: weeklyPlan.length ? weeklyPlan : fallback.weeklyPlan,
      consistency,
      dailyTasks,
      dailyGoals,
      studySessions,
    };
  }

  async function syncInBackground(localSnapshot) {
    emitStatus('syncing', 'Syncing with cloud…');
    const seqAtStart = localMutationSeq;
    try {
      await queue;
      const cloudData = await fetchCloudSnapshotOnly();
      if (!cloudData) {
        runCloudOp(() => pushSnapshotToCloud(localSnapshot, { skipDeleteCheck: true }));
        return;
      }
      if (localMutationSeq === seqAtStart && !snapshotsMatch(localSnapshot, cloudData)) {
        await local.replaceAllData(cloudData);
        onRemoteData?.(cloudData);
      }
      dirtyPending = false;
      emitStatus('synced', 'Saved to cloud');
    } catch (err) {
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      emitStatus(
        offline ? 'offline' : 'error',
        offline ? 'Offline — cached locally' : err?.message || 'Using local cache'
      );
    }
  }

  return {
    db: dbInstance,

    close() {
      dbInstance.close();
    },

    async hasLocalCache() {
      try {
        const initialized = await dbInstance.meta.get('initialized');
        const subjectCount = await dbInstance.subjects.count();
        return Boolean(initialized && subjectCount > 0);
      } catch {
        return false;
      }
    },

    async syncNow() {
      emitStatus('syncing', 'Syncing with cloud…');
      try {
        if (dirtyPending) {
          const snapshot = await local.loadOrInitialize();
          await pushSnapshotToCloud(snapshot);
          dirtyPending = false;
        } else {
          await queue;
          const seqAtStart = localMutationSeq;
          const cloudData = await fetchCloudSnapshotOnly();
          if (cloudData && localMutationSeq === seqAtStart) {
            const localData = await local.loadOrInitialize();
            if (!snapshotsMatch(localData, cloudData)) {
              await local.replaceAllData(cloudData);
              onRemoteData?.(cloudData);
            }
          }
        }
        emitStatus('synced', 'Saved to cloud');
        return true;
      } catch (err) {
        emitStatus('error', err?.message || 'Could not sync with cloud');
        return false;
      }
    },

    async loadOrInitialize() {
      // Fast path: boot instantaneously from user's local IndexedDB cache when present
      if (await this.hasLocalCache()) {
        const localData = await local.loadOrInitialize();
        syncInBackground(localData);
        return localData;
      }

      // First visit on this browser: check cloud once, or boot immediately on seed for brand new users
      emitStatus('syncing', 'Loading your account…');
      try {
        const cloudData = await fetchCloudSnapshotOnly();
        if (cloudData) {
          await local.replaceAllData(cloudData);
          dirtyPending = false;
          emitStatus('synced', 'Saved to cloud');
          return cloudData;
        }

        const seed = buildInitialSeedState();
        await local.replaceAllData(seed);
        runCloudOp(() => pushSnapshotToCloud(seed, { skipDeleteCheck: true }));
        return seed;
      } catch (err) {
        const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
        emitStatus(
          offline ? 'offline' : 'error',
          offline ? 'Offline — loaded local cache' : err?.message || 'Loaded local cache'
        );
        return local.loadOrInitialize();
      }
    },

    async replaceAllData(data) {
      localMutationSeq += 1;
      await local.replaceAllData(data);
      await runCloudOp(() => pushSnapshotToCloud(data));
    },

    async saveSettings(settings) {
      localMutationSeq += 1;
      await local.saveSettings(settings);
      runCloudOp(async () => {
        const { error } = await supabase.from('tracker_settings').upsert(
          {
            user_id: userId,
            settings: { id: 'default', ...settings },
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        );
        if (error) throw error;
      });
    },

    async saveSubject(subject) {
      localMutationSeq += 1;
      await local.saveSubject(subject);
      runCloudOp(async () => {
        const { error } = await supabase
          .from('tracker_subjects')
          .upsert(toSubjectRow(userId, subject), { onConflict: 'user_id,id' });
        if (error) throw error;
      });
    },

    async saveSubjects(subjects) {
      localMutationSeq += 1;
      await local.saveSubjects(subjects);
      if (!subjects.length) return;
      runCloudOp(() =>
        upsertInChunks(
          supabase,
          'tracker_subjects',
          subjects.map((s) => toSubjectRow(userId, s)),
          'user_id,id'
        )
      );
    },

    async deleteSubject(subjectId) {
      localMutationSeq += 1;
      await local.deleteSubject(subjectId);
      runCloudOp(async () => {
        const [e1, e2, e3] = await Promise.all([
          supabase.from('tracker_subjects').delete().eq('user_id', userId).eq('id', subjectId),
          supabase.from('tracker_topics').delete().eq('user_id', userId).eq('subject_id', subjectId),
          supabase.from('tracker_consistency').delete().eq('user_id', userId).eq('subject_id', subjectId),
        ]);
        if (e1.error) throw e1.error;
        if (e2.error) throw e2.error;
        if (e3.error) throw e3.error;
      });
    },

    async saveTopic(topic) {
      localMutationSeq += 1;
      await local.saveTopic(topic);
      runCloudOp(async () => {
        const { error } = await supabase
          .from('tracker_topics')
          .upsert(toTopicRow(userId, topic), { onConflict: 'user_id,id' });
        if (error) throw error;
      });
    },

    async saveTopics(topics) {
      localMutationSeq += 1;
      await local.saveTopics(topics);
      if (!topics.length) return;
      runCloudOp(() =>
        upsertInChunks(
          supabase,
          'tracker_topics',
          topics.map((t) => toTopicRow(userId, t)),
          'user_id,id'
        )
      );
    },

    async deleteTopics(topicIds) {
      localMutationSeq += 1;
      await local.deleteTopics(topicIds);
      if (!topicIds.length) return;
      runCloudOp(() => deleteIdsInChunks(supabase, 'tracker_topics', userId, 'id', topicIds));
    },

    async saveWeeklyPlan(weeks) {
      localMutationSeq += 1;
      await local.saveWeeklyPlan(weeks);
      if (!weeks.length) return;
      runCloudOp(() =>
        upsertInChunks(
          supabase,
          'tracker_weekly_plan',
          weeks.map((w) => toWeeklyRow(userId, w)),
          'user_id,week_number'
        )
      );
    },

    async setConsistencyDay(subjectId, date, completed) {
      localMutationSeq += 1;
      await local.setConsistencyDay(subjectId, date, completed);
      runCloudOp(async () => {
        if (completed) {
          const { error } = await supabase.from('tracker_consistency').upsert(
            {
              user_id: userId,
              subject_id: subjectId,
              date,
              completed: true,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id,subject_id,date' }
          );
          if (error) throw error;
        } else {
          const { error } = await supabase
            .from('tracker_consistency')
            .delete()
            .eq('user_id', userId)
            .eq('subject_id', subjectId)
            .eq('date', date);
          if (error) throw error;
        }
      });
    },

    async saveDailyTask(task) {
      localMutationSeq += 1;
      await local.saveDailyTask(task);
      runCloudOp(async () => {
        const { error } = await supabase
          .from('tracker_daily_tasks')
          .upsert(toDailyTaskRow(userId, task), { onConflict: 'user_id,id' });
        if (error) throw error;
      });
    },

    async saveDailyTasks(tasks) {
      localMutationSeq += 1;
      await local.saveDailyTasks(tasks);
      if (!tasks.length) return;
      runCloudOp(() =>
        upsertInChunks(
          supabase,
          'tracker_daily_tasks',
          tasks.map((t) => toDailyTaskRow(userId, t)),
          'user_id,id'
        )
      );
    },

    async deleteDailyTasks(taskIds) {
      localMutationSeq += 1;
      await local.deleteDailyTasks(taskIds);
      if (!taskIds.length) return;
      runCloudOp(() => deleteIdsInChunks(supabase, 'tracker_daily_tasks', userId, 'id', taskIds));
    },

    async saveDailyGoal(goal) {
      localMutationSeq += 1;
      await local.saveDailyGoal(goal);
      runCloudOp(async () => {
        const { error } = await supabase
          .from('tracker_daily_goals')
          .upsert(toDailyGoalRow(userId, goal), { onConflict: 'user_id,id' });
        if (error) throw error;
      });
    },

    async deleteDailyGoal(goalId) {
      localMutationSeq += 1;
      await local.deleteDailyGoal(goalId);
      runCloudOp(async () => {
        const { error } = await supabase
          .from('tracker_daily_goals')
          .delete()
          .eq('user_id', userId)
          .eq('id', goalId);
        if (error) throw error;
      });
    },

    async saveStudySession(session) {
      localMutationSeq += 1;
      await local.saveStudySession(session);
      runCloudOp(async () => {
        const { error } = await supabase
          .from('tracker_study_sessions')
          .upsert(toStudySessionRow(userId, session), { onConflict: 'user_id,id' });
        if (error) throw error;
      });
    },

    async deleteStudySession(sessionId) {
      localMutationSeq += 1;
      await local.deleteStudySession(sessionId);
      runCloudOp(async () => {
        const { error } = await supabase
          .from('tracker_study_sessions')
          .delete()
          .eq('user_id', userId)
          .eq('id', sessionId);
        if (error) throw error;
      });
    },
  };
}
