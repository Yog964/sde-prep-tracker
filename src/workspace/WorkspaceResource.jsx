import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Download, ExternalLink } from 'lucide-react';
import { getWorkspaceFileBlob } from './deviceFolder';
import { workspaceFileType } from './storage';

const PdfReader = lazy(() => import('./PdfReader'));
const Notebook = lazy(() => import('./Notebook'));

export function WorkspaceResource({
  resource, subjects, page, onPage, annotations, onAnnotate, onRemoveAnnotation, onSelection, onSaveNote,
  pdfToolbarHost, pdfResourceTools, pdfResourceSettings,
}) {
  const type = workspaceFileType(resource);
  const [blob, setBlob] = useState(null);
  const [objectUrl, setObjectUrl] = useState('');
  const [text, setText] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (resource.kind !== 'file') return;
    let active = true;
    let url;
    getWorkspaceFileBlob(resource, subjects).then(async (resolvedFile) => {
      if (!active) return;
      if (!resolvedFile) {
        throw new Error('This file is in your local space on another folder or device. Reconnect your local folder in Workspace Settings or upload it here.');
      }
      let file = resolvedFile;
      if (type === 'image' && !/^image\/(png|jpeg|webp|gif|avif)$/.test(file.type)) {
        const extension = resource.name.split('.').at(-1).toLowerCase();
        file = file.slice(0, file.size, 'image/' + (extension === 'jpg' ? 'jpeg' : extension));
      }
      url = URL.createObjectURL(file);
      setObjectUrl(url);
      setBlob(file);
      if (type === 'text') {
        const content = await file.slice(0, 2_000_000).text();
        if (active) setText(content);
      }
      if (type === 'docx') {
        const mammoth = await import('mammoth');
        const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
        if (active) setText(result.value);
      }
    }).catch((err) => { if (active) setError(err.message || 'Could not open this file.'); });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [resource.id, resource.kind, resource.name, subjects, type]);

  if (type === 'link') return (
    <div className="focus-viewer-status">
      <h2>{resource.name}</h2>
      <a className="btn-primary px-3 py-2 text-xs" href={resource.url} target="_blank" rel="noopener noreferrer">
        <ExternalLink size={15} /> {resource.provider === 'drive' ? 'Open in Google Drive' : 'Open link'}
      </a>
    </div>
  );

  return (
    <Suspense fallback={<p className="focus-viewer-status">Loading viewer…</p>}>
      {type === 'note' ? (
        <Notebook resource={resource} onSave={onSaveNote} onSelection={onSelection} />
      ) : type === 'pdf' ? (
        <PdfReader blob={blob} fileError={error} resourceId={resource.id} page={page} onPage={onPage} annotations={annotations}
          onAnnotate={onAnnotate} onRemoveAnnotation={onRemoveAnnotation} onSelection={onSelection}
          toolbarHost={pdfToolbarHost} resourceTools={pdfResourceTools} resourceSettings={pdfResourceSettings} />
      ) : error ? (
        <div className="focus-viewer-status" role="alert">
          <p>{error}</p>
          {objectUrl && <a className="btn-pastel px-3 py-2 text-xs" href={objectUrl} download={resource.name}><Download size={15} /> Download original</a>}
        </div>
      ) : !blob ? (
        <p className="focus-viewer-status">Opening file…</p>
      ) : type === 'image' ? (
        <div className="focus-image-view"><img src={objectUrl} alt={resource.name} /></div>
      ) : type === 'docx' || type === 'text' ? (
        <div className="focus-text-view" onPointerUp={(event) => {
          const selection = window.getSelection();
          if (selection && !selection.isCollapsed && event.currentTarget.contains(selection.anchorNode)
            && event.currentTarget.contains(selection.focusNode)) {
            onSelection({ text: selection.toString().slice(0, 5000), resourceId: resource.id });
          }
        }}>
          <pre>{text === null ? 'Reading document text…' : text || 'This document contains no previewable text.'}</pre>
          {type === 'text' && blob.size > 2_000_000 && <p className="text-xs text-ui-muted">Preview shows the first 2 MB.</p>}
        </div>
      ) : (
        <div className="focus-viewer-status">
          <h2>{resource.name}</h2>
          <p className="text-sm text-ui-muted">This format opens in its original app.</p>
          <a className="btn-primary px-3 py-2 text-xs" href={objectUrl} download={resource.name}><Download size={15} /> Download file</a>
        </div>
      )}
    </Suspense>
  );
}
