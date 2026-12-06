import {ModelDice} from './ModelDice.js';
import React from 'react';
import { DEFAULT_GAME_CONFIG, DiceRollResult, PlayerState, TurnPhase } from '@monopoly/core';
import { formatCurrency } from '../utils/boardLayout.js';
import { useDiceHaptics } from '../utils/diceHaptics.js';

interface DiceViewProps {
  bailCost?: number;
  lastRoll: DiceRollResult | null;
  currentPlayer: PlayerState;
  turnPhase: TurnPhase;
  mustRollAgain: boolean;
  onRollDice: () => void;
  onPayBail: () => void;
  onUseJailCard: () => void;
  onEndTurn: () => void;
  onOpenTrade?: () => void;
  allowTrading?: boolean;
  disabled: boolean;
  rolling?: boolean;
  vibrateOnRoll?: boolean;
  paused?: boolean;
  mobile?: boolean;
  countdown?: { seconds: number } | null;
  decisionControls?: React.ReactNode;
  managedControls?: React.ReactNode;
  canMortgage?: boolean;
  canUnmortgage?: boolean;
  interactionMode?: 'MORTGAGE' | 'UNMORTGAGE' | null;
  onToggleMortgageMode?: () => void;
  onToggleUnmortgageMode?: () => void;
}

export const DiceView: React.FC<DiceViewProps> = ({
  bailCost = DEFAULT_GAME_CONFIG.bailCost,
  lastRoll,
  currentPlayer,
  turnPhase,
  mustRollAgain,
  onRollDice,
  onPayBail,
  onUseJailCard,
  onEndTurn,
  onOpenTrade,
  allowTrading = true,
  disabled,
  rolling = false,
  vibrateOnRoll = false,
  paused = false,
  mobile = false,
  countdown,
  decisionControls,
  managedControls,
  canMortgage = false,
  canUnmortgage = false,
  interactionMode = null,
  onToggleMortgageMode,
  onToggleUnmortgageMode,
}) => {
  useDiceHaptics(rolling, paused, vibrateOnRoll);
  const isTurnStart = turnPhase === 'TURN_START';
  const isActionsAllowed = turnPhase === 'ACTIONS_ALLOWED';
  const isInJail = currentPlayer.inJail;
  const canRoll = !disabled && !rolling && !paused && !decisionControls && !interactionMode &&
    (isTurnStart || (isActionsAllowed && mustRollAgain));
  const handleRollClick = () => { if (canRoll) onRollDice(); };
  const canEndTurn = !decisionControls && isActionsAllowed && !mustRollAgain;
  const canUseActions = !disabled && !paused && !rolling;
  const showEndTurn = canEndTurn && (!mobile || canUseActions);
  const showMortgage = canUseActions && canMortgage;
  const showUnmortgage = canUseActions && canUnmortgage;
  const showTrade = !mobile && allowTrading && onOpenTrade && isActionsAllowed && !decisionControls;
  const interactionHint = interactionMode && !disabled && !decisionControls && (
    <span className="text-[11px] font-bold text-amber-300 text-center animate-pulse">
      点击高亮地块执行{interactionMode === 'MORTGAGE' ? '抵押' : '赎回'}
    </span>
  );

  return (
    <div data-testid="dice-panel" className="dice-panel bg-slate-900/90 backdrop-blur-md border border-slate-800 rounded-2xl p-2.5 shadow-xl flex flex-col items-center gap-1.5 w-full h-full min-h-0 overflow-hidden">
      <div className="operation-timer-slot">{countdown && <span data-testid="thinking-countdown" role="timer" aria-label="思考剩余时间"
        className={countdown.seconds <= 5 ? 'operation-countdown text-rose-300' : 'operation-countdown'}>
        {countdown.seconds}s
      </span>}</div>

      <div data-testid="dice-visual-area" className="flex-1 min-h-0 w-full flex flex-col items-center pb-0.5 gap-1">
        {/* 债务处理替代骰子，保持面板尺寸并让筹资操作留在地图上 */}
        {decisionControls ? <div className="operation-decision-controls">{decisionControls}</div> : (
          <div data-testid="dice-cubes-wrapper" className="flex items-center justify-center">
            <button type="button" aria-label={isInJail ? '点击左骰子投双数出狱' : '点击左骰子掷骰'} onClick={handleRollClick} disabled={!canRoll}
              className="dice-roll-target rounded-xl enabled:cursor-pointer disabled:cursor-default transition enabled:hover:brightness-110 enabled:active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300">
              <DiceCube value={lastRoll?.die1 ?? 1} rolling={rolling} paused={paused} compact={isInJail&&isTurnStart} />
            </button>
            <button type="button" aria-label={isInJail ? '点击右骰子投双数出狱' : '点击右骰子掷骰'} onClick={handleRollClick} disabled={!canRoll}
              className="dice-roll-target rounded-xl enabled:cursor-pointer disabled:cursor-default transition enabled:hover:brightness-110 enabled:active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300">
              <DiceCube value={lastRoll?.die2 ?? 1} rolling={rolling} paused={paused} compact={isInJail&&isTurnStart} alternate />
            </button>
          </div>
        )}

        {/* 点数常驻占位，避免投骰时跳动。 */}
        {!decisionControls && (
          <div className="dice-result h-6 text-center flex items-center justify-center gap-2 w-full shrink-0 py-0.5">
            {mobile && interactionHint ? interactionHint : lastRoll && !rolling ? (
              <>
                <span className="text-xs text-slate-300">
                  总计：<strong className="text-base text-amber-400">{lastRoll.total}</strong>
                </span>
              </>
            ) : (
              <span className="text-xs opacity-0 select-none pointer-events-none" aria-hidden="true">
                总计：0
              </span>
            )}
          </div>
        )}

      </div>

      {/* 操作按钮区 */}
      {(!mobile || !decisionControls) && <div className="dice-controls w-full flex flex-col gap-1.5 shrink-0">
        {!mobile && isInJail && isTurnStart && !decisionControls &&
          <JailActions player={currentPlayer} bailCost={bailCost} disabled={disabled} onPayBail={onPayBail} onUseJailCard={onUseJailCard}/>}

        {(mobile || showEndTurn || showMortgage || showUnmortgage || showTrade) &&
          <div className="turn-action-row" aria-label="回合操作">
            {showEndTurn && <button type="button" onClick={onEndTurn} disabled={!canUseActions}
              className="end-turn-button rounded-xl font-bold text-xs bg-blue-600 hover:bg-blue-500 text-white shadow-lg active:scale-[0.98] transition disabled:opacity-50">
              结束回合
            </button>}
            {showMortgage && <button type="button" data-testid="mortgage-action" onClick={onToggleMortgageMode}
              aria-pressed={interactionMode === 'MORTGAGE'} className="hud-secondary-button w-full py-1.5 px-3 rounded-xl font-extrabold text-xs transition border">
              {interactionMode === 'MORTGAGE' ? '取消抵押' : '抵押'}
            </button>}
            {showUnmortgage && <button type="button" data-testid="redeem-action" onClick={onToggleUnmortgageMode}
              aria-pressed={interactionMode === 'UNMORTGAGE'} className="hud-secondary-button w-full py-1.5 px-3 rounded-xl font-extrabold text-xs transition border">
              {interactionMode === 'UNMORTGAGE' ? '取消赎回' : '赎回'}
            </button>}
            {showTrade && <button type="button" onClick={onOpenTrade} disabled={disabled} title="发起自由交易"
              className="hud-secondary-button rounded-xl font-bold text-xs border transition shadow active:scale-[0.98]">
              交易
            </button>}
          </div>}

        {!mobile && interactionHint}
        {managedControls}
      </div>}
    </div>
  );
};

export function JailActions({ player, bailCost, disabled, onPayBail, onUseJailCard }: {
  player: PlayerState; bailCost: number; disabled: boolean; onPayBail: () => void; onUseJailCard: () => void;
}) {
  return <div title="服刑满3回合强制保释" className="jail-options grid grid-cols-2 gap-1.5 p-0.5 rounded-xl border w-full shrink-0">
    <div className="sr-only">已在狱中服刑 {player.jailTurns} 回合（满3回合强制保释）</div>
    <button type="button" onClick={onPayBail} disabled={disabled || player.cash < bailCost}
      className="hud-secondary-button px-2 py-0.5 text-[10px] font-semibold rounded-lg transition">
      交保释金 ({formatCurrency(bailCost)})
    </button>
    <button type="button" onClick={onUseJailCard} disabled={disabled || player.getOutOfJailCards <= 0}
      className="hud-secondary-button px-2 py-0.5 text-[10px] font-semibold rounded-lg transition">
      用出狱卡 ({player.getOutOfJailCards})
    </button>
  </div>;
}

/**
 * 3D 风格六面骰子单体
 */
const DiceCube = ModelDice;
