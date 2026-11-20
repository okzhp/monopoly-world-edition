import React, { useEffect, useRef } from 'react';
import { GameEvent, PlayerState } from '@monopoly/core';
import { formatEventLogMessage } from '../utils/actionLog.js';

interface EventLogProps {
  events: readonly GameEvent[];
  players: readonly PlayerState[];
  onClose: () => void;
}

export const EventLog: React.FC<EventLogProps> = ({ events, players, onClose }) => {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [events]);

  const getBadgeColor = (type: GameEvent['type']) => {
    switch (type) {
      case 'DICE_ROLLED':
        return 'text-sky-400 bg-sky-950/60 border-sky-900';
      case 'PROPERTY_BOUGHT':
        return 'text-emerald-400 bg-emerald-950/60 border-emerald-900';
      case 'RENT_PAID':
        return 'text-amber-400 bg-amber-950/60 border-amber-900';
      case 'TAX_PAID':
        return 'text-rose-400 bg-rose-950/60 border-rose-900';
      case 'AUCTION_BID':
      case 'AUCTION_CONCLUDED':
        return 'text-yellow-400 bg-yellow-950/60 border-yellow-900';
      case 'SENT_TO_JAIL':
      case 'BANKRUPT':
        return 'text-red-400 bg-red-950/60 border-red-900 font-bold';
      case 'PASS_GO':
      case 'FREE_PARKING_COLLECTED':
        return 'text-green-300 bg-green-950/60 border-green-900';
      case 'TRADE_PROPOSED':
        return 'text-amber-400 bg-amber-950/60 border-amber-900';
      case 'TRADE_ACCEPTED':
        return 'text-emerald-300 bg-emerald-950/60 border-emerald-900 font-bold';
      case 'TRADE_REJECTED':
        return 'text-rose-400 bg-rose-950/60 border-rose-900';
      case 'TRADE_COUNTERED':
        return 'text-cyan-400 bg-cyan-950/60 border-cyan-900';
      case 'TRADE_CANCELLED':
        return 'text-slate-400 bg-slate-900/60 border-slate-700';
      case 'DEBT_PENDING':
        return 'text-orange-400 bg-orange-950/60 border-orange-900';
      case 'DEBT_RESOLVED':
        return 'text-teal-300 bg-teal-950/60 border-teal-900 font-bold';
      case 'HOUSE_BUILT':
        return 'text-indigo-400 bg-indigo-950/60 border-indigo-900';
      case 'HOUSE_SOLD':
        return 'text-pink-400 bg-pink-950/60 border-pink-900';
      case 'PROPERTY_MORTGAGED':
        return 'text-violet-400 bg-violet-950/60 border-violet-900';
      case 'PROPERTY_UNMORTGAGED':
        return 'text-blue-400 bg-blue-950/60 border-blue-900';
      default:
        return 'text-slate-400 bg-slate-800 border-slate-700';
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-40 w-80 md:w-96 bg-slate-900/95 backdrop-blur-md border border-slate-700 rounded-2xl shadow-2xl flex flex-col max-h-[460px] overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200">
      {/* 头部 */}
      <div className="px-3.5 py-2.5 bg-slate-800/90 border-b border-slate-700 flex items-center justify-between">
        <div className="flex items-center gap-1.5 font-bold text-xs text-slate-200">
          <span>📜</span>
          <span>棋局动态与事件日志 ({events.length})</span>
        </div>
        <button
          onClick={onClose}
          className="text-slate-400 hover:text-slate-200 text-xs px-2 py-0.5 rounded hover:bg-slate-700 transition"
        >
          ✕
        </button>
      </div>

      {/* 消息滚动列表 */}
      <div className="p-3 flex-1 overflow-y-auto space-y-2 text-xs">
        {events.length === 0 ? (
          <div className="text-slate-500 text-center py-8">暂无事件记录</div>
        ) : (
          events.map((ev, idx) => (
            <div
              key={ev.seq || idx}
              className="p-2 rounded-xl bg-slate-950/50 border border-slate-800/80 flex flex-col gap-1"
            >
              <div className="flex items-center justify-between text-[10px]">
                <span className={`px-1.5 py-0.5 rounded border ${getBadgeColor(ev.type)}`}>
                  {ev.type}
                </span>
                <span className="text-slate-500">#{ev.seq}</span>
              </div>
              <div className="text-slate-200 leading-snug">{formatEventLogMessage(ev, players)}</div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
};
