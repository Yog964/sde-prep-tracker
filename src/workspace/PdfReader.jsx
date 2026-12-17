import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Highlighter, MessageSquarePlus, Minus, Plus, Trash2 } from 'lucide-react';
import { getDocument, GlobalWorkerOptions, TextLayer } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import 'pdfjs-dist/web/pdf_viewer.css';

GlobalWorkerOptions.workerSrc = workerUrl;

const assets = new URL(import.meta.env.BASE_URL + 'pdfjs/', window.location.origin).href;

export default function PdfReader({
  blob, fileError, resourceId, page, onPage, annotations, onAnnotate, onRemoveAnnotation, onSelection,
  toolbarHost, resourceTools, resourceSettings,
}) {
  const [pdf, setPdf] = useState(null);
  const [error, setError] = useState('');
  const [pageError, setPageError] = useState('');
  const [zoom, setZoom] = useState(1);
  const [width, setWidth] = useState(650);
  const [size, setSize] = useState(null);
  const [ready, setReady] = useState(false);
  const [selection, setSelection] = useState(null);
  const [commentOpen, setCommentOpen] = useState(false);
  const [comment, setComment] = useState('');
  const [pageDraft, setPageDraft] = useState(null);
  const [showAnnotations, setShowAnnotations] = useState(false);
  const stage = useRef(null);
  const sheet = useRef(null);
  const canvas = useRef(null);
  const layer = useRef(null);
  const currentPage = pdf ? Math.max(1, Math.min(page || 1, pdf.numPages)) : 1;

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setWidth(Math.max(180, element.clientWidth - 34)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!blob) return;
    let current = true;
    let loading;
    blob.arrayBuffer().then((buffer) => {
      if (!current) return;
      loading = getDocument({
        data: new Uint8Array(buffer),
        cMapUrl: assets + 'cmaps/',
        standardFontDataUrl: assets + 'standard_fonts/',
        iccUrl: assets + 'iccs/',
        wasmUrl: assets + 'wasm/',
        isEvalSupported: false,
        enableXfa: false,
      });
      return loading.promise;
    }).then((doc) => {
      if (current) setPdf(doc);
    }).catch((err) => {
      if (current) setError(err.name === 'PasswordException' ? 'This PDF is password protected. Upload an unlocked copy.' : 'This PDF could not be opened.');
    });
    return () => { current = false; loading?.destroy().catch(() => {}); };
  }, [blob]);

  useEffect(() => {
    if (!pdf) return;
    let current = true;
    let renderTask;
    let textLayer;
    const pageCanvas = canvas.current;
    const textContainer = layer.current;
    setReady(false);
    setPageError('');
    pdf.getPage(currentPage).then(async (pdfPage) => {
      if (!current) return;
      const original = pdfPage.getViewport({ scale: 1 });
      const viewport = pdfPage.getViewport({ scale: Math.min(width / original.width, 1.5) * zoom });
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(12_000_000 / (viewport.width * viewport.height)));
      pageCanvas.width = Math.ceil(viewport.width * pixelRatio);
      pageCanvas.height = Math.ceil(viewport.height * pixelRatio);
      pageCanvas.style.width = viewport.width + 'px';
      pageCanvas.style.height = viewport.height + 'px';
      setSize({ width: viewport.width, height: viewport.height, scale: viewport.scale });
      renderTask = pdfPage.render({
        canvas: pageCanvas, viewport, transform: [pixelRatio, 0, 0, pixelRatio, 0, 0],
      });
      textContainer.replaceChildren();
      textLayer = new TextLayer({ textContentSource: pdfPage.streamTextContent(), container: textContainer, viewport });
      await Promise.all([renderTask.promise, textLayer.render()]);
      if (current) setReady(true);
    }).catch(() => { if (current) setPageError('This page could not be rendered.'); });
    return () => {
      current = false;
      renderTask?.cancel();
      textLayer?.cancel();
    };
  }, [pdf, currentPage, width, zoom]);

  function changePage(number) {
    if (!pdf || !Number.isInteger(number) || number === currentPage || number < 1 || number > pdf.numPages) return;
    setSelection(null);
    setCommentOpen(false);
    onSelection(null);
    window.getSelection()?.removeAllRanges();
    onPage(number);
    stage.current.scrollTop = 0;
  }

  function captureSelection() {
    const selected = window.getSelection();
    if (!ready || !selected || selected.isCollapsed || !selected.rangeCount) return;
    if (!layer.current.contains(selected.anchorNode) || !layer.current.contains(selected.focusNode)) return;
    const bounds = sheet.current.getBoundingClientRect();
    const fractions = (rect) => {
      const left = Math.max(rect.left, bounds.left);
      const top = Math.max(rect.top, bounds.top);
      const right = Math.min(rect.right, bounds.right);
      const bottom = Math.min(rect.bottom, bounds.bottom);
      if (right <= left || bottom <= top) return null;
      return { x: (left - bounds.left) / bounds.width, y: (top - bounds.top) / bounds.height,
        width: (right - left) / bounds.width, height: (bottom - top) / bounds.height };
    };
    const text = selected.toString().trim().slice(0, 5000);
    if (!text) return;
    const next = { text, rects: [...selected.getRangeAt(0).getClientRects()].map(fractions).filter(Boolean).slice(0, 120) };
    setSelection(next);
    onSelection({ text, resourceId, page: currentPage });
  }

  function saveAnnotation(note = '') {
    onAnnotate({ page: currentPage, text: selection?.text || '', rects: selection?.rects || [], note });
    setComment('');
    setCommentOpen(false);
    setShowAnnotations(true);
  }

  const pageAnnotations = annotations.filter((item) => item.page === currentPage);

  const toolbar = (
    <div className="focus-reader-toolbar focus-pdf-toolbar" role="group" aria-label="PDF controls">
      <div className="focus-pdf-toolbar-scroll">
        <div className="focus-pdf-control-group">
          <button type="button" className="focus-icon" aria-label="Previous page" disabled={currentPage <= 1} onClick={() => changePage(currentPage - 1)}><ChevronLeft size={16} /></button>
          <label className="focus-page-number">
            <span className="sr-only">PDF page number</span>
            <input className="surface-input" type="number" min="1" max={pdf?.numPages || 1} value={pageDraft ?? currentPage}
              onChange={(event) => setPageDraft(event.target.value)}
              onBlur={() => { if (pageDraft !== null) changePage(Number(pageDraft)); setPageDraft(null); }}
              onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
              disabled={!pdf} />
            <span>/ {pdf?.numPages || '–'}</span>
          </label>
          <button type="button" className="focus-icon" aria-label="Next page" disabled={!pdf || currentPage >= pdf.numPages} onClick={() => changePage(currentPage + 1)}><ChevronRight size={16} /></button>
        </div>
        <span className="focus-toolbar-divider" />
        <div className="focus-pdf-control-group">
          <button type="button" className="focus-icon" aria-label="Zoom out" disabled={zoom <= 0.75} onClick={() => setZoom((value) => Math.max(0.75, value - 0.25))}><Minus size={15} /></button>
          <button type="button" className="focus-zoom" title="Fit page width" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
          <button type="button" className="focus-icon" aria-label="Zoom in" disabled={zoom >= 2.5} onClick={() => setZoom((value) => Math.min(2.5, value + 0.25))}><Plus size={15} /></button>
        </div>
        {resourceTools && <>
          <span className="focus-toolbar-divider" />
          <div className="focus-pdf-control-group">{resourceTools}</div>
        </>}
        <span className="focus-toolbar-divider" />
        <div className="focus-reader-actions">
          <button type="button" className="focus-icon" aria-label="Highlight selection" title="Highlight selection" disabled={!selection?.rects.length} onClick={() => saveAnnotation()}><Highlighter size={16} /></button>
          <button type="button" className="focus-icon" aria-label="Add annotation" title="Add annotation" disabled={!pdf} onClick={() => { setCommentOpen((open) => !open); setShowAnnotations(true); }}><MessageSquarePlus size={16} /></button>
          <button type="button" className="focus-small-button" aria-expanded={showAnnotations} aria-controls="focus-pdf-annotations"
            onClick={() => setShowAnnotations((open) => !open)}>Notes {pageAnnotations.length || ''}</button>
        </div>
      </div>
      {resourceSettings}
    </div>
  );

  return (
    <div className="focus-viewer focus-pdf-viewer">
      {toolbarHost && createPortal(toolbar, toolbarHost)}
      {showAnnotations && (
        <div id="focus-pdf-annotations" className="focus-annotations">
          {commentOpen && (
            <form className="flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); if (comment.trim()) saveAnnotation(comment.trim()); }}>
              <input autoFocus aria-label="Annotation note" value={comment} onChange={(event) => setComment(event.target.value)} className="surface-input min-w-0 flex-1 px-2 py-1.5" placeholder={selection ? 'Note for this selection' : 'Note for this page'} required />
              <button className="btn-primary px-3 py-1.5 text-xs">Save note</button>
            </form>
          )}
          {pageAnnotations.map((item) => (
            <div key={item.id} className="flex items-start justify-between gap-2 text-xs">
              <span className="min-w-0 break-words">{item.note || item.text || 'Page note'}</span>
              <button type="button" className="focus-icon" aria-label="Remove annotation" onClick={() => onRemoveAnnotation(item.id)}><Trash2 size={14} /></button>
            </div>
          ))}
          {!commentOpen && !pageAnnotations.length && <p className="text-xs text-ui-muted">No annotations on this page.</p>}
        </div>
      )}
      <div className="focus-pdf-stage" ref={stage}>
        {(fileError || error || pageError || !pdf) && (
          <p className="focus-viewer-status" role={fileError || error || pageError ? 'alert' : 'status'}>{fileError || error || pageError || 'Opening PDF…'}</p>
        )}
        <div ref={sheet} className="focus-pdf-sheet" style={size ? { width: size.width, height: size.height, '--total-scale-factor': size.scale } : { display: 'none' }}>
          <canvas ref={canvas} aria-label={'PDF page ' + currentPage} />
          <div className="focus-pdf-highlights" aria-hidden="true">
            {pageAnnotations.flatMap((item) => item.rects.map((rect, index) => (
              <mark key={item.id + ':' + index} style={{
                left: rect.x * 100 + '%', top: rect.y * 100 + '%', width: rect.width * 100 + '%', height: rect.height * 100 + '%',
              }} />
            )))}
          </div>
          <div ref={layer} className="textLayer" onPointerUp={captureSelection} onKeyUp={captureSelection} />
        </div>
      </div>
    </div>
  );
}
