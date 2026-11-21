import React from 'react';
import { CardDefinition, CardDeckType, CHANCE_CARDS, COMMUNITY_CHEST_CARDS } from '@monopoly/core';
import { formatCurrency, formatActionLogMessage } from '../utils/boardLayout.js';

interface CardsModalProps {
  deck: CardDeckType;
  onClose: () => void;
}

export const CardsModal: React.FC<CardsModalProps> = ({
  deck,
  onClose,
}) => {
  const isChance = deck === 'CHANCE';
  const cards = isChance ? CHANCE_CARDS : COMMUNITY_CHEST_CARDS;

  const getActionBadge = (card: CardDefinition) => {
    switch (card.action) {
      case 'COLLECT_MONEY':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">+{formatCurrency(card.amount || 0)}</span>;
      case 'PAY_MONEY':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/20 text-rose-300 border border-rose-500/30">-{formatCurrency(card.amount || 0)}</span>;
      case 'PAY_TO_PLAYERS':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/20 text-rose-300 border border-rose-500/30">各付 {formatCurrency(card.amount || 0)}</span>;
      case 'COLLECT_FROM_PLAYERS':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">每人收 {formatCurrency(card.amount || 0)}</span>;
      case 'GET_OUT_OF_JAIL_FREE':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/30">出狱许可证</span>;
      case 'GO_TO_JAIL':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-red-600/20 text-red-400 border border-red-500/30">立即进监狱</span>;
      case 'ADVANCE_TO':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-sky-500/20 text-sky-300 border border-sky-500/30">移动目标格</span>;
      case 'ADVANCE_NEAREST_AIRPORT':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-sky-500/20 text-sky-300 border border-sky-500/30">火车站</span>;
      case 'ADVANCE_NEAREST_UTILITY':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-teal-500/20 text-teal-300 border border-teal-500/30">公共事业</span>;
      case 'GO_BACK_SPACES':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-orange-500/20 text-orange-300 border border-orange-500/30">倒退 {card.steps} 格</span>;
      case 'PROPERTY_REPAIRS':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-purple-500/20 text-purple-300 border border-purple-500/30">物业修缮</span>;
      default:
        return null;
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isChance ? '机会卡片全览' : '命运卡片全览'}
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 md:p-6 animate-in fade-in duration-200"
    >
      <div className={`bg-slate-900 border rounded-3xl w-full max-w-2xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden ${
        isChance ? 'border-amber-500/50' : 'border-sky-500/50'
      }`}>
        {/* 顶部标题与关闭 */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between shrink-0 bg-slate-950/60">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">{isChance ? '🎴' : '🧰'}</span>
            <div>
              <h2 className={`text-base font-black tracking-wide ${isChance ? 'text-amber-300' : 'text-sky-300'}`}>
                {isChance ? '机会卡片全览 (共 16 张)' : '命运卡片全览 (共 16 张)'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {isChance ? '查看所有机会卡片内容与具体效果' : '查看所有命运卡片内容与具体效果'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭卡片一览"
            className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center text-sm font-bold transition border border-slate-700"
          >
            ✕
          </button>
        </div>

        {/* 卡片列表 */}
        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 md:grid-cols-2 gap-3 min-h-0 bg-slate-900/50">
          {cards.map((card, idx) => (
            <div
              key={card.id}
              className={`p-3 rounded-2xl border flex flex-col justify-between transition ${
                isChance
                  ? 'bg-amber-950/20 border-amber-500/30 hover:border-amber-500/60'
                  : 'bg-sky-950/20 border-sky-500/30 hover:border-sky-500/60'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 font-bold shrink-0">
                      #{idx + 1 < 10 ? `0${idx + 1}` : idx + 1}
                    </span>
                    <span className="font-extrabold text-xs text-slate-100 truncate">
                      {card.title}
                    </span>
                  </div>
                  {getActionBadge(card)}
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {formatActionLogMessage(card.description)}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* 底部关闭按钮 */}
        <div className="p-3 bg-slate-950/80 border-t border-slate-800 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className={`px-5 py-2 rounded-xl text-xs font-bold text-slate-950 shadow transition border ${
              isChance
                ? 'bg-amber-400 hover:bg-amber-300 border-amber-300'
                : 'bg-sky-400 hover:bg-sky-300 border-sky-300'
            }`}
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
};
