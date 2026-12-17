import React, { useLayoutEffect, useRef } from 'react';
import { FolderOpen, PanelLeftClose, PanelRightClose, Sparkles } from 'lucide-react';
import { getWorkspaceSyncAdapter, getWorkspaceUserId } from './storage';

const layoutKey = 'sde-focus-layout';
const panelWidths = {
  left: { initial: 244, min: 185 },
  right: { initial: 320, min: 230 },
};
const maxWidth = 560;
const minStudyWidth = 320;
const dividerWidth = 10;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function activeLayoutKey() {
  const uid = getWorkspaceUserId();
  return uid ? `${layoutKey}:${uid}` : layoutKey;
}

export function readWorkspaceLayout() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(activeLayoutKey()));
  } catch {
    // The workspace also works when browser storage is disabled.
  }
  return Object.fromEntries(Object.entries(panelWidths).map(([side, { initial, min }]) => [
    side,
    {
      width: Number.isFinite(saved?.[side]?.width) ? clamp(saved[side].width, min, maxWidth) : initial,
      open: typeof saved?.[side]?.open === 'boolean' ? saved[side].open : side === 'left',
    },
  ]));
}

export function saveWorkspaceLayout(layout) {
  try {
    localStorage.setItem(activeLayoutKey(), JSON.stringify(layout));
    getWorkspaceSyncAdapter()?.saveFocusLayout?.(layout);
  } catch {
    // Keep using the current layout when browser storage is disabled.
  }
}

export function WorkspaceSidePanel({ side, label, panelId, open, width, onToggle, onResize, railActions, reopenIcon: ReopenIcon, children }) {
  const frame = useRef(null);
  const toggleButton = useRef(null);
  const restoreToggleFocus = useRef(false);
  const drag = useRef(null);
  const min = panelWidths[side].min;
  const direction = side === 'left' ? 1 : -1;
  const Icon = open
    ? (side === 'left' ? PanelLeftClose : PanelRightClose)
    : (ReopenIcon || (side === 'left' ? FolderOpen : Sparkles));
  const toggleLabel = (open ? 'Hide ' : 'Show ') + label;
  useLayoutEffect(() => {
    if (!restoreToggleFocus.current) return;
    restoreToggleFocus.current = false;
    toggleButton.current?.focus({ preventScroll: true });
  }, [open]);

  const toggle = (
    <button ref={toggleButton} type="button" className={open ? 'focus-icon' : 'focus-panel-reopen'} aria-controls={panelId}
      aria-expanded={open} aria-label={toggleLabel} title={toggleLabel} onClick={() => {
        restoreToggleFocus.current = true;
        onToggle();
      }}>
      <Icon size={open ? 16 : 23} aria-hidden="true" />
    </button>
  );

  function getBounds() {
    const measured = frame.current.getBoundingClientRect().width - dividerWidth;
    const studyWidth = frame.current.parentElement.querySelector('.focus-study').getBoundingClientRect().width;
    return { measured, max: clamp(Math.floor(measured + studyWidth - minStudyWidth), min, maxWidth) };
  }

  function startResize(event) {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, x: event.clientX, ...getBounds() };
  }

  function moveResize(event) {
    const active = drag.current;
    if (!active || active.id !== event.pointerId) return;
    const pixels = Math.round(active.measured + direction * (event.clientX - active.x));
    onResize(clamp(pixels, min, active.max));
  }

  function keyResize(event) {
    const { measured, max } = getBounds();
    const sizes = {
      ArrowLeft: measured - direction * 16,
      ArrowRight: measured + direction * 16,
      Home: min,
      End: max,
    };
    if (!Object.hasOwn(sizes, event.key)) return;
    event.preventDefault();
    onResize(clamp(Math.round(sizes[event.key]), min, max));
  }

  return (
    <div ref={frame} className="focus-side" data-side={side} data-open={open}
      style={{ '--panel-width': width + 'px', '--panel-min': min + 'px' }}>
      {children(open ? toggle : null)}
      {!open && <div className="focus-panel-rail" role="group" aria-label={side === 'left' ? 'File Explorer tools' : 'Study tools'}>
        {toggle}
        {railActions}
      </div>}
      {open && <div className="focus-panel-divider" role="separator" tabIndex={0}
        aria-orientation="vertical" aria-label={'Resize ' + label} aria-controls={panelId}
        aria-valuemin={min} aria-valuemax={maxWidth} aria-valuenow={width}
        onPointerDown={startResize} onPointerMove={moveResize}
        onLostPointerCapture={() => { drag.current = null; }} onKeyDown={keyResize} />}
    </div>
  );
}
