import React from 'react';
import {
  CONFIDENCE_BADGE_STYLES,
  LEARNING_LEVEL_BADGE_STYLES,
  PRIORITY_BADGE_STYLES,
  READINESS_BADGE_STYLES,
  REVISION_BADGE_STYLES,
  STATUS_BADGE_STYLES,
} from '../domain/constants';

const VARIANT_MAPS = {
  priority: PRIORITY_BADGE_STYLES,
  readiness: READINESS_BADGE_STYLES,
  level: LEARNING_LEVEL_BADGE_STYLES,
  status: STATUS_BADGE_STYLES,
  revision: REVISION_BADGE_STYLES,
  confidence: CONFIDENCE_BADGE_STYLES,
};

export function Badge({ variant = 'status', value, className = '', children }) {
  const map = VARIANT_MAPS[variant] || STATUS_BADGE_STYLES;
  const style = map[value] || 'bg-ui-hover text-ui-muted border-ui-line';
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-medium leading-tight whitespace-nowrap ${style} ${className}`}
    >
      {children ?? value}
    </span>
  );
}
