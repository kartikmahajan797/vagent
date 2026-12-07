'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Bell, CheckCircle2, ChevronDown, LogOut, Menu, Mic2, Settings as SettingsIcon, X } from 'lucide-react';
import { api, ApiError, type User } from '@/lib/api';
import { Dashboard } from '@/components/Dashboard';
import { Agents } from '@/components/Agents';
import { Customers } from '@/components/Customers';
import { CallHistory } from '@/components/CallHistory';
import { Settings } from '@/components/Settings';
import { NAV, type Page } from '@/components/nav';
import { cx } from '@/components/ui';
import { Landing } from '@/components/Landing';

const roleLabel = { OWNER: 'Owner', ADMIN: 'Administrator', MEMBER: 'Member', VIEWER: 'Viewer' } as const;

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [page, setPage] = useState<Page>('Dashboard');
  const [mobile, setMobile] = useState(false);
  const [accountMenu, setAccountMenu] = useState(false);
  const [toast, setToast] = useState<{ msg: string; error: boolean } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const notify = useCallback((msg: string, error = false) => {
    if (error && msg === 'Unauthorized') { setUser(null); return; }
    setToast({ msg, error });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), error ? 6000 : 3000);
  }, []);
  const notifyError = useCallback((m: string) => notify(m, true), [notify]);

  // Restore the session on page load (cookie is httpOnly, so ask the backend).
  useEffect(() => {
    api<User>('/api/auth/me').then(setUser).catch(e => { if (!(e instanceof ApiError && e.status === 401)) notify(e.message, true); }).finally(() => setChecking(false));
  }, [notify]);

  const go = useCallback((p: Page) => { setPage(p); setMobile(false); setAccountMenu(false); }, []);

  async function logout() {
    setAccountMenu(false);
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null); setPage('Dashboard'); notify('Signed out');
  }

  const toastEl = toast && <div className={cx('toast', toast.error && 'toast-error')} role="status">{toast.error ? <AlertCircle size={17} /> : <CheckCircle2 size={17} />}<span>{toast.msg}</span></div>;

  if (checking) return <main className="loading-screen"><div className="brandmark"><Mic2 size={20} /></div></main>;
  if (!user) return <><Landing />{toastEl}</>;

  const workspace = user.workspaces.find(w => w.id === user.activeWorkspaceId) ?? user.workspaces[0];
  const initials = user.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();

  return (
    <>
      <div className="app-shell">
        <aside className={cx('sidebar', mobile && 'sidebar-open')}>
          <div className="brand"><div className="brandmark"><Mic2 size={18} /></div><span>VoiceFlow <b>AI</b></span><button className="mobile-close" onClick={() => setMobile(false)} aria-label="Close menu"><X size={18} /></button></div>
          <nav>{NAV.map(([label, Icon]) => <button key={label} className={cx('navitem', page === label && 'active')} onClick={() => go(label)}><Icon size={18} /><span>{label}</span>{page === label && <div className="active-dot" />}</button>)}</nav>
          <div className="sidebar-bottom"><div className="workspace"><div className="avatar">{workspace?.name[0]?.toUpperCase()}</div><div><strong>{workspace?.name}</strong><small>{workspace ? roleLabel[workspace.role] : ''}</small></div></div></div>
        </aside>
        <main>
          <header className="topbar">
            <button className="mobile-menu" onClick={() => setMobile(true)} aria-label="Open menu"><Menu size={20} /></button>
            <div className="topbar-right">
              <button className="icon-btn notification" onClick={() => go('Call History')} aria-label="Call activity"><Bell size={18} /></button>
              <div className="account-wrap">
                <button className="account-button" onClick={() => setAccountMenu(!accountMenu)}><div className="user-avatar">{initials}</div><div className="account-copy"><strong>{user.name}</strong><small>{user.email}</small></div><ChevronDown size={14} /></button>
                {accountMenu && <div className="account-menu"><button onClick={() => go('Settings')}><SettingsIcon size={15} />Settings</button><button className="logout-button" onClick={logout}><LogOut size={15} />Log out</button></div>}
              </div>
            </div>
          </header>
          {page === 'Dashboard' && <Dashboard userName={user.name} go={go} onError={notifyError} />}
          {page === 'Voice Agents' && <Agents notify={notify} />}
          {page === 'Customers' && <Customers notify={notify} go={go} />}
          {page === 'Call History' && <CallHistory notify={notify} />}
          {page === 'Settings' && <Settings notify={notify} onWorkspaceRenamed={name => setUser(u => u && ({ ...u, workspaces: u.workspaces.map(w => w.id === workspace?.id ? { ...w, name } : w) }))} />}
        </main>
      </div>
      {mobile && <div className="overlay" onClick={() => setMobile(false)} />}
      {toastEl}
    </>
  );
}
