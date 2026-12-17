import { create } from 'zustand';
import { defaultStorage, buildInitialSeedState } from '../db/storage';
import {
  findWeekNumberForDate,
  generateUniqueTopicId,
  getTodayISO,
  validateTopicDates,
} from '../domain/calculations';

const MAX_UNDO_STACK = 20;

function cloneSnapshot(state) {
  return {
    settings: structuredClone(state.settings),
    subjects: structuredClone(state.subjects),
    topics: structuredClone(state.topics),
    weeklyPlan: structuredClone(state.weeklyPlan),
    consistency: structuredClone(state.consistency),
    dailyTasks: structuredClone(state.dailyTasks || []),
    dailyGoals: structuredClone(state.dailyGoals || []),
    studySessions: structuredClone(state.studySessions || []),
  };
}

function makeEntityId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createPrepStore(initialStorage = defaultStorage) {
  let currentStorage = initialStorage;
  const storage = new Proxy(
    {},
    {
      get(_target, prop) {
        const value = currentStorage?.[prop];
        return typeof value === 'function' ? value.bind(currentStorage) : value;
      },
    }
  );

  return create((set, get) => {
    const pushUndo = (label) => {
      const state = get();
      const snapshot = cloneSnapshot(state);
      const nextUndo = [{ label, snapshot }, ...state.undoStack].slice(0, MAX_UNDO_STACK);
      return nextUndo;
    };

    const showToast = (message, canUndo = false) => {
      const id = Date.now() + Math.random();
      set({ toast: { id, message, canUndo } });
    };

    return {
      isLoaded: false,
      isLoading: true,
      error: null,

      settings: buildInitialSeedState().settings,
      subjects: [],
      topics: [],
      weeklyPlan: [],
      consistency: {},
      dailyTasks: [],
      dailyGoals: [],
      studySessions: [],

      selectedTopicId: null,
      focusAssessmentInDrawer: false,
      undoStack: [],
      toast: null,

      dismissToast: () => set({ toast: null }),

      setStorage: (nextStorage) => {
        if (currentStorage && currentStorage !== nextStorage && typeof currentStorage.close === 'function') {
          currentStorage.close();
        }
        currentStorage = nextStorage || defaultStorage;
      },

      getStorage: () => currentStorage,

      resetStoreState: () =>
        set({
          isLoaded: false,
          isLoading: true,
          error: null,
          settings: buildInitialSeedState().settings,
          subjects: [],
          topics: [],
          weeklyPlan: [],
          consistency: {},
          dailyTasks: [],
          dailyGoals: [],
          studySessions: [],
          selectedTopicId: null,
          focusAssessmentInDrawer: false,
          undoStack: [],
          toast: null,
        }),

      applyRemoteSnapshot: (data) =>
        set({
          settings: data.settings,
          subjects: data.subjects,
          topics: data.topics,
          weeklyPlan: data.weeklyPlan,
          consistency: data.consistency,
          dailyTasks: data.dailyTasks || [],
          dailyGoals: data.dailyGoals || [],
          studySessions: data.studySessions || [],
          isLoaded: true,
          isLoading: false,
          error: null,
        }),


      openTopicDrawer: (topicId, focusAssessment = false) =>
        set({ selectedTopicId: topicId, focusAssessmentInDrawer: focusAssessment }),

      closeTopicDrawer: () => set({ selectedTopicId: null, focusAssessmentInDrawer: false }),

      init: async () => {
        try {
          set({ isLoading: true, error: null });
          const data = await storage.loadOrInitialize();
          set({
            ...data,
            isLoaded: true,
            isLoading: false,
          });
        } catch (err) {
          console.error('Failed to initialize IndexedDB:', err);
          set({
            error: err?.message || 'Failed to load database.',
            isLoading: false,
          });
        }
      },

      undoLastAction: async () => {
        const { undoStack } = get();
        if (!undoStack.length) return;
        const [latest, ...rest] = undoStack;
        set({
          ...latest.snapshot,
          undoStack: rest,
          toast: { id: Date.now(), message: `Undid: ${latest.label}`, canUndo: false },
        });
        await storage.replaceAllData(latest.snapshot);
      },

      // --- Settings ---
      updateSettings: async (partial) => {
        const undoStack = pushUndo('Update settings');
        const nextSettings = { ...get().settings, ...partial };
        set({ settings: nextSettings, undoStack });
        await storage.saveSettings(nextSettings);
        showToast('Settings saved', true);
      },

      resetAllDataToSeed: async () => {
        const undoStack = pushUndo('Reset syllabus to workbook defaults');
        const seed = buildInitialSeedState();
        set({
          ...seed,
          selectedTopicId: null,
          undoStack,
        });
        await storage.replaceAllData(seed);
        showToast('Reset to original workbook data', true);
      },

      // --- Subjects ---
      addSubject: async ({ name, description = '', defaultPriority = 'Important', sheetName, category }) => {
        const state = get();
        const undoStack = pushUndo(`Add subject "${name}"`);
        const maxNum = state.subjects.reduce((m, s) => Math.max(m, s.number || 0), 0);
        const maxOrder = state.subjects.reduce((m, s) => Math.max(m, s.order || 0), 0);
        const nextNum = maxNum + 1;
        const padded = String(nextNum).padStart(2, '0');
        const newSubject = {
          id: `sub-${Date.now().toString(36)}-${nextNum}`,
          number: nextNum,
          sheetName: sheetName || `${padded} ${name.slice(0, 24)}`,
          fullTitle: `Subject ${nextNum} — ${name}`,
          name: name.trim(),
          description: description.trim(),
          rawSourceStatus: description.trim(),
          defaultPriority,
          ...(category ? { category } : {}),
          modules: ['General'],
          order: maxOrder + 1,
          archived: false,
        };
        const subjects = [...state.subjects, newSubject];
        set({ subjects, undoStack });
        await storage.saveSubject(newSubject);
        showToast(`Added subject "${newSubject.name}"`, true);
        return newSubject;
      },

      updateSubject: async (subjectId, updates) => {
        const state = get();
        const existing = state.subjects.find((s) => s.id === subjectId);
        if (!existing) return;
        const undoStack = pushUndo(`Edit subject "${existing.name}"`);
        const updated = { ...existing, ...updates };
        const subjects = state.subjects.map((s) => (s.id === subjectId ? updated : s));
        set({ subjects, undoStack });
        await storage.saveSubject(updated);
        showToast(`Updated "${updated.name}"`, true);
      },

      reorderSubject: async (subjectId, direction) => {
        const state = get();
        const sorted = [...state.subjects].sort((a, b) => a.order - b.order);
        const idx = sorted.findIndex((s) => s.id === subjectId);
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (idx < 0 || targetIdx < 0 || targetIdx >= sorted.length) return;

        const undoStack = pushUndo('Reorder subjects');
        const swapped = [...sorted];
        [swapped[idx], swapped[targetIdx]] = [swapped[targetIdx], swapped[idx]];
        const normalized = swapped.map((s, i) => ({ ...s, order: i + 1 }));
        set({ subjects: normalized, undoStack });
        await storage.saveSubjects(normalized);
      },

      toggleArchiveSubject: async (subjectId) => {
        const state = get();
        const existing = state.subjects.find((s) => s.id === subjectId);
        if (!existing) return;
        const nextArchived = !existing.archived;
        const undoStack = pushUndo(nextArchived ? `Archive "${existing.name}"` : `Restore "${existing.name}"`);
        const updated = { ...existing, archived: nextArchived };
        set({
          subjects: state.subjects.map((s) => (s.id === subjectId ? updated : s)),
          undoStack,
        });
        await storage.saveSubject(updated);
        showToast(nextArchived ? `Archived "${existing.name}"` : `Restored "${existing.name}"`, true);
      },

      deleteSubject: async (subjectId) => {
        const state = get();
        const existing = state.subjects.find((s) => s.id === subjectId);
        if (!existing) return;
        const undoStack = pushUndo(`Delete subject "${existing.name}"`);
        const subjects = state.subjects.filter((s) => s.id !== subjectId);
        const topics = state.topics.filter((t) => t.subjectId !== subjectId);
        const consistency = { ...state.consistency };
        delete consistency[subjectId];
        set({
          subjects,
          topics,
          consistency,
          selectedTopicId: topics.some((t) => t.id === state.selectedTopicId)
            ? state.selectedTopicId
            : null,
          undoStack,
        });
        await storage.deleteSubject(subjectId);
        showToast(`Deleted subject "${existing.name}"`, true);
      },

      // --- Modules inside a subject ---
      addModule: async (subjectId, moduleName) => {
        const trimmed = moduleName.trim();
        if (!trimmed) return;
        const state = get();
        const subj = state.subjects.find((s) => s.id === subjectId);
        if (!subj) return;
        if (subj.modules.includes(trimmed)) return;
        const undoStack = pushUndo(`Add module "${trimmed}"`);
        const updated = { ...subj, modules: [...subj.modules, trimmed] };
        set({
          subjects: state.subjects.map((s) => (s.id === subjectId ? updated : s)),
          undoStack,
        });
        await storage.saveSubject(updated);
        showToast(`Added module "${trimmed}"`, true);
      },

      renameModule: async (subjectId, oldName, newName) => {
        const trimmed = newName.trim();
        if (!trimmed || trimmed === oldName) return;
        const state = get();
        const subj = state.subjects.find((s) => s.id === subjectId);
        if (!subj) return;
        const undoStack = pushUndo(`Rename module "${oldName}"`);
        const nextModules = subj.modules.map((m) => (m === oldName ? trimmed : m));
        // Deduplicate if merged into existing module name
        const deduped = [...new Set(nextModules)];
        const updatedSubj = { ...subj, modules: deduped };
        const changedTopics = [];
        const topics = state.topics.map((t) => {
          if (t.subjectId === subjectId && t.module === oldName) {
            const nt = { ...t, module: trimmed };
            changedTopics.push(nt);
            return nt;
          }
          return t;
        });
        set({
          subjects: state.subjects.map((s) => (s.id === subjectId ? updatedSubj : s)),
          topics,
          undoStack,
        });
        await storage.saveSubject(updatedSubj);
        if (changedTopics.length) await storage.saveTopics(changedTopics);
        showToast(`Renamed module to "${trimmed}"`, true);
      },

      reorderModule: async (subjectId, moduleName, direction) => {
        const state = get();
        const subj = state.subjects.find((s) => s.id === subjectId);
        if (!subj) return;
        const idx = subj.modules.indexOf(moduleName);
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (idx < 0 || targetIdx < 0 || targetIdx >= subj.modules.length) return;
        const undoStack = pushUndo(`Reorder module "${moduleName}"`);
        const modules = [...subj.modules];
        [modules[idx], modules[targetIdx]] = [modules[targetIdx], modules[idx]];
        const updatedSubj = { ...subj, modules };
        set({
          subjects: state.subjects.map((s) => (s.id === subjectId ? updatedSubj : s)),
          undoStack,
        });
        await storage.saveSubject(updatedSubj);
      },

      deleteModule: async (subjectId, moduleName, targetModule = null) => {
        const state = get();
        const subj = state.subjects.find((s) => s.id === subjectId);
        if (!subj) return;
        const undoStack = pushUndo(`Remove module "${moduleName}"`);
        let nextModules = subj.modules.filter((m) => m !== moduleName);
        let topics;
        if (targetModule) {
          if (!nextModules.includes(targetModule)) nextModules.push(targetModule);
          const changed = [];
          topics = state.topics.map((t) => {
            if (t.subjectId === subjectId && t.module === moduleName) {
              const nt = { ...t, module: targetModule };
              changed.push(nt);
              return nt;
            }
            return t;
          });
          await storage.saveTopics(changed);
        } else {
          const removeIds = state.topics
            .filter((t) => t.subjectId === subjectId && t.module === moduleName)
            .map((t) => t.id);
          topics = state.topics.filter((t) => !(t.subjectId === subjectId && t.module === moduleName));
          await storage.deleteTopics(removeIds);
        }
        const updatedSubj = { ...subj, modules: nextModules };
        set({
          subjects: state.subjects.map((s) => (s.id === subjectId ? updatedSubj : s)),
          topics,
          undoStack,
        });
        await storage.saveSubject(updatedSubj);
        showToast(`Removed module "${moduleName}"`, true);
      },

      // --- Topics ---
      addTopic: async ({ subjectId, module, name, description = '', priority = 'Important', plannedWeek = null }) => {
        const state = get();
        const subj = state.subjects.find((s) => s.id === subjectId);
        if (!subj) return null;
        const modName = (module || 'General').trim();
        const undoStack = pushUndo(`Add topic "${name}"`);
        const newId = generateUniqueTopicId(subj, state.topics);
        const subjectMaxOrder = state.topics
          .filter((t) => t.subjectId === subjectId)
          .reduce((m, t) => Math.max(m, t.order || 0), 0);

        const newTopic = {
          id: newId,
          subjectId,
          module: modName,
          name: name.trim(),
          description: description.trim(),
          priority,
          learningLevel: 'Unassessed',
          theoryStatus: 'Unassessed',
          practicalStatus: 'Unassessed',
          interviewStatus: 'Unassessed',
          firstStudyDate: null,
          lastRevisionDate: null,
          confidence: 'Unassessed',
          notes: '',
          plannedWeek: plannedWeek ? Number(plannedWeek) : null,
          archived: false,
          order: subjectMaxOrder + 1,
        };

        let subjects = state.subjects;
        if (!subj.modules.includes(modName)) {
          const updatedSubj = { ...subj, modules: [...subj.modules, modName] };
          subjects = state.subjects.map((s) => (s.id === subjectId ? updatedSubj : s));
          await storage.saveSubject(updatedSubj);
        }

        const topics = [...state.topics, newTopic];
        set({ subjects, topics, undoStack });
        await storage.saveTopic(newTopic);
        showToast(`Added "${newTopic.name}" (${newTopic.id})`, true);
        return newTopic;
      },

      bulkAddTopics: async ({ subjectId, module, priority = 'Important', linesText, plannedWeek = null }) => {
        const state = get();
        const subj = state.subjects.find((s) => s.id === subjectId);
        if (!subj) return [];
        const rawLines = linesText
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        if (!rawLines.length) return [];

        const modName = (module || 'General').trim();
        const undoStack = pushUndo(`Bulk add ${rawLines.length} topics`);
        let nextTopics = [...state.topics];
        let subjectMaxOrder = state.topics
          .filter((t) => t.subjectId === subjectId)
          .reduce((m, t) => Math.max(m, t.order || 0), 0);

        const created = [];
        for (const line of rawLines) {
          // Support "Topic Name | Description" or "Topic Name :: Description"
          const sepMatch = line.match(/^(.+?)\s*(?:\||::)\s*(.+)$/);
          const topicName = sepMatch ? sepMatch[1].trim() : line;
          const desc = sepMatch ? sepMatch[2].trim() : '';
          const newId = generateUniqueTopicId(subj, nextTopics);
          subjectMaxOrder += 1;
          const item = {
            id: newId,
            subjectId,
            module: modName,
            name: topicName,
            description: desc,
            priority,
            learningLevel: 'Unassessed',
            theoryStatus: 'Unassessed',
            practicalStatus: 'Unassessed',
            interviewStatus: 'Unassessed',
            firstStudyDate: null,
            lastRevisionDate: null,
            confidence: 'Unassessed',
            notes: '',
            plannedWeek: plannedWeek ? Number(plannedWeek) : null,
            archived: false,
            order: subjectMaxOrder,
          };
          nextTopics.push(item);
          created.push(item);
        }

        let subjects = state.subjects;
        if (!subj.modules.includes(modName)) {
          const updatedSubj = { ...subj, modules: [...subj.modules, modName] };
          subjects = state.subjects.map((s) => (s.id === subjectId ? updatedSubj : s));
          await storage.saveSubject(updatedSubj);
        }

        set({ subjects, topics: nextTopics, undoStack });
        await storage.saveTopics(created);
        showToast(`Added ${created.length} topics to ${subj.name}`, true);
        return created;
      },

      updateTopic: async (topicId, updates, actionLabel = null) => {
        const state = get();
        const existing = state.topics.find((t) => t.id === topicId);
        if (!existing) return { ok: false, error: 'Topic not found' };

        const candidate = { ...existing, ...updates };
        const dateCheck = validateTopicDates(
          candidate.firstStudyDate,
          candidate.lastRevisionDate,
          getTodayISO()
        );
        if (!dateCheck.valid && ('firstStudyDate' in updates || 'lastRevisionDate' in updates)) {
          return { ok: false, errors: dateCheck.errors };
        }

        const undoStack = pushUndo(actionLabel || `Update "${existing.name}"`);

        // Ensure target module exists in target subject's modules list
        const targetSubject = state.subjects.find((s) => s.id === candidate.subjectId);
        let subjects = state.subjects;
        if (targetSubject && candidate.module && !targetSubject.modules.includes(candidate.module)) {
          const updatedSubj = {
            ...targetSubject,
            modules: [...targetSubject.modules, candidate.module],
          };
          subjects = state.subjects.map((s) => (s.id === targetSubject.id ? updatedSubj : s));
          await storage.saveSubject(updatedSubj);
        }

        let consistency = state.consistency;
        const today = getTodayISO();
        if ('firstStudyDate' in updates || 'lastRevisionDate' in updates) {
          const datesToMark = [candidate.firstStudyDate, candidate.lastRevisionDate].filter(
            (d) => d && d <= today
          );
          for (const d of datesToMark) {
            if (candidate.subjectId && !consistency?.[candidate.subjectId]?.[d]) {
              consistency = {
                ...consistency,
                [candidate.subjectId]: { ...(consistency[candidate.subjectId] || {}), [d]: true },
              };
              await storage.setConsistencyDay(candidate.subjectId, d, true);
            }
          }
        }

        const topics = state.topics.map((t) => (t.id === topicId ? candidate : t));
        set({ subjects, topics, consistency, undoStack });
        await storage.saveTopic(candidate);
        return { ok: true, topic: candidate };
      },

      recordStudyToday: async (topicId) => {
        const today = getTodayISO();
        const state = get();
        const existing = state.topics.find((t) => t.id === topicId);
        if (!existing) return;
        const updates = {
          firstStudyDate: existing.firstStudyDate || today,
        };
        if (existing.learningLevel === 'Unassessed') {
          updates.learningLevel = 'L1';
        }
        const res = await get().updateTopic(topicId, updates, `Record study today for "${existing.name}"`);
        if (res?.ok && existing.subjectId && !state.consistency?.[existing.subjectId]?.[today]) {
          await get().markConsistencyDay(existing.subjectId, today, true);
        }
        if (res?.ok) showToast(`Recorded study for "${existing.name}"`, true);
      },

      recordRevisionToday: async (topicId) => {
        const today = getTodayISO();
        const state = get();
        const existing = state.topics.find((t) => t.id === topicId);
        if (!existing) return;
        const updates = existing.firstStudyDate
          ? { lastRevisionDate: today }
          : { firstStudyDate: today, lastRevisionDate: today };
        const res = await get().updateTopic(
          topicId,
          updates,
          `Record revision today for "${existing.name}"`
        );
        if (res?.ok && existing.subjectId && !state.consistency?.[existing.subjectId]?.[today]) {
          await get().markConsistencyDay(existing.subjectId, today, true);
        }
        if (res?.ok) showToast(`Revision logged for "${existing.name}"`, true);
      },

      duplicateTopic: async (topicId) => {
        const state = get();
        const existing = state.topics.find((t) => t.id === topicId);
        if (!existing) return null;
        const subj = state.subjects.find((s) => s.id === existing.subjectId);
        const undoStack = pushUndo(`Duplicate "${existing.name}"`);
        const newId = generateUniqueTopicId(subj, state.topics);
        const copy = {
          ...structuredClone(existing),
          id: newId,
          name: `${existing.name} (Copy)`,
          order: existing.order + 0.5,
        };
        const idx = state.topics.findIndex((t) => t.id === topicId);
        const topics = [...state.topics];
        topics.splice(idx + 1, 0, copy);
        // Normalize order inside that subject
        let counter = 0;
        const normalized = topics.map((t) =>
          t.subjectId === existing.subjectId ? { ...t, order: ++counter } : t
        );
        const changed = normalized.filter((t) => t.subjectId === existing.subjectId);
        set({ topics: normalized, undoStack });
        await storage.saveTopics(changed);
        showToast(`Duplicated "${existing.name}" as ${newId}`, true);
        return copy;
      },

      reorderTopicInModule: async (topicId, direction) => {
        const state = get();
        const target = state.topics.find((t) => t.id === topicId);
        if (!target) return;
        const moduleTopics = state.topics
          .filter((t) => t.subjectId === target.subjectId && t.module === target.module && !t.archived)
          .sort((a, b) => a.order - b.order);
        const idx = moduleTopics.findIndex((t) => t.id === topicId);
        const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (idx < 0 || swapIdx < 0 || swapIdx >= moduleTopics.length) return;

        const undoStack = pushUndo(`Reorder "${target.name}"`);
        const a = moduleTopics[idx];
        const b = moduleTopics[swapIdx];
        const topics = state.topics.map((t) => {
          if (t.id === a.id) return { ...t, order: b.order };
          if (t.id === b.id) return { ...t, order: a.order };
          return t;
        });
        set({ topics, undoStack });
        await storage.saveTopics([
          { ...a, order: b.order },
          { ...b, order: a.order },
        ]);
      },

      deleteTopics: async (topicIds) => {
        const state = get();
        const idSet = new Set(topicIds);
        const removed = state.topics.filter((t) => idSet.has(t.id));
        if (!removed.length) return;
        const undoStack = pushUndo(
          removed.length === 1 ? `Delete "${removed[0].name}"` : `Delete ${removed.length} topics`
        );
        const topics = state.topics.filter((t) => !idSet.has(t.id));
        const removedTaskIds = state.dailyTasks
          .filter((dt) => dt.topicId && idSet.has(dt.topicId))
          .map((dt) => dt.id);
        const dailyTasks = removedTaskIds.length
          ? state.dailyTasks.filter((dt) => !idSet.has(dt.topicId))
          : state.dailyTasks;
        set({
          topics,
          dailyTasks,
          selectedTopicId: idSet.has(state.selectedTopicId) ? null : state.selectedTopicId,
          undoStack,
        });
        await storage.deleteTopics(topicIds);
        if (removedTaskIds.length) await storage.deleteDailyTasks(removedTaskIds);
        showToast(
          removed.length === 1 ? `Deleted "${removed[0].name}"` : `Deleted ${removed.length} topics`,
          true
        );
      },

      bulkUpdateTopics: async (topicIds, updates, actionLabel = null) => {
        const state = get();
        const idSet = new Set(topicIds);
        if (!idSet.size) return;
        const undoStack = pushUndo(actionLabel || `Bulk update ${idSet.size} topics`);

        let subjects = state.subjects;
        if (updates.module) {
          const touchedSubjectIds = new Set(
            state.topics.filter((t) => idSet.has(t.id)).map((t) => updates.subjectId || t.subjectId)
          );
          const changedSubjects = [];
          subjects = state.subjects.map((s) => {
            if (touchedSubjectIds.has(s.id) && !s.modules.includes(updates.module)) {
              const ns = { ...s, modules: [...s.modules, updates.module] };
              changedSubjects.push(ns);
              return ns;
            }
            return s;
          });
          if (changedSubjects.length) await storage.saveSubjects(changedSubjects);
        }

        const changedTopics = [];
        const topics = state.topics.map((t) => {
          if (idSet.has(t.id)) {
            const nt = { ...t, ...updates };
            changedTopics.push(nt);
            return nt;
          }
          return t;
        });

        set({ subjects, topics, undoStack });
        await storage.saveTopics(changedTopics);
        showToast(`Updated ${changedTopics.length} topic${changedTopics.length === 1 ? '' : 's'}`, true);
      },

      // --- 12 Week Plan ---
      updateWeekEntry: async (weekNumber, updates) => {
        const state = get();
        const undoStack = pushUndo(`Update Week ${weekNumber}`);
        const weeklyPlan = state.weeklyPlan.map((w) =>
          w.weekNumber === weekNumber ? { ...w, ...updates } : w
        );
        set({ weeklyPlan, undoStack });
        await storage.saveWeeklyPlan(weeklyPlan);
      },

      // --- 30-Day Consistency Tracker ---
      toggleConsistencyDay: async (subjectId, date) => {
        const state = get();
        const prevMap = state.consistency[subjectId] || {};
        const nextVal = !prevMap[date];
        const nextSubjMap = { ...prevMap };
        if (nextVal) nextSubjMap[date] = true;
        else delete nextSubjMap[date];

        const consistency = {
          ...state.consistency,
          [subjectId]: nextSubjMap,
        };
        set({ consistency });
        await storage.setConsistencyDay(subjectId, date, nextVal);
      },

      markConsistencyDay: async (subjectId, date, completed = true) => {
        if (!subjectId || !date) return;
        const state = get();
        const current = Boolean(state.consistency?.[subjectId]?.[date]);
        if (current === Boolean(completed)) return;
        const prevMap = state.consistency[subjectId] || {};
        const nextSubjMap = { ...prevMap };
        if (completed) nextSubjMap[date] = true;
        else delete nextSubjMap[date];

        const consistency = {
          ...state.consistency,
          [subjectId]: nextSubjMap,
        };
        set({ consistency });
        await storage.setConsistencyDay(subjectId, date, Boolean(completed));
      },

      // --- Goal-Based Daily Tasks (Weekly Planner + Today's Study) ---
      scheduleTopicsToDate: async ({
        topicIds = [],
        date = getTodayISO(),
        activityTag = 'Learning',
        goalId = null,
      }) => {
        const state = get();
        if (!topicIds.length || !date) return [];
        const existingOnDate = new Set(
          state.dailyTasks.filter((t) => t.date === date && t.topicId).map((t) => t.topicId)
        );
        const topicsById = new Map(state.topics.map((t) => [t.id, t]));
        const toAddIds = [...new Set(topicIds)].filter(
          (id) => topicsById.has(id) && !existingOnDate.has(id)
        );
        if (!toAddIds.length) {
          showToast('Selected topic(s) are already scheduled for this day', false);
          return [];
        }

        const undoStack = pushUndo(`Schedule ${toAddIds.length} topic(s) for ${date}`);
        let maxOrder = state.dailyTasks
          .filter((t) => t.date === date)
          .reduce((m, t) => Math.max(m, t.order || 0), 0);
        const weekNumber = findWeekNumberForDate(date, state.settings?.planStartDate);
        const created = toAddIds.map((id) => {
          const topic = topicsById.get(id);
          maxOrder += 1;
          return {
            id: makeEntityId('task'),
            date,
            weekNumber,
            type: 'topic',
            topicId: id,
            subjectId: topic.subjectId,
            module: topic.module,
            title: topic.name,
            activityTag,
            goalId,
            status: 'pending',
            completedAt: null,
            carriedFromDate: null,
            priority: topic.priority || 'Important',
            order: maxOrder,
            createdAt: new Date().toISOString(),
          };
        });

        const dailyTasks = [...state.dailyTasks, ...created];
        set({ dailyTasks, undoStack });
        await storage.saveDailyTasks(created);
        showToast(
          `Scheduled ${created.length} topic${created.length === 1 ? '' : 's'} on ${date}`,
          true
        );
        return created;
      },

      addCustomDailyTask: async ({
        date = getTodayISO(),
        title,
        subjectId = '',
        module = '',
        activityTag = 'Learning',
        priority = 'Important',
        goalId = null,
      }) => {
        const trimmed = (title || '').trim();
        if (!trimmed || !date) return null;
        const state = get();
        const undoStack = pushUndo(`Add task "${trimmed}"`);
        const maxOrder = state.dailyTasks
          .filter((t) => t.date === date)
          .reduce((m, t) => Math.max(m, t.order || 0), 0);
        const task = {
          id: makeEntityId('task'),
          date,
          weekNumber: findWeekNumberForDate(date, state.settings?.planStartDate),
          type: 'custom',
          topicId: null,
          subjectId,
          module,
          title: trimmed,
          activityTag,
          goalId,
          status: 'pending',
          completedAt: null,
          carriedFromDate: null,
          priority,
          order: maxOrder + 1,
          createdAt: new Date().toISOString(),
        };
        const dailyTasks = [...state.dailyTasks, task];
        set({ dailyTasks, undoStack });
        await storage.saveDailyTask(task);
        showToast(`Added "${task.title}" to ${date}`, true);
        return task;
      },

      updateDailyTask: async (taskId, updates) => {
        const state = get();
        const existing = state.dailyTasks.find((t) => t.id === taskId);
        if (!existing) return null;
        const undoStack = pushUndo(`Update task "${existing.title}"`);
        const updated = { ...existing, ...updates };
        const dailyTasks = state.dailyTasks.map((t) => (t.id === taskId ? updated : t));
        set({ dailyTasks, undoStack });
        await storage.saveDailyTask(updated);
        return updated;
      },

      updateDailyTaskStatus: async (taskId, nextStatus) => {
        const state = get();
        const existing = state.dailyTasks.find((t) => t.id === taskId);
        if (!existing) return;
        const today = getTodayISO();
        const undoStack = pushUndo(`Mark task "${existing.title}" ${nextStatus}`);
        const effectiveDate = existing.date <= today ? existing.date : today;
        const updatedTask = {
          ...existing,
          status: nextStatus,
          completedAt: nextStatus === 'completed' ? effectiveDate : null,
        };
        const dailyTasks = state.dailyTasks.map((t) => (t.id === taskId ? updatedTask : t));

        // Synchronize consistency & study/revision activity date when completed,
        // while keeping topic interview readiness/mastery strictly separate!
        let topics = state.topics;
        let changedTopic = null;
        let consistency = state.consistency;

        if (nextStatus === 'completed') {
          if (existing.subjectId && effectiveDate <= today && !consistency?.[existing.subjectId]?.[effectiveDate]) {
            const prevSubjMap = consistency[existing.subjectId] || {};
            consistency = {
              ...consistency,
              [existing.subjectId]: { ...prevSubjMap, [effectiveDate]: true },
            };
            await storage.setConsistencyDay(existing.subjectId, effectiveDate, true);
          }

          if (existing.topicId && effectiveDate <= today) {
            const topic = state.topics.find((tp) => tp.id === existing.topicId);
            if (topic) {
              const topicPatch = {};
              if (!topic.firstStudyDate) {
                topicPatch.firstStudyDate = effectiveDate;
              }
              if (
                existing.activityTag === 'Revision' &&
                (!topic.lastRevisionDate || effectiveDate > topic.lastRevisionDate)
              ) {
                const baseFirst = topicPatch.firstStudyDate || topic.firstStudyDate || effectiveDate;
                if (effectiveDate >= baseFirst) {
                  topicPatch.lastRevisionDate = effectiveDate;
                }
              }
              if (Object.keys(topicPatch).length > 0) {
                changedTopic = { ...topic, ...topicPatch };
                topics = state.topics.map((tp) => (tp.id === topic.id ? changedTopic : tp));
              }
            }
          }
        }

        set({ dailyTasks, topics, consistency, undoStack });
        await storage.saveDailyTask(updatedTask);
        if (changedTopic) await storage.saveTopic(changedTopic);
      },

      moveDailyTask: async (taskId, targetDate, markCarriedForward = false) => {
        const state = get();
        const existing = state.dailyTasks.find((t) => t.id === taskId);
        if (!existing || !targetDate || existing.date === targetDate) return;

        // Prevent duplicate topic task on the destination day
        if (
          existing.topicId &&
          state.dailyTasks.some((t) => t.date === targetDate && t.topicId === existing.topicId && t.id !== taskId)
        ) {
          const undoStack = pushUndo(`Deduplicate task moved to ${targetDate}`);
          const dailyTasks = state.dailyTasks.filter((t) => t.id !== taskId);
          set({ dailyTasks, undoStack });
          await storage.deleteDailyTasks([taskId]);
          showToast(`"${existing.title}" was already scheduled on ${targetDate}`, true);
          return;
        }

        const undoStack = pushUndo(`Move task to ${targetDate}`);
        const maxOrder = state.dailyTasks
          .filter((t) => t.date === targetDate)
          .reduce((m, t) => Math.max(m, t.order || 0), 0);
        const updated = {
          ...existing,
          date: targetDate,
          weekNumber: findWeekNumberForDate(targetDate, state.settings?.planStartDate),
          carriedFromDate: markCarriedForward ? existing.carriedFromDate || existing.date : existing.carriedFromDate,
          order: maxOrder + 1,
        };
        const dailyTasks = state.dailyTasks.map((t) => (t.id === taskId ? updated : t));
        set({ dailyTasks, undoStack });
        await storage.saveDailyTask(updated);
        showToast(`Moved "${existing.title}" to ${targetDate}`, true);
      },

      carryForwardUnfinishedTasks: async ({ fromDate = null, beforeDate = null, targetDate = getTodayISO() } = {}) => {
        const state = get();
        const candidates = state.dailyTasks.filter((t) => {
          if (t.status === 'completed') return false;
          if (fromDate) return t.date === fromDate;
          if (beforeDate) return t.date < beforeDate;
          return t.date < targetDate;
        });
        if (!candidates.length) {
          showToast('No unfinished tasks to carry forward', false);
          return 0;
        }

        const undoStack = pushUndo(`Carry forward ${candidates.length} unfinished task(s)`);
        const existingTargetTopics = new Set(
          state.dailyTasks.filter((t) => t.date === targetDate && t.topicId).map((t) => t.topicId)
        );
        let maxOrder = state.dailyTasks
          .filter((t) => t.date === targetDate)
          .reduce((m, t) => Math.max(m, t.order || 0), 0);
        const weekNum = findWeekNumberForDate(targetDate, state.settings?.planStartDate);

        const toSave = [];
        const toDeleteIds = [];
        const candidateIds = new Set(candidates.map((c) => c.id));

        for (const c of candidates) {
          if (c.topicId && existingTargetTopics.has(c.topicId)) {
            toDeleteIds.push(c.id);
          } else {
            if (c.topicId) existingTargetTopics.add(c.topicId);
            maxOrder += 1;
            toSave.push({
              ...c,
              date: targetDate,
              weekNumber: weekNum,
              carriedFromDate: c.carriedFromDate || c.date,
              order: maxOrder,
            });
          }
        }

        const savedById = new Map(toSave.map((t) => [t.id, t]));
        const delSet = new Set(toDeleteIds);
        const dailyTasks = state.dailyTasks
          .filter((t) => !delSet.has(t.id))
          .map((t) => (candidateIds.has(t.id) && savedById.has(t.id) ? savedById.get(t.id) : t));

        set({ dailyTasks, undoStack });
        if (toSave.length) await storage.saveDailyTasks(toSave);
        if (toDeleteIds.length) await storage.deleteDailyTasks(toDeleteIds);
        showToast(`Carried forward ${toSave.length} task${toSave.length === 1 ? '' : 's'} to ${targetDate}`, true);
        return toSave.length;
      },

      removeDailyTask: async (taskId) => {
        const state = get();
        const existing = state.dailyTasks.find((t) => t.id === taskId);
        if (!existing) return;
        const undoStack = pushUndo(`Remove task "${existing.title}"`);
        const dailyTasks = state.dailyTasks.filter((t) => t.id !== taskId);
        set({ dailyTasks, undoStack });
        await storage.deleteDailyTasks([taskId]);
        showToast(`Removed "${existing.title}" from ${existing.date}`, true);
      },

      // --- Daily Goals ---
      addDailyGoal: async ({
        date = getTodayISO(),
        title,
        goalMode = 'auto',
        targetCount = 1,
        unitLabel = 'topics',
        subjectId = '',
        module = '',
        linkedTopicIds = [],
        activityFilter = 'Any',
        recurrence = 'none',
      }) => {
        const trimmed = (title || '').trim();
        if (!trimmed) return null;
        const state = get();
        const undoStack = pushUndo(`Add goal "${trimmed}"`);
        const goal = {
          id: makeEntityId('goal'),
          date,
          title: trimmed,
          goalMode,
          targetCount: Math.max(1, Number(targetCount) || 1),
          unitLabel: unitLabel || 'tasks',
          subjectId,
          module,
          linkedTopicIds,
          activityFilter,
          recurrence,
          manualCompletedCount: 0,
          completed: false,
          perDateProgress: {},
          createdAt: new Date().toISOString(),
        };
        const dailyGoals = [...state.dailyGoals, goal];
        set({ dailyGoals, undoStack });
        await storage.saveDailyGoal(goal);
        showToast(`Added goal "${goal.title}"`, true);
        return goal;
      },

      updateDailyGoal: async (goalId, updates) => {
        const state = get();
        const existing = state.dailyGoals.find((g) => g.id === goalId);
        if (!existing) return null;
        const undoStack = pushUndo(`Update goal "${existing.title}"`);
        const updated = { ...existing, ...updates };
        const dailyGoals = state.dailyGoals.map((g) => (g.id === goalId ? updated : g));
        set({ dailyGoals, undoStack });
        await storage.saveDailyGoal(updated);
        return updated;
      },

      incrementDailyGoalProgress: async (goalId, date = getTodayISO(), delta = 1) => {
        const state = get();
        const existing = state.dailyGoals.find((g) => g.id === goalId);
        if (!existing) return;
        const prevEntry = existing.perDateProgress?.[date] || (date === existing.date ? {
          manualCompletedCount: existing.manualCompletedCount || 0,
          completed: Boolean(existing.completed),
        } : { manualCompletedCount: 0, completed: false });

        const nextManual = Math.max(0, (Number(prevEntry.manualCompletedCount) || 0) + delta);
        const perDateProgress = {
          ...(existing.perDateProgress || {}),
          [date]: { ...prevEntry, manualCompletedCount: nextManual },
        };
        const updated = {
          ...existing,
          perDateProgress,
          ...(date === existing.date ? { manualCompletedCount: nextManual } : {}),
        };
        const dailyGoals = state.dailyGoals.map((g) => (g.id === goalId ? updated : g));
        set({ dailyGoals });
        await storage.saveDailyGoal(updated);

        const today = getTodayISO();
        if (delta > 0 && existing.subjectId && date <= today) {
          await get().markConsistencyDay(existing.subjectId, date, true);
        }
      },

      toggleDailyGoalComplete: async (goalId, date = getTodayISO()) => {
        const state = get();
        const existing = state.dailyGoals.find((g) => g.id === goalId);
        if (!existing) return;
        const prevEntry = existing.perDateProgress?.[date] || (date === existing.date ? {
          manualCompletedCount: existing.manualCompletedCount || 0,
          completed: Boolean(existing.completed),
        } : { manualCompletedCount: 0, completed: false });
        const nextCompleted = !prevEntry.completed;
        const nextManual = nextCompleted
          ? Math.max(Number(prevEntry.manualCompletedCount) || 0, Number(existing.targetCount) || 1)
          : 0;
        const perDateProgress = {
          ...(existing.perDateProgress || {}),
          [date]: { manualCompletedCount: nextManual, completed: nextCompleted },
        };
        const updated = {
          ...existing,
          perDateProgress,
          ...(date === existing.date ? { completed: nextCompleted, manualCompletedCount: nextManual } : {}),
        };
        const dailyGoals = state.dailyGoals.map((g) => (g.id === goalId ? updated : g));
        set({ dailyGoals });
        await storage.saveDailyGoal(updated);

        const today = getTodayISO();
        if (nextCompleted && existing.subjectId && date <= today) {
          await get().markConsistencyDay(existing.subjectId, date, true);
        }
      },

      deleteDailyGoal: async (goalId) => {
        const state = get();
        const existing = state.dailyGoals.find((g) => g.id === goalId);
        if (!existing) return;
        const undoStack = pushUndo(`Delete goal "${existing.title}"`);
        const dailyGoals = state.dailyGoals.filter((g) => g.id !== goalId);
        set({ dailyGoals, undoStack });
        await storage.deleteDailyGoal(goalId);
        showToast(`Deleted goal "${existing.title}"`, true);
      },

      // --- Date-Wise Study Sessions (No timers, no hours, no durations) ---
      addStudySession: async ({
        date = getTodayISO(),
        subjectId = '',
        module = '',
        topicIds = [],
        activityType = 'Learning',
        completionStatus = 'Completed',
        learningAssessment = 'Unassessed',
        notes = '',
        syncTopicStatuses = true,
      }) => {
        const state = get();
        const today = getTodayISO();
        const effectiveDate = date <= today ? date : today;
        const undoStack = pushUndo(`Record ${activityType} study session`);

        const session = {
          id: makeEntityId('session'),
          date,
          subjectId,
          module,
          topicIds,
          activityType,
          completionStatus,
          learningAssessment,
          notes: (notes || '').trim(),
          createdAt: new Date().toISOString(),
        };

        const topicIdSet = new Set(topicIds);
        const changedTopics = [];
        const topics = state.topics.map((tp) => {
          if (!topicIdSet.has(tp.id)) return tp;
          const patch = {};
          if (date <= today) {
            if (!tp.firstStudyDate || date < tp.firstStudyDate) {
              patch.firstStudyDate = date;
            }
            if (
              activityType === 'Revision' &&
              (!tp.lastRevisionDate || date > tp.lastRevisionDate)
            ) {
              const firstBase = patch.firstStudyDate || tp.firstStudyDate || date;
              if (date >= firstBase) patch.lastRevisionDate = date;
            }
          }
          if (learningAssessment && learningAssessment !== 'Unassessed') {
            patch.learningLevel = learningAssessment;
          }
          if (syncTopicStatuses && completionStatus === 'Completed') {
            if (activityType === 'Learning' && tp.theoryStatus !== 'Done') {
              patch.theoryStatus = 'Done';
            } else if (
              activityType === 'Coding' &&
              tp.practicalStatus !== 'Done' &&
              tp.practicalStatus !== 'N/A'
            ) {
              patch.practicalStatus = 'Done';
            } else if (activityType === 'Interview Practice' && tp.interviewStatus !== 'Done') {
              patch.interviewStatus = 'Done';
            }
          }
          if (Object.keys(patch).length === 0) return tp;
          const nt = { ...tp, ...patch };
          changedTopics.push(nt);
          return nt;
        });

        // Also mark matching planned daily tasks on `date` for those topicIds completed
        const changedTasks = [];
        const dailyTasks =
          completionStatus === 'Completed' && topicIdSet.size > 0
            ? state.dailyTasks.map((dt) => {
                if (dt.date === date && dt.topicId && topicIdSet.has(dt.topicId) && dt.status !== 'completed') {
                  const ndt = { ...dt, status: 'completed', completedAt: effectiveDate };
                  changedTasks.push(ndt);
                  return ndt;
                }
                return dt;
              })
            : state.dailyTasks;

        // Mark 30-day consistency for subject(s)
        let consistency = state.consistency;
        const subjectIdsToMark = new Set();
        if (subjectId) subjectIdsToMark.add(subjectId);
        for (const tp of changedTopics) {
          if (tp.subjectId) subjectIdsToMark.add(tp.subjectId);
        }
        if (date <= today) {
          for (const sid of subjectIdsToMark) {
            if (!consistency?.[sid]?.[date]) {
              consistency = {
                ...consistency,
                [sid]: { ...(consistency[sid] || {}), [date]: true },
              };
              await storage.setConsistencyDay(sid, date, true);
            }
          }
        }

        const studySessions = [session, ...state.studySessions];
        set({ studySessions, topics, dailyTasks, consistency, undoStack });
        await storage.saveStudySession(session);
        if (changedTopics.length) await storage.saveTopics(changedTopics);
        if (changedTasks.length) await storage.saveDailyTasks(changedTasks);
        showToast(`Recorded ${activityType} session (${topicIds.length || 1} item${topicIds.length === 1 ? '' : 's'})`, true);
        return session;
      },

      updateStudySession: async (sessionId, updates) => {
        const state = get();
        const existing = state.studySessions.find((s) => s.id === sessionId);
        if (!existing) return null;
        const undoStack = pushUndo('Update study session');
        const updated = { ...existing, ...updates };
        const studySessions = state.studySessions.map((s) => (s.id === sessionId ? updated : s));
        set({ studySessions, undoStack });
        await storage.saveStudySession(updated);
        return updated;
      },

      deleteStudySession: async (sessionId) => {
        const state = get();
        const existing = state.studySessions.find((s) => s.id === sessionId);
        if (!existing) return;
        const undoStack = pushUndo('Delete study session');
        const studySessions = state.studySessions.filter((s) => s.id !== sessionId);
        set({ studySessions, undoStack });
        await storage.deleteStudySession(sessionId);
        showToast('Study session removed', true);
      },

      // --- Import / Restore ---
      applyImportedData: async ({
        subjects,
        topics,
        weeklyPlan,
        settings,
        consistency,
        dailyTasks,
        dailyGoals,
        studySessions,
        message,
      }) => {
        const state = get();
        const undoStack = pushUndo(message || 'Import data');
        const nextState = {
          settings: settings || state.settings,
          subjects: subjects || state.subjects,
          topics: topics || state.topics,
          weeklyPlan: weeklyPlan || state.weeklyPlan,
          consistency: consistency !== undefined ? consistency : state.consistency,
          dailyTasks: dailyTasks !== undefined ? dailyTasks : state.dailyTasks,
          dailyGoals: dailyGoals !== undefined ? dailyGoals : state.dailyGoals,
          studySessions: studySessions !== undefined ? studySessions : state.studySessions,
        };
        set({ ...nextState, undoStack, selectedTopicId: null });
        await storage.replaceAllData(nextState);
        showToast(message || 'Import applied successfully', true);
      },
    };
  });
}

export const usePrepStore = createPrepStore();
