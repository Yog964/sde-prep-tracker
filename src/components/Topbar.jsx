import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Bell, Cloud, CloudOff, FolderOpen, LogOut, Menu, RefreshCw, RotateCcw, Search, User } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { formatDisplayDate, getTodayISO } from '../domain/calculations';
import { filterTopics } from '../domain/filters';
import { useDerivedData } from '../store/useDerivedData';
import { usePrepStore } from '../store/usePrepStore';
import { Badge } from './Badge';
import { SoftIcon, SoftIconBadge } from './SoftIcon';
import { getWorkspacePageVisual } from './workspaceNavigation';

const SEARCH_BATCH_SIZE = 12;

export function Topbar({ pageTitle, pageSubtitle, showDate = true, onOpenMobileMenu }) {
  const auth = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { icon, pageIcon, tone } = getWorkspacePageVisual(pathname);
  const { derivedTopics, subjectsById, dashboardMetrics, today } = useDerivedData();
  const openTopicDrawer = usePrepStore((s) => s.openTopicDrawer);
  const undoStack = usePrepStore((s) => s.undoStack);
  const undoLastAction = usePrepStore((s) => s.undoLastAction);

  const [notifOpen, setNotifOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountMsg, setAccountMsg] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLimit, setSearchLimit] = useState(SEARCH_BATCH_SIZE);
  const searchForm = useRef(null);
  const searchInput = useRef(null);
  const searchResults = useRef(null);
  const showSearchResults = searchOpen && Boolean(searchQuery.trim());

  const topicMatches = useMemo(
    () => showSearchResults ? filterTopics(derivedTopics, { search: searchQuery }, subjectsById) : [],
    [derivedTopics, searchQuery, showSearchResults, subjectsById]
  );

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setAccountOpen(false);
        if (searchForm.current?.contains(document.activeElement)) searchInput.current?.focus();
        setSearchOpen(false);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        if (document.querySelector('dialog:modal')) return;
        e.preventDefault();
        setNotifOpen(false);
        setAccountOpen(false);
        searchInput.current?.focus();
        searchInput.current?.select();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const dueAlerts = useMemo(() => {
    return derivedTopics
      .filter((t) => !t.archived && !subjectsById.get(t.subjectId)?.archived && t.isDueOrOverdue)
      .slice(0, 6);
  }, [derivedTopics, subjectsById]);

  function submitSearch(event) {
    event.preventDefault();
    setSearchOpen(Boolean(searchQuery.trim()));
  }

  return (
    <header className="workspace-topbar sticky top-0 z-20 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2 lg:px-6">
      {/* Left: Mobile Menu + Current Page Title & Subtitle */}
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="shrink-0 rounded-xl p-1.5 text-ui-copy hover:bg-ui-plum-soft md:hidden"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <SoftIconBadge name={pageIcon ?? icon} tone={tone} size="lg" className="hidden sm:inline-flex" />
        <div className="min-w-0">
          <h1 className="truncate font-display text-lg font-extrabold leading-tight lg:text-[26px]">
            {pageTitle}
          </h1>
          {pageSubtitle && (
            <p className="mt-0.5 hidden truncate text-sm font-medium leading-tight text-ui-copy xl:block">
              {pageSubtitle}
            </p>
          )}
        </div>
      </div>

      <form
        ref={searchForm}
        role="search"
        aria-label="Syllabus"
        onSubmit={submitSearch}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setSearchOpen(false);
        }}
        className="workspace-search relative order-last flex w-full items-center gap-2 px-3 md:order-none md:ml-auto md:w-60 lg:w-[clamp(15rem,26vw,28rem)]"
      >
        <button
          type="submit"
          className="shrink-0 rounded p-1"
          aria-label="Search syllabus"
          aria-expanded={showSearchResults}
          aria-controls={showSearchResults ? 'workspace-search-results' : undefined}
        >
          <Search className="h-[18px] w-[18px]" />
        </button>
        <input
          ref={searchInput}
          type="search"
          value={searchQuery}
          onChange={(event) => {
            setSearchQuery(event.target.value);
            setSearchLimit(SEARCH_BATCH_SIZE);
            setSearchOpen(true);
            setNotifOpen(false);
          }}
          onFocus={() => setSearchOpen(true)}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowDown' || !topicMatches.length) return;
            event.preventDefault();
            searchResults.current?.querySelector('button')?.focus();
          }}
          placeholder="Search topics, modules, or IDs…"
          aria-label="Search topics, modules, or IDs"
          aria-keyshortcuts="Control+k Meta+k"
          className="min-w-0 flex-1 bg-transparent py-2.5 text-sm outline-none placeholder:text-ui-muted"
        />
        <kbd className="hidden shrink-0 text-[11px] font-medium text-ui-muted 2xl:inline">Ctrl K</kbd>
        {showSearchResults && (
          <div
            ref={searchResults}
            id="workspace-search-results"
            className="surface-card absolute inset-x-0 top-full z-30 mt-2 overflow-hidden shadow-popover"
          >
            <p role="status" className="surface-header px-3 py-2 text-xs font-bold text-ui-copy">
              {topicMatches.length === 0
                ? 'No matching topics'
                : `${topicMatches.length.toLocaleString()} matching ${topicMatches.length === 1 ? 'topic' : 'topics'}`}
            </p>
            {topicMatches.length > 0 && (
              <ul className="max-h-[50dvh] divide-y divide-ui-divider overflow-y-auto">
                {topicMatches.slice(0, searchLimit).map((topic) => (
                  <li key={topic.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        openTopicDrawer(topic.id);
                      }}
                      className="block w-full px-3 py-2 text-left hover:bg-ui-panel focus-visible:bg-ui-accent-soft"
                    >
                      <span className="block break-words text-sm font-bold">{topic.name}</span>
                      <span className="block break-words text-xs text-ui-copy">
                        {[topic.id, subjectsById.get(topic.subjectId)?.name, topic.module].filter(Boolean).join(' · ')}
                      </span>
                    </button>
                  </li>
                ))}
                {topicMatches.length > searchLimit && (
                  <li>
                    <button
                      type="button"
                      onClick={() => setSearchLimit((limit) => limit + SEARCH_BATCH_SIZE)}
                      className="w-full px-3 py-2 text-left text-xs font-bold text-ui-accent hover:bg-ui-panel"
                    >
                      Show more topics
                    </button>
                  </li>
                )}
              </ul>
            )}
          </div>
        )}
      </form>

      {/* Right: Undo + Bell Alerts + Today's Date */}
      <div className="flex items-center gap-2 shrink-0">
        {undoStack.length > 0 && (
          <button
            type="button"
            onClick={undoLastAction}
            title={`Undo: ${undoStack[0].label}`}
            className="btn-pastel hidden sm:inline-flex px-2.5 py-1.5 text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5 text-ui-muted" />
            <span className="hidden xl:inline">Undo</span>
          </button>
        )}

        {/* Notification Bell */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((o) => !o)}
            className="workspace-topbar-control relative flex h-10 w-10 items-center justify-center transition-colors hover:bg-ui-hover"
            aria-label="Revision notifications"
            aria-expanded={notifOpen}
            title="Due & overdue revisions"
          >
            <Bell className="h-5 w-5" />
            {dashboardMetrics.dueOrOverdueCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-ui-danger-strong px-1 text-[9px] font-bold text-white shadow-xs">
                {dashboardMetrics.dueOrOverdueCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <>
              <div
                className="fixed inset-0 z-10"
                onClick={() => setNotifOpen(false)}
                aria-hidden="true"
              />
              <div className="absolute right-0 top-full z-20 mt-2 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-ui-line bg-ui-surface shadow-popover">
                <div className="border-b border-ui-warning-border bg-ui-warning-soft px-3.5 py-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-ui-warning-ink">
                      Notifications
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('/revisions');
                      }}
                      className="text-[11px] font-semibold text-ui-accent hover:underline"
                    >
                      View Queue →
                    </button>
                  </div>
                  <p className="mt-0.5 text-[11px] font-medium text-ui-warning-ink">
                    {dashboardMetrics.dueOrOverdueCount > 0
                      ? `You have ${dashboardMetrics.dueOrOverdueCount} due revisions pending.`
                      : 'All spaced revisions are up to date.'}
                  </p>
                </div>
                {dueAlerts.length === 0 ? (
                  <div className="p-4 text-center text-xs text-ui-muted">
                    No overdue or due-today revisions right now.
                  </div>
                ) : (
                  <div className="divide-y divide-ui-divider max-h-64 overflow-y-auto">
                    {dueAlerts.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          openTopicDrawer(t.id);
                        }}
                        className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left hover:bg-ui-panel"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-ui-ink">{t.name}</div>
                          <div className="truncate text-[11px] text-ui-muted">
                            {subjectsById.get(t.subjectId)?.name}
                          </div>
                        </div>
                        <Badge variant="revision" value={t.revisionStatus} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {showDate && (
          <div
            className="workspace-topbar-control hidden h-10 items-center gap-2 px-3 text-sm font-bold lg:flex"
            title={`Today: ${today || getTodayISO()}`}
          >
            <span className="text-ui-accent">
              <SoftIcon name="calendar" className="h-5 w-5" />
            </span>
            <span>{formatDisplayDate(today, 'EEE, MMM d, yyyy')}</span>
          </div>
        )}

        {auth?.authEnabled && auth.user && (
          <div className="relative">
            <button
              type="button"
              onClick={() => { setAccountOpen((o) => !o); setNotifOpen(false); setAccountMsg(''); }}
              className="workspace-topbar-control flex h-10 items-center gap-2 px-2.5 text-xs font-bold transition-colors hover:bg-ui-hover"
              aria-label="Account and cloud sync"
              aria-expanded={accountOpen}
              title={auth.user.email}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  auth.syncStatus?.state === 'syncing'
                    ? 'bg-ui-accent animate-pulse'
                    : auth.syncStatus?.state === 'offline' || auth.syncStatus?.state === 'error'
                      ? 'bg-ui-warning'
                      : 'bg-ui-success'
                }`}
              />
              <User className="h-4 w-4 text-ui-accent" />
              <span className="hidden max-w-[110px] truncate xl:inline">{auth.user.email}</span>
            </button>

            {accountOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setAccountOpen(false)}
                  aria-hidden="true"
                />
                <div className="absolute right-0 top-full z-20 mt-2 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-ui-line bg-ui-surface shadow-popover">
                  <div className="border-b border-ui-divider px-3.5 py-2.5">
                    <div className="truncate text-xs font-bold text-ui-ink">{auth.user.email}</div>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-ui-copy">
                      {auth.syncStatus?.state === 'offline' || auth.syncStatus?.state === 'error' ? (
                        <CloudOff className="h-3.5 w-3.5 text-ui-warning" />
                      ) : (
                        <Cloud className="h-3.5 w-3.5 text-ui-success" />
                      )}
                      <span>{auth.syncStatus?.message || 'Saved to cloud'}</span>
                    </div>
                  </div>

                  <div className="space-y-2 p-3 text-xs">
                    <div className="rounded-xl bg-ui-panel/70 p-2.5">
                      <div className="flex items-center gap-1.5 font-bold text-ui-ink">
                        <FolderOpen className="h-3.5 w-3.5 text-ui-accent" />
                        Local Study Space
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-ui-copy">
                        {auth.localSpace?.folder
                          ? `${auth.localSpace.folder.root.name} (${auth.localSpace.permission === 'granted' ? 'Connected' : 'Needs unlock'})`
                          : 'Browser local storage'}
                      </p>
                      {auth.localSpace?.supported && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              if (auth.localSpace.folder && auth.localSpace.permission !== 'granted') {
                                await auth.unlockLocalFolder();
                              } else {
                                await auth.connectLocalFolder();
                              }
                              setAccountMsg('Local study folder connected.');
                            } catch (err) {
                              if (err?.name !== 'AbortError') setAccountMsg(err?.message || 'Could not access folder.');
                            }
                          }}
                          className="mt-1.5 text-[11px] font-bold text-ui-accent hover:underline"
                        >
                          {auth.localSpace.folder && auth.localSpace.permission !== 'granted'
                            ? 'Unlock local folder'
                            : auth.localSpace.folder
                              ? 'Change local folder'
                              : 'Connect local folder'}
                        </button>
                      )}
                    </div>

                    {accountMsg && <p className="text-[11px] font-medium text-ui-copy">{accountMsg}</p>}

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await auth.syncNow();
                          setAccountMsg(ok ? 'Cloud sync complete.' : 'Sync failed — saved locally.');
                        }}
                        className="btn-pastel flex-1 justify-center px-2.5 py-1.5 text-xs"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Sync Now
                      </button>
                      <button
                        type="button"
                        onClick={() => { setAccountOpen(false); auth.signOut(); }}
                        className="btn-pastel px-2.5 py-1.5 text-xs text-ui-danger-ink"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Sign Out
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
