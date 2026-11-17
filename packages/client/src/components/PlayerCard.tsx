import React from 'react';
import { PlayerState, TileRuntimeState, MonopolyEngine, getTile } from '@monopoly/core';
import { COLOR_GROUP_PALETTE, formatCurrency, formatFullCurrency } from '../utils/boardLayout.js';

interface PlayerCardProps {
  player: PlayerState;
  isCurrentTurn: boolean;
  tiles: readonly TileRuntimeState[];
  engine: MonopolyEngine;
  onSelectProperty: (tileId: number) => void;
  onInitiateTrade?: (playerId: string) => void;
}

export const PlayerCard: React.FC<PlayerCardProps> = ({
  player,
  isCurrentTurn,
  tiles,
  engine,
  onSelectProperty,
  onInitiateTrade,
}) => {
  const totalAsset = engine.calculateTotalAsset(player);

  return (
    <div
      className={`rounded-2xl p-3.5 border transition-all duration-300 relative ${
        player.isBankrupt
          ? 'bg-slate-950/40 border-slate-900 opacity-50 grayscale'
          : isCurrentTurn
          ? 'bg-slate-900 border-amber-500/80 shadow-lg shadow-amber-500/10 scale-[1.01]'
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
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <div
            className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-black shadow-md"
            style={{ backgroundColor: player.color }}
          >
            {player.name.slice(0, 1)}
          </div>
          <div>
            <div className="font-bold text-xs text-slate-100 flex items-center gap-1.5">
              <span>{player.name}</span>
              <span className="text-[10px] px-1 py-0.5 rounded bg-slate-800 text-slate-400">
                {player.isAI ? 'AI' : '玩家'}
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
                <span>位置: 格 {player.position} ({getTile(player.position).name})</span>
              )}
            </div>
          </div>
        </div>

        {/* 现金看板 */}
        <div className="text-right">
          <div className="text-[10px] text-slate-400">现金余额</div>
          <div className="font-extrabold text-sm text-emerald-400">
            {formatCurrency(player.cash)}
          </div>
        </div>
      </div>

      {/* 资产与出狱卡概览 */}
      <div className="flex items-center justify-between text-[11px] py-1.5 px-2 rounded-lg bg-slate-950/40 border border-slate-800/60 mb-2">
        <div className="text-slate-400">
          净资产：<span className="text-slate-200 font-bold">{formatCurrency(totalAsset)}</span>
        </div>
        {player.getOutOfJailCards > 0 && (
          <div className="text-sky-400 font-semibold text-[10px]">
            🎫 出狱卡 x{player.getOutOfJailCards}
          </div>
        )}
      </div>

      {/* 地契卡包 */}
      <div>
        <div className="text-[10px] text-slate-400 mb-1 flex justify-between">
          <span>地契资产 ({player.properties.length} 处)</span>
        </div>

        {player.properties.length === 0 ? (
          <div className="text-[10px] text-slate-600 italic py-1">暂无地产</div>
        ) : (
          <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto pr-1">
            {player.properties.map((tileId) => {
              const def = getTile(tileId);
              const runtime = tiles[tileId];
              const palette = def.colorGroup ? COLOR_GROUP_PALETTE[def.colorGroup] : null;

              return (
                <button
                  key={tileId}
                  onClick={() => onSelectProperty(tileId)}
                  className={`text-[10px] px-1.5 py-0.5 rounded flex items-center gap-1 border transition hover:scale-105 active:scale-95 ${
                    runtime.isMortgaged
                      ? 'bg-slate-900 border-rose-900/60 text-rose-400 line-through'
                      : 'bg-slate-800/90 border-slate-700 text-slate-200'
                  }`}
                  title={`${def.name} - 点击查看详情`}
                >
                  {palette && (
                    <span
                      className="w-1.5 h-3 rounded-[1px] inline-block"
                      style={{ backgroundColor: palette.bg }}
                    />
                  )}
                  <span>{def.name}</span>
                  {runtime.houses === 5 && <span className="text-amber-400">🏛️</span>}
                  {runtime.houses > 0 && runtime.houses < 5 && (
                    <span className="text-emerald-400">🏠{runtime.houses}</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
