import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/composables/useAuth';
import { addOpeningFavorites, listOpeningFavorites, removeOpeningFavorite } from '@/api/openingFavorites';

const GUEST_KEY = 'deckmate:opening-favorites';

function readGuestFavorites(): string[] | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(GUEST_KEY) ?? '[]');
    return Array.isArray(value) ? [...new Set(value.filter((name): name is string => typeof name === 'string' && name.length > 0 && name.length <= 300))] : [];
  } catch { return null; }
}

function writeGuestFavorites(names: string[]) {
  localStorage.setItem(GUEST_KEY, JSON.stringify(names));
}

type AccountFavorites = { id: string; names: string[]; ready: boolean; error: string | null; pending: string[] };

export function useOpeningFavorites() {
  const auth = useAuth();
  const userId = auth.user?.id;
  const [guestNames, setGuestNames] = useState(() => readGuestFavorites() ?? []);
  const [guestError, setGuestError] = useState<string | null>(null);
  const [account, setAccount] = useState<AccountFavorites | null>(null);
  const [retry, setRetry] = useState(0);
  const pendingRef = useRef(new Set<string>());

  useEffect(() => {
    function update(event: StorageEvent) {
      if (event.key === GUEST_KEY || event.key === null) setGuestNames(readGuestFavorites() ?? []);
    }
    window.addEventListener('storage', update);
    return () => window.removeEventListener('storage', update);
  }, []);

  useEffect(() => {
    if (!auth.ready || !userId) return;
    const id = userId;
    let active = true;
    setAccount({ id, names: [], ready: false, error: null, pending: [] });
    async function load() {
      try {
        // Transfer guest bookmarks once the user signs into their account.
        const guest = readGuestFavorites() ?? [];
        if (guest.length) {
          await addOpeningFavorites(id, guest);
          const remaining = (readGuestFavorites() ?? []).filter(name => !guest.includes(name));
          try { writeGuestFavorites(remaining); if (active) setGuestNames(remaining); } catch { /* Account copy is already saved. */ }
        }
        const names = await listOpeningFavorites(id);
        if (active) setAccount({ id, names, ready: true, error: null, pending: [] });
      } catch {
        if (active) setAccount({ id, names: [], ready: false, error: 'Не удалось загрузить избранное. Попробуйте ещё раз.', pending: [] });
      }
    }
    void load();
    return () => { active = false; };
  }, [auth.ready, userId, retry]);

  const accountState = account?.id === userId ? account : null;
  const names = userId ? accountState?.names ?? [] : guestNames;
  const ready = auth.ready && (!userId || !!accountState?.ready);
  const error = userId ? accountState?.error ?? null : guestError;

  async function toggle(name: string) {
    if (!ready) return;
    if (!userId) {
      const existing = readGuestFavorites() ?? guestNames;
      const next = existing.includes(name) ? existing.filter(value => value !== name) : [...existing, name];
      setGuestNames(next);
      try { writeGuestFavorites(next); setGuestError(null); }
      catch { setGuestError('Не удалось сохранить избранное в браузере.'); }
      return;
    }
    const key = `${userId}:${name}`;
    if (pendingRef.current.has(key)) return;
    pendingRef.current.add(key);
    const adding = !names.includes(name);
    setAccount(state => state?.id === userId ? { ...state, error: null, pending: [...state.pending, name] } : state);
    try {
      if (adding) await addOpeningFavorites(userId, [name]);
      else await removeOpeningFavorite(userId, name);
      setAccount(state => state?.id === userId ? { ...state, names: adding ? [...new Set([...state.names, name])] : state.names.filter(value => value !== name) } : state);
    } catch {
      setAccount(state => state?.id === userId ? { ...state, error: 'Не удалось изменить избранное. Попробуйте ещё раз.' } : state);
    } finally {
      pendingRef.current.delete(key);
      setAccount(state => state?.id === userId ? { ...state, pending: state.pending.filter(value => value !== name) } : state);
    }
  }

  return {
    names, ready, error, toggle,
    isFavorite: (name: string) => names.includes(name),
    isPending: (name: string) => !!accountState?.pending.includes(name),
    retry: () => setRetry(value => value + 1),
    account: !!userId,
  };
}
