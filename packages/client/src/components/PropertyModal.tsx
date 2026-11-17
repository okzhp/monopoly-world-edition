import React from 'react';
import { TileRuntimeState, PlayerState, MonopolyEngine, getTile, getColorGroupTiles } from '@monopoly/core';
import { COLOR_GROUP_PALETTE, formatFullCurrency } from '../utils/boardLayout.js';

interface PropertyModalProps {
  tileId: number;
  tiles: readonly TileRuntimeState[];
  players: readonly PlayerState[];
  currentPlayerId: string;
  engine: MonopolyEngine;
  onClose: () => void;
  onBuildHouse: (tileId: number) => void;
  onSellHouse: (tileId: number) => void;
  onMortgage: (tileId: number) => void;
  onUnmortgage: (tileId: number) => void;
}

export const PropertyModal: React.FC<PropertyModalProps> = ({
  tileId,
  tiles,
  players,
  currentPlayerId,
  engine,
  onClose,
  onBuildHouse,
  onSellHouse,
  onMortgage,
  onUnmortgage,
}) => {
  const def = getTile(tileId);
  const runtime = tiles[tileId];
  const palette = def.colorGroup ? COLOR_GROUP_PALETTE[def.colorGroup] : null;

  const owner = runtime.ownerId ? players.find((p) => p.id === runtime.ownerId) : null;
  const isOwner = runtime.ownerId === currentPlayerId;
  const isActionsPhase = engine.getTurnPhase() === 'ACTIONS_ALLOWED' || engine.getTurnPhase() === 'AWAITING_BUY_DECISION';

  const canBuildCheck = isOwner ? engine.canBuildHouse(currentPlayerId, tileId) : { success: false, message: '非拥有者' };
  const canSellCheck = isOwner ? engine.canSellHouse(currentPlayerId, tileId) : { success: false, message: '非拥有者' };
  const canMortCheck = isOwner ? engine.canMortgageProperty(currentPlayerId, tileId) : { success: false, message: '非拥有者' };
  const canUnmortCheck = isOwner ? engine.canUnmortgageProperty(currentPlayerId, tileId) : { success: false, message: '非拥有者' };

  // 同色组拥有统计
  const groupTiles = def.colorGroup ? getColorGroupTiles(def.colorGroup) : [];
  const ownedInGroup = groupTiles.filter((t) => tiles[t.id].ownerId === runtime.ownerId).length;

  return (
    <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl flex flex-col">
        {/* 卡片头部色条 */}
        <div
          className="p-4 text-center relative"
          style={{
            backgroundColor: palette?.bg || '#334155',
            color: palette?.text || '#ffffff',
          }}
        >
          <button
            onClick={onClose}
            className="absolute top-3 right-3 w-7 h-7 rounded-full bg-black/20 hover:bg-black/40 flex items-center justify-center text-sm font-bold transition"
          >
            ✕
          </button>
          <div className="text-[11px] font-semibold tracking-widest uppercase opacity-85">
            {def.type === 'PROPERTY' ? '世界城市地产契约' : def.type === 'AIRPORT' ? '跨洲机场交通枢纽' : '公用设施'}
          </div>
          <h2 className="text-2xl font-black mt-0.5">{def.name}</h2>
          <div className="text-xs font-medium opacity-80">{def.nameEn}</div>
        </div>

        {/* 地契属性主体 */}
        <div className="p-4 flex flex-col gap-3 text-slate-200">
          {/* 所有权与状态 */}
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-800/60 border border-slate-700/60 text-xs">
            <div>
              <span className="text-slate-400 block text-[10px]">当前所有权</span>
              <div className="flex items-center gap-1.5 mt-0.5">
                {owner ? (
                  <>
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: owner.color }} />
                    <span className="font-bold text-slate-200">{owner.name}</span>
                  </>
                ) : (
                  <span className="font-semibold text-amber-400">尚未出售 (无主土地)</span>
                )}
              </div>
            </div>

            <div className="text-right">
              <span className="text-slate-400 block text-[10px]">建筑/抵押状态</span>
              <span className="font-bold text-slate-200">
                {runtime.isMortgaged ? (
                  <span className="text-rose-400">抵押中</span>
                ) : runtime.houses === 5 ? (
                  <span className="text-amber-400">地标大厦 🏛️</span>
                ) : runtime.houses > 0 ? (
                  <span className="text-emerald-400">{runtime.houses} 栋房屋 🏠</span>
                ) : (
                  '空地'
                )}
              </span>
            </div>
          </div>

          {/* 租金列表 (PROPERTY) */}
          {def.type === 'PROPERTY' && def.rentTiers && (
            <div className="text-xs rounded-xl bg-slate-950/40 p-3 border border-slate-800 space-y-1">
              <div className="flex justify-between py-0.5 border-b border-slate-800 text-slate-400 font-semibold">
                <span>地产等级</span>
                <span>应收租金</span>
              </div>
              <div className="flex justify-between py-0.5 text-slate-300">
                <span>基础空地</span>
                <span>{formatFullCurrency(def.rentTiers[0])}</span>
              </div>
              <div className="flex justify-between py-0.5 text-emerald-400">
                <span>集齐同色组 (空地翻倍)</span>
                <span>{formatFullCurrency(def.rentTiers[0] * 2)}</span>
              </div>
              <div className="flex justify-between py-0.5 text-slate-300">
                <span>加盖 1 栋房屋</span>
                <span>{formatFullCurrency(def.rentTiers[1])}</span>
              </div>
              <div className="flex justify-between py-0.5 text-slate-300">
                <span>加盖 2 栋房屋</span>
                <span>{formatFullCurrency(def.rentTiers[2])}</span>
              </div>
              <div className="flex justify-between py-0.5 text-slate-300">
                <span>加盖 3 栋房屋</span>
                <span>{formatFullCurrency(def.rentTiers[3])}</span>
              </div>
              <div className="flex justify-between py-0.5 text-slate-300">
                <span>加盖 4 栋房屋</span>
                <span>{formatFullCurrency(def.rentTiers[4])}</span>
              </div>
              <div className="flex justify-between py-0.5 text-amber-400 font-bold">
                <span>升级地标大厦 (Hotel)</span>
                <span>{formatFullCurrency(def.rentTiers[5])}</span>
              </div>
            </div>
          )}

          {/* 建筑成本与抵押说明 */}
          <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400 bg-slate-800/40 p-2.5 rounded-xl border border-slate-800">
            {def.houseCost && (
              <div>
                单栋建造成本：<strong className="text-slate-200">{formatFullCurrency(def.houseCost)}</strong>
              </div>
            )}
            {def.mortgageValue && (
              <div>
                抵押贷款价值：<strong className="text-slate-200">{formatFullCurrency(def.mortgageValue)}</strong>
              </div>
            )}
            {def.colorGroup && (
              <div className="col-span-2">
                同色组集齐进度：
                <strong className="text-slate-200">
                  {ownedInGroup} / {groupTiles.length} 块
                </strong>
                {ownedInGroup === groupTiles.length && (
                  <span className="text-emerald-400 ml-1 font-bold">（已全部集齐！）</span>
                )}
              </div>
            )}
          </div>

          {/* 拥有者快捷操作面板 */}
          {isOwner && (
            <div className="pt-2 border-t border-slate-800 flex flex-col gap-2">
              <span className="text-[11px] font-bold text-slate-400">拥有者管理操作：</span>

              {/* 建房与卖房 */}
              {def.type === 'PROPERTY' && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => onBuildHouse(tileId)}
                    disabled={!canBuildCheck.success}
                    title={canBuildCheck.message}
                    className="py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-30 text-slate-950 font-bold text-xs transition"
                  >
                    加盖房屋 (+{def.houseCost ? formatFullCurrency(def.houseCost) : ''})
                  </button>
                  <button
                    onClick={() => onSellHouse(tileId)}
                    disabled={!canSellCheck.success}
                    title={canSellCheck.message}
                    className="py-1.5 px-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-30 text-slate-950 font-bold text-xs transition"
                  >
                    变卖房屋 (回笼 50%)
                  </button>
                </div>
              )}

              {/* 抵押与赎回 */}
              <div className="grid grid-cols-2 gap-2">
                {!runtime.isMortgaged ? (
                  <button
                    onClick={() => onMortgage(tileId)}
                    disabled={!canMortCheck.success}
                    title={canMortCheck.message}
                    className="py-1.5 px-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-30 text-white font-bold text-xs transition col-span-2"
                  >
                    抵押贷款 (+{def.mortgageValue ? formatFullCurrency(def.mortgageValue) : ''})
                  </button>
                ) : (
                  <button
                    onClick={() => onUnmortgage(tileId)}
                    disabled={!canUnmortCheck.success}
                    title={canUnmortCheck.message}
                    className="py-1.5 px-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-30 text-white font-bold text-xs transition col-span-2"
                  >
                    赎回解抵押 (-
                    {def.mortgageValue ? formatFullCurrency(Math.floor(def.mortgageValue * 1.1)) : ''}
                    )
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 关闭按钮 */}
          <button
            onClick={onClose}
            className="w-full mt-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition"
          >
            返回棋盘
          </button>
        </div>
      </div>
    </div>
  );
};
