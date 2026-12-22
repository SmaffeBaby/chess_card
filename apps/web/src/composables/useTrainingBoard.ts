import { connectRoomBoard } from '@/api/rooms';
import { useEffect, useRef, useState } from 'react';
import { connectTrainingBoard } from '@/api/training';
import type { TrainingConnection } from '@/api/training';
import { CONNECTION_ERROR, INITIAL_FEN } from '@/constants/chess';
import type { CaptureEvent, CheckConfirmation, GameMode, PlayingCard, TrainingCommand, TrainingPosition } from '@/types/training';
import { findLegalMove, getAvailableCastling } from '@/utils/chess';

const initialPosition: TrainingPosition = {
  type: 'position', mode: '28card', fen: INITIAL_FEN, legal_moves: [], can_undo: false, can_redo: false,
  active_card: null, moves_remaining: 0, deck_remaining: 28, discard_count: 0,
  last_discard: null, shuffle_count: 0, can_draw: true, in_check: false,
  restore_options: [], outcome: null, danger_moves: [], checked_king: null, remaining_cards: [], discarded_cards: [], player_decks: null, player_hands: null, can_end_series: false, can_redraw: false, redraws_used: null, moved_squares: [], captured_pieces: [], capture_moves: [], tactical_moves: [], history: [], history_index: 0, history_length: 0, classic_stats: null,
};

export function useTrainingBoard(roomId?: string, mode: GameMode = '28card') {
  const [position, setPosition] = useState<TrainingPosition>({ ...initialPosition, mode, can_draw: mode === '28card', deck_remaining: mode === 'classic' ? 0 : mode === '7hands' ? 14 : 28 });
  const [trainingStartedAt, setTrainingStartedAt] = useState<number | null>(null);
  const [trainingFinishedAt, setTrainingFinishedAt] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState<CaptureEvent | null>(null);
  const lastCommand = useRef<TrainingCommand | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [selectedRestoreRole, setSelectedRestoreRole] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<CheckConfirmation | null>(null);
  const [promotionMoves, setPromotionMoves] = useState<string[]>([]);
  const [reconnectId, setReconnectId] = useState(0);
  const retries = useRef(0);
  const connection = useRef<TrainingConnection | null>(null);
  const awaitingPosition = useRef(false);
  const castlingMoves = mode === 'classic' ? getAvailableCastling(position.fen, position.legal_moves) : [];

  useEffect(() => {
    let previous: TrainingPosition | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    function onError(message: string) {
      awaitingPosition.current = false;
      lastCommand.current = null;
      setPending(false);
      setSelectedSquare(null);
      setSelectedRestoreRole(null);
      setConfirmation(null);
      setPromotionMoves([]);
      setError(message);
    }
    const connect = roomId ? (handlers: Parameters<typeof connectTrainingBoard>[0]) => connectRoomBoard(roomId, handlers) : (handlers: Parameters<typeof connectTrainingBoard>[0]) => connectTrainingBoard(handlers, mode);
    const session = connect({
      onOpen: () => { setConnected(true); setError(null); retries.current = 0; },
      onClose: () => {
        setConnected(false); onError(CONNECTION_ERROR);
        if (roomId && retries.current < 5) {
          const delay = Math.min(15000, 1000 * 2 ** retries.current++);
          reconnectTimer = setTimeout(() => setReconnectId(value => value + 1), delay);
        }
      },
      onError,
      onMessage: data => {
        if (data.type === 'position') {
          if (!roomId) {
            if (!previous || lastCommand.current?.type === 'reset') {
              setTrainingStartedAt(Date.now());
              setTrainingFinishedAt(data.outcome ? Date.now() : null);
            } else if (!['seek', 'undo', 'redo'].includes(lastCommand.current?.type ?? '')) {
              setTrainingFinishedAt(data.outcome ? Date.now() : null);
            }
          }
          const capture = data.classic_stats?.last_capture;
          const liveMove = previous && data.history_index === previous.history_index + 1
            && (roomId
              ? !data.room?.reviewing && !previous.room?.reviewing && data.history_length === previous.history_length + 1
              : lastCommand.current?.type === 'move');
          if (liveMove && capture && (capture.first_blood || capture.streak >= 2)) {
            setAnnouncement(capture);
          } else if (!previous || data.room?.reviewing || data.history_index < previous.history_index
            || ['seek', 'undo', 'redo', 'reset'].includes(lastCommand.current?.type ?? '')) {
            setAnnouncement(null);
          }
          previous = data;
          lastCommand.current = null;
          setPosition({ ...initialPosition, ...data, mode: data.mode ?? mode });
          if (data.room) setReviewing(data.room.reviewing);
          else if (data.history_index === data.history_length) setReviewing(false);
          setSelectedSquare(null);
          setSelectedRestoreRole(null);
          setConfirmation(null);
          setPromotionMoves([]);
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
    return () => { clearTimeout(reconnectTimer); session.close(); connection.current = null; };
  }, [roomId, mode, reconnectId]);

  useEffect(() => {
    if (!announcement) return;
    const timeout = setTimeout(() => setAnnouncement(null), 3600);
    return () => clearTimeout(timeout);
  }, [announcement]);

  function send(command: TrainingCommand) {
    if (awaitingPosition.current || !connection.current?.send(command)) return false;
    lastCommand.current = command;
    awaitingPosition.current = true;
    setPending(true);
    setSelectedSquare(null);
    setSelectedRestoreRole(null);
    return true;
  }
  function canMove() {
    return connected && !awaitingPosition.current && !promotionMoves.length && !confirmation && !reviewing
      && (!roomId || !!position.room?.can_act);
  }
  function playUci(uci: string) {
    return canMove() && position.legal_moves.includes(uci) && send({ type: 'move', uci });
  }
  function move(source: string, target: string) {
    if (!canMove()) return false;
    if (mode === 'classic') {
      const candidates = position.legal_moves.filter(uci => uci.slice(0, 4) === source + target);
      if (candidates.length > 1) {
        setPromotionMoves(candidates);
        setSelectedSquare(null);
        return true;
      }
    }
    const castle = castlingMoves.find(move => move.uci.startsWith(source) && move.rookSquare === target);
    const uci = castle?.uci ?? findLegalMove(position.legal_moves, source, target);
    return uci ? playUci(uci) : false;
  }
  function selectRestoreRole(role: string) {
    setSelectedSquare(null);
    setSelectedRestoreRole(current => current === role ? null : role);
  }
  function selectSquare(square: string) {
    if (!connected || awaitingPosition.current || promotionMoves.length || confirmation || reviewing || (roomId && !position.room?.can_act)) return;
    if (selectedRestoreRole) {
      if (position.restore_options.some(option => option.role === selectedRestoreRole && option.square === square)) {
        send({ type: 'restore', role: selectedRestoreRole, square });
        return;
      }
      setSelectedRestoreRole(null);
    }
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
    if (!send({ type: 'seek', index })) return false;
    setReviewing(index !== position.history_length);
    return true;
  }
  function returnToLatest() {
    if (send({ type: 'seek', index: position.history_length })) setReviewing(false);
  }


  return {
    reviewing, seek, returnToLatest, announcement, trainingStartedAt, trainingFinishedAt,
    reconnect: () => { retries.current = 0; setReconnectId(value => value + 1); },
    position, fen: position.fen, legalMoves: position.legal_moves, castlingMoves,
    canUndo: position.can_undo, canRedo: position.can_redo,
    selectedSquare, connected, pending: pending || !!confirmation || promotionMoves.length > 0, error, confirmation, promotionMoves,
    promote: (uci: string) => { if (promotionMoves.includes(uci) && send({ type: 'move', uci })) setPromotionMoves([]); },
    cancelPromotion: () => setPromotionMoves([]),
    selectedRestoreRole, selectRestoreRole,
    move, playUci, selectSquare, setSelectedSquare, confirmMove,
    cancelMove: () => setConfirmation(null),
    drawCard: () => (!roomId || position.room?.can_act) && send({ type: 'draw_card' }),
    exchangeHand: (cards: PlayingCard[]) => canMove() && send({ type: 'exchange_hand', cards }),
    playHandCard: (card: PlayingCard) => canMove() && send({ type: 'play_hand_card', card }),
    redrawCard: () => position.can_redraw && (!roomId || position.room?.can_act) && send({ type: 'redraw_card' }),
    endSeries: () => position.can_end_series && (!roomId || position.room?.can_act) && send({ type: 'end_series' }),
    requestTakeback: () => send({ type: 'request_takeback' }),
    cancelTakeback: () => send({ type: 'cancel_takeback' }),
    resign: () => send({ type: 'resign' }),
    respondTakeback: (accept: boolean) => send({ type: 'respond_takeback', accept }),
    undo: () => roomId ? seek(Math.max(0, position.history_index - 1)) : send({ type: 'undo' }),
    redo: () => roomId ? seek(Math.min(position.history_length, position.history_index + 1)) : send({ type: 'redo' }),
    reset: () => { if (!roomId && send({ type: 'reset' })) setReviewing(false); },
  };
}
