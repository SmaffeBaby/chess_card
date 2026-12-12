import { useCallback, useEffect, useRef, useState } from 'react';
import { listRooms } from '@/api/rooms';
import type { RoomInfo } from '@/types/rooms';
export function useRooms(userId?: string) {
  const generation = useRef(0);
  const [rooms, setRooms] = useState<RoomInfo[]>([]);
  const [loading, setLoading] = useState(!!userId);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    const run = ++generation.current;
    if (!userId) { setRooms([]); setLoading(false); return; }
    setLoading(true); setError(null);
    try { const rooms = await listRooms(); if (run === generation.current) setRooms(rooms); }
    catch (error) { if (run === generation.current) setError(error instanceof Error ? error.message : 'Не удалось загрузить игры.'); }
    finally { if (run === generation.current) setLoading(false); }
  }, [userId]);
  useEffect(() => { setRooms([]); void refresh(); return () => { generation.current++; }; }, [refresh]);
  return { rooms, loading, error, refresh };
}
