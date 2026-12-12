import { useEffect, useState } from 'react';
import { listFriendships } from '@/api/social';
import type { Friendship } from '@/api/social';

export function refreshFriendships() {
  window.dispatchEvent(new Event('friendships-changed'));
}

export function useFriendships(userId: string) {
  const [items, setItems] = useState<Friendship[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    let request = 0;
    async function refresh() {
      const current = ++request;
      try {
        const rows = await listFriendships();
        if (active && current === request) { setItems(rows); setError(false); }
      } catch {
        if (active && current === request) setError(true);
      } finally {
        if (active && current === request) setLoading(false);
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 12000);
    window.addEventListener('focus', refresh);
    window.addEventListener('friendships-changed', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('friendships-changed', refresh);
    };
  }, [userId]);
  return { items, error, loading };
}
