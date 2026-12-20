import type { GameMode, TrainingCommand, TrainingMessage } from '@/types/training';
import { CONNECTION_ERROR } from '@/constants/chess';

export interface TrainingHandlers {
  onOpen: () => void;
  onClose: () => void;
  onError: (message: string) => void;
  onMessage: (message: TrainingMessage) => void;
}

export function connectTrainingBoard(handlers: TrainingHandlers, mode: GameMode = '28card') {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const socket = new WebSocket(`${protocol}//${location.host}/api/ws?mode=${mode}`);
  socket.onopen = handlers.onOpen;
  socket.onclose = handlers.onClose;
  socket.onerror = () => handlers.onError(CONNECTION_ERROR);
  socket.onmessage = event => {
    let message: TrainingMessage;
    try {
      message = JSON.parse(event.data) as TrainingMessage;
    } catch {
      handlers.onError('Не удалось прочитать ответ сервера. Обновите страницу.');
      return;
    }
    handlers.onMessage(message);
  };

  return {
    send(command: TrainingCommand) {
      if (socket.readyState !== WebSocket.OPEN) return false;
      socket.send(JSON.stringify(command));
      return true;
    },
    close() {
      // Ignore events from a disposed connection, including StrictMode cleanup.
      socket.onopen = socket.onclose = socket.onerror = socket.onmessage = null;
      socket.close();
    },
  };
}

export type TrainingConnection = ReturnType<typeof connectTrainingBoard>;
