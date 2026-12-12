import { useEffect, useRef, useState } from 'react';
import { connectTrainingBoard } from '@/api/training';
import type { TrainingConnection } from '@/api/training';
import { CONNECTION_ERROR, INITIAL_FEN, MOVE_HINT } from '@/constants/chess';
import type { CheckConfirmation, TrainingCommand, TrainingPosition } from '@/types/training';
import { findLegalMove } from '@/utils/chess';

const initialPosition: TrainingPosition = {
  type: 'position', fen: INITIAL_FEN, legal_moves: [], can_undo: false, can_redo: false,
  active_card: null, moves_remaining: 0, deck_remaining: 28, discard_count: 0,
  last_discard: null, shuffle_count: 0, can_draw: true, in_check: false,
  restore_options: [], outcome: null,
};

export function useTrainingBoard() {
  const [position, setPosition] = useState(initialPosition);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<CheckConfirmation | null>(null);
  const connection = useRef<TrainingConnection | null>(null);
  const awaitingPosition = useRef(false);

  useEffect(() => {
    function onError(message: string) {
      awaitingPosition.current = false;
      setPending(false);
      setSelectedSquare(null);
      setConfirmation(null);
      setError(message);
    }
    const session = connectTrainingBoard({
      onOpen: () => setConnected(true),
      onClose: () => { setConnected(false); onError(CONNECTION_ERROR); },
      onError,
      onMessage: data => {
        if (data.type === 'position') {
          setPosition({ ...initialPosition, ...data });
          setSelectedSquare(null);
          setConfirmation(null);
          awaitingPosition.current = false;
          setPending(false);
          setError(null);
        }
        if (data.type === 'check_confirmation') {
          awaitingPosition.current = false;
          setPending(false);
          setConfirmation(data);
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
    if (confirmation) return false;
    const uci = findLegalMove(position.legal_moves, source, target);
    return uci ? send({ type: 'move', uci }) : false;
  }
  function selectSquare(square: string) {
    if (!connected || awaitingPosition.current || confirmation) return;
    if (selectedSquare === square) { setSelectedSquare(null); return; }
    if (selectedSquare && move(selectedSquare, square)) return;
    setSelectedSquare(position.legal_moves.some(uci => uci.startsWith(square)) ? square : null);
  }
  function confirmMove() {
    if (confirmation && send({ type: 'move', uci: confirmation.uci, confirm_check: true })) {
      setConfirmation(null);
    }
  }

  const message = error ?? position.outcome ?? (position.can_draw
    ? (position.in_check ? 'Шах! Вытяните карту и защитите короля.' : 'Вытяните карту, чтобы начать ход.')
    : position.legal_moves.length ? MOVE_HINT : 'Выберите фигуру для восстановления, чтобы защитить короля.');

  return {
    position, fen: position.fen, legalMoves: position.legal_moves,
    canUndo: position.can_undo, canRedo: position.can_redo,
    selectedSquare, connected, pending: pending || !!confirmation, message, confirmation,
    move, selectSquare, setSelectedSquare, confirmMove,
    cancelMove: () => setConfirmation(null),
    drawCard: () => send({ type: 'draw_card' }),
    restore: (role: string, square: string) => send({ type: 'restore', role, square }),
    undo: () => send({ type: 'undo' }),
    redo: () => send({ type: 'redo' }),
    reset: () => send({ type: 'reset' }),
  };
}
