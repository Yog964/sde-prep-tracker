import { workspaceDb, setWorkspaceUserScope } from './storage';
import { setThemeSyncCallback, syncTrackerThemeFromCloud } from '../workspaceTheme';

const CHUNK_SIZE = 300;

function sanitizeResourceForCloud(resource) {
  // Never store binary file blobs in cloud metadata.
  const { blob, ...meta } = resource;
  return meta;
}

export function createWorkspaceCloudSync(userId, supabase) {
  let queue = Promise.resolve();

  const enqueue = (fn) => {
    queue = queue.then(async () => {
      try {
        await fn();
      } catch (err) {
        console.warn('Workspace cloud sync paused:', err?.message || err);
      }
    });
    return queue;
  };

  async function upsertPreferencesPatch(patch) {
    const { data: existing } = await supabase
      .from('workspace_preferences')
      .select('tracker_theme, focus_preferences, focus_sessions, focus_layout, local_folder_hint')
      .eq('user_id', userId)
      .maybeSingle();

    const merged = {
      user_id: userId,
      tracker_theme: patch.tracker_theme !== undefined ? patch.tracker_theme : existing?.tracker_theme ?? null,
      focus_preferences: patch.focus_preferences !== undefined
        ? patch.focus_preferences
        : existing?.focus_preferences ?? {},
      focus_sessions: patch.focus_sessions !== undefined
        ? { ...(existing?.focus_sessions || {}), ...patch.focus_sessions }
        : existing?.focus_sessions ?? {},
      focus_layout: patch.focus_layout !== undefined
        ? patch.focus_layout
        : existing?.focus_layout ?? {},
      local_folder_hint: patch.local_folder_hint !== undefined
        ? patch.local_folder_hint
        : existing?.local_folder_hint ?? null,
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from('workspace_preferences')
      .upsert(merged, { onConflict: 'user_id' });
    if (error) throw error;
  }

  const adapter = {
    upsertResources(resources) {
      if (!resources?.length) return;
      enqueue(async () => {
        const now = new Date().toISOString();
        const rows = resources.map((item) => ({
          user_id: userId,
          id: item.id,
          kind: item.kind || 'file',
          data: sanitizeResourceForCloud(item),
          updated_at: now,
        }));
        for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
          const { error } = await supabase
            .from('workspace_resources')
            .upsert(rows.slice(i, i + CHUNK_SIZE), { onConflict: 'user_id,id' });
          if (error) throw error;
        }
      });
    },

    deleteResource(resourceId, annotationIds = []) {
      enqueue(async () => {
        if (annotationIds.length) {
          await supabase
            .from('workspace_annotations')
            .delete()
            .eq('user_id', userId)
            .in('id', annotationIds);
        }
        const { error } = await supabase
          .from('workspace_resources')
          .delete()
          .eq('user_id', userId)
          .eq('id', resourceId);
        if (error) throw error;
      });
    },

    upsertAnnotations(annotations) {
      if (!annotations?.length) return;
      enqueue(async () => {
        const now = new Date().toISOString();
        const rows = annotations.map((item) => ({
          user_id: userId,
          id: item.id,
          resource_id: item.resourceId || '',
          data: item,
          updated_at: now,
        }));
        const { error } = await supabase
          .from('workspace_annotations')
          .upsert(rows, { onConflict: 'user_id,id' });
        if (error) throw error;
      });
    },

    deleteAnnotation(annotationId) {
      enqueue(async () => {
        const { error } = await supabase
          .from('workspace_annotations')
          .delete()
          .eq('user_id', userId)
          .eq('id', annotationId);
        if (error) throw error;
      });
    },

    saveSession(scope, session) {
      enqueue(() => upsertPreferencesPatch({ focus_sessions: { [scope]: session } }));
    },

    saveFocusPreferences(focusPreferences) {
      enqueue(() => upsertPreferencesPatch({ focus_preferences: focusPreferences }));
    },

    saveFocusLayout(focusLayout) {
      enqueue(() => upsertPreferencesPatch({ focus_layout: focusLayout }));
    },

    saveTrackerTheme(themeId) {
      enqueue(() => upsertPreferencesPatch({ tracker_theme: themeId }));
    },

    saveLocalFolderHint(folderHint) {
      enqueue(() => upsertPreferencesPatch({ local_folder_hint: folderHint }));
    },
  };

  return {
    adapter,

    async hydrateFromCloud() {
      setWorkspaceUserScope(userId, adapter);
      setThemeSyncCallback((themeId) => adapter.saveTrackerTheme(themeId));

      try {
        const timeout = new Promise((_, reject) => {
          setTimeout(() => reject(new Error('Workspace sync timed out')), 10000);
        });
        const [resResult, annResult, prefResult] = await Promise.race([
          Promise.all([
            supabase.from('workspace_resources').select('data').eq('user_id', userId),
            supabase.from('workspace_annotations').select('data').eq('user_id', userId),
            supabase.from('workspace_preferences').select('*').eq('user_id', userId).maybeSingle(),
          ]),
          timeout,
        ]);

        if (resResult.error) throw resResult.error;
        if (annResult.error) throw annResult.error;
        if (prefResult.error) throw prefResult.error;

        const cloudResources = (resResult.data || []).map((r) => r.data);
        const cloudAnnotations = (annResult.data || []).map((a) => a.data);

        // Merge cloud metadata into user-scoped IndexedDB (preserving local file blobs on this device)
        await workspaceDb.transaction('rw', workspaceDb.resources, workspaceDb.annotations, async () => {
          const localResources = await workspaceDb.resources.toArray();
          const cloudIds = new Set(cloudResources.map((r) => r.id));
          if (cloudResources.length > 0) {
            await workspaceDb.resources.bulkPut(cloudResources);
          } else if (localResources.length > 0) {
            adapter.upsertResources(localResources);
          }
          // Keep locally added unsynced file entries only if cloud was empty; otherwise trust cloud list
          if (cloudResources.length > 0) {
            const staleLocalIds = localResources.filter((r) => !cloudIds.has(r.id)).map((r) => r.id);
            if (staleLocalIds.length) await workspaceDb.resources.bulkDelete(staleLocalIds);
          }

          if (cloudAnnotations.length > 0) {
            await workspaceDb.annotations.bulkPut(cloudAnnotations);
          }
        });

        const prefs = prefResult.data;
        if (prefs) {
          if (prefs.tracker_theme) {
            syncTrackerThemeFromCloud(prefs.tracker_theme);
          }
          if (prefs.focus_preferences && Object.keys(prefs.focus_preferences).length) {
            localStorage.setItem(`sde-focus-preferences:${userId}`, JSON.stringify(prefs.focus_preferences));
          }
          if (prefs.focus_layout && Object.keys(prefs.focus_layout).length) {
            localStorage.setItem(`sde-focus-layout:${userId}`, JSON.stringify(prefs.focus_layout));
          }
          if (prefs.focus_sessions && typeof prefs.focus_sessions === 'object') {
            for (const [scope, session] of Object.entries(prefs.focus_sessions)) {
              localStorage.setItem(`sde-focus:${userId}:${scope}`, JSON.stringify(session));
            }
          }
        }
      } catch (err) {
        console.warn('Could not hydrate workspace from cloud (using local cache):', err?.message || err);
      }
    },
  };
}
