import React, { useState, useRef, useEffect } from 'react';
import { DiceRollResult, PlayerState, TurnPhase } from '@monopoly/core';
import { soundFx } from '../utils/audio.js';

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
}) => {
  const [isRollingAnim, setIsRollingAnim] = useState<boolean>(false);
  const rollTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (rollTimerRef.current) clearTimeout(rollTimerRef.current);
    };
  }, []);

  const handleRollClick = () => {
    if (disabled) return;
    setIsRollingAnim(true);
    soundFx.playDiceRoll();
    if (rollTimerRef.current) clearTimeout(rollTimerRef.current);
    rollTimerRef.current = setTimeout(() => {
      setIsRollingAnim(false);
      onRollDice();
    }, 450);
  };

  const isTurnStart = turnPhase === 'TURN_START';
  const isActionsAllowed = turnPhase === 'ACTIONS_ALLOWED';
  const isInJail = currentPlayer.inJail;

  return (
    <div className="bg-slate-900/90 backdrop-blur-md border border-slate-800 rounded-2xl p-4 shadow-xl flex flex-col items-center gap-3 w-full max-w-sm">
      {/* 状态标题 */}
      <div className="flex items-center justify-between w-full border-b border-slate-800 pb-2">
        <div className="flex items-center gap-2">
          <span
            className="w-3.5 h-3.5 rounded-full inline-block shadow-sm"
            style={{ backgroundColor: currentPlayer.color }}
          />
          <span className="font-bold text-sm text-slate-200">
            {currentPlayer.name} {currentPlayer.isAI ? '(电脑AI)' : '(人类玩家)'}
          </span>
        </div>
        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-400">
          {isInJail ? '⛓️ 监狱中' : isActionsAllowed ? '自由阶段' : '等待行动'}
        </span>
      </div>

      {/* 骰子视觉渲染 */}
      <div className="flex items-center justify-center gap-4 py-2">
        <DiceCube value={lastRoll?.die1 ?? 1} rolling={isRollingAnim} />
        <DiceCube value={lastRoll?.die2 ?? 1} rolling={isRollingAnim} />
      </div>

      {/* 点数总计与双数提示 */}
      {lastRoll && (
        <div className="text-center">
          <span className="text-xs text-slate-400">
            总计点数：<strong className="text-base text-amber-400">{lastRoll.total}</strong>
          </span>
          {lastRoll.isDoubles && !isInJail && (
            <div className="text-xs font-bold text-emerald-400 animate-pulse mt-0.5">
              🎉 掷出双数！获得再次掷骰资格！(连掷: {consecutiveDoubles}/3)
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
                交保释金 (¥50万)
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

        {isTurnStart && (
          <button
            onClick={handleRollClick}
            disabled={disabled || isRollingAnim}
            className="w-full py-2.5 px-4 rounded-xl font-bold text-sm tracking-wide bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-500 text-slate-950 shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-yellow-400 active:scale-[0.98] transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            <span>🎲</span>
            <span>{isInJail ? '投骰脱身 (需双数)' : '掷骰子移动'}</span>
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
const DiceCube: React.FC<{ value: number; rolling: boolean }> = ({ value, rolling }) => {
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
      className={`w-14 h-14 rounded-xl bg-gradient-to-br from-slate-100 to-slate-300 p-2 shadow-md border-2 border-slate-300 flex items-center justify-center transition-transform ${
        rolling ? 'animate-spin scale-110' : 'hover:scale-105'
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
