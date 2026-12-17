import React from 'react';
import { LEARNING_LEVEL_OPTIONS } from '../domain/constants';

export function LearningLevelSelector({
  value = 'Unassessed',
  onChange,
  learningLevels,
  compact = false,
}) {
  const options =
    Array.isArray(learningLevels) && learningLevels.length
      ? learningLevels
      : LEARNING_LEVEL_OPTIONS.map((o) => ({
          level: o.value,
          intervalDays: o.defaultInterval,
          meaning: o.meaning,
        }));

  if (compact) {
    return (
      <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
        {options.map((opt) => {
          const active = value === opt.level;
          const isReadyLevel = opt.level === 'L4' || opt.level === 'L5';
          return (
            <button
              key={opt.level}
              type="button"
              onClick={() => onChange(opt.level)}
              title={`${opt.level} (${opt.intervalDays}d): ${opt.meaning}`}
              className={`flex flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-center transition-colors ${
                active
                  ? isReadyLevel
                    ? 'border-ui-success-border bg-ui-success-soft text-ui-success-ink ring-1 ring-ui-success-border'
                    : 'border-ui-accent-border bg-ui-accent-soft text-ui-accent-ink ring-1 ring-ui-accent-mid'
                  : 'border-ui-line bg-ui-surface text-ui-copy hover:bg-ui-panel'
              }`}
            >
              <span className="text-xs font-semibold leading-none">
                {opt.level === 'Unassessed' ? 'N/R' : opt.level}
              </span>
              <span className="mt-1 text-[10px] leading-none text-ui-muted">
                {opt.intervalDays}d
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  const selected = options.find((o) => o.level === value) || options[0];

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 gap-1.5">
        {options.map((opt) => {
          const active = value === opt.level;
          const isReadyLevel = opt.level === 'L4' || opt.level === 'L5';
          return (
            <button
              key={opt.level}
              type="button"
              onClick={() => onChange(opt.level)}
              className={`flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                active
                  ? isReadyLevel
                    ? 'border-ui-success-border bg-ui-success-soft/85 text-ui-success-ink'
                    : 'border-ui-accent-border bg-ui-accent-soft/85 text-ui-copy'
                  : 'border-ui-line bg-ui-surface text-ui-copy hover:bg-ui-panel'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold">{opt.level}</span>
                  {isReadyLevel && (
                    <span className="rounded-md bg-ui-success-soft px-1.5 py-0.5 text-[10px] font-semibold text-ui-success-ink">
                      Ready eligible
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-ui-muted">{opt.meaning}</p>
              </div>
              <span className="shrink-0 rounded-lg border border-ui-line bg-ui-panel px-1.5 py-0.5 text-[11px] font-semibold text-ui-copy tabular-nums">
                {opt.intervalDays}d
              </span>
            </button>
          );
        })}
      </div>
      {selected && (
        <p className="text-[11px] text-ui-muted">
          Selected <span className="font-semibold text-ui-ink">{selected.level}</span> — revision every{' '}
          <span className="font-semibold text-ui-ink">{selected.intervalDays}</span> day
          {selected.intervalDays === 1 ? '' : 's'}.
        </p>
      )}
    </div>
  );
}
