import React, { useEffect, useRef } from 'react';
import { GameEvent, PlayerState } from '@monopoly/core';
import { formatEventLogMessage, isVisibleLogEvent } from '@monopoly/protocol';

interface EventLogProps {
  events: readonly GameEvent[];
  players: readonly PlayerState[];
  onClose: () => void;
  embedded?: boolean;
  visible?: boolean;
}

export const EventLog: React.FC<EventLogProps> = ({ events, players, onClose, embedded = false, visible = true }) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const following = useRef(true);

  useEffect(() => {
    if (!visible || !following.current) return;
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [events, visible, embedded]);

  const displayed = events.filter(isVisibleLogEvent);
  return (
    <div data-testid="event-log" className={embedded ? 'embedded-event-log flex flex-col h-full min-h-0 overflow-hidden' : 'fixed bottom-4 right-4 z-40 w-80 md:w-96 bg-slate-900/95 backdrop-blur-md border border-slate-700 rounded-2xl shadow-2xl flex flex-col max-h-[460px] overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200'}>
      {/* 头部 */}
      <div className="px-3.5 py-2.5 bg-slate-800/90 border-b border-slate-700 flex items-center justify-between">
        <div className="flex items-center gap-1.5 font-bold text-xs text-slate-200">
          <span>📜</span>
          <span>详细日志 ({displayed.length})</span>
        </div>
        <button
          type="button" aria-label="关闭详细日志"
          onClick={onClose}
          className="text-slate-400 hover:text-slate-200 text-xs px-2 py-0.5 rounded hover:bg-slate-700 transition"
        >
          关闭
        </button>
      </div>

      {/* 消息滚动列表 */}
      <div ref={scrollRef} className="p-3 flex-1 min-h-0 overflow-y-auto space-y-2 text-xs" onScroll={event => { const e = event.currentTarget; following.current = e.scrollHeight - e.clientHeight - e.scrollTop <= 2; }}>
        {displayed.length === 0 ? (
          <div className="text-slate-500 text-center py-8">暂无事件记录</div>
        ) : (
          displayed.map((ev, idx) => (
            <div
              key={ev.seq || idx}
              className="p-2 rounded-xl bg-slate-950/50 border border-slate-800/80 flex flex-col gap-1"
            >
              <div className="text-slate-200 leading-snug">{formatEventLogMessage(ev, players)}</div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
