import React, { useState } from 'react';
import {
  CheckCircle2, Cloud, FolderOpen, HardDrive, KeyRound, Lock, LogIn, Mail, Sparkles, UserPlus,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { supabase } from '../lib/supabase';

function AuthScreen() {
  const [mode, setMode] = useState('signin'); // 'signin' | 'signup' | 'reset'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    if (!supabase || busy) return;
    setError('');
    setNotice('');

    if (mode === 'signup' && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'reset') {
        const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: window.location.origin,
        });
        if (resetErr) throw resetErr;
        setNotice('Password reset link sent. Check your email inbox.');
      } else if (mode === 'signup') {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (signUpErr) throw signUpErr;
        if (!data.session) {
          setNotice('Account created. Check your email to confirm your address, then sign in.');
          setMode('signin');
        }
      } else {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) throw signInErr;
      }
    } catch (err) {
      setError(err?.message || 'Authentication failed. Please check your credentials.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-ui-canvas px-4 py-10">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-ui-accent-strong to-ui-accent-hover text-base font-extrabold text-white shadow-pill">
            SP
          </div>
          <h1 className="mt-3 font-display text-2xl font-extrabold text-ui-ink">
            SDE Prep Tracker
          </h1>
          <p className="mt-1 text-xs font-medium text-ui-copy">
            Cloud-synced syllabus progress with your own local study space
          </p>
        </div>

        <div className="surface-card overflow-hidden p-6 shadow-card">
          {mode !== 'reset' && (
            <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-ui-panel p-1">
              <button
                type="button"
                onClick={() => { setMode('signin'); setError(''); setNotice(''); }}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  mode === 'signin'
                    ? 'bg-ui-surface text-ui-ink shadow-xs'
                    : 'text-ui-copy hover:text-ui-ink'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => { setMode('signup'); setError(''); setNotice(''); }}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  mode === 'signup'
                    ? 'bg-ui-surface text-ui-ink shadow-xs'
                    : 'text-ui-copy hover:text-ui-ink'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {error && (
            <div role="alert" className="mb-4 rounded-xl border border-ui-danger-border bg-ui-danger-soft px-3 py-2 text-xs font-medium text-ui-danger-ink">
              {error}
            </div>
          )}

          {notice && (
            <div role="status" className="mb-4 rounded-xl border border-ui-success-border bg-ui-success-soft px-3 py-2 text-xs font-medium text-ui-success-ink">
              {notice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="auth-email" className="mb-1 block text-xs font-bold text-ui-copy">
                Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ui-muted" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="surface-input w-full py-2 pl-9 pr-3 text-sm"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div>
                <label htmlFor="auth-password" className="mb-1 block text-xs font-bold text-ui-copy">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ui-muted" />
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={6}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="surface-input w-full py-2 pl-9 pr-3 text-sm"
                  />
                </div>
              </div>
            )}

            {mode === 'signup' && (
              <div>
                <label htmlFor="auth-confirm-password" className="mb-1 block text-xs font-bold text-ui-copy">
                  Confirm Password
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ui-muted" />
                  <input
                    id="auth-confirm-password"
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="surface-input w-full py-2 pl-9 pr-3 text-sm"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="btn-primary flex w-full items-center justify-center gap-2 py-2.5 text-sm"
            >
              {mode === 'signin' && <LogIn className="h-4 w-4" />}
              {mode === 'signup' && <UserPlus className="h-4 w-4" />}
              {mode === 'reset' && <Mail className="h-4 w-4" />}
              <span>
                {busy
                  ? 'Please wait…'
                  : mode === 'signin'
                    ? 'Sign In'
                    : mode === 'signup'
                      ? 'Create Account'
                      : 'Send Reset Link'}
              </span>
            </button>
          </form>

          <div className="mt-4 flex items-center justify-between text-xs">
            {mode === 'signin' ? (
              <button
                type="button"
                onClick={() => { setMode('reset'); setError(''); setNotice(''); }}
                className="font-semibold text-ui-accent hover:underline"
              >
                Forgot password?
              </button>
            ) : (
              <button
                type="button"
                onClick={() => { setMode('signin'); setError(''); setNotice(''); }}
                className="font-semibold text-ui-accent hover:underline"
              >
                Back to Sign In
              </button>
            )}
          </div>

          <div className="mt-5 rounded-xl border border-ui-line bg-ui-panel/70 p-3 text-[11px] leading-relaxed text-ui-copy">
            <div className="flex items-center gap-1.5 font-bold text-ui-ink">
              <Cloud className="h-3.5 w-3.5 text-ui-accent" />
              Account Sync + Private Local Study Space
            </div>
            <p className="mt-1">
              After signing in, you’ll choose a local folder on your device for Study Mode PDFs and files, while all topic progress, revisions, and notes save to your account.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function LocalSpaceOnboarding() {
  const { user, localSpace, connectLocalFolder, unlockLocalFolder, useBrowserLocalSpace, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const isReconnect = Boolean(localSpace.folder && localSpace.permission !== 'granted');

  async function handleChooseFolder() {
    setBusy(true);
    setError('');
    try {
      await connectLocalFolder();
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setError(err?.message || 'Could not access that folder. Try choosing another folder.');
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleUnlockFolder() {
    setBusy(true);
    setError('');
    try {
      await unlockLocalFolder();
    } catch (err) {
      setError(err?.message || 'Folder permission was not granted.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-ui-canvas px-4 py-10">
      <div className="surface-card w-full max-w-lg overflow-hidden p-6 shadow-card">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-ui-accent-soft text-ui-accent-ink">
              <FolderOpen className="h-5 w-5" />
            </span>
            <div>
              <h1 className="font-display text-lg font-extrabold text-ui-ink">
                {isReconnect ? 'Reconnect Local Study Space' : 'Select Local Space for Study Mode'}
              </h1>
              <p className="text-xs text-ui-copy">
                Signed in as <span className="font-semibold text-ui-ink">{user?.email}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="text-xs font-semibold text-ui-muted hover:text-ui-ink"
          >
            Sign out
          </button>
        </div>

        <div className="mt-5 space-y-3 rounded-2xl border border-ui-line bg-ui-panel/60 p-4 text-xs leading-relaxed text-ui-copy">
          {isReconnect ? (
            <p>
              Your previously connected local folder{' '}
              <strong className="text-ui-ink">{localSpace.folder.root.name} / SDE Prep Workspace</strong>{' '}
              needs browser permission after restarting so Study Mode can read and save your files locally.
            </p>
          ) : (
            <>
              <p>
                Choose where your Study Mode materials (PDFs, images, DOCX, and study docs) should live on this device.
              </p>
              <ul className="space-y-1.5 text-[11px]">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-ui-success" />
                  <span>Files stay privately in your chosen local folder—never uploaded to our servers.</span>
                </li>
                <li className="flex items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-ui-accent" />
                  <span>Syllabus progress, consistency streaks, notes, and PDF highlights stay synced to your account.</span>
                </li>
              </ul>
            </>
          )}
        </div>

        {error && (
          <div role="alert" className="mt-4 rounded-xl border border-ui-danger-border bg-ui-danger-soft px-3 py-2 text-xs font-medium text-ui-danger-ink">
            {error}
          </div>
        )}

        <div className="mt-5 space-y-2.5">
          {localSpace.supported ? (
            <>
              {isReconnect ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleUnlockFolder}
                    className="btn-primary flex w-full items-center justify-center gap-2 py-2.5 text-sm"
                  >
                    <FolderOpen className="h-4 w-4" />
                    <span>{busy ? 'Unlocking folder…' : `Unlock "${localSpace.folder.root.name}"`}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleChooseFolder}
                    className="btn-pastel flex w-full items-center justify-center gap-2 py-2 text-xs"
                  >
                    Choose a Different Local Folder
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleChooseFolder}
                  className="btn-primary flex w-full items-center justify-center gap-2 py-2.5 text-sm"
                >
                  <FolderOpen className="h-4 w-4" />
                  <span>{busy ? 'Connecting folder…' : 'Select Local Study Folder'}</span>
                </button>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={useBrowserLocalSpace}
                className="btn-pastel flex w-full items-center justify-center gap-2 py-2 text-xs"
              >
                <HardDrive className="h-3.5 w-3.5" />
                <span>{isReconnect ? 'Continue with Browser Storage for Now' : 'Use Browser Storage Instead'}</span>
              </button>
            </>
          ) : (
            <>
              <p className="text-xs text-ui-copy">
                Direct disk folder selection requires desktop Chrome or Edge. In this browser, your Study Mode materials are stored locally in browser IndexedDB for your account.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={useBrowserLocalSpace}
                className="btn-primary flex w-full items-center justify-center gap-2 py-2.5 text-sm"
              >
                <HardDrive className="h-4 w-4" />
                <span>Continue with Browser Local Space</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function AuthGate({ children }) {
  const auth = useAuth();

  if (!auth?.authEnabled) {
    return children;
  }

  if (auth.authLoading || (auth.user && !auth.accountReady)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ui-canvas p-4">
        <div className="surface-card px-6 py-5 text-center shadow-card">
          <div className="font-display text-sm font-bold text-ui-ink">
            {auth.authLoading ? 'Checking your session…' : 'Syncing your SDE Prep account…'}
          </div>
          <p className="mt-1 text-xs text-ui-copy">
            Loading your progress, revision schedule, and workspace metadata.
          </p>
        </div>
      </div>
    );
  }

  if (!auth.user) {
    return <AuthScreen />;
  }

  if (auth.localSpace?.needsPrompt) {
    return <LocalSpaceOnboarding />;
  }

  return children;
}
