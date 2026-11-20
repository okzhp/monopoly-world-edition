import React, { useState, useEffect } from 'react';
import { DiceRollResult, PlayerState, TurnPhase } from '@monopoly/core';
import { getPlayerShortBadge } from '../utils/boardLayout.js';

interface DiceViewProps {
  lastRoll: DiceRollResult | null;
  currentPlayer: PlayerState;
  turnPhase: TurnPhase;
  mustRollAgain: boolean;
  consecutiveDoubles: number;
  onRollDice: () => void;
  onPayBail: () => void;
  onUseJailCard: () => void;
  onEndTurn: () => void;
  onOpenTrade?: () => void;
  allowTrading?: boolean;
  disabled: boolean;
  rolling?: boolean;
  countdown?: { seconds: number } | null;
  debtControls?: React.ReactNode;
  canMortgage?: boolean;
  canUnmortgage?: boolean;
  interactionMode?: 'MORTGAGE' | 'UNMORTGAGE' | null;
  onToggleMortgageMode?: () => void;
  onToggleUnmortgageMode?: () => void;
}

export const DiceView: React.FC<DiceViewProps> = ({
  lastRoll,
  currentPlayer,
  turnPhase,
  mustRollAgain,
  consecutiveDoubles,
  onRollDice,
  onPayBail,
  onUseJailCard,
  onEndTurn,
  onOpenTrade,
  allowTrading = true,
  disabled,
  rolling = false,
  countdown,
  debtControls,
  canMortgage = false,
  canUnmortgage = false,
  interactionMode = null,
  onToggleMortgageMode,
  onToggleUnmortgageMode,
}) => {
  const [preview, setPreview] = useState([1, 6]);
  useEffect(() => {
    if (!rolling) return;
    const timer = setInterval(() => setPreview(previous => [(previous[0] % 6) + 1, ((previous[1] + 1) % 6) + 1]), 70);
    return () => clearInterval(timer);
  }, [rolling]);
  const handleRollClick = () => { if (!disabled && !rolling) onRollDice(); };

  const isTurnStart = turnPhase === 'TURN_START';
  const isActionsAllowed = turnPhase === 'ACTIONS_ALLOWED';
  const isInJail = currentPlayer.inJail;

  return (
    <div data-testid="dice-panel" className="dice-panel bg-slate-900/90 backdrop-blur-md border border-slate-800 rounded-2xl p-3 shadow-xl flex flex-col items-center gap-2 w-full h-full min-h-0 overflow-y-auto">
      {/* 状态标题 */}
      <div className="relative flex items-center justify-between w-full border-b border-slate-800 pb-2">
        <div className="flex items-center gap-2">
          <span
            className="w-3.5 h-3.5 rounded-full inline-block shadow-sm"
            style={{ backgroundColor: currentPlayer.color }}
          />
          <span className="font-bold text-sm text-slate-200">
            P{getPlayerShortBadge(currentPlayer)}
          </span>
        </div>
        <span data-testid="thinking-countdown" role="timer" aria-label="思考剩余时间"
          className={`absolute top-0 left-1/2 -translate-x-1/2 text-xs leading-5 font-bold ${countdown && countdown.seconds <= 5 ? 'text-rose-300' : 'text-amber-200'}`}>
          {countdown ? `${countdown.seconds}s` : '不限时'}
        </span>
        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-400">
          {debtControls ? '负债筹资' : isInJail ? '⛓️ 监狱中' : isActionsAllowed ? '自由阶段' : '等待行动'}
        </span>
      </div>

      {/* 债务处理替代骰子，保持面板尺寸并让筹资操作留在地图上。 */}
      {debtControls || <div className="flex items-center justify-center gap-4 py-0">
        <DiceCube value={rolling ? preview[0] : lastRoll?.die1 ?? 1} rolling={rolling} />
        <DiceCube value={rolling ? preview[1] : lastRoll?.die2 ?? 1} rolling={rolling} alternate />
      </div>}

      {/* 点数总计与双数提示 */}
      {lastRoll && !rolling && !debtControls && (
        <div className="text-center">
          <span className="text-xs text-slate-400">
            总计点数：<strong className="text-base text-amber-400">{lastRoll.total}</strong>
          </span>
          {lastRoll.isDoubles && !isInJail && (
            <div className="text-xs font-bold text-emerald-400 animate-pulse mt-0.5">
              双数，可再掷一次（{consecutiveDoubles}/3）
            </div>
          )}
        </div>
      )}

      {/* 操作按钮区 */}
      <div className="w-full flex flex-col gap-2 mt-1">
        {isInJail && isTurnStart && (
          <div className="flex flex-col gap-1.5 p-2 rounded-xl bg-red-950/40 border border-red-900/50">
            <div className="text-xs text-red-300 font-medium text-center">
              已在狱中服刑 {currentPlayer.jailTurns} 回合（满3回合强制保释）
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={onPayBail}
                disabled={disabled || currentPlayer.cash < 500_000}
                className="px-2 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-slate-950 transition"
              >
                交保释金 ($50)
              </button>
              <button
                onClick={onUseJailCard}
                disabled={disabled || currentPlayer.getOutOfJailCards <= 0}
                className="px-2 py-1.5 text-xs font-semibold rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white transition"
              >
                用出狱卡 ({currentPlayer.getOutOfJailCards})
              </button>
            </div>
          </div>
        )}

        <div data-testid="mortgage-actions" className="flex flex-col gap-2 w-full">
          <button type="button" onClick={onToggleMortgageMode} disabled={disabled || !canMortgage}
            className={`w-full py-2 px-3 rounded-xl font-extrabold text-xs transition disabled:bg-slate-800 disabled:text-slate-500 disabled:border-slate-700 disabled:shadow-none disabled:cursor-not-allowed border ${interactionMode === 'MORTGAGE' ? 'bg-amber-500 text-slate-950 border-amber-300' : 'bg-rose-950/70 text-rose-300 border-rose-800/80 hover:bg-rose-900'}`}>
            {interactionMode === 'MORTGAGE' ? '取消抵押' : '抵押'}
          </button>
          <button type="button" onClick={onToggleUnmortgageMode} disabled={disabled || !canUnmortgage}
            className={`w-full py-2 px-3 rounded-xl font-extrabold text-xs transition disabled:bg-slate-800 disabled:text-slate-500 disabled:border-slate-700 disabled:shadow-none disabled:cursor-not-allowed border ${interactionMode === 'UNMORTGAGE' ? 'bg-sky-500 text-white border-sky-300' : 'bg-sky-950/70 text-sky-300 border-sky-800/80 hover:bg-sky-900'}`}>
            {interactionMode === 'UNMORTGAGE' ? '取消赎回' : '赎回'}
          </button>
          {interactionMode && <div className="text-[11px] font-bold text-amber-300 text-center">点击高亮地块执行{interactionMode === 'MORTGAGE' ? '抵押' : '赎回'}</div>}
        </div>

        {isTurnStart && (
          <button
            onClick={handleRollClick}
            disabled={disabled || rolling}
            className="w-full py-2.5 px-4 rounded-xl font-bold text-sm tracking-wide bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-500 text-slate-950 shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-yellow-400 active:scale-[0.98] transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            <span>🎲</span>
            <span>{rolling ? '摇骰子中…' : isInJail ? '投骰脱身 (需双数)' : '掷骰子移动'}</span>
          </button>
        )}

        {isActionsAllowed && (
          <div className="flex flex-col gap-2 w-full">
            {allowTrading && onOpenTrade && (
              <button
                type="button"
                onClick={onOpenTrade}
                disabled={disabled}
                className="w-full py-2 px-4 rounded-xl font-bold text-xs bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 transition shadow flex items-center justify-center gap-1.5 active:scale-[0.98] disabled:opacity-50"
              >
                <span>🤝</span>
                <span>发起自由交易...</span>
              </button>
            )}


            <button
              onClick={onEndTurn}
              disabled={disabled}
              className={`w-full py-2.5 px-4 rounded-xl font-bold text-sm shadow-lg active:scale-[0.98] transition disabled:opacity-50 flex items-center justify-center gap-2 ${
                mustRollAgain
                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-amber-500/20 animate-pulse'
                  : 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-600/20'
              }`}
            >
              <span>{mustRollAgain ? '🎲' : '⏩'}</span>
              <span>{mustRollAgain ? '投出双数！继续掷骰' : '结束本回合'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * 3D 风格六面骰子单体
 */
const DiceCube: React.FC<{ value: number; rolling: boolean; alternate?: boolean }> = ({ value, rolling, alternate }) => {
  // 六面骰子点数坐标布局 (9宫格)
  const dotPositions: Record<number, number[]> = {
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8],
  };

  const activeDots = dotPositions[value] || [4];

  return (
    <div
      data-testid="dice-cube" data-value={value} data-rolling={rolling}
      className={`w-14 h-14 rounded-xl bg-gradient-to-br from-slate-100 to-slate-300 p-2 shadow-md border-2 border-slate-300 flex items-center justify-center transition-transform ${
        rolling ? (alternate ? 'dice-tumble dice-tumble-alternate' : 'dice-tumble') : 'dice-settled'
      }`}
    >
      <div className="grid grid-cols-3 grid-rows-3 w-full h-full gap-1">
        {Array.from({ length: 9 }).map((_, idx) => (
          <div key={idx} className="flex items-center justify-center">
            {activeDots.includes(idx) && (
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  value === 1 ? 'bg-red-600' : 'bg-slate-900'
                } shadow-inner`}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
