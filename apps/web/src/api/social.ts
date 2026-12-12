import { supabase } from '@/lib/supabase';

export type Profile = { id: string; display_name: string; avatar_path: string | null };
export type Friendship = {
  id: string;
  sender_id: string;
  recipient_id: string;
  accepted: boolean;
  sender: Profile;
  recipient: Profile;
};

function client() {
  if (!supabase) throw new Error('Профили временно недоступны.');
  return supabase;
}

export function avatarUrl(path: string) {
  return client().storage.from('avatars').getPublicUrl(path).data.publicUrl;
}

export async function listProfiles(self: string, search: string) {
  let query = client().from('profiles').select('id,display_name,avatar_path')
    .neq('id', self).order('display_name').order('id').limit(50);
  if (search.trim()) query = query.ilike('display_name', `%${search.trim()}%`);
  const { data, error } = await query;
  if (error) throw error;
  return data as Profile[];
}

export async function getProfile(id: string) {
  const { data, error } = await client().from('profiles')
    .select('id,display_name,avatar_path').eq('id', id).maybeSingle();
  if (error) throw error;
  return data as Profile | null;
}

export async function saveProfile(id: string, name: string, file?: File) {
  const db = client();
  const bucket = db.storage.from('avatars');
  let uploaded: string | undefined;
  if (file) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      throw new Error('Выберите JPG, PNG или WebP размером до 2 МБ.');
    }
    const path = `${id}/${crypto.randomUUID()}`;
    const { error } = await bucket.upload(path, file, { contentType: file.type });
    if (error) throw error;
    uploaded = path;
  }
  const { error } = await db.from('profiles').upsert({
    id, display_name: name.trim(), ...(uploaded ? { avatar_path: uploaded } : {}),
  });
  if (error) {
    if (uploaded) await bucket.remove([uploaded]);
    throw error;
  }
}

export async function listFriendships() {
  const { data, error } = await client().from('friendships')
    .select('id,sender_id,recipient_id,accepted,sender:profiles!friendships_sender_id_fkey(id,display_name,avatar_path),recipient:profiles!friendships_recipient_id_fkey(id,display_name,avatar_path)')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data as unknown as Friendship[];
}

export async function requestFriend(target: string) {
  const { error } = await client().rpc('request_friend', { target });
  if (error) throw error;
}

export async function respondToFriend(requestId: string, accept: boolean) {
  const { error } = await client().rpc('respond_to_friend', { request_id: requestId, accept_request: accept });
  if (error) throw error;
}
