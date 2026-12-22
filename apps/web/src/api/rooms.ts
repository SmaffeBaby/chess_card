import { supabase } from '@/lib/supabase';
import type { ColorChoice, RoomInfo } from '@/types/rooms';
import type { GameMode, TrainingCommand } from '@/types/training';
import type { ProfileStats } from '@/types/profile';
import type { TrainingHandlers } from '@/api/training';

async function token() {
  if (!supabase) throw new Error('Вход временно недоступен. Попробуйте позже.');
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) throw new Error('Войдите в аккаунт, чтобы играть с другом.');
  return data.session.access_token;
}
async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method, headers: { Authorization: `Bearer ${await token()}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || 'Не удалось загрузить игры. Попробуйте снова.');
  return result as T;
}
export const listRooms = () => request<RoomInfo[]>('/api/rooms');
export const createRoom = (color: ColorChoice, mode: GameMode = '28card') => request<RoomInfo>('/api/rooms', 'POST', { color, mode });
export const getRoom = (id: string) => request<RoomInfo>(`/api/rooms/${id}`);
export const deleteWaitingRoom = (id: string) => request<void>(`/api/rooms/${id}`, 'DELETE');
export const getProfileStats = () => request<ProfileStats>('/api/profile');
export const joinRoom = (id: string) => request<RoomInfo>(`/api/rooms/${id}/join`, 'POST');

export function roomIdFromInput(value: string) {
  let input = value.trim();
  try { input = new URL(input).pathname; } catch { /* A bare ID is also accepted. */ }
  input = input.replace(/^\/game\//, '').replace(/\/$/, '').toLowerCase();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(input) ? input : null;
}
export function connectRoomBoard(id: string, handlers: TrainingHandlers) {
  let socket: WebSocket | null = null;
  let closed = false;
  let revision = 0;
  let opened = false;
  void token().then(accessToken => {
    if (closed) return;
    socket = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/api/rooms/${id}/ws`);
    socket.onopen = () => socket?.send(JSON.stringify({ type: 'authenticate', token: accessToken }));
    socket.onmessage = event => {
      let message;
      try { message = JSON.parse(event.data); }
      catch { handlers.onError('Не удалось прочитать ответ сервера.'); return; }
      if (message.type === 'position') {
        revision = message.room.revision;
        if (!opened) { opened = true; handlers.onOpen(); }
      }
      handlers.onMessage(message);
    };
    socket.onerror = () => handlers.onError('Соединение с игрой прервано. Переподключаемся…');
    socket.onclose = () => { if (!closed) handlers.onClose(); };
  }).catch(error => { if (!closed) { handlers.onError(error instanceof Error ? error.message : 'Не удалось подключиться к игре.'); handlers.onClose(); } });
  return {
    send(command: TrainingCommand) {
      if (!socket || socket.readyState !== WebSocket.OPEN || !opened) return false;
      socket.send(JSON.stringify({ type: 'action', revision, command }));
      return true;
    },
    close() {
      closed = true;
      if (socket) { socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null; socket.close(); }
    },
  };
}
