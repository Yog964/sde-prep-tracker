import React from 'react';
import { NotebookPen, Plus } from 'lucide-react';
import { WorkspaceResource } from './WorkspaceResource';

export function WorkspaceNotes({ switchTool, note, notes, isOpenInStudy, onSelect, onCreate, onSave }) {
  return (
    <>
      <div className="focus-panel-heading">
        <h2 tabIndex={-1} data-study-tool-heading><NotebookPen size={16} aria-hidden="true" /> Notes</h2>
        {switchTool}
      </div>
      <div className="focus-notes-controls">
        <select className="surface-input min-w-0 flex-1 px-2 py-1.5" aria-label="Side panel notebook"
          value={note?.id || ''} onChange={(event) => onSelect(event.target.value)}>
          <option value="">Choose a notebook</option>
          {notes.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
        </select>
        <button type="button" className="focus-small-button" onClick={onCreate}><Plus size={15} aria-hidden="true" /> New</button>
      </div>
      {note && !isOpenInStudy ? (
        <WorkspaceResource key={note.id} resource={note} onSaveNote={onSave} />
      ) : (
        <div className="focus-study-empty">
          <NotebookPen size={26} strokeWidth={1.5} aria-hidden="true" />
          <p>{isOpenInStudy ? 'This notebook is already open in the study area.' : 'Choose a notebook or create one to take notes alongside your reading.'}</p>
        </div>
      )}
    </>
  );
}
