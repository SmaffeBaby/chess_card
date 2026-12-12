import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { getProfile, respondToFriend } from '@/api/social';
import type { Profile } from '@/api/social';
import { refreshFriendships, useFriendships } from '@/composables/useFriendships';
import { Button } from '@/components/ui/button';
import { Avatar } from './Avatar';
import { ProfileDialog } from './ProfileDialog';
import { SocialDialog } from './SocialDialog';

export function AccountMenu({ id, name, signOut }: { id: string; name: string; signOut: () => void }) {
  const [profile, setProfile] = useState<Profile>({ id, display_name: name, avatar_path: null });
  const [dialog, setDialog] = useState<'profile' | 'notifications' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const inbox = useFriendships(id);
  const requests = inbox.items.filter(item => item.recipient_id === id && !item.accepted);

  useEffect(() => {
    let active = true;
    void getProfile(id).then(result => { if (active && result) setProfile(result); }).catch(() => {});
    return () => { active = false; };
  }, [id, refresh]);

  async function respond(requestId: string, accept: boolean) {
    setBusy(true);
    setError('');
    try {
      await respondToFriend(requestId, accept);
      refreshFriendships();
    } catch { setError('Не удалось обработать запрос. Попробуйте ещё раз.'); }
    finally { setBusy(false); }
  }

  return <>
    <Button size="sm" variant="outline" className="h-11 sm:h-8" aria-label={`Уведомления, запросов: ${requests.length}`}
      onClick={() => { setError(''); setDialog('notifications'); refreshFriendships(); }}>
      <Bell size={16} />{requests.length > 0 && <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">{requests.length}</span>}
    </Button>
    <button type="button" className="flex min-h-11 items-center gap-2 rounded-full pr-1 text-sm sm:min-h-9 sm:pr-2 focus-visible:outline-2"
      aria-label="Открыть профиль" onClick={() => setDialog('profile')}>
      <Avatar profile={profile} /><span className="max-w-20 truncate sm:max-w-32">{profile.display_name}</span>
    </button>
    <Button variant="outline" size="sm" onClick={signOut}>Выйти</Button>
    {dialog === 'profile' && <ProfileDialog profile={profile} onClose={() => setDialog(null)}
      onSaved={() => { setRefresh(value => value + 1); setDialog(null); }} />}
    {dialog === 'notifications' && <SocialDialog title="Уведомления" onClose={() => setDialog(null)}>
      {inbox.error && <p role="alert" className="text-sm text-red-800">Не удалось обновить уведомления.</p>}
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      {inbox.loading && <p className="text-sm opacity-65">Загружаем уведомления…</p>}
      {!requests.length && !inbox.error && !inbox.loading && <p className="text-sm opacity-65">Новых запросов в друзья нет.</p>}
      <ul className="divide-y divide-border">
        {requests.map(request => <li key={request.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="flex min-w-0 items-center gap-2">
            {request.sender && <Avatar profile={request.sender} />}
            <div className="min-w-0"><p className="break-words font-medium">{request.sender?.display_name || 'Игрок'}</p><p className="text-xs opacity-65">Запрос в друзья</p></div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={busy} onClick={() => void respond(request.id, true)}>Принять</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void respond(request.id, false)}>Отклонить</Button>
          </div>
        </li>)}
      </ul>
    </SocialDialog>}
  </>;
}
