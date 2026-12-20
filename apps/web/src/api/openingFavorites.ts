import { supabase } from '@/lib/supabase';

function client() {
  if (!supabase) throw new Error('Избранное недоступно.');
  return supabase;
}

export async function listOpeningFavorites(userId: string): Promise<string[]> {
  const names: string[] = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client().from('opening_favorites')
      .select('opening_name').eq('user_id', userId).order('opening_name').range(offset, offset + pageSize - 1);
    if (error) throw error;
    names.push(...data.map(row => row.opening_name as string));
    if (data.length < pageSize) return names;
  }
}

export async function addOpeningFavorites(userId: string, names: string[]) {
  if (!names.length) return;
  const { error } = await client().from('opening_favorites').upsert(
    names.map(opening_name => ({ user_id: userId, opening_name })),
    { onConflict: 'user_id,opening_name', ignoreDuplicates: true },
  );
  if (error) throw error;
}

export async function removeOpeningFavorite(userId: string, name: string) {
  const { error } = await client().from('opening_favorites').delete().eq('user_id', userId).eq('opening_name', name);
  if (error) throw error;
}
