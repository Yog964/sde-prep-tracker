import { describe, it, expect, beforeEach, vi } from 'vitest';
import React from 'react';
import * as XLSX from 'xlsx';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import seedWorkbook from '../data/seedWorkbook.json';
import {
  computeDailyStudyMetrics,
  computeDashboardMetrics,
  computeGoalProgressForDate,
  computeTopicDerived,
  computeWeeklyPlanMetrics,
  computeWeeklyWorkspaceMetrics,
  generateUniqueTopicId,
  validateTopicDates,
} from '../domain/calculations';
import { SdePrepDatabase, buildInitialSeedState, createDexieStorage } from '../db/storage';
import { createPrepStore, usePrepStore } from '../store/usePrepStore';
import {
  applyExcelImport,
  buildExcelImportPreview,
  buildExcelWorkbook,
  buildJsonBackup,
  parseExcelWorkbook,
  parseJsonBackup,
} from '../utils/excelIO';
import { ModuleCard } from '../components/ModuleCard';
import { WeeklyPlannerPage } from '../pages/WeeklyPlannerPage';
import { TodaysStudyPage } from '../pages/TodaysStudyPage';
import { SubjectsPage } from '../pages/SubjectsPage';
import { readWorkspaceTheme, selectWorkspaceTheme, WORKSPACE_THEMES } from '../workspaceTheme';

describe('Workbook Seed Integrity', () => {
  it('preserves exact 29 subjects, 1,988 topics, 1,482 critical topics, and 12-week counts', () => {
    expect(seedWorkbook.subjects).toHaveLength(29);
    expect(seedWorkbook.topics).toHaveLength(1988);
    expect(seedWorkbook.weeklyPlan).toHaveLength(12);

    const uniqueIds = new Set(seedWorkbook.topics.map((t) => t.id));
    expect(uniqueIds.size).toBe(1988);

    const l5 = seedWorkbook.settings.learningLevels.find((l) => l.level === 'L5');
    expect(l5.intervalDays).toBe(60);
    expect(l5.meaning).toBe('Mastered: justify decisions and unfamiliar scenarios');

    const settings = {
      id: 'default',
      planStartDate: seedWorkbook.settings.planStartDate,
      learningLevels: seedWorkbook.settings.learningLevels,
    };
    const derived = seedWorkbook.topics.map((t) =>
      computeTopicDerived(t, settings, '2026-12-13')
    );
    const dash = computeDashboardMetrics(seedWorkbook.subjects, derived);
    expect(dash.totalSubjects).toBe(29);
    expect(dash.totalTopics).toBe(1988);
    expect(dash.assessedCount).toBe(0);
    expect(dash.readyCount).toBe(0);
    expect(dash.pendingCount).toBe(1988);
    expect(dash.unassessedCount).toBe(1988);
    expect(dash.criticalTotal).toBe(1482);

    const weekly = computeWeeklyPlanMetrics(
      seedWorkbook.weeklyPlan,
      derived,
      seedWorkbook.subjects,
      seedWorkbook.settings.planStartDate
    );
    expect(weekly.weeks.map((w) => w.plannedTopics)).toEqual([
      158, 216, 228, 68, 68, 270, 235, 136, 135, 225, 159, 90,
    ]);
    expect(weekly.unassignedCount).toBe(0);
  });
});

describe('Interview Readiness & Revision Scheduling Formulas', () => {
  const settings = buildInitialSeedState('2026-12-13').settings;
  const baseTopic = {
    id: '01-001',
    subjectId: 'sub-01',
    module: 'Math',
    name: 'Logarithms',
    description: 'Rules',
    priority: 'Critical',
    learningLevel: 'Unassessed',
    theoryStatus: 'Unassessed',
    practicalStatus: 'Unassessed',
    interviewStatus: 'Unassessed',
    firstStudyDate: null,
    lastRevisionDate: null,
    confidence: 'Unassessed',
    notes: '',
    plannedWeek: 1,
    archived: false,
    order: 1,
  };

  it('marks Ready only when L4/L5 + Theory Done + Practical Done/N/A + Interview Done', () => {
    expect(computeTopicDerived(baseTopic, settings, '2026-12-13').readiness).toBe('Unassessed');

    const l4Incomplete = {
      ...baseTopic,
      learningLevel: 'L4',
      theoryStatus: 'Done',
      practicalStatus: 'Done',
      interviewStatus: 'In progress',
    };
    expect(computeTopicDerived(l4Incomplete, settings, '2026-12-13').readiness).toBe('Pending');

    const l3Complete = {
      ...baseTopic,
      learningLevel: 'L3',
      theoryStatus: 'Done',
      practicalStatus: 'Done',
      interviewStatus: 'Done',
    };
    expect(computeTopicDerived(l3Complete, settings, '2026-12-13').readiness).toBe('Pending');

    const l4Ready = {
      ...baseTopic,
      learningLevel: 'L4',
      theoryStatus: 'Done',
      practicalStatus: 'Done',
      interviewStatus: 'Done',
    };
    expect(computeTopicDerived(l4Ready, settings, '2026-12-13').readiness).toBe('Ready');

    const l5NaReady = {
      ...baseTopic,
      learningLevel: 'L5',
      theoryStatus: 'Done',
      practicalStatus: 'N/A',
      interviewStatus: 'Done',
    };
    expect(computeTopicDerived(l5NaReady, settings, '2026-12-13').readiness).toBe('Ready');
  });

  it('computes all 8 revision statuses and respects custom intervals', () => {
    const today = '2026-12-13';
    expect(computeTopicDerived(baseTopic, settings, today).revisionStatus).toBe('Unassessed');

    expect(
      computeTopicDerived({ ...baseTopic, learningLevel: 'L1' }, settings, today).revisionStatus
    ).toBe('No study date');

    expect(
      computeTopicDerived({ ...baseTopic, lastRevisionDate: '2026-12-10' }, settings, today)
        .revisionStatus
    ).toBe('Missing first study');

    expect(
      computeTopicDerived(
        { ...baseTopic, firstStudyDate: '2026-12-20', learningLevel: 'L1' },
        settings,
        today
      ).revisionStatus
    ).toBe('Check dates');

    // L1 = 3 days. First study Dec 9 -> next rev Dec 12 -> Overdue on Dec 13
    const overdue = computeTopicDerived(
      { ...baseTopic, learningLevel: 'L1', firstStudyDate: '2026-12-09' },
      settings,
      today
    );
    expect(overdue.nextRevisionDate).toBe('2026-12-12');
    expect(overdue.revisionStatus).toBe('Overdue');

    // L1 = 3 days. First study Dec 10 -> next rev Dec 13 -> Due today
    const dueToday = computeTopicDerived(
      { ...baseTopic, learningLevel: 'L1', firstStudyDate: '2026-12-10' },
      settings,
      today
    );
    expect(dueToday.nextRevisionDate).toBe('2026-12-13');
    expect(dueToday.revisionStatus).toBe('Due today');

    // L2 = 7 days. First study Dec 10 -> next rev Dec 17 -> Due within 7 days
    const within7 = computeTopicDerived(
      { ...baseTopic, learningLevel: 'L2', firstStudyDate: '2026-12-10' },
      settings,
      today
    );
    expect(within7.nextRevisionDate).toBe('2026-12-17');
    expect(within7.revisionStatus).toBe('Due within 7 days');

    // L4 = 30 days. Last rev Dec 12 -> next rev Jan 11 -> Scheduled
    const scheduled = computeTopicDerived(
      {
        ...baseTopic,
        learningLevel: 'L4',
        firstStudyDate: '2026-12-01',
        lastRevisionDate: '2026-12-12',
      },
      settings,
      today
    );
    expect(scheduled.nextRevisionDate).toBe('2027-01-11');
    expect(scheduled.revisionStatus).toBe('Scheduled');
  });

  it('rejects future dates and lastRevisionDate earlier than firstStudyDate', () => {
    const today = '2026-12-13';
    expect(validateTopicDates('2026-12-14', null, today).valid).toBe(false);
    expect(validateTopicDates('2026-12-10', '2026-12-09', today).valid).toBe(false);
    expect(validateTopicDates(null, '2026-12-10', today).valid).toBe(false);
    expect(validateTopicDates('2026-12-10', '2026-12-12', today).valid).toBe(true);
  });
});

describe('IndexedDB Persistence, CRUD, Undo & Consistency', () => {
  let dbName;

  beforeEach(() => {
    dbName = `test-db-${Date.now()}-${Math.random()}`;
  });

  it('seeds IndexedDB once, persists edits across reload, creates unique IDs, and supports undo', async () => {
    const db1 = new SdePrepDatabase(dbName);
    const storage1 = createDexieStorage(db1);
    const store1 = createPrepStore(storage1);

    await store1.getState().init();
    expect(store1.getState().subjects).toHaveLength(29);
    expect(store1.getState().topics).toHaveLength(1988);

    // Add topic to DSA
    const added = await store1.getState().addTopic({
      subjectId: 'sub-01',
      module: 'Trees',
      name: 'Morris Traversal',
      description: 'O(1) space tree traversal',
      priority: 'Critical',
    });
    expect(added.id).toBe('01-235');
    expect(store1.getState().topics).toHaveLength(1989);

    // Toggle consistency day
    await store1.getState().toggleConsistencyDay('sub-01', '2026-12-13');
    expect(store1.getState().consistency['sub-01']['2026-12-13']).toBe(true);

    // Update topic assessment
    await store1.getState().updateTopic('01-001', {
      learningLevel: 'L4',
      theoryStatus: 'Done',
      practicalStatus: 'Done',
      interviewStatus: 'Done',
      notes: 'Logarithm change of base rule',
    });

    await db1.close();

    // Simulate page reload with a fresh Dexie instance & fresh Zustand store
    const db2 = new SdePrepDatabase(dbName);
    const storage2 = createDexieStorage(db2);
    const store2 = createPrepStore(storage2);
    await store2.getState().init();

    expect(store2.getState().topics).toHaveLength(1989);
    const reloadedAdded = store2.getState().topics.find((t) => t.id === '01-235');
    expect(reloadedAdded.name).toBe('Morris Traversal');
    const reloaded01 = store2.getState().topics.find((t) => t.id === '01-001');
    expect(reloaded01.learningLevel).toBe('L4');
    expect(reloaded01.notes).toBe('Logarithm change of base rule');
    expect(store2.getState().consistency['sub-01']['2026-12-13']).toBe(true);

    // Test delete + undo
    await store2.getState().deleteTopics(['01-235']);
    expect(store2.getState().topics).toHaveLength(1988);
    await store2.getState().undoLastAction();
    expect(store2.getState().topics).toHaveLength(1989);
    expect(store2.getState().topics.find((t) => t.id === '01-235')).toBeDefined();

    await db2.close();
  });

  it('generates globally unique Topic IDs', () => {
    const subj = { id: 'sub-01', number: 1, sheetName: '01 DSA' };
    const id = generateUniqueTopicId(subj, seedWorkbook.topics);
    expect(id).toBe('01-235');
  });
});

describe('Excel Import/Export & JSON Backup Round-Trip', () => {
  it('exports workbook to xlsx, detects duplicates on re-import, and preserves existing progress', () => {
    const state = buildInitialSeedState('2026-12-13');
    // Customize topic 01-001
    state.topics[0] = {
      ...state.topics[0],
      learningLevel: 'L5',
      theoryStatus: 'Done',
      practicalStatus: 'Done',
      interviewStatus: 'Done',
      notes: 'Mastered this!',
    };

    const wb = buildExcelWorkbook(state, '2026-12-13');
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });

    const parsed = parseExcelWorkbook(buf);
    expect(parsed.subjects).toHaveLength(29);
    expect(parsed.topics).toHaveLength(1988);

    // Now test importing an edited file against existing state where 01-001 has user progress
    const freshSeed = buildInitialSeedState('2026-12-13');
    freshSeed.topics[0].notes = 'Do not lose my notes';
    freshSeed.topics[0].learningLevel = 'L3';

    // Add a new topic into parsed
    parsed.topics.push({
      id: '01-999',
      sheetName: '01 DSA',
      module: 'Graphs',
      name: 'Johnson Algorithm',
      description: 'All-pairs shortest paths',
      priority: 'Important',
      learningLevel: 'Unassessed',
      theoryStatus: 'Unassessed',
      practicalStatus: 'Unassessed',
      interviewStatus: 'Unassessed',
      firstStudyDate: null,
      lastRevisionDate: null,
      confidence: 'Unassessed',
      notes: '',
      plannedWeek: 9,
      archived: false,
      order: 235,
    });

    const preview = buildExcelImportPreview(parsed, freshSeed);
    expect(preview.duplicateTopics).toHaveLength(1988);
    expect(preview.newTopics).toHaveLength(1);

    const applied = applyExcelImport(preview, freshSeed, { mode: 'skip-duplicates' });
    expect(applied.topics).toHaveLength(1989);
    expect(applied.topics[0].notes).toBe('Do not lose my notes');
    expect(applied.topics[0].learningLevel).toBe('L3');
    expect(applied.topics.find((t) => t.id === '01-999')).toBeDefined();
  });

  it('round-trips complete JSON backup including consistency history', () => {
    const state = buildInitialSeedState('2026-12-13');
    state.consistency = { 'sub-01': { '2026-12-13': true } };
    const json = buildJsonBackup(state);
    const restored = parseJsonBackup(json);
    expect(restored.subjects).toHaveLength(29);
    expect(restored.topics).toHaveLength(1988);
    expect(restored.consistency['sub-01']['2026-12-13']).toBe(true);
  });
});

describe('UI Behavior Verification', () => {
  it('persists an appearance choice and falls back to Arctic Blue for an unknown theme', () => {
    const root = document.documentElement;
    const key = 'sde-prep-theme';
    try {
      expect(WORKSPACE_THEMES).toHaveLength(8);
      expect(WORKSPACE_THEMES.filter(({ mode }) => mode === 'dark')).toHaveLength(3);
      selectWorkspaceTheme('violet-night');
      expect(root.dataset.themeMode).toBe('dark');
      expect(readWorkspaceTheme().id).toBe('violet-night');

      localStorage.setItem(key, 'unknown-theme');
      expect(readWorkspaceTheme().id).toBe('arctic-blue');
    } finally {
      localStorage.removeItem(key);
      delete root.dataset.theme;
      delete root.dataset.themeMode;
    }
  });

  it('previews five topics per module and lets the reader reveal or hide the rest', () => {
    const { settings, topics } = buildInitialSeedState('2026-12-13');
    const moduleTopics = topics
      .filter((topic) => topic.subjectId === 'sub-01' && topic.module === 'Mathematical foundations')
      .map((topic) => computeTopicDerived(topic, settings, '2026-12-13'));
    const card = <ModuleCard moduleName="Mathematical foundations" topics={moduleTopics} isExpanded />;
    const { rerender } = render(card);
    const displayedTopics = () => screen.getAllByRole('button', { name: /Readiness status for/i });

    expect(displayedTopics()).toHaveLength(5);
    fireEvent.click(screen.getByRole('button', { name: /5 more topics/i }));
    expect(displayedTopics()).toHaveLength(10);
    fireEvent.click(screen.getByRole('button', { name: 'Show 5 topics' }));
    expect(displayedTopics()).toHaveLength(5);
    rerender(React.cloneElement(card, { forceShowAll: true }));
    expect(displayedTopics()).toHaveLength(10);
    rerender(card);
    expect(displayedTopics()).toHaveLength(5);
  });

  it('combines subject priority, category and search while keeping archived progress available', async () => {
    const seed = buildInitialSeedState(new Date().toISOString().slice(0, 10));
    usePrepStore.setState({ ...seed, isLoaded: true, isLoading: false, error: null });
    render(<MemoryRouter><SubjectsPage /></MemoryRouter>);

    const table = () => within(screen.getByRole('table'));
    expect(table().getAllByRole('row')).toHaveLength(30);
    fireEvent.click(screen.getByRole('button', { name: 'Databases & SQL' }));
    expect(table().getAllByRole('row')).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { name: /^Important / }));
    expect(screen.getByText('No subjects match these filters.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Critical / }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search subjects and descriptions' }), { target: { value: 'optimization' } });
    const subject = table().getByRole('rowheader', { name: /Database Design and Optimization/i });
    expect(subject).toBeInTheDocument();
    expect(table().queryByRole('rowheader', { name: /Database Management Systems/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Actions for Database Design and Optimization' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Archive subject' }));
    });
    fireEvent.click(screen.getByRole('button', { name: 'Archived (1)' }));
    expect(table().getByRole('link', { name: 'Database Design and Optimization' })).toBeInTheDocument();
    expect(table().getAllByText(/0\/\d+ ready/).length).toBeGreaterThan(0);
  });

  it('clicking incomplete topic readiness checkbox opens assessment controls instead of marking Ready', () => {
    const onOpenAssessment = vi.fn();
    const onOpenTopic = vi.fn();
    const topic = computeTopicDerived(
      seedWorkbook.topics[0],
      buildInitialSeedState('2026-12-13').settings,
      '2026-12-13'
    );

    render(
      <MemoryRouter>
        <ModuleCard
          moduleName="Mathematical foundations"
          topics={[topic]}
          isExpanded
          onToggleExpand={() => {}}
          onOpenTopic={onOpenTopic}
          onOpenAssessment={onOpenAssessment}
          onAddTopicInModule={() => {}}
          onRenameModule={() => {}}
          onReorderModule={() => {}}
          onDeleteModule={() => {}}
          onReorderTopic={() => {}}
          isFirst
          isLast
          bulkSelectMode={false}
          selectedTopicIds={new Set()}
          onToggleTopicSelect={() => {}}
        />
      </MemoryRouter>
    );

    const checkboxBtn = screen.getByRole('button', {
      name: /Readiness status for Logarithms: Unassessed/i,
    });
    fireEvent.click(checkboxBtn);
    expect(onOpenAssessment).toHaveBeenCalledWith('01-001');
  });
});

describe('Goal-Based Study Planning, Sessions & Daily Goals Synchronization', () => {
  let dbName;

  beforeEach(() => {
    dbName = `goal-test-db-${Date.now()}-${Math.random()}`;
  });

  it('keeps planned task completion separate from interview readiness, avoids double counting, and persists across reload', async () => {
    const db1 = new SdePrepDatabase(dbName);
    const storage1 = createDexieStorage(db1);
    const store1 = createPrepStore(storage1);
    await store1.getState().init();

    const today = new Date().toISOString().slice(0, 10);
    const yesterdayDate = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

    // 1. Schedule existing topic twice onto today -> prevents duplicate (topicId, date)
    await store1.getState().scheduleTopicsToDate({
      topicIds: ['02-001', '02-001'],
      date: today,
      activityTag: 'Learning',
    });
    expect(store1.getState().dailyTasks).toHaveLength(1);
    expect(store1.getState().topics).toHaveLength(1988); // No topic record duplication

    // 2. Schedule a task on yesterday and carry forward
    await store1.getState().scheduleTopicsToDate({
      topicIds: ['02-002'],
      date: yesterdayDate,
      activityTag: 'Learning',
    });
    await store1.getState().carryForwardUnfinishedTasks({
      beforeDate: today,
      targetDate: today,
    });
    expect(store1.getState().dailyTasks.filter((t) => t.date === today)).toHaveLength(2);
    expect(store1.getState().dailyTasks.find((t) => t.topicId === '02-002').carriedFromDate).toBe(
      yesterdayDate
    );

    // 3. Create auto goal for OOP (sub-02)
    await store1.getState().addDailyGoal({
      date: today,
      title: 'Complete 2 OOP topics',
      goalMode: 'auto',
      targetCount: 2,
      subjectId: 'sub-02',
      activityFilter: 'Any',
      recurrence: 'daily',
    });

    // 4. Mark first task completed -> marks consistency and study date, but Readiness stays Unassessed/Pending (not Ready!)
    const task1 = store1.getState().dailyTasks.find((t) => t.topicId === '02-001');
    await store1.getState().updateDailyTaskStatus(task1.id, 'completed');

    const sAfterTask = store1.getState();
    const oop1 = sAfterTask.topics.find((t) => t.id === '02-001');
    expect(oop1.firstStudyDate).toBe(today);
    expect(sAfterTask.consistency['sub-02'][today]).toBe(true);
    const derivedOop1 = computeTopicDerived(oop1, sAfterTask.settings, today);
    expect(derivedOop1.isReady).toBe(false);

    // 5. Log a Study Session for the SAME topic 02-001 on today -> goal count must remain 1 (no double counting!)
    await store1.getState().addStudySession({
      date: today,
      subjectId: 'sub-02',
      module: oop1.module,
      topicIds: ['02-001'],
      activityType: 'Learning',
      completionStatus: 'Completed',
      learningAssessment: 'L2',
      notes: 'Reviewed encapsulation and abstraction.',
    });

    const sAfterSession = store1.getState();
    const derivedAll = sAfterSession.topics.map((t) =>
      computeTopicDerived(t, sAfterSession.settings, today)
    );
    const derivedById = new Map(derivedAll.map((t) => [t.id, t]));
    const subjectsById = new Map(sAfterSession.subjects.map((s) => [s.id, s]));

    const dailyMetrics = computeDailyStudyMetrics(
      today,
      sAfterSession.dailyTasks,
      sAfterSession.dailyGoals,
      sAfterSession.studySessions,
      derivedAll,
      derivedById,
      subjectsById
    );
    expect(dailyMetrics.plannedCount).toBe(2);
    expect(dailyMetrics.completedCount).toBe(1);
    expect(dailyMetrics.completionPct).toBe(50);
    // Goal should be 1/2 (deduplicated topic 02-001 across task + session!)
    expect(dailyMetrics.goalsForDate[0].currentCount).toBe(1);
    expect(dailyMetrics.goalsForDate[0].isAchieved).toBe(false);

    // Week progress based strictly on tasks (never hours)
    const weekMetrics = computeWeeklyWorkspaceMetrics(
      today,
      sAfterSession.dailyTasks,
      sAfterSession.dailyGoals,
      sAfterSession.studySessions,
      derivedAll,
      derivedById,
      subjectsById
    );
    expect(weekMetrics.plannedTasks).toBeGreaterThanOrEqual(2);
    expect(weekMetrics).not.toHaveProperty('targetHours');
    expect(weekMetrics).not.toHaveProperty('actualHours');

    // JSON backup round-trip includes tasks, goals, and sessions
    const backup = buildJsonBackup(sAfterSession);
    const restored = parseJsonBackup(backup);
    expect(restored.dailyTasks).toHaveLength(2);
    expect(restored.dailyGoals).toHaveLength(1);
    expect(restored.studySessions).toHaveLength(1);

    await db1.close();

    // Verify IndexedDB reload persistence
    const db2 = new SdePrepDatabase(dbName);
    const store2 = createPrepStore(createDexieStorage(db2));
    await store2.getState().init();
    expect(store2.getState().dailyTasks).toHaveLength(2);
    expect(store2.getState().dailyGoals).toHaveLength(1);
    expect(store2.getState().studySessions).toHaveLength(1);
    await db2.close();
  });

  it('simplified Weekly Planner schedules topics from Available Syllabus Bucket and syncs with Today Study UI', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const seed = buildInitialSeedState(today);
    usePrepStore.setState({
      ...seed,
      isLoaded: true,
      isLoading: false,
      error: null,
    });

    const { unmount } = render(
      <MemoryRouter>
        <WeeklyPlannerPage />
      </MemoryRouter>
    );

    expect(screen.getByText('Available Syllabus Bucket')).toBeInTheDocument();
    expect(screen.queryByText(/12-Week Overview/i)).not.toBeInTheDocument();
    const calendar = within(screen.getByRole('region', { name: 'Monday to Sunday columns' }));
    expect(calendar.getAllByRole('article')).toHaveLength(7);
    expect(calendar.getAllByRole('button', { name: /Add Task for/i })).toHaveLength(7);

    const syllabus = within(screen.getByRole('region', { name: 'Available syllabus bucket' }));
    expect(syllabus.queryAllByRole('button', { expanded: true })).toHaveLength(0);
    const dsa = syllabus.getByRole('button', { name: /Data Structures and Algorithms/i });
    const oop = syllabus.getByRole('button', { name: /Object-Oriented Programming/i });
    fireEvent.click(dsa);
    expect(dsa).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(oop);
    expect(dsa).toHaveAttribute('aria-expanded', 'false');
    expect(oop).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(oop);
    expect(syllabus.queryAllByRole('button', { expanded: true })).toHaveLength(0);
    fireEvent.click(dsa);

    // Select an entire module in DSA
    const selectModuleBtn = screen.getByLabelText('Select module Mathematical foundations');
    fireEvent.click(selectModuleBtn);
    fireEvent.click(screen.getByRole('button', { name: 'Modules' }));
    expect(screen.getByLabelText('Select module Mathematical foundations')).toBeChecked();

    const addBtn = screen.getByRole('button', { name: /Add to Plan/i });
    fireEvent.click(addBtn);

    // Wait briefly for store promise tick
    await new Promise((r) => setTimeout(r, 20));
    expect(usePrepStore.getState().dailyTasks.length).toBeGreaterThan(0);
    const scheduledSubject = calendar.getByText('DSA').closest('details');
    expect(scheduledSubject).not.toHaveAttribute('open');
    fireEvent.click(calendar.getByText('DSA'));
    expect(scheduledSubject).toHaveAttribute('open');

    unmount();

    // Verify scheduled topics appear automatically inside Today's Study
    render(
      <MemoryRouter>
        <TodaysStudyPage />
      </MemoryRouter>
    );

    const taskList = within(screen.getByRole('region', { name: /Today’s Tasks/i }));
    const dsaStudy = taskList.getByRole('button', { name: /Data Structures and Algorithms/i });
    expect(dsaStudy).toHaveAttribute('aria-expanded', 'false');
    expect(taskList.queryByText(/Logarithms/i)).not.toBeInTheDocument();
    fireEvent.click(dsaStudy);
    const mathModule = taskList.getByText('Mathematical foundations');
    expect(mathModule.closest('details')).not.toHaveAttribute('open');
    fireEvent.click(mathModule);
    expect(taskList.getByRole('button', { name: /Mark "Logarithms" completed/i })).toBeVisible();

    // Schedule an OOP topic as well so Today's Study has two subject groups.
    await act(async () => {
      await usePrepStore.getState().scheduleTopicsToDate({
        topicIds: ['02-001'],
        date: today,
        activityTag: 'Learning',
      });
    });

    const oopSubject = taskList.getByRole('button', { name: /Object-Oriented Programming/i });
    expect(oopSubject).toHaveAttribute('aria-expanded', 'false');

    // Compact checklist hides assessment dropdowns until a topic is expanded
    expect(screen.queryByLabelText(/Learning level for Procedural vs OOP/i)).not.toBeInTheDocument();

    // Opening an OOP subject closes DSA and updates Daily Focus.
    fireEvent.click(oopSubject);
    expect(oopSubject).toHaveAttribute('aria-expanded', 'true');
    expect(dsaStudy).toHaveAttribute('aria-expanded', 'false');
    expect(within(screen.getByRole('region', { name: 'Daily Focus' })).getByText('Object-Oriented Programming')).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: /Planned tasks for Data Structures and Algorithms/i })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: /Planned tasks for Object-Oriented Programming/i })
    ).toBeInTheDocument();
    fireEvent.click(taskList.getByText('OOP fundamentals'));

    // Expand topic row to update learning assessment
    fireEvent.click(screen.getByLabelText(/Expand options for Procedural vs OOP/i));
    const levelSelect = screen.getByLabelText(/Learning level for Procedural vs OOP/i);
    expect(levelSelect).toBeInTheDocument();
    await act(async () => {
      fireEvent.change(levelSelect, { target: { value: 'L4' } });
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(
      usePrepStore.getState().topics.find((t) => t.id === '02-001')?.learningLevel
    ).toBe('L4');

    fireEvent.click(oopSubject);
    expect(taskList.queryAllByRole('button', { expanded: true })).toHaveLength(0);

    const summary = within(screen.getByRole('region', { name: 'Daily study summary' }));
    expect(summary.getByLabelText('Select study date')).toHaveValue(today);
    expect(summary.getByText('Daily progress')).toBeInTheDocument();
    const addTask = screen.getByRole('button', { name: /^Add Task$/i });
    expect(summary.getByRole('button', { name: /^Add Task$/i })).toBe(addTask);
    fireEvent.click(addTask);
    expect(screen.getByLabelText(/Bucket subject/i)).toBeInTheDocument();
  });
});
