import { MAX_RESOURCE_SIZE, createResource, workspaceDb, getWorkspaceSyncAdapter } from './storage';

const settingsId = 'device-folder';
const writeAccess = { mode: 'readwrite' };
const readAccess = { mode: 'read' };
const WORKSPACE_FOLDER_NAME = 'SDE Prep Workspace';
const SUPPORTED_IMPORT_EXT = /\.(pdf|png|jpe?g|webp|gif|avif|docx|txt|md|csv|json|rtf|odt|doc|pptx|xlsx)$/i;

export function activeDeviceFolder() {
  return workspaceDb.deviceSettings.get(settingsId);
}

async function unusedName(folder, desired, extension = '') {
  const entries = new Set();
  for await (const name of folder.keys()) entries.add(name.toLowerCase());
  let name = desired + extension;
  for (let index = 2; entries.has(name.toLowerCase()); index++) {
    name = desired + ' (' + index + ')' + extension;
  }
  return name;
}

export async function connectDeviceFolder() {
  const root = await window.showDirectoryPicker({ ...writeAccess, id: 'sde-study-workspace' });
  const previous = await activeDeviceFolder();
  if (previous && await previous.root.isSameEntry(root)) return previous;

  // Reuse existing "SDE Prep Workspace" folder when reconnecting across sessions or browsers.
  const managed = root.name === WORKSPACE_FOLDER_NAME
    ? root
    : await root.getDirectoryHandle(WORKSPACE_FOLDER_NAME, { create: true });

  const record = { id: settingsId, connectionId: crypto.randomUUID(), root, managed };
  await workspaceDb.deviceSettings.put(record);
  return record;
}

export async function disconnectDeviceFolder() {
  await workspaceDb.deviceSettings.delete(settingsId);
}

export async function deleteWorkspaceFileFromDevice(folder, resource) {
  if (!folder?.managed || resource?.kind !== 'file') return false;
  const current = await activeDeviceFolder();
  if (!current || current.connectionId !== folder.connectionId) return false;
  const key = [folder.connectionId, resource.id];
  const recorded = await workspaceDb.deviceCopies.get(key);
  if (!recorded || recorded.present === false || !recorded.fileName) return false;
  let permission = await folder.managed.queryPermission(writeAccess);
  if (permission !== 'granted') permission = await folder.managed.requestPermission(writeAccess);
  if (permission !== 'granted') throw new Error('Folder write access is needed to delete this file.');
  try {
    const directory = await findDirectory(folder.managed, JSON.parse(recorded.path || '[]'));
    await directory.removeEntry(recorded.fileName);
  } catch (error) {
    if (error.name !== 'NotFoundError') throw error;
  }
  await workspaceDb.deviceCopies.delete(key);
  return true;
}

export const queryDeviceFolder = (folder) => folder.managed.queryPermission(writeAccess);
export const grantDeviceFolder = (folder) => folder.managed.requestPermission(writeAccess);

export async function getLocalSpaceStatus() {
  const supported = typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
  if (!supported) return { supported: false, folder: null, permission: '' };
  try {
    const folder = await activeDeviceFolder();
    if (!folder) return { supported: true, folder: null, permission: '' };
    const permission = await queryDeviceFolder(folder);
    return { supported: true, folder, permission };
  } catch {
    return { supported: true, folder: null, permission: '' };
  }
}

function safeName(label) {
  const name = label.normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
    .trim().slice(0, 80).replace(/[. ]+$/, '');
  return /^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(?:\.|$)/i.test(name) ? '_' + name : name || 'Untitled';
}

function folderPaths(resources, subjects) {
  const folders = resources.filter((item) => item.kind === 'folder').sort((a, b) => a.id.localeCompare(b.id));
  const usedNames = new Map();
  function allocate(parent, label) {
    const key = JSON.stringify(parent);
    if (!usedNames.has(key)) usedNames.set(key, new Set());
    const entries = usedNames.get(key);
    const preferred = safeName(label);
    let name = preferred;
    for (let index = 2; entries.has(name.toLowerCase()); index++) name = preferred + ' (' + index + ')';
    entries.add(name.toLowerCase());
    return [...parent, name];
  }
  const roots = new Map([['', allocate([], 'General resources')]]);
  const paths = new Map();
  const byId = new Map(folders.map((item) => [item.id, item]));
  function pathFor(item, visiting = new Set()) {
    if (!roots.has(item.subjectId)) {
      roots.set(item.subjectId, allocate([], subjects.get(item.subjectId)?.name || item.subjectId));
    }
    const root = roots.get(item.subjectId);
    const folder = byId.get(item.parentId);
    if (!folder || folder.subjectId !== item.subjectId || visiting.has(folder.id)) return root;
    if (!paths.has(folder.id)) {
      visiting.add(folder.id);
      paths.set(folder.id, allocate(pathFor(folder, visiting), folder.name));
      visiting.delete(folder.id);
    }
    return paths.get(folder.id);
  }
  for (const folder of folders) pathFor({ subjectId: folder.subjectId, parentId: folder.id });
  return pathFor;
}

async function getDirectory(root, path) {
  let directory = root;
  for (const name of path) directory = await directory.getDirectoryHandle(name, { create: true });
  return directory;
}

async function findDirectory(root, path) {
  let directory = root;
  for (const name of path) {
    directory = await directory.getDirectoryHandle(name);
  }
  return directory;
}

function buildSafeFileNames(originalName) {
  const dot = originalName.lastIndexOf('.');
  const stem = safeName(dot > 0 ? originalName.slice(0, dot) : originalName);
  const extension = dot > 0 ? '.' + safeName(originalName.slice(dot + 1)) : '';
  return [originalName, stem + extension];
}

/**
 * Reads a study resource file directly from the connected local folder when it isn't cached in IndexedDB.
 */
export async function readWorkspaceFileFromDevice(resource, subjects) {
  if (!resource || resource.kind !== 'file' || typeof window === 'undefined' || typeof window.showDirectoryPicker !== 'function') {
    return null;
  }
  const folder = await activeDeviceFolder();
  if (!folder) return null;
  const permission = await folder.managed.queryPermission(readAccess);
  if (permission !== 'granted') return null;

  const key = [folder.connectionId, resource.id];
  const recorded = await workspaceDb.deviceCopies.get(key);
  if (recorded?.present === false) return null;
  if (recorded?.path && recorded?.fileName) {
    try {
      const dir = await findDirectory(folder.managed, JSON.parse(recorded.path));
      const handle = await dir.getFileHandle(recorded.fileName);
      return await handle.getFile();
    } catch {
      // Fall back to path matching below.
    }
  }

  try {
    const resources = await workspaceDb.resources.toArray();
    const pathFor = folderPaths(resources, subjects || new Map());
    const expectedPath = pathFor(resource);
    const dir = await findDirectory(folder.managed, expectedPath);
    for (const candidateName of buildSafeFileNames(resource.name)) {
      try {
        const handle = await dir.getFileHandle(candidateName);
        const file = await handle.getFile();
        await workspaceDb.deviceCopies.put({
          connectionId: folder.connectionId,
          resourceId: resource.id,
          path: JSON.stringify(expectedPath),
          sourceName: resource.name,
          fileName: candidateName,
        });
        return file;
      } catch {
        // Try next candidate name.
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Resolves a study file blob from IndexedDB first, falling back to the user's local study folder.
 */
export async function getWorkspaceFileBlob(resource, subjects) {
  if (!resource || resource.kind !== 'file') return null;
  const record = await workspaceDb.blobs.get(resource.id);
  if (record?.blob) return record.blob;
  const fromDevice = await readWorkspaceFileFromDevice(resource, subjects);
  if (fromDevice) {
    await workspaceDb.blobs.put({ id: resource.id, blob: fromDevice }).catch(() => {});
    return fromDevice;
  }
  return null;
}

/**
 * Scans an existing SDE Prep Workspace folder on disk and links or imports supported study files
 * without copying them to any external server.
 */
export async function scanDeviceFolderIntoWorkspace(folder, subjects) {
  if (!folder?.managed) return { imported: 0, linked: 0 };
  const permission = await folder.managed.queryPermission(readAccess);
  if (permission !== 'granted') return { imported: 0, linked: 0 };

  const subjectByFolderName = new Map([['general resources', '']]);
  if (subjects instanceof Map) {
    for (const [id, subj] of subjects.entries()) {
      if (subj?.name) subjectByFolderName.set(safeName(subj.name).toLowerCase(), id);
      subjectByFolderName.set(safeName(id).toLowerCase(), id);
    }
  }

  const existingResources = await workspaceDb.resources.toArray();
  const folderLookup = new Map();
  const fileLookup = new Map();
  for (const item of existingResources) {
    if (item.kind === 'folder') {
      folderLookup.set(`${item.subjectId}::${item.parentId}::${safeName(item.name).toLowerCase()}`, item);
    } else if (item.kind === 'file') {
      fileLookup.set(`${item.subjectId}::${item.parentId}::${item.name.toLowerCase()}`, item);
      const safeFile = buildSafeFileNames(item.name)[1].toLowerCase();
      fileLookup.set(`${item.subjectId}::${item.parentId}::${safeFile}`, item);
    }
  }

  const createdResources = [];
  const createdCopies = [];
  const seenResourceIds = new Set();
  const knownResources = new Map(existingResources.map((item) => [item.id, item]));
  let imported = 0;
  let linked = 0;
  let visitedCount = 0;
  const MAX_ENTRIES = 500;
  const MAX_DEPTH = 5;

  async function walk(directoryHandle, subjectId, parentId, relativePath, depth) {
    if (depth > MAX_DEPTH || visitedCount >= MAX_ENTRIES) return;
    for await (const [entryName, handle] of directoryHandle.entries()) {
      if (visitedCount >= MAX_ENTRIES) break;
      if (entryName.startsWith('.')) continue;
      visitedCount += 1;

      if (handle.kind === 'directory') {
        const key = `${subjectId}::${parentId}::${safeName(entryName).toLowerCase()}`;
        let folderResource = folderLookup.get(key);
        if (!folderResource) {
          folderResource = createResource({
            kind: 'folder',
            name: entryName,
            subjectId,
            parentId,
          });
          folderLookup.set(key, folderResource);
          createdResources.push(folderResource);
          knownResources.set(folderResource.id, folderResource);
        }
        seenResourceIds.add(folderResource.id);
        createdCopies.push({
          connectionId: folder.connectionId,
          resourceId: folderResource.id,
          path: JSON.stringify([...relativePath, entryName]),
          sourceName: folderResource.name,
          fileName: '',
          kind: 'folder',
          present: true,
        });
        await walk(handle, subjectId, folderResource.id, [...relativePath, entryName], depth + 1);
      } else if (handle.kind === 'file' && SUPPORTED_IMPORT_EXT.test(entryName)) {
        const pathKey = JSON.stringify(relativePath);
        const existing = fileLookup.get(`${subjectId}::${parentId}::${entryName.toLowerCase()}`);
        if (existing) {
          seenResourceIds.add(existing.id);
          createdCopies.push({
            connectionId: folder.connectionId,
            resourceId: existing.id,
            path: pathKey,
            sourceName: existing.name,
            fileName: entryName,
            kind: 'file',
            present: true,
          });
          linked += 1;
          continue;
        }
        try {
          const file = await handle.getFile();
          if (file.size > MAX_RESOURCE_SIZE) continue;
          const fileResource = createResource({
            kind: 'file',
            name: entryName,
            mime: file.type || '',
            size: file.size,
            subjectId,
            parentId,
            topicId: '',
          });
          fileLookup.set(`${subjectId}::${parentId}::${entryName.toLowerCase()}`, fileResource);
          createdResources.push(fileResource);
          knownResources.set(fileResource.id, fileResource);
          seenResourceIds.add(fileResource.id);
          createdCopies.push({
            connectionId: folder.connectionId,
            resourceId: fileResource.id,
            path: pathKey,
            sourceName: fileResource.name,
            fileName: entryName,
            kind: 'file',
            present: true,
          });
          imported += 1;
        } catch {
          // Ignore unreadable entries.
        }
      }
    }
  }

  for await (const [topName, topHandle] of folder.managed.entries()) {
    if (visitedCount >= MAX_ENTRIES) break;
    if (topName.startsWith('.')) continue;
    if (topHandle.kind === 'directory') {
      const matchedSubjectId = subjectByFolderName.get(safeName(topName).toLowerCase()) ?? '';
      if (matchedSubjectId || topName.toLowerCase() === 'general resources') {
        await walk(topHandle, matchedSubjectId, '', [topName], 1);
      } else {
        // Put unmapped top-level folders inside General resources
        const key = `::::${safeName(topName).toLowerCase()}`;
        let folderResource = folderLookup.get(key);
        if (!folderResource) {
          folderResource = createResource({ kind: 'folder', name: topName, subjectId: '', parentId: '' });
          folderLookup.set(key, folderResource);
          createdResources.push(folderResource);
          knownResources.set(folderResource.id, folderResource);
        }
        seenResourceIds.add(folderResource.id);
        createdCopies.push({
          connectionId: folder.connectionId,
          resourceId: folderResource.id,
          path: JSON.stringify([topName]),
          sourceName: folderResource.name,
          fileName: '',
          kind: 'folder',
          present: true,
        });
        await walk(topHandle, '', folderResource.id, [topName], 2);
      }
    } else if (topHandle.kind === 'file' && SUPPORTED_IMPORT_EXT.test(topName)) {
      const existing = fileLookup.get(`::::${topName.toLowerCase()}`);
      if (!existing) {
        try {
          const file = await topHandle.getFile();
          if (file.size <= MAX_RESOURCE_SIZE) {
            const fileResource = createResource({
              kind: 'file',
              name: topName,
              mime: file.type || '',
              size: file.size,
              subjectId: '',
              parentId: '',
              topicId: '',
            });
            createdResources.push(fileResource);
            knownResources.set(fileResource.id, fileResource);
            seenResourceIds.add(fileResource.id);
            createdCopies.push({
              connectionId: folder.connectionId,
              resourceId: fileResource.id,
              path: JSON.stringify([]),
              sourceName: fileResource.name,
              fileName: topName,
              kind: 'file',
              present: true,
            });
            imported += 1;
          }
        } catch {
          // Ignore unreadable root file.
        }
      } else {
        seenResourceIds.add(existing.id);
        createdCopies.push({
          connectionId: folder.connectionId,
          resourceId: existing.id,
          path: JSON.stringify([]),
          sourceName: existing.name,
          fileName: topName,
          kind: 'file',
          present: true,
        });
      }
    }
  }

  // A successfully scanned selected folder is the source of truth for file and folder visibility.
  // Keep absent resources in browser storage so restoring a file can restore its tabs and annotations.
  const truncated = visitedCount >= MAX_ENTRIES;
  let missing = 0;
  if (!truncated) {
    for (const resource of knownResources.values()) {
      if ((resource.kind !== 'file' && resource.kind !== 'folder') || seenResourceIds.has(resource.id)) continue;
      missing += 1;
      createdCopies.push({
        connectionId: folder.connectionId,
        resourceId: resource.id,
        path: '',
        sourceName: resource.name,
        fileName: '',
        kind: resource.kind,
        present: false,
      });
    }
  }

  if (createdResources.length || createdCopies.length) {
    await workspaceDb.transaction('rw', workspaceDb.resources, workspaceDb.deviceCopies, async () => {
      if (createdResources.length) await workspaceDb.resources.bulkPut(createdResources);
      if (createdCopies.length) await workspaceDb.deviceCopies.bulkPut(createdCopies);
    });
    if (createdResources.length) {
      getWorkspaceSyncAdapter()?.upsertResources?.(createdResources);
    }
  }

  return { imported, linked, missing, truncated };
}

export async function copyWorkspaceToDevice(folder, subjects, { verify = false } = {}) {
  async function copy() {
    const resources = await workspaceDb.resources.orderBy('id').toArray();
    const pathFor = folderPaths(resources, subjects);
    let copied = 0;
    let failed = 0;
    const directories = new Map();
    for (const resource of resources) {
      if (resource.kind !== 'file' && resource.kind !== 'folder') continue;
      const path = pathFor(resource.kind === 'folder' ? { ...resource, parentId: resource.id } : resource);
      const pathKey = JSON.stringify(path);
      const key = [folder.connectionId, resource.id];
      try {
        let previous;
        previous = await workspaceDb.deviceCopies.get(key);
        if (previous?.present === false) continue;
        if (resource.kind === 'file') {
          if (!verify && previous?.path === pathKey && previous.sourceName === resource.name) continue;
        }
        if (!directories.has(pathKey)) directories.set(pathKey, await getDirectory(folder.managed, path));
        if (resource.kind === 'folder') {
          await workspaceDb.deviceCopies.put({ connectionId: folder.connectionId, resourceId: resource.id, path: pathKey,
            sourceName: resource.name, fileName: '', kind: 'folder', present: true });
          continue;
        }
        const directory = directories.get(pathKey);
        if (previous?.path === pathKey && previous.sourceName === resource.name) {
          try {
            await directory.getFileHandle(previous.fileName);
            continue;
          } catch (error) {
            if (error.name !== 'NotFoundError') throw error;
          }
        }
        const record = await workspaceDb.blobs.get(resource.id);
        if (!record) {
          // Check if the file already exists on disk at the expected path (e.g. synced folder).
          let foundExisting = false;
          for (const candidateName of buildSafeFileNames(resource.name)) {
            try {
              await directory.getFileHandle(candidateName);
              await workspaceDb.deviceCopies.put({
                connectionId: folder.connectionId,
                resourceId: resource.id,
                path: pathKey,
                sourceName: resource.name,
                fileName: candidateName,
                kind: 'file',
                present: true,
              });
              foundExisting = true;
              break;
            } catch {
              // Continue.
            }
          }
          if (foundExisting) continue;
          throw new Error('Missing local file.');
        }
        const dot = resource.name.lastIndexOf('.');
        const stem = safeName(dot > 0 ? resource.name.slice(0, dot) : resource.name);
        const extension = dot > 0 ? '.' + safeName(resource.slice ? resource.name.slice(dot + 1) : resource.name.slice(dot + 1)) : '';
        const fileName = await unusedName(directory, stem, extension);
        const target = await directory.getFileHandle(fileName, { create: true });
        const output = await target.createWritable();
        try {
          await output.write(record.blob);
          await output.close();
        } catch (error) {
          await output.abort().catch(() => {});
          throw error;
        }
        await workspaceDb.deviceCopies.put({ connectionId: folder.connectionId, resourceId: resource.id, path: pathKey, sourceName: resource.name, fileName, kind: 'file', present: true });
        copied++;
      } catch {
        failed++;
      }
    }
    return { copied, failed };
  }
  const guardedCopy = async () => {
    if ((await activeDeviceFolder())?.connectionId !== folder.connectionId) return { copied: 0, failed: 0 };
    return copy();
  };
  return navigator.locks ? navigator.locks.request('sde-study-device-copy', guardedCopy) : guardedCopy();
}
