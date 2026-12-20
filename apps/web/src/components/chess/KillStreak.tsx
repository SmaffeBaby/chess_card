import { Flame, Swords } from 'lucide-react';
import { defaultPieces } from 'react-chessboard';
import type { CaptureEvent } from '@/types/training';

export function streakTitle(kills: number) {
  if (kills >= 5) return 'RAMPAGE';
  if (kills === 4) return 'ULTRA KILL';
  if (kills === 3) return 'TRIPLE KILL';
  return 'DOUBLE KILL';
}

export function StreakMarker({ kills }: { kills: number }) {
  if (kills < 2) return null;
  const label = `${streakTitle(kills)} · ${kills} ${kills < 5 ? 'взятия' : 'взятий'}`;
  return <span role="img" title={label} aria-label={label}
    className={`pointer-events-none absolute right-0 top-0 z-30 flex items-center gap-0.5 rounded-full border border-white/60 py-0.5 pl-0.5 pr-1 text-[9px] font-bold leading-none shadow-md sm:text-xs ${kills >= 5 ? 'bg-[#492445] text-white' : 'bg-[#4b2818] text-[#ffce73]'}`}>
    {kills >= 5 ? <span aria-hidden="true" className="text-[12px] leading-none sm:text-base">👹</span> : <Flame aria-hidden="true" className="size-3 fill-[#ff9d45] text-[#ffce73] sm:size-4" />}
    {kills}
  </span>;
}

export function KillAnnouncement({ capture }: { capture: CaptureEvent }) {
  const Piece = defaultPieces[capture.piece];
  const rampage = capture.kills >= 5;
  const title = capture.first_blood ? 'FIRST BLOOD' : streakTitle(capture.kills);
  return <div key={capture.index} role="status" className={`kill-announcement pointer-events-none absolute inset-x-0 top-[8%] z-40 mx-auto flex w-max max-w-[94%] items-center gap-2 rounded-xl border px-3 py-2 text-white sm:gap-4 sm:px-5 sm:py-3 ${rampage ? 'border-[#ff81bc] bg-[#331828]/95 shadow-[0_0_40px_#f254aa90]' : 'border-[#e8b35e] bg-[#211b14]/95 shadow-[0_0_30px_#f6a84485]'}`}>
    <div className="grid size-10 shrink-0 place-items-center rounded-lg border border-white/20 bg-[#f7efd9] p-1 sm:size-14">
      {Piece && <Piece svgStyle={{ width: '100%', height: '100%' }} />}
    </div>
    <div className="min-w-0 text-center">
      <div className={`text-xs font-semibold tracking-widest ${rampage ? 'text-[#ffb2da]' : 'text-[#ffd28b]'}`}>{capture.piece.startsWith('w') ? 'БЕЛЫЕ' : 'ЧЁРНЫЕ'} · {capture.square}</div>
      <div className={`whitespace-nowrap text-lg font-black tracking-wide sm:text-3xl ${rampage ? 'text-[#ffb2da]' : 'text-[#ffdc9e]'}`}>{title}</div>
      <div className="text-xs opacity-85">Взятий этой фигурой · {capture.kills}</div>
    </div>
    {rampage ? <span aria-hidden="true" className="text-3xl sm:text-4xl">👹</span> : capture.first_blood ? <Swords aria-hidden="true" className="size-7 text-[#ffca7b] sm:size-9" /> : <Flame aria-hidden="true" className="size-7 fill-[#f38536] text-[#ffca7b] sm:size-9" />}
  </div>;
}
