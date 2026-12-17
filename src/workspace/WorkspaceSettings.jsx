import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FolderOpen, X } from 'lucide-react';
import {
  activeDeviceFolder, connectDeviceFolder, copyWorkspaceToDevice, disconnectDeviceFolder,
  grantDeviceFolder, queryDeviceFolder, scanDeviceFolderIntoWorkspace,
} from './deviceFolder';
import { getWorkspaceSyncAdapter, getWorkspaceUserId } from './storage';

const preferencesKey = 'sde-focus-preferences';
const themes = [
  { id: 'tracker', label: 'Tracker theme', swatch: 'linear-gradient(135deg,#dbeafe 50%,#334155 50%)' },
  { id: 'obsidian', label: 'Obsidian', canvas: '#171719', surface: '#222224', dark: true },
  { id: 'ink', label: 'Ink', canvas: '#141416', surface: '#202023', dark: true },
  { id: 'charcoal', label: 'Charcoal', canvas: '#1b1e22', surface: '#25292f', dark: true },
  { id: 'graphite', label: 'Graphite', canvas: '#282b31', surface: '#33363e', dark: true },
  { id: 'slate', label: 'Slate', canvas: '#28333f', surface: '#333f4d', dark: true },
  { id: 'mist', label: 'Silver Mist', canvas: '#dce0e7', surface: '#f0f2f6' },
  { id: 'porcelain', label: 'Porcelain', canvas: '#f2f3f5', surface: '#ffffff' },
  { id: 'parchment', label: 'Parchment', canvas: '#ebe5d7', surface: '#faf6eb' },
];

function activePreferencesKey() {
  const uid = getWorkspaceUserId();
  return uid ? `${preferencesKey}:${uid}` : preferencesKey;
}

export function readWorkspacePreferences() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(activePreferencesKey())); } catch { /* Use defaults. */ }
  return {
    theme: themes.some((theme) => theme.id === saved?.theme) ? saved.theme : 'tracker',
    minutes: Number.isInteger(saved?.minutes) && saved.minutes >= 1 && saved.minutes <= 180 ? saved.minutes : 25,
  };
}

export function saveWorkspacePreferences(preferences) {
  try {
    localStorage.setItem(activePreferencesKey(), JSON.stringify(preferences));
    getWorkspaceSyncAdapter()?.saveFocusPreferences?.(preferences);
  } catch { /* Keep session preferences. */ }
}

export function workspaceTheme(themeId) {
  const theme = themes.find((theme) => theme.id === themeId);
  if (!theme?.canvas) return undefined;
  const ink = theme.dark ? '#f1f2f5' : '#212934';
  const accent = theme.dark ? '#a6c8ff' : '#284d7b';
  const mix = (value, percent, base = theme.surface) => `color-mix(in srgb, ${value} ${percent}%, ${base})`;
  return {
    colorScheme: theme.dark ? 'dark' : 'light',
    '--bg-canvas': theme.canvas,
    '--bg-surface': theme.surface,
    '--bg-surface-elevated': mix(ink, 3),
    '--bg-surface-sub': mix(ink, 6),
    '--bg-input': mix(ink, 4),
    '--bg-surface-hover': mix(ink, 10),
    '--border-subtle': mix(ink, 16),
    '--border-strong': mix(ink, 28),
    '--border-divider': mix(ink, 14),
    '--progress-track': mix(ink, 20),
    '--text-primary': ink,
    '--text-secondary': theme.dark ? '#d6dce7' : '#384557',
    '--text-muted': theme.dark ? '#aab5c8' : '#526174',
    '--accent-blue': theme.dark ? '#78aaff' : '#3165a6',
    '--accent-blue-ink': accent,
    '--accent-blue-soft': mix(accent, 14),
    '--accent-blue-border': mix(accent, 27),
    '--accent-blue-strong': theme.dark ? '#245db6' : '#285d9c',
    '--accent-blue-hover': theme.dark ? '#1e4c96' : '#204b82',
  };
}

export function WorkspaceSettings({ open, onClose, preferences, onChange, subjects, fileLayoutKey, onDeviceIssue, onFolderChange }) {
  const dialog = useRef(null);
  const [folder, setFolder] = useState(null);
  const [permission, setPermission] = useState('');
  const [folderScanned, setFolderScanned] = useState(false);
  const [status, setStatus] = useState('');
  const [working, setWorking] = useState(false);
  const [minutes, setMinutes] = useState(preferences.minutes);
  const supported = typeof window.showDirectoryPicker === 'function';

  useEffect(() => {
    const element = dialog.current;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);
  useEffect(() => setMinutes(preferences.minutes), [preferences.minutes, open]);

  useEffect(() => {
    if (!supported) return;
    let active = true;
    activeDeviceFolder().then(async (saved) => {
      if (!active || !saved) return;
      setFolder(saved);
      const access = await queryDeviceFolder(saved);
      if (active) setPermission(access);
      if (access === 'granted') {
        await scanDeviceFolderIntoWorkspace(saved, subjects);
        if (active) {
          setFolderScanned(true);
          await onFolderChange?.();
        }
      } else if (active) {
        setFolderScanned(false);
      }
    }).catch(() => { if (active) setStatus('Could not load the connected folder.'); });
    return () => { active = false; };
  }, [supported, subjects, onFolderChange]);

  const sync = useCallback(async (target, verify = false) => {
    const access = await queryDeviceFolder(target);
    setPermission(access);
    if (access !== 'granted') return;
    const { copied, failed } = await copyWorkspaceToDevice(target, subjects, { verify });
    if (failed) {
      const message = 'Some items could not be copied. Your browser library still has them. Try Copy files again.';
      if (!verify) onDeviceIssue(message);
      setStatus(message);
    } else if (verify) {
      setStatus(copied ? `${copied} file${copied === 1 ? '' : 's'} copied.` : 'Your files are already copied.');
    }
  }, [subjects, onDeviceIssue]);

  useEffect(() => {
    if (!folder || !folderScanned || fileLayoutKey === null || working) return;
    const timer = setTimeout(() => {
      sync(folder).catch(() => onDeviceIssue('Could not copy files to the connected device folder.'));
    }, 350);
    return () => clearTimeout(timer);
  }, [folder, folderScanned, fileLayoutKey, working, onDeviceIssue, sync]);

  async function handleDevice(action) {
    setWorking(true);
    setStatus('');
    try {
      if (action === 'choose') {
        const selected = await connectDeviceFolder();
        setFolder(selected);
        setFolderScanned(false);
        const uid = getWorkspaceUserId();
        if (uid) localStorage.setItem(`sde-local-space-choice:${uid}`, 'folder');
        getWorkspaceSyncAdapter()?.saveLocalFolderHint?.(selected.root?.name || 'SDE Prep Workspace');
        const scanned = await scanDeviceFolderIntoWorkspace(selected, subjects);
        setFolderScanned(true);
        await onFolderChange?.();
        await sync(selected, true);
        setStatus(`Connected folder. ${scanned.imported} imported, ${scanned.linked} linked${scanned.truncated ? ', scan stopped at 500 entries' : `, ${scanned.missing} unavailable items hidden`}.`);
      } else if (action === 'disconnect') {
        await disconnectDeviceFolder();
        const uid = getWorkspaceUserId();
        if (uid) localStorage.setItem(`sde-local-space-choice:${uid}`, 'browser');
        setFolder(null);
        setPermission('');
        setFolderScanned(false);
        await onFolderChange?.();
      } else if (action === 'scan') {
        const access = permission === 'granted' ? permission : await grantDeviceFolder(folder);
        setPermission(access);
        if (access !== 'granted') {
          setStatus('Folder access was not granted.');
          return;
        }
        const scanned = await scanDeviceFolderIntoWorkspace(folder, subjects);
        setFolderScanned(true);
        await onFolderChange?.();
        setStatus(`Folder scan complete. ${scanned.imported} imported, ${scanned.linked} linked${scanned.truncated ? ', scan stopped at 500 entries so unmatched items were kept' : `, ${scanned.missing} unavailable items hidden`}.`);
      } else {
        if (action === 'grant') {
          const access = await grantDeviceFolder(folder);
          setPermission(access);
          if (access !== 'granted') {
            setStatus('Folder access was not granted.');
            return;
          }
          await scanDeviceFolderIntoWorkspace(folder, subjects);
          setFolderScanned(true);
          await onFolderChange?.();
        }
        await sync(folder, true);
      }
    } catch (error) {
      setStatus(error.name === 'AbortError' ? 'No folder was selected.' : 'Could not access the device folder. Choose it again or check its permissions.');
    } finally {
      setWorking(false);
    }
  }

  return (
    <dialog ref={dialog} className="focus-settings-dialog" aria-labelledby="focus-settings-title" onClose={onClose}>
      <header className="focus-settings-heading">
        <h2 id="focus-settings-title">Workspace Settings</h2>
        <button type="button" className="focus-icon" aria-label="Close Workspace Settings" onClick={onClose}><X size={17} /></button>
      </header>
      <div className="focus-settings-content">
        <section>
          <h3>Device folder</h3>
          <p>Connect a folder to keep its files in sync with the workspace. Only files and folders found there appear while it is selected.</p>
          {folder && <p className="focus-device-path"><FolderOpen size={15} aria-hidden="true" /> {folder.root.name} / {folder.managed.name}</p>}
          {supported ? (
            <div className="focus-settings-actions">
              <button type="button" className="btn-primary px-3 py-1.5 text-xs" disabled={working} onClick={() => handleDevice('choose')}>
                {folder ? 'Change folder' : 'Choose folder'}
              </button>
              {folder && <>
                <button type="button" className="focus-small-button" disabled={working} onClick={() => handleDevice(permission === 'granted' ? 'copy' : 'grant')}>
                  {permission === 'granted' ? 'Copy files' : 'Grant access'}
                </button>
                <button type="button" className="focus-small-button" disabled={working} onClick={() => handleDevice('scan')}>
                  Scan folder
                </button>
                <button type="button" className="focus-small-button" disabled={working} onClick={() => handleDevice('disconnect')}>Disconnect</button>
              </>}
            </div>
          ) : <p>Folder access requires a supported browser such as desktop Chrome or Edge.</p>}
          {(working || status) && <p role="status">{working ? 'Working with your device folder…' : status}</p>}
          {folder && <p>After changing files in Windows File Explorer, use <b>Scan folder</b> to refresh this list. Missing items are hidden and can reappear if restored.</p>}
        </section>
        <form onSubmit={(event) => {
          event.preventDefault();
          onChange({ ...preferences, minutes: Number(minutes) });
        }}>
          <h3>Focus duration</h3>
          <div className="focus-settings-actions">
            <label className="flex items-center gap-2">
              <input aria-label="Focus duration in minutes" type="number" min="1" max="180" required
                className="surface-input w-20 px-2 py-1.5" value={minutes} onChange={(event) => setMinutes(event.target.value)} />
              Minutes
            </label>
            <button type="submit" className="focus-small-button" disabled={Number(minutes) === preferences.minutes}>Save duration</button>
          </div>
        </form>
        <fieldset>
          <legend>Workspace theme</legend>
          <div className="focus-theme-options">
            {themes.map((theme) => (
              <label key={theme.id}>
                <input type="radio" name="focus-theme" checked={preferences.theme === theme.id}
                  onChange={() => onChange({ ...preferences, theme: theme.id })} />
                <span style={{ '--swatch': theme.swatch || theme.canvas }}>{theme.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </dialog>
  );
}
