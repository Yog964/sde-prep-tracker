import React from 'react';

export function ProgressBar({
  value = 0,
  max = 100,
  size = 'sm',
  showLabel = false,
  tone = 'indigo',
  className = '',
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  const heightCls = size === 'md' ? 'h-2' : size === 'lg' ? 'h-2.5' : 'h-1.5';
  const fillCls =
    tone === 'emerald' || pct >= 100
      ? 'bg-ui-success'
      : tone === 'amber'
        ? 'bg-ui-warning'
        : 'bg-ui-accent';

  return (
    <div className={`flex w-full flex-1 items-center gap-2 ${className}`}>
      <div className={`w-full overflow-hidden rounded-full bg-ui-track ${heightCls}`}>
        <div
          className={`h-full rounded-full transition-all duration-200 ${fillCls}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {showLabel && (
        <span className="shrink-0 text-xs font-semibold tabular-nums text-ui-muted">
          {pct.toFixed(pct > 0 && pct < 10 ? 1 : 0)}%
        </span>
      )}
    </div>
  );
}
