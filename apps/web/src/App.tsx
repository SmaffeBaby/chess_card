import { useEffect, useRef, useState } from 'react';
import { Chessboard } from 'react-chessboard';
import { RotateCcw, ShieldCheck, Crown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase';
const initialFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export default function App() {
  const [fen, setFen] = useState(initialFen);
  const [connected, setConnected] = useState(false);
  const [api, setApi] = useState('Проверяем API…');
  const [message, setMessage] = useState('Перетащите фигуру, чтобы сделать ход.');
  const socket = useRef<WebSocket | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/health', { signal: controller.signal }).then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(() => setApi('Rust API подключён')).catch(e => { if (e.name !== 'AbortError') setApi('API недоступен'); });
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/api/ws`);
    socket.current = ws;
    ws.onopen = () => setConnected(true);
    ws.onclose = () => setConnected(false);
    ws.onerror = () => setMessage('Нет связи с сервером. Обновите страницу для подключения.');
    ws.onmessage = event => {
      const data = JSON.parse(event.data);
      if (data.type === 'position') { setFen(data.fen); setMessage('Позиция проверена сервером.'); }
      if (data.type === 'error') setMessage(data.message);
    };
    return () => { controller.abort(); ws.close(); socket.current = null; };
  }, []);
  function send(data: object) {
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(data));
  }
  return <div className="mx-auto max-w-6xl px-5 py-8 md:px-10">
    <header className="flex items-center justify-between border-b border-border pb-6">
      <a href="/" className="flex items-center gap-3 text-xl font-semibold"><Crown size={28} /> Chess Platform</a>
      <span className="rounded-full bg-muted px-3 py-1 text-xs">Локальная разработка</span>
    </header>
    <main className="grid items-start gap-12 py-12 md:grid-cols-[1.4fr_1fr]">
      <section aria-label="Шахматная доска" className="max-w-[600px]">
        <div className="mb-4 flex justify-between text-sm"><span>Тренировочная доска</span><span>{fen.split(' ')[1] === 'w' ? 'Ход белых' : 'Ход чёрных'}</span></div>
        <div className="overflow-hidden rounded-xl border-8 border-[#243c30] shadow-xl">
          <Chessboard options={{ position: fen, allowDragging: connected, darkSquareStyle: { backgroundColor: '#78947c' }, lightSquareStyle: { backgroundColor: '#e9e9d8' }, onPieceDrop: ({ sourceSquare, targetSquare, piece }) => {
            if (!targetSquare || !connected) return false;
            const promotion = piece.pieceType.toLowerCase().endsWith('p') && ((sourceSquare[1] === '7' && targetSquare[1] === '8') || (sourceSquare[1] === '2' && targetSquare[1] === '1')) ? 'q' : '';
            send({ type: 'move', uci: sourceSquare + targetSquare + promotion });
            return false;
          } }} />
        </div>
        <div className="mt-5 flex items-center justify-between gap-4"><p aria-live="polite" className="text-sm opacity-75">{message}</p><Button variant="outline" size="sm" disabled={!connected} onClick={() => send({ type: 'reset' })}><RotateCcw size={14} /> Сбросить</Button></div>
      </section>
      <section className="pt-4">
        <p className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-primary">Основа платформы</p>
        <h1 className="text-4xl font-semibold leading-tight md:text-5xl">Каждая партия<br />начинается с хода.</h1>
        <p className="mt-6 leading-relaxed opacity-70">React отвечает за доску, Rust проверяет правила. Это тренировочная сессия: можно играть за обе стороны, позиция хранится до отключения.</p>
        <div className="mt-8 space-y-3 rounded-xl border border-border bg-white/50 p-5 text-sm">
          <p className="flex items-center gap-2"><ShieldCheck size={17} /> {api}</p>
          <p>WebSocket: {connected ? 'подключён' : 'нет соединения'}</p>
          <p>Supabase: {supabase ? 'клиент настроен' : 'ожидает настройки'}</p>
        </div>
        <p className="mt-6 text-sm opacity-60">Матчи, авторизация в интерфейсе, рейтинг и анализ появятся на следующих этапах.</p>
      </section>
    </main>
  </div>;
}
