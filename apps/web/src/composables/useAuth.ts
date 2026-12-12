import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { authErrorMessage } from '@/api/auth';

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!supabase) { setReady(true); return; }
    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) { setUser(session?.user ?? null); setReady(true); }
    });
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (!error) setUser(data.session?.user ?? null);
      setReady(true);
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);
  async function signOut() {
    if (!supabase) return;
    setError(null);
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) setError(authErrorMessage(error));
  }
  return { user, ready, error, signOut, configured: !!supabase };
}
