import { useEffect, useRef, useState } from 'react';
import { connectTrainingBoard } from '@/api/training';
import type { TrainingConnection } from '@/api/training';
import { CONNECTION_ERROR, INITIAL_FEN } from '@/constants/chess';
import type { CheckConfirmation, TrainingCommand, TrainingPosition } from '@/types/training';
import { findLegalMove } from '@/utils/chess';

const initialPosition: TrainingPosition = {
  type: 'position', fen: INITIAL_FEN, legal_moves: [], can_undo: false, can_redo: false,
  active_card: null, moves_remaining: 0, deck_remaining: 28, discard_count: 0,
  last_discard: null, shuffle_count: 0, can_draw: true, in_check: false,
  restore_options: [], outcome: null, danger_moves: [], checked_king: null, remaining_cards: [], discarded_cards: [], captured_pieces: [], capture_moves: [], history: [], history_index: 0, history_length: 0,
};

export function useTrainingBoard() {
  const [position, setPosition] = useState(initialPosition);
  const [reviewing, setReviewing] = useState(false);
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
    if (confirmation || reviewing) return false;
    const uci = findLegalMove(position.legal_moves, source, target);
    return uci ? send({ type: 'move', uci }) : false;
  }
  function selectSquare(square: string) {
    if (!connected || awaitingPosition.current || confirmation || reviewing) return;
    if (selectedSquare === square) { setSelectedSquare(null); return; }
    if (selectedSquare && move(selectedSquare, square)) return;
    setSelectedSquare(position.legal_moves.some(uci => uci.startsWith(square)) ? square : null);
  }
  function confirmMove() {
    if (confirmation && send({ type: 'move', uci: confirmation.uci, confirm_check: true })) {
      setConfirmation(null);
    }
  }

  function seek(index: number) {
    if (send({ type: 'seek', index })) setReviewing(index !== position.history_length);
  }
  function returnToLatest() {
    if (send({ type: 'seek', index: position.history_length })) setReviewing(false);
  }


  return {
    reviewing, seek, returnToLatest,
    position, fen: position.fen, legalMoves: position.legal_moves,
    canUndo: position.can_undo, canRedo: position.can_redo,
    selectedSquare, connected, pending: pending || !!confirmation, error, confirmation,
    move, selectSquare, setSelectedSquare, confirmMove,
    cancelMove: () => setConfirmation(null),
    drawCard: () => send({ type: 'draw_card' }),
    restore: (role: string, square: string) => send({ type: 'restore', role, square }),
    undo: () => send({ type: 'undo' }),
    redo: () => send({ type: 'redo' }),
    reset: () => { if (send({ type: 'reset' })) setReviewing(false); },
  };
}
