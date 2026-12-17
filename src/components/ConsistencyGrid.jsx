import React, { useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { addDaysISO, build30DayCells, formatDisplayDate, getTodayISO } from '../domain/calculations';
import { SoftIcon } from './SoftIcon';

export function ConsistencyGrid({
  subjectId,
  subjectName,
  subjectConsistency = {},
  anchorStartDate,
  onToggleDay,
  compact = false,
}) {
  const today = getTodayISO();
  const baseAnchor = anchorStartDate || today;
  const [cycleOffset, setCycleOffset] = useState(0);

  const cycleStartDate = useMemo(
    () => addDaysISO(baseAnchor, cycleOffset * 30) || today,
    [baseAnchor, cycleOffset, today]
  );

  const cells = useMemo(
    () => build30DayCells(cycleStartDate, subjectConsistency, today),
    [cycleStartDate, subjectConsistency, today]
  );

  const completedInCycle = cells.filter((c) => c.completed).length;
  const totalLoggedAllTime = Object.values(subjectConsistency).filter(Boolean).length;

  return (
    <div className="surface-card overflow-hidden">
      <div className="surface-header flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-ui-accent">
              <SoftIcon name="calendar" className="h-4 w-4" />
            </span>
            <h3 className="font-display text-sm font-bold text-ui-ink">
              30-Day Consistency Tracker{subjectName ? ` — ${subjectName}` : ''}
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-ui-copy">
            Click any day cell to record study or revision for this subject ({completedInCycle}/30 days in
            this cycle · {totalLoggedAllTime} total logged).
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCycleOffset((c) => c - 1)}
            className="btn-pastel px-2 py-1 text-xs text-ui-copy"
            title="Previous 30-day window"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="rounded-xl border border-ui-line bg-ui-surface px-2.5 py-1 text-xs font-semibold text-ui-copy">
            {formatDisplayDate(cells[0]?.date, 'MMM d')} – {formatDisplayDate(cells[29]?.date, 'MMM d, yyyy')}
          </span>
          <button
            type="button"
            onClick={() => setCycleOffset((c) => c + 1)}
            className="btn-pastel px-2 py-1 text-xs text-ui-copy"
            title="Next 30-day window"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          {cycleOffset !== 0 && (
            <button
              type="button"
              onClick={() => setCycleOffset(0)}
              className="rounded-xl border border-ui-accent-border bg-ui-accent-soft px-2.5 py-1 text-xs font-semibold text-ui-accent-ink hover:bg-ui-accent-soft"
            >
              Current
            </button>
          )}
        </div>
      </div>

      {/* 10 columns x 3 rows = 30 cells */}
      <div className={`p-4 grid grid-cols-5 sm:grid-cols-10 ${compact ? 'gap-1.5' : 'gap-2'}`}>
        {cells.map((cell) => {
          const dateLabel = formatDisplayDate(cell.date, 'EEE, MMM d, yyyy');
          return (
            <button
              key={cell.date}
              type="button"
              onClick={() => onToggleDay(subjectId, cell.date)}
              aria-pressed={cell.completed}
              aria-label={`Day ${cell.dayNumber} (${dateLabel}) ${cell.completed ? 'completed' : 'not completed'}`}
              title={`Day ${cell.dayNumber} · ${dateLabel}`}
              className={`group relative flex flex-col items-center justify-center rounded-xl border transition-all ${
                compact ? 'h-10 px-1' : 'h-12 px-1.5'
              } ${
                cell.completed
                  ? 'border-ui-success bg-ui-success-strong text-white shadow-pill hover:bg-ui-success-strong'
                  : cell.isToday
                    ? 'border-ui-accent-border bg-ui-accent-soft text-ui-accent-ink ring-1 ring-ui-accent-mid/60 hover:bg-ui-accent-soft'
                    : 'border-ui-line bg-ui-hover text-ui-copy hover:border-ui-line-strong hover:bg-ui-hover'
              }`}
            >
              <div className="flex items-center gap-1">
                <span className="text-xs font-bold tabular-nums">{cell.dayNumber}</span>
                {cell.completed && <Check className="h-3 w-3 stroke-[2.5]" />}
              </div>
              <span
                className={`text-[10px] leading-none tabular-nums ${
                  cell.completed ? 'text-white/85' : 'text-ui-muted'
                }`}
              >
                {formatDisplayDate(cell.date, 'M/d')}
              </span>
              {cell.isToday && !cell.completed && (
                <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-ui-accent-strong border-2 border-ui-elevated" title="Today" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
