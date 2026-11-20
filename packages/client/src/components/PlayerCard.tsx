import React from 'react';
import { PlayerState, TileRuntimeState, MonopolyEngine, getTile } from '@monopoly/core';
import { formatCurrency, getPlayerShortBadge } from '../utils/boardLayout.js';

interface PlayerCardProps {
  player: PlayerState;
  isCurrentTurn: boolean;
  tiles: readonly TileRuntimeState[];
  engine: MonopolyEngine;
  onSelectProperty?: (tileId: number) => void;
  onInitiateTrade?: (playerId: string) => void;
  pendingDebtAmount?: number;
}

export const PlayerCard: React.FC<PlayerCardProps> = ({
  player,
  isCurrentTurn,
  engine,
  onInitiateTrade,
  pendingDebtAmount = 0,
}) => {
  const totalAsset = engine.calculateTotalAsset(player) - pendingDebtAmount;

  return (
    <div
      data-player-id={player.id}
      className={`rounded-2xl p-3 border transition-all duration-300 relative h-full min-h-0 flex flex-col ${
        player.isBankrupt
          ? 'bg-slate-950/40 border-slate-900 opacity-50 grayscale'
          : isCurrentTurn
          ? 'bg-slate-900 border-amber-500/80 shadow-lg shadow-amber-500/10'
          : 'bg-slate-900/70 border-slate-800/80 hover:border-slate-700'
      }`}
    >
      {/* 行动中光晕角标 */}
      {isCurrentTurn && !player.isBankrupt && (
        <span className="absolute -top-2.5 right-3 px-2 py-0.5 rounded-full text-[10px] font-black bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 shadow">
          当前行动中
        </span>
      )}

      {/* 头部：玩家信息 */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div
            className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-black shadow-md shrink-0"
            style={{ backgroundColor: player.color }}
          >
            P{getPlayerShortBadge(player)}
          </div>
          <div>
            <div className="font-bold text-xs text-slate-100 flex items-center gap-1.5">
              {player.teamId && <span className="text-[10px] px-1 py-0.5 rounded bg-amber-500/15 text-amber-300">{player.teamId} 队</span>}
              <span className="text-[10px] px-1 py-0.2 rounded bg-slate-800 text-slate-400">
                {player.isAI ? 'AI' : '人类'}
              </span>
              {!isCurrentTurn && !player.isBankrupt && onInitiateTrade && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onInitiateTrade(player.id);
                  }}
                  className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800/80 hover:bg-amber-500 hover:text-slate-950 text-amber-400 font-bold transition border border-slate-700/80 active:scale-95"
                  title={`与 ${player.name} 发起交易`}
                >
                  🤝 交易
                </button>
              )}
            </div>
            <div className="text-[10px] text-slate-400">
              {player.isBankrupt ? (
                <span className="text-rose-400 font-bold">已淘汰破产</span>
              ) : player.inJail ? (
                <span className="text-amber-400">⛓️ 服刑第 {player.jailTurns} 回合</span>
              ) : (
                <span>位置: {getTile(player.position).name}</span>
              )}
            </div>
          </div>
        </div>

        {player.getOutOfJailCards > 0 && (
          <span className="text-sky-400 font-semibold text-[10px] px-1.5 py-0.5 rounded bg-sky-950/40 border border-sky-800/50">
            🎫 出狱卡 x{player.getOutOfJailCards}
          </span>
        )}
      </div>

      {/* 需求 10：主要展示现金余额、净资产，两个信息加大展示 */}
      <div className="player-asset-grid grid grid-cols-2 gap-2 mt-2.5 flex-1 min-h-0">
        <div className="bg-slate-950/70 rounded-xl p-2.5 border border-slate-800 text-center flex flex-col justify-center">
          <span className="text-[11px] font-bold text-slate-400">现金余额</span>
          <span className={`font-black text-xl ${player.cash < pendingDebtAmount ? 'text-rose-400' : 'text-emerald-400'} mt-0.5 tracking-tight`}>
            {formatCurrency(player.cash - pendingDebtAmount)}
          </span>
        </div>
        <div className="bg-slate-950/70 rounded-xl p-2.5 border border-slate-800 text-center flex flex-col justify-center">
          <span className="text-[11px] font-bold text-slate-400">净资产</span>
          <span className="font-black text-xl text-amber-300 mt-0.5 tracking-tight">
            {formatCurrency(totalAsset)}
          </span>
        </div>
      </div>
    </div>
  );
};
