import React, { useEffect, useState } from 'react';
import { formatGameDuration } from '../utils/gameDuration.js';

interface BoardCenterInfoProps {
  roomCode?: string;
  round: number;
  isMobile?: boolean;
  startedAt?: number;
  endedAt?: number;
  clockOffset?: number;
}

function GameClock({ startedAt, endedAt, clockOffset }: { startedAt: number; endedAt?: number; clockOffset: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (endedAt !== undefined) return;
    const refresh = () => setNow(Date.now());
    refresh();
    const timer = setInterval(refresh, 250);
    return () => clearInterval(timer);
  }, [startedAt, endedAt]);
  const elapsed = formatGameDuration(startedAt, endedAt ?? now + clockOffset);
  return <div className="game-elapsed" data-testid="game-elapsed" title={'开局时间 ' + new Date(startedAt).toLocaleString()}>
    <time aria-label="对局用时" dateTime={elapsed.dateTime}>{elapsed.text}</time>
  </div>;
}

export const BoardCenterInfo: React.FC<BoardCenterInfoProps> = ({
  roomCode, round, isMobile = false, startedAt, endedAt, clockOffset = 0,
}) => <div
  data-testid="board-center-info"
  className={'select-none pointer-events-auto border border-slate-400/80 bg-[#c7c7c7] text-slate-900 text-center flex flex-col items-center whitespace-nowrap ' +
    (isMobile ? 'rounded-lg shadow-lg px-2.5 py-1 text-[11px] font-black leading-tight' :
      'rounded-2xl shadow-xl px-8 py-3 gap-1.5 min-w-[260px] text-base md:text-[17px] font-black tracking-wider')}>
  <div className={'flex items-center justify-center ' + (isMobile ? 'gap-1.5' : 'gap-3')}>
    {roomCode && <span>房间号: {roomCode}</span>}
    {roomCode && <span className="text-slate-400 font-normal" aria-hidden="true">·</span>}
    <span>第 {round} 轮</span>
    {startedAt !== undefined && <>
      <span className="text-slate-400 font-normal" aria-hidden="true">·</span>
      <GameClock startedAt={startedAt} endedAt={endedAt} clockOffset={clockOffset}/>
    </>}
  </div>
</div>;
