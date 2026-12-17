import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { defaultStorage, readLegacyLocalTrackerData } from '../db/storage';
import { createHybridCloudStorage } from '../db/supabaseStorage';
import { usePrepStore } from '../store/usePrepStore';
import { setActiveThemeUserScope, setThemeSyncCallback } from '../workspaceTheme';
import {
  connectDeviceFolder, copyWorkspaceToDevice, getLocalSpaceStatus,
  grantDeviceFolder, scanDeviceFolderIntoWorkspace,
} from '../workspace/deviceFolder';
import { getWorkspaceSyncAdapter, setWorkspaceUserScope } from '../workspace/storage';
import { createWorkspaceCloudSync } from '../workspace/workspaceSync';

const AuthContext = createContext(null);

function choiceKey(userId) {
  return `sde-local-space-choice:${userId}`;
}

function buildSubjectsMap(subjects) {
  return new Map((subjects || []).map((s) => [s.id, s]));
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured);
  const [accountReady, setAccountReady] = useState(!isSupabaseConfigured);
  const [syncStatus, setSyncStatus] = useState({
    state: 'idle',
    message: '',
    dirty: false,
    updatedAt: null,
  });
  const [localSpace, setLocalSpace] = useState({
    supported: typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function',
    folder: null,
    permission: '',
    choice: '',
    needsPrompt: false,
  });

  const initializedUserIdRef = useRef(null);

  const inspectLocalSpace = useCallback(async (userId) => {
    const choice = localStorage.getItem(choiceKey(userId)) || '';
    const status = await getLocalSpaceStatus();
    const needsPrompt = !choice
      || (choice === 'folder' && status.supported && (!status.folder || status.permission !== 'granted'));

    setLocalSpace({
      ...status,
      choice,
      needsPrompt,
    });
    return { ...status, choice, needsPrompt };
  }, []);

  useEffect(() => {
    if (isSupabaseConfigured) return;
    let active = true;
    getLocalSpaceStatus().then((status) => {
      if (active) setLocalSpace({ ...status, choice: status.folder ? 'folder' : 'browser', needsPrompt: false });
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const hydrateAccount = useCallback(async (nextSession) => {
    const user = nextSession?.user;
    if (!user) {
      initializedUserIdRef.current = null;
      usePrepStore.getState().resetStoreState();
      usePrepStore.getState().setStorage(defaultStorage);
      setWorkspaceUserScope('');
      setActiveThemeUserScope('');
      setAccountReady(true);
      setSyncStatus({ state: 'idle', message: '', dirty: false, updatedAt: null });
      return;
    }

    if (initializedUserIdRef.current === user.id) {
      return;
    }
    initializedUserIdRef.current = user.id;

    try {
      setActiveThemeUserScope(user.id);
      const workspaceSync = createWorkspaceCloudSync(user.id, supabase);
      setWorkspaceUserScope(user.id, workspaceSync.adapter);
      setThemeSyncCallback((themeId) => workspaceSync.adapter.saveTrackerTheme(themeId));

      const cloudStorage = createHybridCloudStorage(user.id, supabase, setSyncStatus, {
        onRemoteData: (cloudData) => {
          usePrepStore.getState().applyRemoteSnapshot(cloudData);
        },
      });
      usePrepStore.getState().setStorage(cloudStorage);

      const hasLocal = await cloudStorage.hasLocalCache();
      if (hasLocal) {
        // Instant boot from local IndexedDB cache; cloud sync runs concurrently in background
        await Promise.all([
          usePrepStore.getState().init(),
          inspectLocalSpace(user.id),
        ]);
        setAccountReady(true);
        workspaceSync.hydrateFromCloud();
        return;
      }

      // First login on this browser: show syncing screen briefly while hydrating in parallel
      setAccountReady(false);
      await Promise.all([
        usePrepStore.getState().init(),
        workspaceSync.hydrateFromCloud(),
        inspectLocalSpace(user.id),
      ]);
    } finally {
      setAccountReady(true);
    }
  }, [inspectLocalSpace]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthLoading(false);
      setAccountReady(true);
      return undefined;
    }

    let active = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      const currentSession = data?.session ?? null;
      setSession(currentSession);
      setAuthLoading(false);
      await hydrateAccount(currentSession);
    }).catch(() => {
      if (!active) return;
      setAuthLoading(false);
      setAccountReady(true);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession ?? null);
      setAuthLoading(false);
      hydrateAccount(nextSession ?? null);
    });

    return () => {
      active = false;
      subscription?.subscription?.unsubscribe();
    };
  }, [hydrateAccount]);

  const syncNow = useCallback(async () => {
    const activeStorage = usePrepStore.getState().getStorage?.();
    if (typeof activeStorage?.syncNow === 'function') {
      return activeStorage.syncNow();
    }
    return true;
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !session?.user) return undefined;
    const onOnline = () => {
      syncNow();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [session?.user, syncNow]);

  const connectLocalFolder = useCallback(async () => {
    const userId = session?.user?.id;
    const folder = await connectDeviceFolder();
    if (userId) {
      localStorage.setItem(choiceKey(userId), 'folder');
    }
    getWorkspaceSyncAdapter()?.saveLocalFolderHint?.(folder.root?.name || 'SDE Prep Workspace');

    const subjectsMap = buildSubjectsMap(usePrepStore.getState().subjects);
    await scanDeviceFolderIntoWorkspace(folder, subjectsMap);
    await copyWorkspaceToDevice(folder, subjectsMap, { verify: false });

    const status = await getLocalSpaceStatus();
    setLocalSpace({
      ...status,
      choice: 'folder',
      needsPrompt: false,
    });
    return folder;
  }, [session?.user?.id]);

  const unlockLocalFolder = useCallback(async () => {
    const userId = session?.user?.id;
    const status = await getLocalSpaceStatus();
    if (!status.folder) {
      return connectLocalFolder();
    }
    const permission = await grantDeviceFolder(status.folder);
    if (permission !== 'granted') {
      setLocalSpace({
        ...status,
        choice: userId ? localStorage.getItem(choiceKey(userId)) || 'folder' : 'folder',
        permission,
        needsPrompt: true,
      });
      throw new Error('Folder permission was not granted.');
    }

    const subjectsMap = buildSubjectsMap(usePrepStore.getState().subjects);
    await scanDeviceFolderIntoWorkspace(status.folder, subjectsMap);
    await copyWorkspaceToDevice(status.folder, subjectsMap, { verify: false });

    setLocalSpace({
      ...status,
      choice: 'folder',
      permission,
      needsPrompt: false,
    });
    return status.folder;
  }, [connectLocalFolder, session?.user?.id]);

  const useBrowserLocalSpace = useCallback(() => {
    const userId = session?.user?.id;
    if (userId) {
      localStorage.setItem(choiceKey(userId), 'browser');
    }
    setLocalSpace((prev) => ({
      ...prev,
      choice: 'browser',
      needsPrompt: false,
    }));
  }, [session?.user?.id]);

  const refreshLocalSpace = useCallback(async () => {
    if (session?.user?.id) return inspectLocalSpace(session.user.id);
    const status = await getLocalSpaceStatus();
    const next = { ...status, choice: status.folder ? 'folder' : 'browser', needsPrompt: false };
    setLocalSpace(next);
    return next;
  }, [inspectLocalSpace, session?.user?.id]);

  const importLegacyLocalProgress = useCallback(async () => {
    const legacy = await readLegacyLocalTrackerData();
    await usePrepStore.getState().applyImportedData({
      ...legacy,
      message: 'Imported previous local browser progress into your account',
    });
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await syncNow();
    await supabase.auth.signOut();
  }, [syncNow]);

  const value = {
    authEnabled: isSupabaseConfigured,
    session,
    user: session?.user ?? null,
    authLoading,
    accountReady,
    syncStatus,
    localSpace,
    syncNow,
    signOut,
    connectLocalFolder,
    unlockLocalFolder,
    useBrowserLocalSpace,
    refreshLocalSpace,
    importLegacyLocalProgress,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
