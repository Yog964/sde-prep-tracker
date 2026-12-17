import { afterEach, describe, expect, it, vi } from 'vitest';
import { SdePrepDatabase, createDexieStorage } from '../db/storage';
import { createPrepStore } from '../store/usePrepStore';
import {
  createResource,
  readWorkspaceSession,
  saveWorkspaceSession,
  setWorkspaceUserScope,
  workspaceDb,
} from '../workspace/storage';
import apiHandler from '../../api/study-assistant';

afterEach(async () => {
  setWorkspaceUserScope('');
  localStorage.clear();
  await Promise.all([
    workspaceDb.resources.clear(),
    workspaceDb.blobs.clear(),
    workspaceDb.annotations.clear(),
  ]);
});

describe('User-scoped storage & Vercel study assistant endpoint', () => {
  it('isolates study workspace IndexedDB and session storage per userId', async () => {
    setWorkspaceUserScope('user-alpha');
    const noteAlpha = createResource({ kind: 'note', name: 'Alpha note', subjectId: 'sub-01' });
    await workspaceDb.resources.add(noteAlpha);
    saveWorkspaceSession('sub-01', { tabs: [noteAlpha.id], activeId: noteAlpha.id, splitId: '', pages: {} });

    setWorkspaceUserScope('user-beta');
    expect(await workspaceDb.resources.toArray()).toEqual([]);
    expect(readWorkspaceSession('sub-01').tabs).toEqual([]);

    const noteBeta = createResource({ kind: 'note', name: 'Beta note', subjectId: 'sub-01' });
    await workspaceDb.resources.add(noteBeta);

    setWorkspaceUserScope('user-alpha');
    const alphaResources = await workspaceDb.resources.toArray();
    expect(alphaResources.map((r) => r.name)).toEqual(['Alpha note']);
    expect(readWorkspaceSession('sub-01').activeId).toBe(noteAlpha.id);
  });

  it('switches storage adapter dynamically in createPrepStore on login/logout', async () => {
    const dbA = new SdePrepDatabase('PrepStoreSwitchA_' + Date.now());
    const dbB = new SdePrepDatabase('PrepStoreSwitchB_' + Date.now());
    const store = createPrepStore(createDexieStorage(dbA));

    await store.getState().init();
    await store.getState().addSubject({ name: 'Cloud Sync Subject', priority: 'Critical' });
    expect(store.getState().subjects.some((s) => s.name === 'Cloud Sync Subject')).toBe(true);

    store.getState().resetStoreState();
    expect(store.getState().isLoaded).toBe(false);

    store.getState().setStorage(createDexieStorage(dbB));
    await store.getState().init();
    expect(store.getState().subjects.some((s) => s.name === 'Cloud Sync Subject')).toBe(false);

    await dbA.close();
    await dbB.close();
  });

  it('requires valid auth on deployed study assistant POST when Supabase env is configured', async () => {
    const prevEnv = {
      SUPABASE_URL: process.env.SUPABASE_URL,
      SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
      OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    };

    try {
      process.env.SUPABASE_URL = 'https://example.supabase.co';
      process.env.SUPABASE_ANON_KEY = 'anon-key';
      process.env.OPENAI_API_KEY = 'sk-test';

      const makeRes = () => {
        const res = {
          statusCode: 200,
          headers: {},
          body: '',
          setHeader: (k, v) => { res.headers[k] = v; },
          end: (data) => { res.body = data; },
        };
        return res;
      };

      const resUnauth = makeRes();
      await apiHandler({ method: 'POST', headers: {}, body: { action: 'ask', question: 'Hi' } }, resUnauth);
      expect(resUnauth.statusCode).toBe(401);

      const originalFetch = globalThis.fetch;
      globalThis.fetch = vi.fn(async (url) => {
        if (String(url).includes('/auth/v1/user')) {
          return { ok: true, json: async () => ({ id: 'user-1' }) };
        }
        return {
          ok: true,
          json: async () => ({ output: [{ content: [{ type: 'output_text', text: 'Answer from tutor' }] }] }),
        };
      });

      try {
        const resAuth = makeRes();
        await apiHandler(
          {
            method: 'POST',
            headers: { authorization: 'Bearer valid-jwt' },
            body: { action: 'ask', question: 'Explain binary search' },
          },
          resAuth
        );
        expect(resAuth.statusCode).toBe(200);
        expect(JSON.parse(resAuth.body)).toEqual({ answer: 'Answer from tutor' });
      } finally {
        globalThis.fetch = originalFetch;
      }
    } finally {
      Object.entries(prevEnv).forEach(([k, v]) => {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      });
    }
  });
});
