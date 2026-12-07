'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Mic2 } from 'lucide-react';
import { AuthScreen } from '@/components/AuthScreen';
import { api } from '@/lib/api';

function LoginContent() {
  const router = useRouter();
  const params = useSearchParams();
  const [checking, setChecking] = useState(true);

  // Already signed in? Go straight to the dashboard.
  useEffect(() => {
    api('/api/auth/me').then(() => router.replace('/')).catch(() => setChecking(false));
  }, [router]);

  if (checking) return <Loading />;
  return <AuthScreen initialMode={params.get('mode') === 'signup' ? 'signup' : 'login'} onAuthenticated={() => router.replace('/')} />;
}

function Loading() {
  return <main className="loading-screen"><div className="brandmark"><Mic2 size={20} /></div></main>;
}

export default function LoginPage() {
  return <Suspense fallback={<Loading />}><LoginContent /></Suspense>;
}
