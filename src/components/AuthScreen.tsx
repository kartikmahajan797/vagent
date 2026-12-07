'use client';

import { useState, type FormEvent } from 'react';
import { ChevronRight, Eye, EyeOff, LockKeyhole, Mail, Mic2, Users, Building2 } from 'lucide-react';
import { api, type User } from '@/lib/api';

export function AuthScreen({ onAuthenticated, initialMode = 'login' }: { onAuthenticated: (u: User) => void; initialMode?: 'login' | 'signup' }) {
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [name, setName] = useState('');
  const [workspaceName, setWorkspaceName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const login = mode === 'login';

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const user = await api<User>(`/api/auth/${login ? 'login' : 'signup'}`, {
        method: 'POST',
        json: login ? { email, password } : { name, email, password, ...(workspaceName.trim() ? { workspaceName } : {}) },
      });
      onAuthenticated(user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-brand-panel">
        <div className="auth-brand"><div className="brandmark"><Mic2 size={20} /></div><span>VoiceFlow <b>AI</b></span></div>
        <div className="auth-visual">
          <div className="orb orb-one" /><div className="orb orb-two" />
          <div className="voice-card">
            <div className="voice-card-head"><div className="live-indicator"><span />Agent live</div><small>00:42</small></div>
            <div className="waveform">{[18, 32, 44, 26, 58, 72, 42, 64, 38, 26, 48, 62, 34, 20].map((h, i) => <span key={i} style={{ height: h }} />)}</div>
            <div className="voice-caption"><div className="mini-avatar">R</div><div><strong>Riya · Payment Reminder</strong><small>Speaking in Hinglish</small></div></div>
          </div>
        </div>
        <p className="auth-proof">AI voice agents for Indian businesses.</p>
      </section>
      <section className="auth-form-panel">
        <form className="auth-form-wrap" onSubmit={submit}>
          <div className="auth-mobile-brand"><div className="brandmark"><Mic2 size={18} /></div><strong>VoiceFlow <b>AI</b></strong></div>
          <p className="eyebrow">{login ? 'WELCOME BACK' : 'CREATE WORKSPACE'}</p>
          <h1>{login ? 'Sign in to VoiceFlow' : 'Create your account'}</h1>
          <p className="auth-subtext">{login ? 'Enter your details to continue to your workspace.' : 'Start managing intelligent voice agents today.'}</p>
          {!login && <>
            <label className="auth-field"><span>Full name</span><div><Users size={16} /><input required minLength={2} value={name} onChange={e => setName(e.target.value)} placeholder="Your name" autoComplete="name" /></div></label>
            <label className="auth-field"><span>Business name</span><div><Building2 size={16} /><input value={workspaceName} onChange={e => setWorkspaceName(e.target.value)} placeholder="Your company (optional)" autoComplete="organization" /></div></label>
          </>}
          <label className="auth-field"><span>Email address</span><div><Mail size={16} /><input required type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@company.com" autoComplete="email" /></div></label>
          <label className="auth-field"><span>Password</span><div><LockKeyhole size={16} /><input required minLength={login ? 1 : 8} type={showPassword ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} placeholder={login ? 'Enter your password' : 'At least 8 characters'} autoComplete={login ? 'current-password' : 'new-password'} /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></div></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Please wait…' : login ? 'Sign in' : 'Create account'}<ChevronRight size={17} /></button>
          <p className="auth-switch">{login ? 'New to VoiceFlow?' : 'Already have an account?'} <button type="button" onClick={() => { setMode(login ? 'signup' : 'login'); setError(''); }}>{login ? 'Create an account' : 'Sign in'}</button></p>
        </form>
      </section>
    </main>
  );
}
