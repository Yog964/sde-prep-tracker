import React from 'react';
import { NavLink } from 'react-router-dom';
import { ChevronRight, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { ProgressBar } from './ProgressBar';
import { SoftIcon, SoftIconBadge } from './SoftIcon';
import { NAV_GROUPS } from './workspaceNavigation';

const BRAND_BADGE_CLASS = 'grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-ui-accent-strong to-ui-accent-hover text-sm font-extrabold text-white shadow-pill';

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  dueCount = 0,
  todayPendingCount = 0,
  readinessPct = 0,
  readyCount = 0,
  totalTopics = 0,
}) {
  const navContent = (isMobile = false) => {
    const compact = collapsed && !isMobile;

    return (
      <div
        className="workspace-sidebar flex h-full select-none flex-col overflow-hidden"
        data-compact={compact}
      >
        <div className="workspace-sidebar-header flex min-h-[69px] shrink-0 items-center justify-between border-b border-[var(--border-strong)] px-4 py-3.5 xl:px-5">
          {!compact && (
            <div className="flex min-w-0 items-center gap-2.5">
              <span className={BRAND_BADGE_CLASS} aria-hidden="true">SP</span>
              <div className="min-w-0 leading-tight">
                <div className="truncate font-display text-[15px] font-extrabold text-ui-ink">
                  SDE Prep Tracker
                </div>
                <div className="truncate text-xs font-medium text-ui-muted">Interview Preparation</div>
              </div>
            </div>
          )}
          {isMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              className="shrink-0 rounded-xl p-1.5 text-ui-muted hover:bg-ui-hover hover:text-ui-ink"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              className={compact
                ? `${BRAND_BADGE_CLASS} relative hover:brightness-95`
                : 'shrink-0 rounded-xl p-1.5 text-ui-muted transition-colors hover:bg-ui-hover hover:text-ui-ink'}
              aria-expanded={!compact}
              aria-controls="desktop-navigation"
              aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
              title={compact ? 'Expand SDE Prep Tracker sidebar' : 'Collapse sidebar'}
            >
              {compact ? (
                <>
                  <span aria-hidden="true">SP</span>
                  <span className="absolute -bottom-1 -right-1 grid h-4 w-4 place-items-center rounded-md border border-ui-accent-border bg-ui-surface text-ui-accent-ink">
                    <PanelLeftOpen className="h-2.5 w-2.5" aria-hidden="true" />
                  </span>
                </>
              ) : (
                <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          )}
        </div>

        <nav
          id={isMobile ? undefined : 'desktop-navigation'}
          className="workspace-navigation space-y-2.5 overflow-y-auto overflow-x-hidden px-3 py-3 xl:px-5"
          aria-label="Main navigation"
        >
          {NAV_GROUPS.map((group, groupIdx) => (
            <div
              key={group.id}
              className={groupIdx > 0 ? 'border-t border-[var(--border-strong)] pt-2.5' : undefined}
            >
              {group.label && !compact && (
                <div className="px-3 pb-1.5 text-xs font-semibold text-ui-copy">
                  {group.label}
                </div>
              )}

              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const badge = item.badgeKey === 'due'
                    ? dueCount
                    : item.badgeKey === 'today' ? todayPendingCount : 0;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={() => isMobile && onCloseMobile()}
                      title={compact ? item.label : undefined}
                      aria-label={compact ? item.label : undefined}
                      className="workspace-nav-link"
                    >
                      <SoftIconBadge name={item.icon} tone={item.tone} size="md" />
                      {!compact && (
                        <>
                          <span className="min-w-0 flex-1 truncate">{item.label}</span>
                          {badge > 0 && (
                            <span
                              className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold tabular-nums text-white ${
                                item.badgeKey === 'due' ? 'bg-ui-danger-strong' : 'bg-ui-accent-strong'
                              }`}
                            >
                              {badge}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom Preparation Goal Footer */}
        {!compact && (
          <div className="shrink-0 border-t border-[var(--border-strong)] px-3 py-3 xl:px-5">
            <NavLink
              to="/analytics"
              onClick={() => isMobile && onCloseMobile()}
              className="surface-card block p-3 shadow-pill transition-colors hover:border-ui-accent-border"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ui-warning-soft text-ui-warning">
                    <SoftIcon name="target" className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 leading-tight">
                    <div className="truncate text-sm font-bold text-ui-ink">
                      Preparation Goal
                    </div>
                    <div className="truncate text-xs font-medium text-ui-muted">
                      L4/L5 Interview Ready
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-ui-muted" />
              </div>
              <div className="mt-2 flex items-center gap-2">
                <ProgressBar value={readyCount} max={totalTopics || 1} size="sm" tone="indigo" />
                <span className="shrink-0 text-[11px] font-bold tabular-nums text-ui-accent">
                  {readinessPct.toFixed(readinessPct > 0 && readinessPct < 10 ? 1 : 0)}%
                </span>
              </div>
            </NavLink>
          </div>
        )}
        {!compact && !isMobile && <div className="workspace-sidebar-landscape mt-auto" aria-hidden="true" />}
      </div>
    );
  };

  return (
    <>
      <aside
        className={`hidden shrink-0 transition-[width] duration-200 md:block ${
          collapsed ? 'w-[72px]' : 'w-60 xl:w-[270px] 2xl:w-[294px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{navContent(false)}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-ui-overlay/25 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw] h-full shadow-popover">
            {navContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
