import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Chessboard } from 'react-chessboard';
import { RotateCcw, Crown } from 'lucide-react';
import { Button } from '@/components/ui/button';

const initialFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const moveHint = 'Выберите фигуру, затем клетку с точкой. Можно также перетащить фигуру.';

export default function App() {
  const [fen, setFen] = useState(initialFen);
  const [legalMoves, setLegalMoves] = useState<string[]>([]);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState(moveHint);
  const socket = useRef<WebSocket | null>(null);
  // Block a second command until the server confirms the first one.
  const awaitingPosition = useRef(false);

  useEffect(() => {
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/api/ws`);
    socket.current = ws;
    ws.onopen = () => setConnected(true);
    ws.onclose = () => {
      setConnected(false);
      setSelectedSquare(null);
      setLegalMoves([]);
      awaitingPosition.current = false;
      setPending(false);
      setMessage('Нет связи с сервером. Обновите страницу для подключения.');
    };
    ws.onerror = () => setMessage('Нет связи с сервером. Обновите страницу для подключения.');
    ws.onmessage = event => {
      const data = JSON.parse(event.data);
      if (data.type === 'position') {
        const moves: string[] = data.legal_moves ?? [];
        setFen(data.fen);
        setLegalMoves(moves);
        setSelectedSquare(null);
        awaitingPosition.current = false;
        setPending(false);
        setMessage(!data.legal_moves ? 'Обновите сервер для получения доступных ходов.' : moves.length ? moveHint : 'Партия завершена. Доступных ходов нет.');
      }
      if (data.type === 'error') {
        awaitingPosition.current = false;
        setPending(false);
        setSelectedSquare(null);
        setMessage(data.message);
      }
    };
    return () => { ws.close(); socket.current = null; };
  }, []);

  function send(data: object) {
    if (socket.current?.readyState !== WebSocket.OPEN || awaitingPosition.current) return false;
    awaitingPosition.current = true;
    setPending(true);
    setSelectedSquare(null);
    socket.current.send(JSON.stringify(data));
    return true;
  }

  function move(source: string, target: string) {
    const candidates = legalMoves.filter(uci => uci.slice(0, 4) === source + target);
    // As with dragging, pawns promote to a queen by default.
    const uci = candidates.find(uci => uci.endsWith('q')) ?? candidates[0];
    return uci ? send({ type: 'move', uci }) : false;
  }

  function selectSquare(square: string) {
    if (!connected || awaitingPosition.current) return;
    if (selectedSquare === square) {
      setSelectedSquare(null);
      return;
    }
    if (selectedSquare && move(selectedSquare, square)) return;
    setSelectedSquare(legalMoves.some(uci => uci.startsWith(square)) ? square : null);
  }

  const squareStyles: Record<string, CSSProperties> = {};
  if (selectedSquare) {
    squareStyles[selectedSquare] = { backgroundColor: '#c4ca77' };
    for (const uci of legalMoves.filter(uci => uci.startsWith(selectedSquare))) {
      squareStyles[uci.slice(2, 4)] = {
        backgroundImage: 'radial-gradient(circle, rgba(24, 43, 35, 0.4) 0%, rgba(24, 43, 35, 0.4) 24%, transparent 26%)',
        boxShadow: 'inset 0 0 0 4px rgba(24, 43, 35, 0.22)',
      };
    }
  }

  return <div className="mx-auto max-w-6xl px-5 py-8 md:px-10">
    <header className="flex items-center justify-between border-b border-border pb-6">
      <a href="/" className="flex items-center gap-3 text-xl font-semibold"><Crown size={28} /> Chess Platform</a>
      <span className="rounded-full bg-muted px-3 py-1 text-xs">Локальная разработка</span>
    </header>
    <main className="py-8 md:py-12">
      <section aria-label="Шахматная доска" className="mx-auto w-full max-w-[600px]">
        <div className="mb-4 flex justify-between text-sm"><span>Тренировочная доска</span><span>{fen.split(' ')[1] === 'w' ? 'Ход белых' : 'Ход чёрных'}</span></div>
        <div className="overflow-hidden rounded-xl border-8 border-[#243c30] shadow-xl">
          <Chessboard options={{
            position: fen,
            allowDragging: connected && !pending,
            canDragPiece: ({ square }) => !!square && legalMoves.some(uci => uci.startsWith(square)),
            darkSquareStyle: { backgroundColor: '#78947c' },
            lightSquareStyle: { backgroundColor: '#e9e9d8' },
            squareStyles,
            onSquareClick: ({ square }) => selectSquare(square),
            onPieceDrag: ({ square }) => setSelectedSquare(square),
            onPieceDragCancel: () => setSelectedSquare(null),
            onPieceDrop: ({ sourceSquare, targetSquare }) => {
              if (targetSquare && connected) move(sourceSquare, targetSquare);
              setSelectedSquare(null);
              return false;
            },
          }} />
        </div>
        <div className="mt-5 flex items-center justify-between gap-4"><p aria-live="polite" className="text-sm opacity-75">{message}</p><Button variant="outline" size="sm" disabled={!connected || pending} onClick={() => send({ type: 'reset' })}><RotateCcw size={14} /> Сбросить</Button></div>
      </section>
    </main>
  </div>;
}
