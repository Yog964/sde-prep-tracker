import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Highlighter, MessageSquarePlus, Minus, Plus, Trash2 } from 'lucide-react';
import { getDocument, GlobalWorkerOptions, TextLayer } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import 'pdfjs-dist/web/pdf_viewer.css';

GlobalWorkerOptions.workerSrc = workerUrl;

const assets = new URL(import.meta.env.BASE_URL + 'pdfjs/', window.location.origin).href;

function PdfPage({ pdf, pageNumber, dimensions, availableWidth, zoom, stage, annotations, resourceId, onSelection, pageRef }) {
  const [nearViewport, setNearViewport] = useState(false);
  const [pageError, setPageError] = useState('');
  const sheet = useRef(null);
  const canvas = useRef(null);
  const layer = useRef(null);
  const scale = Math.min(availableWidth / dimensions.width, 1.5) * zoom;
  const pageWidth = dimensions.width * scale;
  const pageHeight = dimensions.height * scale;

  useEffect(() => {
    if (!stage) {
      setNearViewport(true);
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => {
      setNearViewport(entry.isIntersecting);
    }, { root: stage, rootMargin: '1200px 0px' });
    if (sheet.current) observer.observe(sheet.current);
    return () => observer.disconnect();
  }, [stage]);

  useEffect(() => {
    if (!pdf || !nearViewport || !sheet.current || !canvas.current || !layer.current) return undefined;
    let active = true;
    let renderTask;
    let textLayer;
    setPageError('');
    pdf.getPage(pageNumber).then(async (pdfPage) => {
      if (!active) return;
      const viewport = pdfPage.getViewport({ scale });
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(12_000_000 / (viewport.width * viewport.height)));
      const pageCanvas = canvas.current;
      const textContainer = layer.current;
      pageCanvas.width = Math.ceil(viewport.width * pixelRatio);
      pageCanvas.height = Math.ceil(viewport.height * pixelRatio);
      pageCanvas.style.width = viewport.width + 'px';
      pageCanvas.style.height = viewport.height + 'px';
      sheet.current.style.setProperty('--total-scale-factor', viewport.scale);
      renderTask = pdfPage.render({
        canvas: pageCanvas, viewport, transform: [pixelRatio, 0, 0, pixelRatio, 0, 0],
      });
      textContainer.replaceChildren();
      textLayer = new TextLayer({ textContentSource: pdfPage.streamTextContent(), container: textContainer, viewport });
      await Promise.all([renderTask.promise, textLayer.render()]);
    }).catch((error) => {
      if (active && error?.name !== 'RenderingCancelledException') setPageError('This page could not be rendered.');
    });
    return () => {
      active = false;
      renderTask?.cancel();
      textLayer?.cancel();
      if (canvas.current) { canvas.current.width = 0; canvas.current.height = 0; }
      layer.current?.replaceChildren();
    };
  }, [pdf, pageNumber, nearViewport, scale]);

  function captureSelection() {
    const selected = window.getSelection();
    if (!selected || selected.isCollapsed || !selected.rangeCount || !layer.current
      || !layer.current.contains(selected.anchorNode) || !layer.current.contains(selected.focusNode)) return;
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
    if (text) onSelection({ text, page: pageNumber, rects: [...selected.getRangeAt(0).getClientRects()].map(fractions).filter(Boolean).slice(0, 120) });
  }

  return (
    <div ref={(element) => { sheet.current = element; pageRef?.(element); }} className="focus-pdf-sheet" data-pdf-page={pageNumber}
      style={{ width: pageWidth, height: pageHeight, '--total-scale-factor': scale }}>
      <canvas ref={canvas} aria-label={'PDF page ' + pageNumber} />
      <div className="focus-pdf-highlights" aria-hidden="true">
        {annotations.flatMap((item) => item.rects.map((rect, index) => (
          <mark key={item.id + ':' + index} style={{
            left: rect.x * 100 + '%', top: rect.y * 100 + '%', width: rect.width * 100 + '%', height: rect.height * 100 + '%',
          }} />
        )))}
      </div>
      <div ref={layer} className="textLayer" onPointerUp={captureSelection} onKeyUp={captureSelection} />
      {pageError && <p className="focus-pdf-page-error" role="alert">{pageError}</p>}
    </div>
  );
}

export default function PdfReader({
  blob, fileError, resourceId, page, onPage, annotations, onAnnotate, onRemoveAnnotation, onSelection,
  toolbarHost, resourceTools, resourceSettings,
}) {
  const [pdf, setPdf] = useState(null);
  const [error, setError] = useState('');
  const [pageDimensions, setPageDimensions] = useState([]);
  const [zoom, setZoom] = useState(1);
  const [width, setWidth] = useState(650);
  const [selection, setSelection] = useState(null);
  const [commentOpen, setCommentOpen] = useState(false);
  const [comment, setComment] = useState('');
  const [pageDraft, setPageDraft] = useState(null);
  const [showAnnotations, setShowAnnotations] = useState(false);
  const stage = useRef(null);
  const pageElements = useRef([]);
  const initialPagePositioned = useRef(false);
  const ratios = useRef(new Map());
  const pageCallback = useRef(onPage);
  pageCallback.current = onPage;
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
    setPdf(null);
    setPageDimensions([]);
    setError('');
    initialPagePositioned.current = false;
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
    setPageDimensions([]);
    Promise.all(Array.from({ length: pdf.numPages }, (_, index) => pdf.getPage(index + 1)
      .then((pdfPage) => {
        const viewport = pdfPage.getViewport({ scale: 1 });
        return { width: viewport.width, height: viewport.height };
      })))
      .then((dimensions) => { if (current) setPageDimensions(dimensions); })
      .catch(() => { if (current) setError('This PDF could not be opened.'); });
    return () => { current = false; };
  }, [pdf]);

  useEffect(() => {
    const element = stage.current;
    if (!element || !pageDimensions.length) return undefined;
    ratios.current.clear();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const number = Number(entry.target.dataset.pdfPage);
        if (entry.isIntersecting) ratios.current.set(number, entry.intersectionRatio);
        else ratios.current.delete(number);
      }
      const mostVisible = [...ratios.current.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
      if (mostVisible && mostVisible !== currentPage) pageCallback.current(mostVisible);
    }, { root: element, threshold: [0, 0.15, 0.35, 0.6, 0.85] });
    pageElements.current.forEach((pageElement) => pageElement && observer.observe(pageElement));
    return () => observer.disconnect();
  }, [pageDimensions.length, currentPage]);

  useEffect(() => {
    if (!pageDimensions.length || initialPagePositioned.current) return;
    initialPagePositioned.current = true;
    requestAnimationFrame(() => scrollToPage(currentPage, 'auto'));
  }, [pageDimensions.length]);

  function scrollToPage(number, behavior = 'smooth') {
    const element = pageElements.current[number - 1];
    if (!stage.current || !element) return;
    const containerBounds = stage.current.getBoundingClientRect();
    const pageBounds = element.getBoundingClientRect();
    stage.current.scrollTo({ top: stage.current.scrollTop + pageBounds.top - containerBounds.top - 10, behavior });
  }

  function changePage(number) {
    if (!pdf || !Number.isInteger(number) || number < 1 || number > pdf.numPages) return;
    setSelection(null);
    setCommentOpen(false);
    onSelection(null);
    window.getSelection()?.removeAllRanges();
    onPage(number);
    scrollToPage(number);
  }

  function saveAnnotation(note = '') {
    onAnnotate({ page: selection?.page || currentPage, text: selection?.text || '', rects: selection?.rects || [], note });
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
        {(fileError || error || !pdf || (pdf && !pageDimensions.length)) && (
          <p className="focus-viewer-status" role={fileError || error ? 'alert' : 'status'}>{fileError || error || 'Opening PDF…'}</p>
        )}
        {pdf && pageDimensions.map((dimensions, index) => {
          const number = index + 1;
          return <PdfPage key={number} pdf={pdf} pageNumber={number} dimensions={dimensions}
            availableWidth={width} zoom={zoom} stage={stage.current} resourceId={resourceId}
            pageRef={(element) => { pageElements.current[index] = element; }}
            annotations={annotations.filter((item) => item.page === number)}
            onSelection={(next) => {
              setSelection(next);
              onSelection({ text: next.text, resourceId, page: number });
            }} />;
        })}
      </div>
    </div>
  );
}
