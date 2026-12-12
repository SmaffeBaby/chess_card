import { NavLink } from '@/components/ui/NavLink';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { AuthDialog } from '@/components/auth/AuthDialog';
import type { AuthMode } from '@/components/auth/AuthDialog';
import { useAuth } from '@/composables/useAuth';

export function AppHeader() {
  const auth = useAuth();
  const [mode, setMode] = useState<AuthMode | null>(null);
  useEffect(() => {
    const open = (event: Event) => setMode((event as CustomEvent).detail === 'register' ? 'register' : 'login');
    window.addEventListener('open-auth', open);
    return () => window.removeEventListener('open-auth', open);
  }, []);
  const displayName = typeof auth.user?.user_metadata.display_name === 'string' ? auth.user.user_metadata.display_name.trim() : '';
  return <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
    <NavLink href="/" className="flex items-center gap-3 text-xl font-semibold"><img src="/favicon.svg" alt="" width={34} height={34} className="shrink-0" /> Chess-Card</NavLink>
    <div className="flex flex-wrap items-center gap-2">
      {auth.user ? <><span className="max-w-40 truncate text-sm" title={displayName || 'Игрок'}>{displayName || 'Игрок'}</span><Button variant="outline" size="sm" onClick={() => void auth.signOut()}>Выйти</Button></> : <>
        <Button variant="outline" size="sm" disabled={!auth.ready || !auth.configured} onClick={() => setMode('login')}>Войти</Button>
        <Button size="sm" disabled={!auth.ready || !auth.configured} onClick={() => setMode('register')}>Регистрация</Button>
      </>}
    </div>
    {auth.error && <p role="alert" className="w-full text-sm text-[#a32626]">{auth.error}</p>}
    {mode && <AuthDialog initialMode={mode} onClose={() => setMode(null)} />}
  </header>;
}
