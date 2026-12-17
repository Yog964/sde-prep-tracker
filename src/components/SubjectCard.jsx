import React from 'react';
import { Link } from 'react-router-dom';
import { Focus } from 'lucide-react';
import { Badge } from './Badge';
import { ProgressBar } from './ProgressBar';
import { SoftIconBadge } from './SoftIcon';

const SUBJECT_VISUAL_MAP = {
  1: { icon: 'code', tone: 'mint' },
  2: { icon: 'document', tone: 'sky' },
  3: { icon: 'database', tone: 'sky' },
  4: { icon: 'database', tone: 'mint' },
  5: { icon: 'settings', tone: 'plum' },
  6: { icon: 'roadmap', tone: 'sky' },
  7: { icon: 'layers', tone: 'blue' },
  8: { icon: 'document', tone: 'lavender' },
  9: { icon: 'code', tone: 'mint' },
  10: { icon: 'code', tone: 'blue' },
  11: { icon: 'sparkle', tone: 'butter' },
  12: { icon: 'roadmap', tone: 'plum' },
  13: { icon: 'layers', tone: 'sky' },
  14: { icon: 'archive', tone: 'lavender' },
  15: { icon: 'layers', tone: 'blue' },
  16: { icon: 'roadmap', tone: 'sky' },
  17: { icon: 'layers', tone: 'mint' },
  18: { icon: 'database', tone: 'mint' },
  19: { icon: 'code', tone: 'mint' },
  20: { icon: 'code', tone: 'sky' },
  21: { icon: 'document', tone: 'blue' },
  22: { icon: 'layers', tone: 'plum' },
  23: { icon: 'settings', tone: 'lavender' },
  24: { icon: 'settings', tone: 'lavender' },
  25: { icon: 'sparkle', tone: 'plum' },
  26: { icon: 'alert', tone: 'coral' },
  27: { icon: 'alert', tone: 'butter' },
  28: { icon: 'folder', tone: 'blue' },
  29: { icon: 'users', tone: 'lavender' },
};

export function SubjectCard({ subject, metrics }) {
  const total = metrics?.totalTopics ?? 0;
  const ready = metrics?.readyCount ?? 0;
  const pending = metrics?.pendingCount ?? 0;
  const readyPct = metrics?.readyPct ?? 0;
  const dueCount = metrics?.dueOrOverdueCount ?? 0;

  const visual = SUBJECT_VISUAL_MAP[subject.number] || { icon: 'book', tone: 'blue' };

  return (
    <article
      className="surface-card dashboard-subject-card group relative flex min-h-[9.5rem] min-w-0 flex-col transition-colors hover:shadow-card-hover"
      data-tone={visual.tone}
    >
      <div className="dashboard-subject-card-header flex items-start gap-2.5 px-3.5 pb-4 pt-3">
        <SoftIconBadge name={visual.icon} tone={visual.tone} size="lg" />
        <div className="dashboard-subject-card-title min-w-0 flex-1 pl-2.5">
          <Badge variant="priority" value={subject.defaultPriority} className="dashboard-subject-card-priority float-right mb-1 ml-1.5" />
          <h3 className="break-words text-sm font-extrabold leading-snug group-hover:text-ui-accent xl:text-base">
            {subject.name}
          </h3>
        </div>
      </div>
      <div className="mt-auto space-y-2.5 px-3.5 pb-3 pt-2.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums text-ui-copy xl:text-[13px]">
          <span>
            Total: <strong className="font-extrabold text-ui-ink">{total}</strong>
          </span>
          <span className="border-l border-ui-line-strong pl-2">
            Ready: <strong className="font-extrabold text-ui-success-ink">{ready}</strong>
          </span>
          <span className="border-l border-ui-line-strong pl-2">
            Pending: <strong className="font-extrabold text-ui-warning-ink">{pending}</strong>
          </span>
          {dueCount > 0 && <span className="font-semibold text-ui-danger-ink">{dueCount} due</span>}
        </div>
        <div className="flex items-center gap-2.5">
          <ProgressBar value={ready} max={total} size="md" />
          <span className="shrink-0 text-base font-extrabold tabular-nums text-ui-ink">
            {readyPct.toFixed(readyPct > 0 && readyPct < 10 ? 1 : 0)}%
          </span>
        </div>
        <Link to={`/subjects/${subject.id}`} aria-label={subject.name} className="absolute inset-0 z-[1] rounded-2xl" />
        <Link to={`/focus/${subject.id}`} aria-label={`Focus Mode for ${subject.name}`}
          className="relative z-[2] inline-flex items-center gap-1.5 rounded-md px-1 py-0.5 text-xs font-bold text-ui-accent-ink hover:bg-ui-accent-soft">
          <Focus size={14} aria-hidden="true" /> Focus Mode
        </Link>
      </div>
    </article>
  );
}
