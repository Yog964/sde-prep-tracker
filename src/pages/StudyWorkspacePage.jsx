import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Bookmark, Clock3, Columns2, FileText, Maximize2, Minimize2, NotebookPen, RotateCcw, Settings2, Sparkles, Target, X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useDerivedData } from '../store/useDerivedData';
import { usePrepStore } from '../store/usePrepStore';
import WorkspaceExplorer, { OpenFileShortcuts } from '../workspace/WorkspaceExplorer';
import StudyAssistant from '../workspace/StudyAssistant';
import { WorkspaceResource } from '../workspace/WorkspaceResource';
import { WorkspaceSidePanel, readWorkspaceLayout, saveWorkspaceLayout } from '../workspace/WorkspaceSidePanel';
import { WorkspaceGoals } from '../workspace/WorkspaceGoals';
import { WorkspaceNotes } from '../workspace/WorkspaceNotes';
import { WorkspaceSettings, readWorkspacePreferences, saveWorkspacePreferences, workspaceTheme } from '../workspace/WorkspaceSettings';
import {
  addWorkspaceAnnotation, addWorkspaceResource, createResource, deleteWorkspaceResource,
  moveWorkspaceResource, readWorkspaceSession, removeWorkspaceAnnotation, saveWorkspaceSession,
  updateWorkspaceResource, watchWorkspace, workspaceFileType,
} from '../workspace/storage';
import { deleteWorkspaceFileFromDevice } from '../workspace/deviceFolder';
import '../workspace/workspace.css';

function FocusTimer({ minutes, onEnterFocus, onExitFocus }) {
  const duration = minutes * 60;
  const [remaining, setRemaining] = useState(null);
  const [endsAt, setEndsAt] = useState(null);
  useEffect(() => {
    if (!endsAt) return;
    const timer = setInterval(() => {
      const seconds = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) {
        clearInterval(timer);
        setEndsAt(null);
        onExitFocus();
      }
    }, 250);
    return () => clearInterval(timer);
  }, [endsAt, onExitFocus]);

  const paused = !endsAt && remaining > 0;
  const action = endsAt ? 'Pause' : paused ? 'Resume' : 'Start';
  const seconds = remaining ?? duration;
  const time = String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');

  function toggleTimer() {
    if (endsAt) {
      const left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setRemaining(left);
      setEndsAt(null);
      onExitFocus();
      return;
    }
    onEnterFocus();
    const next = paused ? remaining : duration;
    setRemaining(next);
    setEndsAt(Date.now() + next * 1000);
  }

  return (
    <div className="focus-timer">
      <button type="button" className="focus-header-icon" title="Reset focus timer" aria-label="Reset focus timer" onClick={() => {
        if (endsAt || paused) onExitFocus();
        setEndsAt(null);
        setRemaining(null);
      }}><RotateCcw size={15} /></button>
      <button type="button" className="focus-clock" aria-label={action + ' focus timer'} aria-describedby="focus-countdown"
        title={action + ' focus timer'} onClick={toggleTimer}>
        <Clock3 size={15} aria-hidden="true" /> <span id="focus-countdown" className="tabular-nums">{time}</span>
        <span className="focus-clock-action">{action}</span>
      </button>
    </div>
  );
}

function ResourceActions({ resource, subjects, resources, topics, onUpdate, onDelete, onError, compact = false }) {
  const isFolder = resource.kind === 'folder';
  const [destination, setDestination] = useState(resource.subjectId);
  const [folder, setFolder] = useState('');
  const [name, setName] = useState(resource.name);
  const folders = resources.filter((item) => item.kind === 'folder' && item.subjectId === destination && item.id !== resource.id);
  const subjectTopics = topics.filter((item) => item.subjectId === resource.subjectId && !item.archived);
  return (
    <details className="focus-resource-menu">
      {compact ? (
        <summary className="focus-icon" aria-label="File settings" title="File settings"><Settings2 size={16} aria-hidden="true" /></summary>
      ) : (
        <summary className="focus-small-button">{isFolder ? 'Folder settings' : 'File settings'}</summary>
      )}
      <div className="focus-resource-menu-content surface-card">
        <form onSubmit={(event) => { event.preventDefault(); if (name.trim()) onUpdate(resource.id, { name: name.trim() }); }}>
          <label className="text-xs font-bold">Name<input className="surface-input w-full px-2 py-1.5" value={name} onChange={(event) => setName(event.target.value)} required /></label>
          <button className="btn-pastel px-2 py-1 text-xs">Rename</button>
        </form>
        {!isFolder && <label className="text-xs font-bold">Linked syllabus topic
          <select className="surface-input w-full px-2 py-1.5" value={resource.topicId || ''} onChange={(event) => onUpdate(resource.id, { topicId: event.target.value })}>
            <option value="">No topic</option>
            {subjectTopics.map((topic) => <option key={topic.id} value={topic.id}>{topic.name}</option>)}
          </select>
        </label>}
        <form onSubmit={async (event) => {
          event.preventDefault();
          try { await moveWorkspaceResource(resource.id, destination, folder); }
          catch (error) { onError(error.message); }
        }}>
          <label className="text-xs font-bold">Move to subject
            <select className="surface-input w-full px-2 py-1.5" value={destination} onChange={(event) => { setDestination(event.target.value); setFolder(''); }}>
              <option value="">General resources</option>
              {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
            </select>
          </label>
          <label className="text-xs font-bold">Destination folder
            <select className="surface-input w-full px-2 py-1.5" value={folder} onChange={(event) => setFolder(event.target.value)}>
              <option value="">Subject root</option>
              {folders.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <button className="btn-pastel px-2 py-1 text-xs">{isFolder ? 'Move folder' : 'Move file'}</button>
        </form>
        <button className="focus-small-button text-ui-danger-ink" type="button" onClick={() => onDelete(resource)}>Delete resource</button>
      </div>
    </details>
  );
}

function FocusWorkspace({ scope }) {
  const auth = useAuth();
  const { activeSubjects, subjectsById, derivedTopics, derivedTopicsById, todayStudyMetrics } = useDerivedData();
  const updateTask = usePrepStore((store) => store.updateDailyTaskStatus);
  const [snapshot, setSnapshot] = useState(null);
  const [session, setSession] = useState(() => readWorkspaceSession(scope));
  const [location, setLocation] = useState(() => ({ subjectId: scope === 'today' ? '' : scope, parentId: '' }));
  const [error, setError] = useState('');
  const [selection, setSelection] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [pdfToolbarHost, setPdfToolbarHost] = useState(null);
  const workspace = useRef(null);
  const fullscreenRequest = useRef(null);
  const focusRightHeading = useRef(false);
  const [panelLayout, setPanelLayout] = useState(readWorkspaceLayout);
  const [fullscreenPanels, setFullscreenPanels] = useState({});
  const [fullscreen, setFullscreen] = useState(false);
  const [preferences, setPreferences] = useState(readWorkspacePreferences);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const leftOpen = fullscreen ? Boolean(fullscreenPanels.left) : panelLayout.left.open;
  const rightOpen = fullscreen ? Boolean(fullscreenPanels.right) : panelLayout.right.open;

  useEffect(() => saveWorkspaceLayout(panelLayout), [panelLayout]);
  useEffect(() => saveWorkspacePreferences(preferences), [preferences]);
  useEffect(() => {
    const syncFullscreen = () => setFullscreen(document.fullscreenElement === workspace.current);
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);
  useEffect(() => {
    if (!fullscreen) return;
    const exitImmersive = (event) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.fullscreenElement && !settingsOpen) setFullscreen(false);
    };
    document.addEventListener('keydown', exitImmersive);
    return () => document.removeEventListener('keydown', exitImmersive);
  }, [fullscreen, settingsOpen]);
  useEffect(() => {
    const subscription = watchWorkspace(setSnapshot, (error) => setError(error.message));
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => saveWorkspaceSession(scope, session), [scope, session]);

  const resources = snapshot?.[0] || [];
  const deviceCopies = snapshot?.[2] || [];
  const sourceConnectionId = auth?.localSpace?.choice === 'folder' && auth.localSpace.permission === 'granted'
    ? auth.localSpace.folder?.connectionId || ''
    : '';
  const presentInDeviceFolder = useMemo(() => new Set(deviceCopies
    .filter((copy) => copy.connectionId === sourceConnectionId && copy.present !== false)
    .map((copy) => copy.resourceId)), [deviceCopies, sourceConnectionId]);
  const visibleResources = useMemo(() => sourceConnectionId
    ? resources.filter((item) => item.kind !== 'file' && item.kind !== 'folder' || presentInDeviceFolder.has(item.id))
    : resources, [resources, sourceConnectionId, presentInDeviceFolder]);
  const fileLayoutKey = snapshot ? JSON.stringify(resources.filter((item) => item.kind === 'file' || item.kind === 'folder')
    .map(({ id, name, parentId, subjectId }) => [id, name, parentId, subjectId])) : null;
  const annotations = snapshot?.[1] || [];
  const byId = useMemo(() => new Map(visibleResources.map((item) => [item.id, item])), [visibleResources]);
  const tabs = session.tabs.map((id) => byId.get(id)).filter(Boolean);
  const active = byId.get(session.activeId) || tabs[0];
  const viewingPdf = active && workspaceFileType(active) === 'pdf';
  const currentFolder = byId.get(location.parentId);
  const split = byId.get(session.splitId);
  const linkedTopic = derivedTopicsById.get(active?.topicId);
  const currentSubject = subjectsById.get(linkedTopic?.subjectId || active?.subjectId || location.subjectId);
  const topic = linkedTopic?.name || currentSubject?.name || (active?.kind !== 'link' ? active?.name : '') || 'General study';
  const todayTopics = new Set(todayStudyMetrics.tasksForDate.map((task) => task.topicId).filter(Boolean));
  const scheduledTask = linkedTopic && todayStudyMetrics.tasksForDate.find((task) => task.topicId === linkedTopic.id && task.status !== 'completed');
  const openNote = split?.id !== active?.id && split?.kind === 'note' ? split : null;
  const rightTool = ['assistant', 'notes', 'goals'].includes(session.rightTool) ? session.rightTool : 'assistant';
  const sideNotesOpen = rightTool === 'notes';
  const sideGoalsOpen = rightTool === 'goals';
  const notes = resources.filter((item) => item.kind === 'note');
  const sideNotebook = notes.find((item) => item.id === session.sideNoteId);
  const localSpaceLabel = auth?.localSpace?.folder
    ? auth.localSpace.folder.root.name
    : 'Browser space';

  useEffect(() => {
    if (sourceConnectionId && location.parentId && !byId.has(location.parentId)) {
      setLocation((current) => ({ ...current, parentId: '' }));
    }
  }, [sourceConnectionId, location.parentId, byId]);

  useLayoutEffect(() => {
    if (!rightOpen || !focusRightHeading.current) return;
    focusRightHeading.current = false;
    workspace.current?.querySelector('#focus-right-panel [data-study-tool-heading]:not([hidden] *)')?.focus();
  }, [rightOpen, rightTool]);

  useEffect(() => {
    if (!snapshot) return;
    setLocation((current) => {
      if (!current.parentId) return current;
      const folder = byId.get(current.parentId);
      if (!folder) return { ...current, parentId: '' };
      return folder.subjectId === current.subjectId ? current : { ...current, subjectId: folder.subjectId };
    });
    setSession((session) => {
      const validTabs = session.tabs.filter((id) => byId.has(id));
      const activeId = validTabs.includes(session.activeId) ? session.activeId : validTabs[0] || '';
      const splitId = byId.has(session.splitId) ? session.splitId : '';
      if (validTabs.length === session.tabs.length && activeId === session.activeId && splitId === session.splitId) return session;
      return { ...session, tabs: validTabs, activeId, splitId };
    });
  }, [snapshot, byId]);

  function updateResource(id, fields) {
    updateWorkspaceResource(id, fields).catch((error) => setError(error.message));
  }

  function openResource(resource) {
    if (!resource) return;
    setSelection(null);
    setSession((current) => ({
      ...current, activeId: resource.id,
      tabs: current.tabs.includes(resource.id) ? current.tabs : [...current.tabs, resource.id],
    }));
    updateResource(resource.id, { openedAt: Date.now() });
  }

  function closeTab(resourceId) {
    setSession((current) => {
      const index = current.tabs.indexOf(resourceId);
      const tabs = current.tabs.filter((id) => id !== resourceId);
      return { ...current, tabs, activeId: current.activeId === resourceId ? tabs[Math.max(0, index - 1)] || '' : current.activeId };
    });
    setSelection(null);
  }

  async function createStudyNote(destination) {
    try {
      const note = createResource({
        kind: 'note', name: 'Study notes', subjectId: active?.subjectId || location.subjectId,
        parentId: active?.parentId || '', topicId: active?.topicId || '',
      });
      await addWorkspaceResource(note);
      setSession((current) => ({ ...current, [destination]: note.id }));
    } catch (error) { setError(error.message); }
  }

  function saveNote(id, content, plainText) {
    updateResource(id, { content, plainText });
  }

  const subject = subjectsById.get(scope);
  const backTo = subject ? '/subjects/' + subject.id : '/today';
  const backLabel = 'Back to ' + (subject?.name || 'Today’s Study');
  const fullscreenLabel = fullscreen ? 'Exit fullscreen focus' : 'Enter fullscreen focus';

  function togglePanel(side) {
    if (fullscreen) setFullscreenPanels((current) => ({ ...current, [side]: !current[side] }));
    else setPanelLayout((current) => ({
      ...current, [side]: { ...current[side], open: !current[side].open },
    }));
  }

  function showRightTool(tool) {
    focusRightHeading.current = true;
    setSession((current) => ({ ...current, rightTool: tool }));
    if (!rightOpen) togglePanel('right');
  }

  function resizePanel(side, width) {
    setPanelLayout((current) => current[side].width === width ? current : {
      ...current, [side]: { ...current[side], width },
    });
  }

  const enterFullscreen = useCallback(async () => {
    const element = workspace.current;
    if (!element || fullscreen || fullscreenRequest.current) return;
    setFullscreenPanels({});
    const request = (async () => {
      try {
        await element.requestFullscreen();
      } catch {
        // Some browsers only support viewport-sized focus.
      }
    })();
    fullscreenRequest.current = request;
    await request;
    fullscreenRequest.current = null;
    if (workspace.current === element) setFullscreen(true);
  }, [fullscreen]);

  const exitFullscreen = useCallback(async () => {
    await fullscreenRequest.current;
    if (document.fullscreenElement && document.fullscreenElement === workspace.current) {
      try {
        await document.exitFullscreen();
      } catch {
        if (document.fullscreenElement === workspace.current) return;
      }
    }
    setFullscreen(false);
  }, []);

  const resourceSettings = active && (
    <ResourceActions key={active.id + ':' + active.subjectId} resource={active} subjects={activeSubjects} resources={resources}
      topics={derivedTopics} onUpdate={updateResource} onDelete={setDeleteTarget} onError={setError} compact={viewingPdf} />
  );
  const bookmark = active && (
    <button type="button" className="focus-icon" aria-label="Bookmark resource" title="Bookmark resource" aria-pressed={Boolean(active.bookmarked)}
      onClick={() => updateResource(active.id, { bookmarked: !active.bookmarked })}><Bookmark size={17} fill={active.bookmarked ? 'currentColor' : 'none'} /></button>
  );
  const resourceTools = active && (
    <>
      {scheduledTask && <button type="button" className="focus-small-button" onClick={() => updateTask(scheduledTask.id, 'completed').catch((error) => setError(error.message))}>Complete today’s task</button>}
      <div className="focus-split-tools">
        <Columns2 size={16} aria-hidden="true" />
        <select className="surface-input px-2 py-1.5" aria-label="Split view notebook" value={openNote?.id || ''}
          onChange={(event) => {
            if (event.target.value === 'new') createStudyNote('splitId');
            else setSession((current) => ({ ...current, splitId: event.target.value }));
          }}>
          <option value="">{openNote ? 'Close split' : 'Split view'}</option>
          <option value="new">New notebook</option>
          {notes.filter((item) => item.id !== active.id).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </div>
    </>
  );

  return (
    <main ref={workspace} className="focus-workspace bg-ui-canvas" data-fullscreen={fullscreen} style={workspaceTheme(preferences.theme)}>
      <header className="focus-workspace-header">
        <div className="focus-window-start">
          <div className="focus-window-dots" role="group" aria-label="Window controls">
            <Link className="focus-window-dot focus-window-close" to={backTo} aria-label={backLabel} title={backLabel}>
              <X size={10} aria-hidden="true" />
            </Link>
            <span className="focus-window-dot focus-window-minimize" aria-hidden="true" />
            <button type="button" className="focus-window-dot focus-window-maximize" aria-label={fullscreenLabel} title={fullscreenLabel}
              aria-pressed={fullscreen} onClick={fullscreen ? exitFullscreen : enterFullscreen}>
              {fullscreen ? <Minimize2 size={10} aria-hidden="true" /> : <Maximize2 size={10} aria-hidden="true" />}
            </button>
          </div>
        </div>
        <div className="focus-workspace-title"><h1>Study Workspace</h1><span>{subject?.name || 'Focus Mode'}</span></div>
        <div className="focus-window-end">
          <FocusTimer minutes={preferences.minutes} onEnterFocus={enterFullscreen} onExitFocus={exitFullscreen} />
        </div>
      </header>
      {error && (
        <div role="alert" className="focus-error">
          <span>{error}</span>
          <button type="button" aria-label="Dismiss error" className="focus-icon" onClick={() => setError('')}><X size={16} /></button>
        </div>
      )}
      <div className="focus-layout" data-left-open={leftOpen} data-right-open={rightOpen}>
        <WorkspaceSidePanel side="left" label="File Explorer" panelId="focus-file-explorer"
          open={leftOpen} width={panelLayout.left.width} onToggle={() => togglePanel('left')}
          railActions={<>
            <OpenFileShortcuts resources={tabs} activeId={active?.id} onOpen={openResource} />
            <button type="button" className="focus-panel-reopen focus-rail-settings"
              title="Workspace Settings" aria-label="Workspace Settings" onClick={() => setSettingsOpen(true)}>
              <Settings2 size={23} aria-hidden="true" />
            </button>
          </>}
          onResize={(width) => resizePanel('left', width)}>
          {(toggle) => <WorkspaceExplorer hidden={!leftOpen} panelToggle={toggle} onSettings={() => setSettingsOpen(true)}
            subjects={activeSubjects} topics={derivedTopics} todayTopics={todayTopics} resources={visibleResources} byId={byId}
            subjectId={location.subjectId} parentId={location.parentId} setLocation={(subjectId, parentId) => setLocation({ subjectId, parentId })}
            activeId={active?.id} openResources={tabs} onOpen={openResource} onCloseResource={closeTab} onError={setError}
            onDeleteResource={setDeleteTarget}
            localSpaceLabel={localSpaceLabel}
            folderActions={currentFolder && <ResourceActions key={currentFolder.id + ':' + currentFolder.subjectId}
              resource={currentFolder} subjects={activeSubjects} resources={visibleResources} topics={derivedTopics}
              onUpdate={updateResource} onDelete={setDeleteTarget} onError={setError} />} />}
        </WorkspaceSidePanel>

        <section className="focus-panel focus-study" aria-label="Study area">
          {viewingPdf ? (
            <div ref={setPdfToolbarHost} className="focus-pdf-toolbar-host" />
          ) : active && (
            <div className="focus-study-tools">
              {bookmark}
              {resourceSettings}
              {resourceTools}
            </div>
          )}
          {active ? (
            <div className="focus-study-body" data-split={Boolean(openNote)}>
              <WorkspaceResource key={active.id} resource={active} subjects={subjectsById} page={session.pages[active.id] || 1}
                pdfToolbarHost={pdfToolbarHost} pdfResourceTools={<>{bookmark}{resourceTools}</>} pdfResourceSettings={resourceSettings}
                onPage={(page) => setSession((current) => ({ ...current, pages: { ...current.pages, [active.id]: page } }))}
                annotations={annotations.filter((item) => item.resourceId === active.id)}
                onAnnotate={(annotation) => addWorkspaceAnnotation({ ...annotation, id: crypto.randomUUID(), resourceId: active.id }).catch((error) => setError(error.message))}
                onRemoveAnnotation={(id) => removeWorkspaceAnnotation(id).catch((error) => setError(error.message))}
                onSelection={setSelection} onSaveNote={saveNote} />
              {openNote && <div className="focus-split-notebook">
                <div className="focus-reader-toolbar justify-between"><span className="truncate text-xs font-bold">{openNote.name}</span><button type="button" className="focus-icon" aria-label="Close split view" onClick={() => setSession((current) => ({ ...current, splitId: '' }))}><X size={15} /></button></div>
                <WorkspaceResource key={openNote.id} resource={openNote} subjects={subjectsById} onSaveNote={saveNote} onSelection={setSelection} />
              </div>}
            </div>
          ) : (
            <div className="focus-study-empty">
              <FileText size={35} strokeWidth={1.4} aria-hidden="true" />
              <h2>{snapshot ? 'Open a study resource' : 'Loading your workspace…'}</h2>
              {snapshot && <p>Upload a file or choose a notebook from File Explorer.</p>}
            </div>
          )}
        </section>

        <WorkspaceSidePanel side="right"
          label={rightTool === 'goals' ? 'Daily Goals' : rightTool === 'notes' ? 'Notes' : 'AI Study Assistant'}
          reopenIcon={rightTool === 'goals' ? Target : rightTool === 'notes' ? NotebookPen : Sparkles}
          panelId="focus-right-panel"
          open={rightOpen} width={panelLayout.right.width} onToggle={() => rightOpen ? togglePanel('right') : showRightTool(rightTool)}
          railActions={<>
            {rightTool !== 'assistant' && (
              <button type="button" className="focus-panel-reopen" title="Show AI Study Assistant" aria-label="Show AI Study Assistant"
                aria-controls="focus-right-panel" aria-expanded={false} onClick={() => showRightTool('assistant')}>
                <Sparkles size={21} aria-hidden="true" />
              </button>
            )}
            {rightTool !== 'notes' && (
              <button type="button" className="focus-panel-reopen" title="Show Notes" aria-label="Show Notes"
                aria-controls="focus-right-panel" aria-expanded={false} onClick={() => showRightTool('notes')}>
                <NotebookPen size={21} aria-hidden="true" />
              </button>
            )}
            {rightTool !== 'goals' && (
              <button type="button" className="focus-panel-reopen" title="Show Daily Goals" aria-label="Show Daily Goals"
                aria-controls="focus-right-panel" aria-expanded={false} onClick={() => showRightTool('goals')}>
                <Target size={21} aria-hidden="true" />
              </button>
            )}
          </>}
          onResize={(width) => resizePanel('right', width)}>
          {(toggle) => (
            <section id="focus-right-panel" className="focus-panel focus-right-panel" aria-label="Right study panel" hidden={!rightOpen}>
              <StudyAssistant key={active?.id || scope} hidden={rightTool !== 'assistant'}
                switchTool={<>
                  <button type="button" className="focus-icon" aria-label="Switch to Daily Goals" title="Switch to Daily Goals" onClick={() => showRightTool('goals')}>
                    <Target size={16} aria-hidden="true" />
                  </button>
                  <button type="button" className="focus-icon" aria-label="Switch to Notes" title="Switch to Notes" onClick={() => showRightTool('notes')}>
                    <NotebookPen size={16} aria-hidden="true" />
                  </button>
                  {rightTool === 'assistant' && toggle}
                </>}
                resource={active} notebook={openNote} subjects={subjectsById}
                selection={selection && (selection.resourceId === active?.id || selection.resourceId === openNote?.id) ? selection : null}
                clearSelection={() => setSelection(null)} topic={topic} />
              {rightOpen && sideNotesOpen && <WorkspaceNotes
                switchTool={<div className="focus-icon-group">
                  <button type="button" className="focus-icon" aria-label="Switch to Daily Goals" title="Switch to Daily Goals" onClick={() => showRightTool('goals')}>
                    <Target size={16} aria-hidden="true" />
                  </button>
                  <button type="button" className="focus-icon" aria-label="Switch to AI Study Assistant" title="Switch to AI Study Assistant" onClick={() => showRightTool('assistant')}>
                    <Sparkles size={16} aria-hidden="true" />
                  </button>
                  {toggle}
                </div>}
                note={sideNotebook} notes={notes} isOpenInStudy={Boolean(sideNotebook && (sideNotebook.id === active?.id || sideNotebook.id === openNote?.id))}
                onSelect={(id) => setSession((current) => ({ ...current, sideNoteId: id }))}
                onCreate={() => createStudyNote('sideNoteId')} onSave={saveNote} />}
              {rightOpen && sideGoalsOpen && <WorkspaceGoals
                hidden={!sideGoalsOpen}
                activeSubjectId={currentSubject?.id || ''}
                activeSubjectName={currentSubject?.name || ''}
                switchTool={<div className="focus-icon-group">
                  <button type="button" className="focus-icon" aria-label="Switch to AI Study Assistant" title="Switch to AI Study Assistant" onClick={() => showRightTool('assistant')}>
                    <Sparkles size={16} aria-hidden="true" />
                  </button>
                  <button type="button" className="focus-icon" aria-label="Switch to Notes" title="Switch to Notes" onClick={() => showRightTool('notes')}>
                    <NotebookPen size={16} aria-hidden="true" />
                  </button>
                  {toggle}
                </div>} />}
            </section>
          )}
        </WorkspaceSidePanel>
      </div>
      <WorkspaceSettings open={settingsOpen} onClose={() => setSettingsOpen(false)}
        preferences={preferences} onChange={setPreferences} subjects={subjectsById} fileLayoutKey={fileLayoutKey} onDeviceIssue={setError}
        onFolderChange={auth?.refreshLocalSpace} />
      <ConfirmDialog open={Boolean(deleteTarget)} destructive
        title={deleteTarget?.kind === 'file' ? 'Delete file' : 'Delete resource'}
        confirmLabel={deleteTarget?.kind === 'file' ? 'Delete file' : 'Delete resource'}
        message={deleteTarget ? deleteTarget.kind === 'file' && sourceConnectionId
          ? 'Delete “' + deleteTarget.name + '” from the selected folder and this workspace?'
          : 'Remove “' + deleteTarget.name + '” from this workspace?' : ''}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          try {
            if (deleteTarget?.kind === 'file' && sourceConnectionId) {
              await deleteWorkspaceFileFromDevice(auth.localSpace.folder, deleteTarget);
            }
            await deleteWorkspaceResource(deleteTarget.id);
            setDeleteTarget(null);
          } catch (error) { setError(error.message); setDeleteTarget(null); }
        }}
      />
    </main>
  );
}

export function StudyWorkspacePage() {
  const { subjectId } = useParams();
  const scope = subjectId || 'today';
  return <FocusWorkspace key={scope} scope={scope} />;
}
