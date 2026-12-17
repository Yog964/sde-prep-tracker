import React from 'react';

/**
 * Centralized soft filled & duotone rounded icon library matching the
 * pastel lavender-grey visual system.
 */
export const SOFT_ICON_TONES = {
  blue: 'bg-ui-accent-soft text-ui-accent border-ui-accent-border',
  sky: 'bg-ui-sky-soft text-ui-sky border-ui-sky-border',
  mint: 'bg-ui-success-soft text-ui-success-ink border-ui-success-border',
  teal: 'bg-ui-teal-soft text-ui-teal border-ui-teal-border',
  butter: 'bg-ui-warning-soft text-ui-warning border-ui-warning-border',
  coral: 'bg-ui-danger-soft text-ui-danger-ink border-ui-danger-border',
  plum: 'bg-ui-plum-soft text-ui-plum border-ui-plum-border',
  lavender: 'bg-ui-plum-soft text-ui-plum border-ui-line',
};

const GLYPHS = {
  home: (
    <>
      <path
        d="M3.6 10.6a2 2 0 0 1 .72-1.54l6.4-5.3a2 2 0 0 1 2.56 0l6.4 5.3a2 2 0 0 1 .72 1.54V19a2 2 0 0 1-2 2H5.6a2 2 0 0 1-2-2v-8.4Z"
        fill="currentColor"
      />
      <rect x="9.5" y="13.5" width="5" height="7.5" rx="1.2" fill="var(--bg-surface)" fillOpacity="0.88" />
    </>
  ),
  folder: (
    <>
      <path
        d="M3 7a2.5 2.5 0 0 1 2.5-2.5h4.1c.68 0 1.32.3 1.75.82l.95 1.13c.28.34.7.55 1.14.55H18.5A2.5 2.5 0 0 1 21 9.5v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5V7Z"
        fill="currentColor"
      />
      <path
        d="M3 10.2h18v7.3a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-7.3Z"
        fill="#FFFFFF"
        fillOpacity="0.16"
      />
    </>
  ),
  document: (
    <>
      <path
        d="M6.5 3.5h7.6a1.5 1.5 0 0 1 1.06.44l3.4 3.4a1.5 1.5 0 0 1 .44 1.06V19a2 2 0 0 1-2 2H6.5a2 2 0 0 1-2-2V5.5a2 2 0 0 1 2-2Z"
        fill="currentColor"
        fillOpacity="0.85"
      />
      <rect x="7.8" y="9.5" width="8.4" height="1.7" rx="0.85" fill="var(--bg-surface)" />
      <rect x="7.8" y="13" width="8.4" height="1.7" rx="0.85" fill="var(--bg-surface)" />
      <rect x="7.8" y="16.5" width="5.4" height="1.7" rx="0.85" fill="var(--bg-surface)" />
    </>
  ),
  search: (
    <>
      <circle cx="10.7" cy="10.7" r="6.7" fill="currentColor" fillOpacity="0.22" />
      <circle
        cx="10.7"
        cy="10.7"
        r="6.2"
        stroke="currentColor"
        strokeWidth="2.3"
        fill="none"
      />
      <path
        d="m15.6 15.6 4.4 4.4"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </>
  ),
  bell: (
    <>
      <path
        d="M12 3a6 6 0 0 0-6 6v3.8l-1.45 2.3A1.2 1.2 0 0 0 5.56 17h12.88a1.2 1.2 0 0 0 1.01-1.9L18 12.8V9a6 6 0 0 0-6-6Z"
        fill="currentColor"
      />
      <path
        d="M9.7 18.2a2.4 2.4 0 0 0 4.6 0H9.7Z"
        fill="currentColor"
        fillOpacity="0.85"
      />
    </>
  ),
  settings: (
    <>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M10.4 3.2a1.7 1.7 0 0 1 3.2 0l.32 1.15a1.5 1.5 0 0 0 2.02.98l1.06-.49a1.7 1.7 0 0 1 2.26 2.26l-.49 1.06a1.5 1.5 0 0 0 .98 2.02l1.15.32a1.7 1.7 0 0 1 0 3.2l-1.15.32a1.5 1.5 0 0 0-.98 2.02l.49 1.06a1.7 1.7 0 0 1-2.26 2.26l-1.06-.49a1.5 1.5 0 0 0-2.02.98l-.32 1.15a1.7 1.7 0 0 1-3.2 0l-.32-1.15a1.5 1.5 0 0 0-2.02-.98l-1.06.49a1.7 1.7 0 0 1-2.26-2.26l.49-1.06a1.5 1.5 0 0 0-.98-2.02l-1.15-.32a1.7 1.7 0 0 1 0-3.2l1.15-.32a1.5 1.5 0 0 0 .98-2.02l-.49-1.06a1.7 1.7 0 0 1 2.26-2.26l1.06.49a1.5 1.5 0 0 0 2.02-.98l.32-1.15ZM12 9.1a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8Z"
        fill="currentColor"
      />
    </>
  ),
  calendarCheck: (
    <>
      <rect x="3.5" y="4.8" width="17" height="15.7" rx="3" fill="currentColor" fillOpacity="0.22" />
      <path
        d="M3.5 7.8a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3v1.6h-17V7.8Z"
        fill="currentColor"
      />
      <rect x="7.3" y="2.8" width="2" height="3.6" rx="1" fill="currentColor" />
      <rect x="14.7" y="2.8" width="2" height="3.6" rx="1" fill="currentColor" />
      <path
        d="m9.2 14.5 2 2 3.9-4"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="4.8" width="17" height="15.7" rx="3" fill="currentColor" fillOpacity="0.22" />
      <path
        d="M3.5 7.8a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3v1.7h-17V7.8Z"
        fill="currentColor"
      />
      <rect x="7.3" y="2.8" width="2" height="3.6" rx="1" fill="currentColor" />
      <rect x="14.7" y="2.8" width="2" height="3.6" rx="1" fill="currentColor" />
      <rect x="7" y="12" width="3" height="2.6" rx="0.8" fill="currentColor" fillOpacity="0.65" />
      <rect x="11.2" y="12" width="3" height="2.6" rx="0.8" fill="currentColor" fillOpacity="0.65" />
      <rect x="15.3" y="12" width="2.2" height="2.6" rx="0.8" fill="currentColor" fillOpacity="0.4" />
      <rect x="7" y="15.6" width="3" height="2.6" rx="0.8" fill="currentColor" fillOpacity="0.4" />
      <rect x="11.2" y="15.6" width="3" height="2.6" rx="0.8" fill="currentColor" fillOpacity="0.65" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity="0.22" />
      <circle cx="12" cy="12" r="5.6" fill="currentColor" fillOpacity="0.45" />
      <circle cx="12" cy="12" r="2.7" fill="currentColor" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity="0.22" />
      <circle cx="12" cy="12" r="7.5" fill="currentColor" fillOpacity="0.85" />
      <path
        d="M12 7.8v4.3l2.9 1.7"
        stroke="var(--bg-surface)"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  roadmap: (
    <>
      <rect x="3.5" y="4.2" width="17" height="15.6" rx="3" fill="currentColor" fillOpacity="0.22" />
      <path
        d="M7.5 16.5c0-3.2 3-2.5 4.5-4.5s4.5-1.3 4.5-4.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="7.5" cy="16.5" r="2.1" fill="currentColor" />
      <circle cx="16.5" cy="7.5" r="2.1" fill="currentColor" />
    </>
  ),
  checkSquare: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="4.2" fill="currentColor" />
      <path
        d="m8.3 12.2 2.4 2.4 5-5.2"
        stroke="var(--bg-surface)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </>
  ),
  chart: (
    <>
      <rect x="4" y="11" width="3.8" height="9" rx="1.6" fill="currentColor" fillOpacity="0.55" />
      <rect x="10.1" y="5" width="3.8" height="15" rx="1.6" fill="currentColor" />
      <rect x="16.2" y="8.5" width="3.8" height="11.5" rx="1.6" fill="currentColor" fillOpacity="0.78" />
    </>
  ),
  layers: (
    <>
      <path
        d="M11.1 3.6a2 2 0 0 1 1.8 0l7.3 3.7a1.1 1.1 0 0 1 0 1.96l-7.3 3.7a2 2 0 0 1-1.8 0L3.8 9.26a1.1 1.1 0 0 1 0-1.96l7.3-3.7Z"
        fill="currentColor"
      />
      <path
        d="m4.2 12.6 6.9 3.5a2 2 0 0 0 1.8 0l6.9-3.5"
        stroke="currentColor"
        strokeOpacity="0.75"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="m4.2 16.3 6.9 3.5a2 2 0 0 0 1.8 0l6.9-3.5"
        stroke="currentColor"
        strokeOpacity="0.45"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
    </>
  ),
  trophy: (
    <>
      <path
        d="M7 4.2h10v5a5 5 0 0 1-10 0v-5Z"
        fill="currentColor"
      />
      <path
        d="M7 5.5H4.8a1.5 1.5 0 0 0-1.5 1.5v1a2.7 2.7 0 0 0 2.7 2.7H7M17 5.5h2.2a1.5 1.5 0 0 1 1.5 1.5v1a2.7 2.7 0 0 1-2.7 2.7H17"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        fill="none"
      />
      <rect x="10.8" y="13.5" width="2.4" height="3.8" rx="0.8" fill="currentColor" />
      <rect x="8" y="17.2" width="8" height="2.4" rx="1.2" fill="currentColor" fillOpacity="0.85" />
    </>
  ),
  flame: (
    <>
      <path
        d="M12.6 3c.5 3-1.4 4.7-2.6 6.2-1.1 1.4-1.5 2.7-1.1 4.1.2-1 .9-1.8 1.9-2.2-.2 1.8.8 3.2 2.2 3.8 1.5-.9 2.3-2.5 2-4.6 2 1.4 3.5 3.6 3.5 6.1A6.5 6.5 0 0 1 5.5 16.4c0-3.4 2.3-5.9 4-8.1 1.1-1.5 2.1-3.1 3.1-5.3Z"
        fill="currentColor"
      />
    </>
  ),
  sparkle: (
    <>
      <path
        d="M12 3.2c.4 3.8 2.4 5.8 6.2 6.2-3.8.4-5.8 2.4-6.2 6.2-.4-3.8-2.4-5.8-6.2-6.2 3.8-.4 5.8-2.4 6.2-6.2Z"
        fill="currentColor"
      />
      <circle cx="18.2" cy="17.8" r="2.2" fill="currentColor" fillOpacity="0.6" />
    </>
  ),
  book: (
    <>
      <path
        d="M4.2 6.2A2.2 2.2 0 0 1 6.4 4h4.7a1.5 1.5 0 0 1 1.5 1.5V19a1.8 1.8 0 0 0-1.8-1.4H6.4a2.2 2.2 0 0 1-2.2-2.2V6.2Z"
        fill="currentColor"
      />
      <path
        d="M19.8 6.2A2.2 2.2 0 0 0 17.6 4h-4.7a1.5 1.5 0 0 0-1.5 1.5V19a1.8 1.8 0 0 1 1.8-1.4h4.4a2.2 2.2 0 0 0 2.2-2.2V6.2Z"
        fill="currentColor"
        fillOpacity="0.65"
      />
    </>
  ),
  code: (
    <>
      <rect x="3" y="4.5" width="18" height="15" rx="3.5" fill="currentColor" fillOpacity="0.2" />
      <path
        d="m9.5 9-3 3 3 3M14.5 9l3 3-3 3"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </>
  ),
  database: (
    <>
      <ellipse cx="12" cy="6.5" rx="7.5" ry="3" fill="currentColor" />
      <path
        d="M4.5 9.8v3.6c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3V9.8c-1.72 1.2-4.46 1.8-7.5 1.8s-5.78-.6-7.5-1.8Z"
        fill="currentColor"
        fillOpacity="0.72"
      />
      <path
        d="M4.5 15.2V18c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3v-2.8c-1.72 1.2-4.46 1.8-7.5 1.8s-5.78-.6-7.5-1.8Z"
        fill="currentColor"
        fillOpacity="0.48"
      />
    </>
  ),
  upload: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3.5" fill="currentColor" fillOpacity="0.2" />
      <path
        d="M12 15.5V8.5m0 0-3 3m3-3 3 3M7.5 17h9"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  download: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3.5" fill="currentColor" fillOpacity="0.2" />
      <path
        d="M12 7.5v7m0 0-3-3m3 3 3-3M7.5 17h9"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  archive: (
    <>
      <rect x="3.5" y="4.5" width="17" height="4.2" rx="1.6" fill="currentColor" />
      <path
        d="M5 9.8h14v7.7a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 17.5V9.8Z"
        fill="currentColor"
        fillOpacity="0.65"
      />
      <rect x="9.5" y="13" width="5" height="1.8" rx="0.9" fill="var(--bg-surface)" />
    </>
  ),
  alert: (
    <>
      <path
        d="M10.4 4.2a1.85 1.85 0 0 1 3.2 0l6.9 12a1.85 1.85 0 0 1-1.6 2.77H5.1a1.85 1.85 0 0 1-1.6-2.77l6.9-12Z"
        fill="currentColor"
      />
      <rect x="11.1" y="9" width="1.8" height="4.8" rx="0.9" fill="var(--bg-surface)" />
      <circle cx="12" cy="15.8" r="1.1" fill="var(--bg-surface)" />
    </>
  ),
  users: (
    <>
      <circle cx="9.2" cy="8.2" r="3.4" fill="currentColor" />
      <path
        d="M3.5 18.4c0-2.6 2.55-4.4 5.7-4.4s5.7 1.8 5.7 4.4a1.2 1.2 0 0 1-1.2 1.2H4.7a1.2 1.2 0 0 1-1.2-1.2Z"
        fill="currentColor"
      />
      <circle cx="16.5" cy="9.5" r="2.5" fill="currentColor" fillOpacity="0.62" />
      <path
        d="M16.2 14.3c2.4.25 4.3 1.7 4.3 3.9a1.1 1.1 0 0 1-1.1 1.1h-2.9"
        stroke="currentColor"
        strokeOpacity="0.65"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
    </>
  ),
};

export function SoftIcon({ name = 'document', className = 'h-4 w-4' }) {
  const path = GLYPHS[name] || GLYPHS.document;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {path}
    </svg>
  );
}

/**
 * Circular or squircle pastel badge housing a filled/duotone SoftIcon.
 */
export function SoftIconBadge({
  name = 'document',
  tone = 'blue',
  size = 'md',
  className = '',
}) {
  const toneCls = SOFT_ICON_TONES[tone] || SOFT_ICON_TONES.blue;
  const sizeMap = {
    xs: 'h-6 w-6 rounded-lg',
    sm: 'h-7 w-7 rounded-lg',
    md: 'h-8 w-8 rounded-xl',
    lg: 'h-10 w-10 rounded-xl',
  };
  const iconSizeMap = {
    xs: 'h-3.5 w-3.5',
    sm: 'h-3.5 w-3.5',
    md: 'h-4 w-4',
    lg: 'h-5 w-5',
  };
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center border shadow-pill ${sizeMap[size] || sizeMap.md} ${toneCls} ${className}`}
    >
      <SoftIcon name={name} className={iconSizeMap[size] || iconSizeMap.md} />
    </span>
  );
}
