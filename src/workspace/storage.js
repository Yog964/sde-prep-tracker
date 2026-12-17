import Dexie, { liveQuery } from 'dexie';

function createWorkspaceDb(name = 'SdePrepStudyWorkspace') {
  const db = new Dexie(name);
  db.version(1).stores({
    resources: 'id, subjectId, [subjectId+parentId], openedAt',
    blobs: 'id',
    annotations: 'id, resourceId, [resourceId+page]',
  });
  db.version(2).stores({
    deviceSettings: 'id',
    deviceCopies: '[connectionId+resourceId]',
  });
  return db;
}

export let workspaceDb = createWorkspaceDb();

let activeUserId = '';
let syncAdapter = null;

export function getWorkspaceUserId() {
  return activeUserId;
}

export function getWorkspaceSyncAdapter() {
  return syncAdapter;
}

export function setWorkspaceUserScope(userId, nextSyncAdapter = null) {
  const normalizedUserId = userId || '';
  const targetDbName = normalizedUserId ? `SdePrepStudyWorkspace_${normalizedUserId}` : 'SdePrepStudyWorkspace';
  if (workspaceDb.name !== targetDbName) {
    workspaceDb.close();
    workspaceDb = createWorkspaceDb(targetDbName);
  }
  activeUserId = normalizedUserId;
  syncAdapter = nextSyncAdapter;
}

export const MAX_RESOURCE_SIZE = 50 * 1024 * 1024;
export const RESOURCE_ACCEPT = 'application/pdf,image/png,image/jpeg,image/webp,image/gif,image/avif,.docx,.txt,.md,.csv,.json,.rtf,.odt,.doc,.pptx,.xlsx';

export function watchWorkspace(onNext, onError) {
  const db = workspaceDb;
  return liveQuery(() => Promise.all([
    db.resources.toArray(), db.annotations.toArray(), db.deviceCopies.toArray(),
  ])).subscribe({ next: onNext, error: onError });
}

export function parseResourceLink(raw) {
  const url = new URL(raw.trim());
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Use a regular HTTP or HTTPS link.');
  }
  return {
    url: url.href,
    provider: ['drive.google.com', 'docs.google.com'].includes(url.hostname) ? 'drive' : 'web',
  };
}

export function createResource({ kind, name, subjectId = '', parentId = '', ...fields }) {
  const title = name.trim();
  if (!title) throw new Error('Enter a name.');
  return { id: crypto.randomUUID(), kind, name: title, subjectId, parentId, ...fields };
}

export async function addWorkspaceResource(resource) {
  await workspaceDb.resources.add(resource);
  syncAdapter?.upsertResources?.([resource]);
  return resource;
}

export async function updateWorkspaceResource(id, fields) {
  await workspaceDb.resources.update(id, fields);
  const updated = await workspaceDb.resources.get(id);
  if (updated) syncAdapter?.upsertResources?.([updated]);
  return updated;
}

export async function addWorkspaceAnnotation(annotation) {
  await workspaceDb.annotations.add(annotation);
  syncAdapter?.upsertAnnotations?.([annotation]);
  return annotation;
}

export async function removeWorkspaceAnnotation(id) {
  await workspaceDb.annotations.delete(id);
  syncAdapter?.deleteAnnotation?.(id);
}

export async function saveWorkspaceFiles(files, { subjectId, parentId, topicId }) {
  const resources = files.map((file) => {
    if (file.size > MAX_RESOURCE_SIZE) throw new Error(file.name + ' exceeds 50 MB.');
    return createResource({
      kind: 'file', name: file.name, mime: file.type, size: file.size, subjectId, parentId, topicId,
    });
  });
  await workspaceDb.transaction('rw', workspaceDb.resources, workspaceDb.blobs, async () => {
    await workspaceDb.resources.bulkAdd(resources);
    await workspaceDb.blobs.bulkAdd(resources.map((resource, index) => ({ id: resource.id, blob: files[index] })));
  });
  syncAdapter?.upsertResources?.(resources);
  return resources;
}

export function workspaceFileType(resource) {
  if (resource.kind !== 'file') return resource.kind;
  if (resource.mime === 'application/pdf' || /\.pdf$/i.test(resource.name)) return 'pdf';
  if (/^image\/(png|jpeg|webp|gif|avif)$/.test(resource.mime) || /\.(png|jpe?g|webp|gif|avif)$/i.test(resource.name)) return 'image';
  if (/\.docx$/i.test(resource.name)) return 'docx';
  if (/^text\/(plain|markdown|csv)$/.test(resource.mime) || /\.(txt|md|csv|json)$/i.test(resource.name)) return 'text';
  return 'download';
}

export async function moveWorkspaceResource(id, subjectId, parentId) {
  let movedUpdates = [];
  await workspaceDb.transaction('rw', workspaceDb.resources, async () => {
    const resource = await workspaceDb.resources.get(id);
    if (!resource) return;
    const resources = await workspaceDb.resources.toArray();
    const byId = new Map(resources.map((item) => [item.id, item]));
    let ancestor = parentId;
    const visited = new Set([id]);
    while (ancestor) {
      const folder = byId.get(ancestor);
      if (visited.has(ancestor)) throw new Error('A folder cannot move inside itself.');
      if (folder?.kind !== 'folder' || folder.subjectId !== subjectId) throw new Error('Choose an existing destination folder.');
      visited.add(ancestor);
      ancestor = folder.parentId;
    }
    const updates = [{ ...resource, subjectId, parentId }];
    if (resource.subjectId !== subjectId) {
      updates[0].topicId = '';
      for (let index = 0; index < updates.length; index++) {
        for (const item of resources.filter((entry) => entry.parentId === updates[index].id)) {
          updates.push({ ...item, subjectId, topicId: '' });
        }
      }
    }
    movedUpdates = updates;
    await workspaceDb.resources.bulkPut(updates);
  });
  if (movedUpdates.length) syncAdapter?.upsertResources?.(movedUpdates);
}

export async function deleteWorkspaceResource(id) {
  let removedAnnotationIds = [];
  let deleted = false;
  await workspaceDb.transaction('rw', workspaceDb.resources, workspaceDb.blobs, workspaceDb.annotations, workspaceDb.deviceCopies, async () => {
    const resource = await workspaceDb.resources.get(id);
    if (!resource) return;
    if (await workspaceDb.resources.where('[subjectId+parentId]').equals([resource.subjectId, id]).count()) {
      throw new Error('Move the contents out before deleting this folder.');
    }
    const existingAnnotations = await workspaceDb.annotations.where('resourceId').equals(id).toArray();
    removedAnnotationIds = existingAnnotations.map((a) => a.id);
    await workspaceDb.annotations.where('resourceId').equals(id).delete();
    await workspaceDb.blobs.delete(id);
    await workspaceDb.deviceCopies.toCollection().filter((copy) => copy.resourceId === id).delete();
    await workspaceDb.resources.delete(id);
    deleted = true;
  });
  if (deleted) {
    syncAdapter?.deleteResource?.(id, removedAnnotationIds);
  }
}

function sessionStorageKey(scope) {
  return (activeUserId ? `sde-focus:${activeUserId}:` : 'sde-focus:') + scope;
}

export function readWorkspaceSession(scope) {
  try {
    const saved = JSON.parse(localStorage.getItem(sessionStorageKey(scope)));
    if (Array.isArray(saved?.tabs) && saved.pages && typeof saved.pages === 'object') return saved;
  } catch {
    // A workspace can be used without browser preference storage.
  }
  return { tabs: [], activeId: '', splitId: '', pages: {} };
}

export function saveWorkspaceSession(scope, session) {
  try {
    localStorage.setItem(sessionStorageKey(scope), JSON.stringify(session));
    syncAdapter?.saveSession?.(scope, session);
  } catch {
    // Resource contents are stored separately in IndexedDB.
  }
}
