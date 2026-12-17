import { afterEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { buildInitialSeedState } from '../db/storage';
import { usePrepStore } from '../store/usePrepStore';
import WorkspaceExplorer from '../workspace/WorkspaceExplorer';
import { WorkspaceGoals } from '../workspace/WorkspaceGoals';

afterEach(() => {
  const seed = buildInitialSeedState(new Date().toISOString().slice(0, 10));
  usePrepStore.setState({
    ...seed,
    isLoaded: true,
    isLoading: false,
    error: null,
  });
});

describe('Study Workspace Explorer & Subject-wise Daily Goals UI', () => {
  it('filters files across subjects via File Explorer search and shows first-time guide when empty', () => {
    const subjects = [
      { id: 'sub-01', name: 'DSA' },
      { id: 'sub-02', name: 'OS' },
    ];
    const resources = [
      { id: 'r1', kind: 'file', name: 'BinaryTrees.pdf', subjectId: 'sub-01', parentId: '' },
      { id: 'r2', kind: 'note', name: 'Deadlock Notes', subjectId: 'sub-02', parentId: '' },
    ];

    const { rerender } = render(
      <WorkspaceExplorer
        hidden={false}
        panelToggle={null}
        onSettings={() => {}}
        subjects={subjects}
        topics={[]}
        todayTopics={new Set()}
        resources={resources}
        byId={new Map(resources.map((r) => [r.id, r]))}
        subjectId="sub-01"
        parentId=""
        setLocation={() => {}}
        activeId=""
        openResources={[]}
        onOpen={() => {}}
        onCloseResource={() => {}}
        onError={() => {}}
        localSpaceLabel="StudyFolder"
      />
    );

    expect(screen.getByText('BinaryTrees.pdf')).toBeInTheDocument();
    expect(screen.queryByText('Deadlock Notes')).not.toBeInTheDocument();
    expect(screen.getByText('StudyFolder')).toBeInTheDocument();

    const searchInput = screen.getByLabelText('Search study files, notes, and links');
    fireEvent.change(searchInput, { target: { value: 'deadlock' } });
    expect(screen.getByText('Deadlock Notes')).toBeInTheDocument();
    expect(screen.getByText('OS', { selector: 'em' })).toBeInTheDocument();

    rerender(
      <WorkspaceExplorer
        hidden={false}
        panelToggle={null}
        onSettings={() => {}}
        subjects={subjects}
        topics={[]}
        todayTopics={new Set()}
        resources={[]}
        byId={new Map()}
        subjectId=""
        parentId=""
        setLocation={() => {}}
        activeId=""
        openResources={[]}
        onOpen={() => {}}
        onCloseResource={() => {}}
        onError={() => {}}
      />
    );
    fireEvent.change(screen.getByLabelText('Search study files, notes, and links'), { target: { value: '' } });
    expect(screen.getByText('Quick start for this space')).toBeInTheDocument();
  });

  it('displays subject-wise daily goals, updates progress, and syncs task completions', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const seed = buildInitialSeedState(today);
    const dsa = seed.subjects[0];
    const oop = seed.subjects[1];

    usePrepStore.setState({
      ...seed,
      dailyGoals: [
        {
          id: 'goal-dsa',
          date: today,
          title: 'Solve DSA arrays',
          goalMode: 'auto',
          targetCount: 2,
          unitLabel: 'topics',
          subjectId: dsa.id,
          module: '',
          linkedTopicIds: [],
          activityFilter: 'Any',
          recurrence: 'none',
          manualCompletedCount: 0,
          completed: false,
          perDateProgress: {},
        },
        {
          id: 'goal-oop',
          date: today,
          title: 'Revise OOP concepts',
          goalMode: 'manual',
          targetCount: 3,
          unitLabel: 'cards',
          subjectId: oop.id,
          module: '',
          linkedTopicIds: [],
          activityFilter: 'Any',
          recurrence: 'daily',
          manualCompletedCount: 0,
          completed: false,
          perDateProgress: {},
        },
      ],
      dailyTasks: [
        {
          id: 'task-dsa-1',
          date: today,
          type: 'topic',
          topicId: '01-001',
          subjectId: dsa.id,
          module: 'Mathematical foundations',
          title: 'Logarithms',
          activityTag: 'Learning',
          status: 'pending',
          order: 1,
        },
      ],
      isLoaded: true,
      isLoading: false,
      error: null,
    });

    render(
      <WorkspaceGoals
        hidden={false}
        switchTool={null}
        activeSubjectId={oop.id}
        activeSubjectName={oop.name}
      />
    );

    expect(screen.getByText('Current')).toBeInTheDocument();
    expect(screen.getByText('Revise OOP concepts')).toBeInTheDocument();
    expect(screen.getByText('Solve DSA arrays')).toBeInTheDocument();
    expect(screen.getByText('0/3 cards')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Increment progress for Revise OOP concepts'));
    await vi.waitFor(() => {
      expect(screen.getByText('1/3 cards')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByLabelText('Mark "Logarithms" completed'));
    await vi.waitFor(() => {
      expect(screen.getByText('1/2 topics')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Filter daily goals by subject'), { target: { value: 'current' } });
    expect(screen.getByText('Revise OOP concepts')).toBeInTheDocument();
    expect(screen.queryByText('Solve DSA arrays')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Goal/i }));
    fireEvent.change(screen.getByLabelText('New goal title'), { target: { value: 'Practice SOLID patterns' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add Goal' }));
    await vi.waitFor(() => {
      expect(screen.getByText('Practice SOLID patterns')).toBeInTheDocument();
    });
  });
});
