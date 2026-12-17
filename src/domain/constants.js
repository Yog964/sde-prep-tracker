export const PRIORITIES = ['Critical', 'Important', 'Supplementary'];

export const LEARNING_LEVEL_OPTIONS = [
  { value: 'Unassessed', defaultInterval: 1, meaning: 'No topic-level self-assessment recorded' },
  { value: 'L0', defaultInterval: 1, meaning: 'Not started' },
  { value: 'L1', defaultInterval: 3, meaning: 'Familiar with the concept' },
  { value: 'L2', defaultInterval: 7, meaning: 'Understand theory and internal working' },
  { value: 'L3', defaultInterval: 14, meaning: 'Can implement or demonstrate' },
  { value: 'L4', defaultInterval: 30, meaning: 'Interview-ready: can handle advanced follow-ups' },
  { value: 'L5', defaultInterval: 60, meaning: 'Mastered: justify decisions and unfamiliar scenarios' },
];

export const THEORY_STATUSES = ['Unassessed', 'Not started', 'In progress', 'Done'];
export const PRACTICAL_STATUSES = ['Unassessed', 'Not started', 'In progress', 'Done', 'N/A'];
export const INTERVIEW_STATUSES = ['Unassessed', 'Not started', 'In progress', 'Done'];
export const CONFIDENCE_LEVELS = ['Unassessed', 'Low', 'Medium', 'High', 'Very high'];

export const READINESS_STATES = ['Ready', 'Pending', 'Unassessed'];

export const REVISION_STATUSES = [
  'Overdue',
  'Due today',
  'Due within 7 days',
  'Scheduled',
  'Missing first study',
  'Check dates',
  'No study date',
  'Unassessed',
];

export const PRIORITY_WEIGHT = {
  Critical: 0,
  Important: 1,
  Supplementary: 2,
};

export const PRIORITY_BADGE_STYLES = {
  Critical: 'bg-ui-danger-soft text-ui-danger-ink border-ui-danger-border font-semibold',
  Important: 'bg-ui-accent-soft text-ui-accent-ink border-ui-accent-border font-semibold',
  Supplementary: 'bg-ui-panel text-ui-muted border-ui-line',
};

export const READINESS_BADGE_STYLES = {
  Ready: 'bg-ui-success-soft text-ui-success-ink border-ui-success-border font-semibold',
  Pending: 'bg-ui-warning-soft text-ui-warning-ink border-ui-warning-border font-semibold',
  Unassessed: 'bg-ui-panel text-ui-muted border-ui-line',
};

export const LEARNING_LEVEL_BADGE_STYLES = {
  Unassessed: 'bg-ui-panel text-ui-muted border-ui-line',
  L0: 'bg-ui-panel text-ui-copy border-ui-line',
  L1: 'bg-ui-warning-soft/70 text-ui-warning-ink border-ui-warning-border',
  L2: 'bg-ui-warning-soft text-ui-warning-ink border-ui-warning-border',
  L3: 'bg-ui-accent-soft text-ui-accent-ink border-ui-accent-border',
  L4: 'bg-ui-success-soft text-ui-success-ink border-ui-success-border font-semibold',
  L5: 'bg-ui-success-soft text-ui-success-ink border-ui-success-border font-semibold',
};

export const STATUS_BADGE_STYLES = {
  Unassessed: 'bg-ui-panel text-ui-muted border-ui-line',
  'Not started': 'bg-ui-panel text-ui-copy border-ui-line',
  'In progress': 'bg-ui-warning-soft text-ui-warning-ink border-ui-warning-border',
  Done: 'bg-ui-success-soft text-ui-success-ink border-ui-success-border font-semibold',
  'N/A': 'bg-ui-panel text-ui-muted border-ui-line',
};

export const REVISION_BADGE_STYLES = {
  Overdue: 'bg-ui-danger-soft text-ui-danger-ink border-ui-danger-border font-semibold',
  'Due today': 'bg-ui-warning-soft text-ui-warning-ink border-ui-warning-border font-semibold',
  'Due within 7 days': 'bg-ui-accent-soft text-ui-accent-ink border-ui-accent-border font-semibold',
  Scheduled: 'bg-ui-success-soft text-ui-success-ink border-ui-success-border',
  'Missing first study': 'bg-ui-danger-soft text-ui-danger-ink border-ui-danger-border',
  'Check dates': 'bg-ui-danger-soft text-ui-danger-ink border-ui-danger-border',
  'No study date': 'bg-ui-warning-soft text-ui-warning-ink border-ui-warning-border',
  Unassessed: 'bg-ui-panel text-ui-muted border-ui-line',
};

export const CONFIDENCE_BADGE_STYLES = {
  Unassessed: 'bg-ui-panel text-ui-muted border-ui-line',
  Low: 'bg-ui-danger-soft text-ui-danger-ink border-ui-danger-border',
  Medium: 'bg-ui-warning-soft text-ui-warning-ink border-ui-warning-border',
  High: 'bg-ui-accent-soft text-ui-accent-ink border-ui-accent-border',
  'Very high': 'bg-ui-success-soft text-ui-success-ink border-ui-success-border',
};

export const STUDY_ACTIVITY_TYPES = ['Learning', 'Revision', 'Coding', 'Interview Practice'];

export const SESSION_STATUSES = ['Completed', 'In Progress', 'Needs Revision'];

export const DAILY_TASK_STATUSES = ['pending', 'in_progress', 'completed'];

export const DAILY_TASK_STATUS_LABELS = {
  pending: 'Pending',
  in_progress: 'In Progress',
  completed: 'Completed',
};

export const DAILY_TASK_STATUS_BADGE_STYLES = {
  pending: 'bg-ui-panel text-ui-muted border-ui-line',
  in_progress: 'bg-ui-warning-soft text-ui-warning-ink border-ui-warning-border font-semibold',
  completed: 'bg-ui-success-soft text-ui-success-ink border-ui-success-border font-semibold',
};

export const ACTIVITY_TYPE_BADGE_STYLES = {
  Learning: 'bg-ui-accent-soft text-ui-accent-ink border-ui-accent-border font-semibold',
  Revision: 'bg-ui-warning-soft text-ui-warning-ink border-ui-warning-border font-semibold',
  Coding: 'bg-ui-success-soft text-ui-success-ink border-ui-success-border font-semibold',
  'Interview Practice': 'bg-ui-plum-soft text-ui-plum border-ui-plum-border font-semibold',
};

export const SESSION_STATUS_BADGE_STYLES = {
  Completed: 'bg-ui-success-soft text-ui-success-ink border-ui-success-border font-semibold',
  'In Progress': 'bg-ui-warning-soft text-ui-warning-ink border-ui-warning-border font-semibold',
  'Needs Revision': 'bg-ui-danger-soft text-ui-danger-ink border-ui-danger-border font-semibold',
};

export const DAY_OF_WEEK_LABELS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

export const DAY_OF_WEEK_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const GOAL_RECURRENCE_OPTIONS = [
  { value: 'none', label: 'One-time (selected date)' },
  { value: 'daily', label: 'Recurring Daily' },
  { value: 'weekdays', label: 'Recurring Weekdays (Mon–Fri)' },
];

export const GOAL_TEMPLATES = [
  {
    id: 'tpl-oop',
    title: 'Complete 5 OOP topics',
    subjectMatch: 'Object-Oriented Programming',
    goalMode: 'auto',
    activityFilter: 'Any',
    targetCount: 5,
    unitLabel: 'topics',
  },
  {
    id: 'tpl-dbms',
    title: 'Revise 3 DBMS concepts',
    subjectMatch: 'Database Management Systems',
    goalMode: 'auto',
    activityFilter: 'Revision',
    targetCount: 3,
    unitLabel: 'concepts',
  },
  {
    id: 'tpl-dsa',
    title: 'Solve 5 DSA problems',
    subjectMatch: 'Data Structures and Algorithms',
    goalMode: 'auto',
    activityFilter: 'Coding',
    targetCount: 5,
    unitLabel: 'problems',
  },
  {
    id: 'tpl-sql',
    title: 'Practise 10 SQL queries',
    subjectMatch: 'SQL',
    goalMode: 'auto',
    activityFilter: 'Coding',
    targetCount: 10,
    unitLabel: 'queries',
  },
  {
    id: 'tpl-os-mod',
    title: 'Complete one OS module',
    subjectMatch: 'Operating Systems',
    goalMode: 'module',
    activityFilter: 'Any',
    targetCount: 1,
    unitLabel: 'module',
  },
  {
    id: 'tpl-interview',
    title: 'Prepare 10 interview questions',
    subjectMatch: '',
    goalMode: 'auto',
    activityFilter: 'Interview Practice',
    targetCount: 10,
    unitLabel: 'questions',
  },
  {
    id: 'tpl-custom',
    title: 'Complete custom preparation tasks',
    subjectMatch: '',
    goalMode: 'manual',
    activityFilter: 'Any',
    targetCount: 1,
    unitLabel: 'tasks',
  },
];
