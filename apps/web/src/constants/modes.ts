import type { GameMode } from '@/types/training';

export const GAME_MODES = {
  '28card': { label: '28card', icon: '♠', description: 'Карточные шахматы. Две колоды по 14 карт, серии ходов и восстановление фигур.' },
  '7hands': { label: '7hands', icon: '♦', description: 'Семь карт в руке, до двух замен при раздаче и свободный выбор карты на каждый ход.' },
  classic: { label: 'Классические шахматы', icon: '♞', description: 'Обычные правила шахмат. По одному ходу за белых и чёрных.' },
} satisfies Record<GameMode, { label: string; icon: string; description: string }>;

export const GAME_MODE_OPTIONS = ['28card', '7hands', 'classic'] as const;
