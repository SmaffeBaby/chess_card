import { avatarUrl } from '@/api/social';
import type { Profile } from '@/api/social';

export function Avatar({ profile }: { profile: Pick<Profile, 'avatar_path' | 'display_name'> }) {
  return <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-sm font-semibold text-primary">
    {profile.avatar_path ? <img src={avatarUrl(profile.avatar_path)} alt="" className="size-full object-cover" /> : profile.display_name.trim().slice(0, 1).toUpperCase()}
  </span>;
}
