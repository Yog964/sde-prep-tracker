import React, { useLayoutEffect, useRef, useState } from 'react';
import { Bookmark, ChevronLeft, Cloud, FileText, Folder, FolderPlus, History, Link2, NotebookPen, Settings2, Upload, X } from 'lucide-react';
import { addWorkspaceResource, createResource, parseResourceLink, saveWorkspaceFiles, moveWorkspaceResource, RESOURCE_ACCEPT } from './storage';

const dragType = 'application/x-sde-study-resource';
const views = [
  ['library', 'Files', Folder],
  ['bookmarks', 'Bookmarks', Bookmark],
  ['recent', 'Recent', History],
  ['drive', 'Drive', Cloud],
];

function resourceIcon(item) {
  if (item.kind === 'folder') return Folder;
  if (item.kind === 'note') return NotebookPen;
  if (item.kind === 'link') return item.provider === 'drive' ? Cloud : Link2;
  return FileText;
}

function revealCurrentFile(list) {
  const current = list?.querySelector('[aria-current="true"]');
  if (!current) return;
  const bounds = list.getBoundingClientRect();
  const item = current.getBoundingClientRect();
  if (item.top < bounds.top) list.scrollTop += item.top - bounds.top;
  else if (item.bottom > bounds.bottom) list.scrollTop += item.bottom - bounds.bottom;
  if (item.left < bounds.left) list.scrollLeft += item.left - bounds.left;
  else if (item.right > bounds.right) list.scrollLeft += item.right - bounds.right;
}

export function OpenFileShortcuts({ resources, activeId, onOpen }) {
  const list = useRef(null);
  useLayoutEffect(() => revealCurrentFile(list.current), [activeId, resources.length]);

  if (!resources.length) return null;
  return (
    <div ref={list} className="focus-file-shortcuts" role="group" aria-label="Open file shortcuts">
      {resources.map((resource) => {
        const Icon = resourceIcon(resource);
        return (
          <button key={resource.id} type="button" className="focus-icon focus-file-shortcut"
            title={resource.name} aria-label={'Switch to ' + resource.name}
            aria-current={resource.id === activeId ? 'true' : undefined} onClick={() => onOpen(resource)}>
            <Icon size={21} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}

export default function WorkspaceExplorer({
  hidden, panelToggle, onSettings, subjects, topics, todayTopics, resources, byId, subjectId, parentId,
  setLocation, activeId, openResources, onOpen, onCloseResource, onError, folderActions,
}) {
  const upload = useRef(null);
  const openFileList = useRef(null);
  const [view, setView] = useState('library');
  const [create, setCreate] = useState('');
  const [name, setName] = useState('');
  const [link, setLink] = useState('');
  const [topicId, setTopicId] = useState('');
  const [dragTarget, setDragTarget] = useState('');
  const [pending, setPending] = useState(false);
  const folder = byId.get(parentId);
  const subject = subjects.find((item) => item.id === subjectId);
  const availableTopics = topics.filter((topic) => topic.subjectId === subjectId && !topic.archived);

  useLayoutEffect(() => {
    if (!hidden) revealCurrentFile(openFileList.current);
  }, [activeId, hidden]);

  let items = resources.filter((item) => item.subjectId === subjectId && item.parentId === parentId);
  if (view === 'bookmarks') items = resources.filter((item) => item.bookmarked);
  if (view === 'recent') items = resources.filter((item) => item.openedAt).sort((a, b) => b.openedAt - a.openedAt).slice(0, 30);
  if (view === 'drive') items = resources.filter((item) => item.provider === 'drive');
  if (view === 'today') items = resources.filter((item) => todayTopics.has(item.topicId));
  if (view === 'library') {
    items.sort((a, b) => Number(b.kind === 'folder') - Number(a.kind === 'folder') || a.name.localeCompare(b.name));
  }

  function navigate(nextSubject, nextFolder = '') {
    setView('library');
    setTopicId('');
    setLocation(nextSubject, nextFolder);
  }

  async function addFiles(files, destination = parentId) {
    if (!files.length || pending) return;
    setPending(true);
    try {
      const created = await saveWorkspaceFiles(files, { subjectId, parentId: destination, topicId });
      setView('library');
      onOpen(created[0]);
    } catch (error) {
      onError(error.message);
    } finally {
      setPending(false);
      if (upload.current) upload.current.value = '';
    }
  }

  async function drop(event, destination) {
    event.preventDefault();
    event.stopPropagation();
    setDragTarget('');
    if (event.dataTransfer.files.length) {
      await addFiles(Array.from(event.dataTransfer.files), destination);
      return;
    }
    const id = event.dataTransfer.getData(dragType);
    if (!id) return;
    try { await moveWorkspaceResource(id, subjectId, destination); }
    catch (error) { onError(error.message); }
  }

  function dragOver(event, target) {
    if (!event.dataTransfer.types.includes('Files') && !event.dataTransfer.types.includes(dragType)) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = event.dataTransfer.types.includes('Files') ? 'copy' : 'move';
    setDragTarget(target);
  }

  async function addEntry(event) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    try {
      const linkFields = create === 'link' ? parseResourceLink(link) : {};
      const resource = createResource({ kind: create, name, subjectId, parentId, topicId: create === 'folder' ? '' : topicId, ...linkFields });
      await addWorkspaceResource(resource);
      setCreate('');
      setView('library');
      if (resource.kind !== 'folder') onOpen(resource);
    } catch (error) {
      onError(error.message);
    } finally {
      setPending(false);
    }
  }

  function startEntry(kind) {
    setCreate((current) => current === kind ? '' : kind);
    setName(kind === 'note' ? 'Untitled notebook' : '');
    setLink('');
  }

  return (
    <section id="focus-file-explorer" className="focus-panel focus-explorer" aria-label="File Explorer" hidden={hidden}>
      <div className="focus-panel-heading">
        <h2>File Explorer</h2>
        <div className="focus-icon-group">
          <button type="button" className="focus-icon" title="New folder" aria-label="New folder" onClick={() => startEntry('folder')}><FolderPlus size={16} /></button>
          <button type="button" className="focus-icon" title="Upload files" aria-label="Upload files" disabled={pending} onClick={() => upload.current?.click()}><Upload size={16} /></button>
          {panelToggle}
        </div>
      </div>
      <input ref={upload} type="file" hidden multiple accept={RESOURCE_ACCEPT} onChange={(event) => addFiles(Array.from(event.target.files))} />
      <div className="focus-explorer-scroll">
        {openResources.length > 0 && (
          <section className="focus-open-files" aria-labelledby="focus-open-files-heading">
            <h3 id="focus-open-files-heading">Open files</h3>
            <ul ref={openFileList}>
              {openResources.map((item) => {
                const Icon = resourceIcon(item);
                const current = activeId === item.id;
                return (
                  <li key={item.id} className="focus-open-file-row" data-active={current}>
                    <button type="button" className="focus-file-row" title={item.name}
                      aria-current={current ? 'true' : undefined} onClick={() => onOpen(item)}>
                      <Icon size={15} aria-hidden="true" />
                      <span>{item.name}</span>
                    </button>
                    <button type="button" className="focus-icon" aria-label={'Close ' + item.name}
                      title={'Close ' + item.name} onClick={() => onCloseResource(item.id)}><X size={14} aria-hidden="true" /></button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        <div className="focus-explorer-controls">
          <label className="sr-only" htmlFor="focus-explorer-subject">Subject folder</label>
          <select id="focus-explorer-subject" value={subject?.id || ''} className="surface-input w-full px-2 py-1.5" onChange={(event) => navigate(event.target.value)}>
            <option value="">General resources</option>
            {subjects.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select>
          <div className="focus-explorer-views" role="group" aria-label="Resource collections">
            {views.map(([id, label, Icon]) => (
              <button type="button" key={id} className="focus-icon" title={label} aria-label={label} aria-pressed={view === id} onClick={() => setView(id)}><Icon size={16} /></button>
            ))}
            <button type="button" className="focus-small-button" aria-pressed={view === 'today'} onClick={() => setView('today')}>Today</button>
          </div>
          <div className="focus-explorer-path">
            {view === 'library' ? (
              <>
                {folder && <button type="button" className="focus-icon" aria-label="Parent folder" onClick={() => navigate(subjectId, folder.parentId)}><ChevronLeft size={15} /></button>}
                <span title={folder?.name || subject?.name || 'General resources'}>{folder?.name || subject?.name || 'General resources'}</span>
              </>
            ) : <span>{view === 'today' ? 'Linked to today’s tasks' : views.find(([id]) => id === view)?.[1]}</span>}
          </div>
          {view === 'library' && folderActions}
          <div className="focus-explorer-views">
            <button type="button" className="focus-small-button" onClick={() => startEntry('note')}><NotebookPen size={14} /> Notebook</button>
            <button type="button" className="focus-small-button" onClick={() => startEntry('link')}><Link2 size={14} /> Add link</button>
          </div>
          {create && (
            <form onSubmit={addEntry} className="focus-entry-form">
              <input aria-label="Resource name" className="surface-input px-2 py-1.5" value={name} placeholder="Name" required autoFocus onChange={(event) => setName(event.target.value)} />
              {create === 'link' && <input aria-label="Resource link" type="url" className="surface-input px-2 py-1.5" value={link} placeholder="Google Drive or web URL" required onChange={(event) => setLink(event.target.value)} />}
              <div className="flex gap-1"><button className="btn-primary px-2 py-1 text-xs" disabled={pending}>Create</button><button type="button" className="btn-pastel px-2 py-1 text-xs" onClick={() => setCreate('')}>Cancel</button></div>
            </form>
          )}
          {availableTopics.length > 0 && (
            <label className="focus-upload-topic">
              <span>Topic for new resources</span>
              <select className="surface-input w-full px-2 py-1.5" value={topicId} onChange={(event) => setTopicId(event.target.value)}>
                <option value="">No topic</option>
                {availableTopics.map((topic) => <option value={topic.id} key={topic.id}>{topic.name}</option>)}
              </select>
            </label>
          )}
        </div>
        <div className="focus-file-list" data-dropping={dragTarget === 'current'}
          onDragOver={(event) => dragOver(event, 'current')}
          onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDragTarget(''); }}
          onDrop={(event) => drop(event, parentId)}
        >
          {items.length === 0 && <p className="focus-empty-list">{view === 'library' ? 'Drop files here or use Upload.' : 'No resources in this collection yet.'}</p>}
          {items.map((item) => {
            const Icon = resourceIcon(item);
            return (
              <button type="button" key={item.id} className="focus-file-row" title={item.name}
                aria-current={activeId === item.id ? 'true' : undefined}
                data-dropping={dragTarget === item.id}
                draggable
                onDragStart={(event) => { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData(dragType, item.id); }}
                onDragEnd={() => setDragTarget('')}
                onDragOver={item.kind === 'folder' && view === 'library' ? (event) => dragOver(event, item.id) : undefined}
                onDrop={item.kind === 'folder' && view === 'library' ? (event) => drop(event, item.id) : undefined}
                onClick={() => item.kind === 'folder' ? navigate(item.subjectId, item.id) : onOpen(item)}
              >
                <Icon size={15} aria-hidden="true" />
                <span>{item.name}</span>
                {item.bookmarked && <Bookmark size={12} fill="currentColor" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>
      <footer className="focus-explorer-footer">
        <button type="button" className="focus-small-button" onClick={onSettings}>
          <Settings2 size={16} aria-hidden="true" /> Workspace Settings
        </button>
      </footer>
    </section>
  );
}
