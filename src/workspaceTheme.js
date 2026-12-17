export const WORKSPACE_THEMES = [
  { id: 'arctic-blue', name: 'Arctic Blue', mode: 'light' },
  { id: 'emerald-green', name: 'Emerald Green', mode: 'light' },
  { id: 'royal-purple', name: 'Royal Purple', mode: 'light' },
  { id: 'sunset-orange', name: 'Sunset Orange', mode: 'light' },
  { id: 'rose-teal', name: 'Rose Teal', mode: 'light' },
  { id: 'dark-slate', name: 'Dark Slate', mode: 'dark' },
  { id: 'midnight-blue', name: 'Midnight Blue', mode: 'dark' },
  { id: 'violet-night', name: 'Violet Night', mode: 'dark' },
];

const STORAGE_KEY = 'sde-prep-theme';
const defaultTheme = WORKSPACE_THEMES[0];

let activeUserId = '';
let onThemeSync = null;

function storageKey() {
  return activeUserId ? `${STORAGE_KEY}:${activeUserId}` : STORAGE_KEY;
}

export function setActiveThemeUserScope(userId) {
  activeUserId = userId || '';
  applyWorkspaceTheme(readWorkspaceTheme());
}

export function setThemeSyncCallback(fn) {
  onThemeSync = typeof fn === 'function' ? fn : null;
}

export function syncTrackerThemeFromCloud(id) {
  const theme = resolveTheme(id);
  applyWorkspaceTheme(theme);
  try {
    window.localStorage.setItem(storageKey(), theme.id);
  } catch {
    // Ignore storage error.
  }
  return theme;
}

function resolveTheme(id) {
  return WORKSPACE_THEMES.find((theme) => theme.id === id) ?? defaultTheme;
}

export function readWorkspaceTheme() {
  try {
    return resolveTheme(window.localStorage.getItem(storageKey()) ?? window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return defaultTheme;
  }
}

export function applyWorkspaceTheme(theme) {
  document.documentElement.dataset.theme = theme.id;
  document.documentElement.dataset.themeMode = theme.mode;
}

export function selectWorkspaceTheme(id) {
  const theme = resolveTheme(id);
  applyWorkspaceTheme(theme);
  try {
    window.localStorage.setItem(storageKey(), theme.id);
    onThemeSync?.(theme.id);
  } catch {
    // The selected palette can still be used when browser storage is unavailable.
  }
  return theme;
}
