import { Star } from 'lucide-react';
import type { useOpeningFavorites } from '@/composables/useOpeningFavorites';
import { openingTitle } from '@/utils/openings';

export function FavoriteOpeningButton({ name, favorites }: { name: string; favorites: ReturnType<typeof useOpeningFavorites> }) {
  const saved = favorites.isFavorite(name);
  const label = `${saved ? 'Удалить из избранного' : 'Добавить в избранное'}: ${openingTitle(name)}`;
  return <button type="button" title={label} aria-label={label} aria-pressed={saved}
    disabled={!favorites.ready || favorites.isPending(name)} onClick={() => void favorites.toggle(name)}
    className={`grid size-9 shrink-0 place-items-center rounded-lg hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-40 ${saved ? 'text-[#a77925]' : 'text-primary/65'}`}>
    <Star size={18} fill={saved ? 'currentColor' : 'none'} />
  </button>;
}
