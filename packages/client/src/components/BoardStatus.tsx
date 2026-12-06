import React from 'react';

export function BoardStatus({roomCode,round}:{roomCode?:string;round:number}) {
  return <section className="board-status" aria-label="对局信息" data-testid="board-status">
    <div className="board-status-heading"><span>{roomCode?`房间 ${roomCode}`:'本地对局'}</span><strong>第 {round} 轮</strong></div>
  </section>;
}
