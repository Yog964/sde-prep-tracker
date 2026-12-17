export const NAV_GROUPS = [
  {
    id: 'workspace',
    label: null,
    items: [
      { to: '/', label: 'Dashboard', icon: 'home', pageIcon: 'chart', tone: 'blue', end: true },
      { to: '/today', label: "Today's Study", icon: 'calendarCheck', tone: 'mint', badgeKey: 'today' },
      { to: '/planner', label: 'Weekly Planner', icon: 'calendar', tone: 'plum' },
    ],
  },
  {
    id: 'syllabus',
    label: 'Syllabus & Queue',
    items: [
      { to: '/subjects', label: 'All Subjects', icon: 'folder', pageIcon: 'layers', tone: 'sky' },
      { to: '/revisions', label: 'Revision Queue', icon: 'bell', tone: 'coral', badgeKey: 'due' },
      { to: '/consistency', label: 'Consistency Tracker', icon: 'checkSquare', tone: 'butter' },
    ],
  },
  {
    id: 'insights',
    label: 'Insights & System',
    items: [
      { to: '/analytics', label: 'Analytics', icon: 'chart', tone: 'teal' },
      { to: '/settings', label: 'Settings', icon: 'settings', tone: 'lavender' },
    ],
  },
];

const NAV_ITEMS = NAV_GROUPS.flatMap((group) => group.items);

export function getWorkspacePageVisual(pathname) {
  return NAV_ITEMS.find((item) =>
    pathname === item.to || (!item.end && pathname.startsWith(`${item.to}/`))
  ) ?? NAV_ITEMS[0];
}
