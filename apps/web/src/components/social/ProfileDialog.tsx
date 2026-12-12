import { useState } from 'react';
import { saveProfile } from '@/api/social';
import type { Profile } from '@/api/social';
import { Button } from '@/components/ui/button';
import { Avatar } from './Avatar';
import { SocialDialog } from './SocialDialog';

export function ProfileDialog({ profile, onClose, onSaved }: { profile: Profile; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(profile.display_name);
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save() {
    if (busy || !name.trim()) return;
    setBusy(true);
    setError('');
    try {
      await saveProfile(profile.id, name, file);
      onSaved();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось сохранить профиль.');
    } finally { setBusy(false); }
  }
  return <SocialDialog title="Профиль" onClose={() => { if (!busy) onClose(); }}>
    <form className="space-y-4" onSubmit={event => { event.preventDefault(); void save(); }}>
      <Avatar profile={profile} />
      <label className="block text-sm">Никнейм
        <input required maxLength={40} disabled={busy} value={name} onChange={event => setName(event.target.value)}
          className="mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2" />
      </label>
      <label className="block text-sm">Аватарка
        <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy}
          onChange={event => setFile(event.target.files?.[0])}
          className="mt-2 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-2" />
      </label>
      <p className="text-xs opacity-65">JPG, PNG или WebP, до 2 МБ.</p>
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      <Button type="submit" disabled={busy || !name.trim()}>{busy ? 'Сохраняем…' : 'Сохранить профиль'}</Button>
    </form>
  </SocialDialog>;
}
