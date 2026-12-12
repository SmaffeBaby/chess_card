import { useEffect, useRef, useState } from 'react';
import { connectTrainingBoard } from '@/api/training';
import type { TrainingConnection } from '@/api/training';
import { CONNECTION_ERROR, INITIAL_FEN, MOVE_HINT } from '@/constants/chess';
import type { TrainingCommand } from '@/types/training';
import { findLegalMove } from '@/utils/chess';

export function useTrainingBoard() {
  const [fen, setFen] = useState(INITIAL_FEN);
  const [legalMoves, setLegalMoves] = useState<string[]>([]);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [pending, setPending] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [message, setMessage] = useState(MOVE_HINT);
  const connection = useRef<TrainingConnection | null>(null);
  // Block a second command until the server confirms the first one.
  const awaitingPosition = useRef(false);

  useEffect(() => {
    function onError(message: string) {
      awaitingPosition.current = false;
      setPending(false);
      setSelectedSquare(null);
      setMessage(message);
    }
    const session = connectTrainingBoard({
      onOpen: () => setConnected(true),
      onClose: () => {
        setConnected(false);
        setLegalMoves([]);
        setCanUndo(false);
        setCanRedo(false);
        onError(CONNECTION_ERROR);
      },
      onError,
      onMessage: data => {
        if (data.type === 'position') {
          const moves = data.legal_moves ?? [];
          setFen(data.fen);
          setLegalMoves(moves);
          setCanUndo(data.can_undo ?? false);
          setCanRedo(data.can_redo ?? false);
          setSelectedSquare(null);
          awaitingPosition.current = false;
          setPending(false);
          setMessage(!data.legal_moves ? 'Обновите сервер для получения доступных ходов.' : moves.length ? MOVE_HINT : 'Партия завершена. Доступных ходов нет.');
        }
        if (data.type === 'error') onError(data.message);
      },
    });
    connection.current = session;
    return () => { session.close(); connection.current = null; };
  }, []);

  function send(command: TrainingCommand) {
    if (awaitingPosition.current || !connection.current?.send(command)) return false;
    awaitingPosition.current = true;
    setPending(true);
    setSelectedSquare(null);
    return true;
  }

  function move(source: string, target: string) {
    const uci = findLegalMove(legalMoves, source, target);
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

  return {
    fen, legalMoves, selectedSquare, connected, pending, canUndo, canRedo, message,
    move, selectSquare, setSelectedSquare,
    undo: () => send({ type: 'undo' }),
    redo: () => send({ type: 'redo' }),
    reset: () => send({ type: 'reset' }),
  };
}
