import { useEffect, useState } from 'react';
import { Search, UserPlus } from 'lucide-react';
import { listProfiles, requestFriend } from '@/api/social';
import type { Profile } from '@/api/social';
import { refreshFriendships, useFriendships } from '@/composables/useFriendships';
import { Button } from '@/components/ui/button';
import { Avatar } from './Avatar';

export function UserDirectory({ userId }: { userId: string }) {
  const [tab, setTab] = useState<'all' | 'friends'>('all');
  const [search, setSearch] = useState('');
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const { items, error: statusError, loading: statusesLoading } = useFriendships(userId);

  useEffect(() => {
    if (tab === 'friends') return;
    let active = true;
    setLoading(true);
    setError('');
    const timer = window.setTimeout(async () => {
      try {
        const rows = await listProfiles(userId, search);
        if (active) setProfiles(rows);
      } catch {
        if (active) { setProfiles([]); setError('Не удалось загрузить пользователей.'); }
      } finally { if (active) setLoading(false); }
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [userId, search, tab]);

  async function add(id: string) {
    setBusy(id);
    setError('');
    try {
      await requestFriend(id);
      refreshFriendships();
    } catch { setError('Не удалось отправить запрос. Попробуйте ещё раз.'); }
    finally { setBusy(null); }
  }

  const friends = items.filter(item => item.accepted)
    .map(item => item.sender_id === userId ? item.recipient : item.sender)
    .filter(profile => profile?.display_name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
    .sort((a, b) => a.display_name.localeCompare(b.display_name, 'ru'));
  const visible = tab === 'friends' ? friends : profiles;
  const waiting = tab === 'friends' ? statusesLoading : loading;

  return <div>
    <div role="group" aria-label="Список пользователей" className="mb-4 flex gap-2">
      <Button size="sm" variant={tab === 'all' ? 'default' : 'outline'} aria-pressed={tab === 'all'} onClick={() => setTab('all')}>Все</Button>
      <Button size="sm" variant={tab === 'friends' ? 'default' : 'outline'} aria-pressed={tab === 'friends'} onClick={() => { setTab('friends'); setError(''); }}>Друзья</Button>
    </div>
    <label className="relative block">
      <Search size={17} className="pointer-events-none absolute left-3 top-3 opacity-55" />
      <input type="search" aria-label="Поиск по никнейму" value={search} onChange={event => setSearch(event.target.value)}
        placeholder="Поиск по никнейму" maxLength={40} className="min-h-11 w-full rounded-lg border border-border bg-background py-2 pl-9 pr-3 text-base" />
    </label>
    {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
    {statusError && <p role="alert" className="mt-3 text-sm text-red-800">Не удалось обновить статусы запросов.</p>}
    {waiting ? <p className="mt-4 text-sm opacity-65">Загружаем пользователей…</p> : !visible.length && !error && !statusError && <p className="mt-4 text-sm opacity-65">{tab === 'friends' && !search.trim() ? 'У вас пока нет подтверждённых друзей.' : 'Пользователи не найдены.'}</p>}
    {!waiting && <ul className="mt-3 divide-y divide-border">
      {visible.map(profile => {
        const relationship = items.find(item => item.sender_id === profile.id || item.recipient_id === profile.id);
        const status = relationship?.accepted ? 'В друзьях'
          : relationship?.sender_id === profile.id ? 'Запрос в уведомлениях'
          : relationship ? 'Запрос отправлен' : null;
        return <li key={profile.id} className="flex items-center justify-between gap-3 py-3">
          <span className="flex min-w-0 items-center gap-3"><Avatar profile={profile} /><span className="break-words font-medium">{profile.display_name}</span></span>
          {status ? <span className="max-w-[9rem] text-right text-xs opacity-65">{status}</span>
            : <Button size="sm" variant="outline" disabled={busy !== null || statusError || statusesLoading} onClick={() => void add(profile.id)}><UserPlus size={15} /> В друзья</Button>}
        </li>;
      })}
    </ul>}
  </div>;
}
