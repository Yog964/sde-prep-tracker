import { afterEach, describe, expect, it } from 'vitest';
import {
  createResource, deleteWorkspaceResource, moveWorkspaceResource, parseResourceLink,
  readWorkspaceSession, saveWorkspaceSession, saveWorkspaceFiles, workspaceDb,
} from '../workspace/storage';

afterEach(async () => {
  await Promise.all([workspaceDb.resources.clear(), workspaceDb.blobs.clear(), workspaceDb.annotations.clear()]);
  localStorage.removeItem('sde-focus:subject-a');
  localStorage.removeItem('sde-focus:subject-b');
});

describe('Study Workspace persistence', () => {
  it('moves a nested subject folder and its files without leaving stale topic links', async () => {
    const root = createResource({ kind: 'folder', name: 'Lecture notes', subjectId: 'subject-a' });
    const child = createResource({ kind: 'folder', name: 'Week one', subjectId: 'subject-a', parentId: root.id });
    await workspaceDb.resources.bulkAdd([root, child]);
    const [file] = await saveWorkspaceFiles([new File(['notes'], 'lecture.txt', { type: 'text/plain' })], {
      subjectId: 'subject-a', parentId: child.id, topicId: 'old-topic',
    });

    await expect(moveWorkspaceResource(root.id, 'subject-a', child.id)).rejects.toThrow('inside itself');
    await expect(deleteWorkspaceResource(root.id)).rejects.toThrow('Move the contents out');
    await moveWorkspaceResource(root.id, 'subject-b', '');
    expect(await workspaceDb.resources.get(child.id)).toMatchObject({ subjectId: 'subject-b', parentId: root.id });
    expect(await workspaceDb.resources.get(file.id)).toMatchObject({
      subjectId: 'subject-b', parentId: child.id, topicId: '',
    });
    expect(await workspaceDb.blobs.get(file.id)).toBeDefined();

    await workspaceDb.annotations.add({ id: 'annotation', resourceId: file.id, page: 1 });
    await deleteWorkspaceResource(file.id);
    expect(await workspaceDb.blobs.get(file.id)).toBeUndefined();
    expect(await workspaceDb.annotations.get('annotation')).toBeUndefined();
  });

  it('restores scoped tabs and pages and validates external resource links', () => {
    const session = { tabs: ['pdf'], activeId: 'pdf', splitId: 'note', pages: { pdf: 3 } };
    saveWorkspaceSession('subject-a', session);
    expect(readWorkspaceSession('subject-a')).toEqual(session);
    expect(readWorkspaceSession('subject-b').tabs).toEqual([]);
    expect(parseResourceLink('https://drive.google.com/open?id=sample')).toMatchObject({ provider: 'drive' });
    expect(() => parseResourceLink('javascript:alert(1)')).toThrow();
  });
});
