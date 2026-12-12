export type TrainingCommand =
  | { type: 'move'; uci: string }
  | { type: 'undo' | 'redo' | 'reset' | 'ping' };

export type TrainingPosition = {
  type: 'position';
  fen: string;
  legal_moves: string[];
  can_undo: boolean;
  can_redo: boolean;
};

export type TrainingMessage =
  | TrainingPosition
  | { type: 'error'; message: string }
  | { type: 'pong' };
