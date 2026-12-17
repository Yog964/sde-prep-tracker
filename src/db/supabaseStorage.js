import { SdePrepDatabase, buildInitialSeedState, createDexieStorage } from './storage';

const PAGE_SIZE = 1000;
const CHUNK_SIZE = 500;

async function fetchAllPaginated(supabase, table, userId, columns = '*', orderCols = []) {
  const rows = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    let query = supabase
      .from(table)
      .select(columns)
      .eq('user_id', userId)
      .range(from, from + PAGE_SIZE - 1);

    for (const col of orderCols) {
      query = query.order(col, { ascending: true });
    }

    const { data, error } = await query;
    if (error) throw error;
    if (!data?.length) break;
    rows.push(...data);
    if (data.length < PAGE_SIZE) break;
  }
  return rows;
}

async function upsertInChunks(supabase, table, rows, onConflict) {
  if (!rows.length) return;
  for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
    const chunk = rows.slice(i, i + CHUNK_SIZE);
    const { error } = await supabase.from(table).upsert(chunk, { onConflict });
    if (error) throw error;
  }
}

async function deleteIdsInChunks(supabase, table, userId, idCol, ids) {
  if (!ids.length) return;
  for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
    const chunk = ids.slice(i, i + CHUNK_SIZE);
    const { error } = await supabase
      .from(table)
      .delete()
      .eq('user_id', userId)
      .in(idCol, chunk);
    if (error) throw error;
  }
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

/**
 * Hybrid IndexedDB + Supabase cloud storage adapter.
 * Writes locally immediately for instant responsiveness and syncs reliably to Supabase.
 */
export function createHybridCloudStorage(userId, supabase, onSyncStatus = () => {}) {
  const dbInstance = new SdePrepDatabase(`SdePrepTrackerDB_${userId}`);
  const local = createDexieStorage(dbInstance);

  let queue = Promise.resolve();
  let dirtyPending = false;
  let activeOps = 0;

  const emitStatus = (state, message = '') => {
    onSyncStatus({ state, message, dirty: dirtyPending, updatedAt: new Date().toISOString() });
  };

  async function pushSnapshotToCloud(data) {
    const now = new Date().toISOString();
    const { error: settingsErr } = await supabase.from('tracker_settings').upsert(
      {
        user_id: userId,
        settings: { id: 'default', ...data.settings },
        updated_at: now,
      },
      { onConflict: 'user_id' }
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

    // Remove rows that no longer exist in snapshot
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

  async function fetchCloudState() {
    const { data: settingsRow, error: settingsErr } = await supabase
      .from('tracker_settings')
      .select('settings')
      .eq('user_id', userId)
      .maybeSingle();

    if (settingsErr) throw settingsErr;

    if (!settingsRow) {
      const seed = buildInitialSeedState();
      await local.replaceAllData(seed);
      await pushSnapshotToCloud(seed);
      return seed;
    }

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

    const cloudData = {
      settings: settingsRow.settings || fallback.settings,
      subjects: subjects.length ? subjects : fallback.subjects,
      topics: topics.length ? topics : fallback.topics,
      weeklyPlan: weeklyPlan.length ? weeklyPlan : fallback.weeklyPlan,
      consistency,
      dailyTasks,
      dailyGoals,
      studySessions,
    };

    await local.replaceAllData(cloudData);
    return cloudData;
  }

  return {
    db: dbInstance,

    close() {
      dbInstance.close();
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
        }
        emitStatus('synced', 'Saved to cloud');
        return true;
      } catch (err) {
        emitStatus('error', err?.message || 'Could not sync with cloud');
        return false;
      }
    },

    async loadOrInitialize() {
      emitStatus('syncing', 'Loading your account…');
      try {
        const data = await fetchCloudState();
        dirtyPending = false;
        emitStatus('synced', 'Saved to cloud');
        return data;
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
      await local.replaceAllData(data);
      await runCloudOp(() => pushSnapshotToCloud(data));
    },

    async saveSettings(settings) {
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
      await local.saveSubject(subject);
      runCloudOp(async () => {
        const { error } = await supabase
          .from('tracker_subjects')
          .upsert(toSubjectRow(userId, subject), { onConflict: 'user_id,id' });
        if (error) throw error;
      });
    },

    async saveSubjects(subjects) {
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
      await local.saveTopic(topic);
      runCloudOp(async () => {
        const { error } = await supabase
          .from('tracker_topics')
          .upsert(toTopicRow(userId, topic), { onConflict: 'user_id,id' });
        if (error) throw error;
      });
    },

    async saveTopics(topics) {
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
      await local.deleteTopics(topicIds);
      if (!topicIds.length) return;
      runCloudOp(() => deleteIdsInChunks(supabase, 'tracker_topics', userId, 'id', topicIds));
    },

    async saveWeeklyPlan(weeks) {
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
      await local.saveDailyTask(task);
      runCloudOp(async () => {
        const { error } = await supabase
          .from('tracker_daily_tasks')
          .upsert(toDailyTaskRow(userId, task), { onConflict: 'user_id,id' });
        if (error) throw error;
      });
    },

    async saveDailyTasks(tasks) {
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
      await local.deleteDailyTasks(taskIds);
      if (!taskIds.length) return;
      runCloudOp(() => deleteIdsInChunks(supabase, 'tracker_daily_tasks', userId, 'id', taskIds));
    },

    async saveDailyGoal(goal) {
      await local.saveDailyGoal(goal);
      runCloudOp(async () => {
        const { error } = await supabase
          .from('tracker_daily_goals')
          .upsert(toDailyGoalRow(userId, goal), { onConflict: 'user_id,id' });
        if (error) throw error;
      });
    },

    async deleteDailyGoal(goalId) {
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
      await local.saveStudySession(session);
      runCloudOp(async () => {
        const { error } = await supabase
          .from('tracker_study_sessions')
          .upsert(toStudySessionRow(userId, session), { onConflict: 'user_id,id' });
        if (error) throw error;
      });
    },

    async deleteStudySession(sessionId) {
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
