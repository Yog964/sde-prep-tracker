import React, { useEffect } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { usePrepStore } from '../store/usePrepStore';

export function ToastBar() {
  const toast = usePrepStore((s) => s.toast);
  const dismissToast = usePrepStore((s) => s.dismissToast);
  const undoLastAction = usePrepStore((s) => s.undoLastAction);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => {
      dismissToast();
    }, 5500);
    return () => clearTimeout(timer);
  }, [toast, dismissToast]);

  if (!toast) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex items-center gap-3 rounded-2xl border border-ui-line bg-ui-surface px-4 py-2.5 text-xs font-medium text-ui-ink shadow-popover">
      <span>{toast.message}</span>
      {toast.canUndo && (
        <button
          type="button"
          onClick={undoLastAction}
          className="inline-flex items-center gap-1 rounded-xl bg-ui-accent-soft px-2.5 py-1 text-[11px] font-semibold text-ui-accent-ink hover:bg-ui-accent-soft"
        >
          <RotateCcw className="h-3 w-3" />
          Undo
        </button>
      )}
      <button
        type="button"
        onClick={dismissToast}
        className="rounded-lg p-0.5 text-ui-muted hover:bg-ui-hover hover:text-ui-ink"
        aria-label="Dismiss notification"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
