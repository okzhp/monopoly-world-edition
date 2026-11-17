import React from 'react';
import { PlayerState, TileDefinition, getTile } from '@monopoly/core';
import { COLOR_GROUP_PALETTE, formatFullCurrency } from '../utils/boardLayout.js';

interface BuyDecisionModalProps {
  tileId: number;
  player: PlayerState;
  onBuy: () => void;
  onPass: () => void;
  disabled?: boolean;
}

export const BuyDecisionModal: React.FC<BuyDecisionModalProps> = ({
  tileId,
  player,
  onBuy,
  onPass,
  disabled,
}) => {
  const tile = getTile(tileId);
  const palette = tile.colorGroup ? COLOR_GROUP_PALETTE[tile.colorGroup] : null;
  const price = tile.price || 0;
  const canAfford = player.cash >= price;

  return (
    <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl flex flex-col">
        {/* 卡片顶部色带 */}
        <div
          className="p-4 text-center relative"
          style={{
            backgroundColor: palette?.bg || '#334155',
            color: palette?.text || '#ffffff',
          }}
        >
          <div className="text-xs uppercase tracking-wider font-semibold opacity-85">
            {tile.type === 'PROPERTY' ? '世界城市地产' : tile.type === 'AIRPORT' ? '跨洲机场枢纽' : '公用设施'}
          </div>
          <h2 className="text-2xl font-black mt-0.5">{tile.name}</h2>
          <div className="text-xs font-medium opacity-80">{tile.nameEn}</div>
        </div>

        {/* 详情主体 */}
        <div className="p-5 flex flex-col gap-4 text-slate-200">
          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-800/60 border border-slate-700/50">
            <div>
              <span className="text-xs text-slate-400 block">土地购买价格</span>
              <span className="text-xl font-black text-amber-400">
                {formatFullCurrency(price)}
              </span>
            </div>
            <div className="text-right">
              <span className="text-xs text-slate-400 block">您的当前现金</span>
              <span className={`text-base font-bold ${canAfford ? 'text-emerald-400' : 'text-red-400'}`}>
                {formatFullCurrency(player.cash)}
              </span>
            </div>
          </div>

          {/* 租金收益阶梯预估 */}
          {tile.type === 'PROPERTY' && tile.rentTiers && (
            <div className="text-xs space-y-1.5 bg-slate-950/40 p-3 rounded-xl border border-slate-800">
              <div className="font-semibold text-slate-300 mb-1">预期租金收益阶梯：</div>
              <div className="flex justify-between text-slate-400">
                <span>基础空地租金：</span>
                <span className="text-slate-200 font-medium">{formatFullCurrency(tile.rentTiers[0])}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>同色组集齐（空地翻倍）：</span>
                <span className="text-emerald-400 font-medium">{formatFullCurrency(tile.rentTiers[0] * 2)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>建造 1 ~ 4 栋房屋：</span>
                <span className="text-slate-200 font-medium">
                  {formatFullCurrency(tile.rentTiers[1])} ~ {formatFullCurrency(tile.rentTiers[4])}
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>地标大厦 (Hotel) 封顶：</span>
                <span className="text-amber-400 font-bold">{formatFullCurrency(tile.rentTiers[5])}</span>
              </div>
            </div>
          )}

          {tile.type === 'AIRPORT' && (
            <div className="text-xs bg-slate-950/40 p-3 rounded-xl border border-slate-800 text-slate-300">
              ✈️ 拥有 1/2/3/4 座机场时，递增收取 ¥25万 / ¥50万 / ¥100万 / ¥200万 租金。
            </div>
          )}

          {tile.type === 'UTILITY' && (
            <div className="text-xs bg-slate-950/40 p-3 rounded-xl border border-slate-800 text-slate-300">
              ⚡ 拥有 1 处收取骰子点数 × 40,000；拥有 2 处收取骰子点数 × 100,000。
            </div>
          )}

          {!canAfford && (
            <div className="text-xs text-rose-400 bg-rose-950/30 p-2.5 rounded-lg border border-rose-900/40">
              ⚠️ 当前现金不足！您可以先抵押名下其他地产筹措资金，或选择放弃购买（将触发公开拍卖）。
            </div>
          )}

          {/* 操作按钮 */}
          <div className="grid grid-cols-2 gap-3 pt-2">
            <button
              onClick={onPass}
              disabled={disabled}
              className="py-2.5 px-4 rounded-xl font-bold text-sm bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-300 transition"
            >
              放弃购买 (触发公开拍卖)
            </button>
            <button
              onClick={onBuy}
              disabled={disabled || !canAfford}
              className="py-2.5 px-4 rounded-xl font-bold text-sm bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-400 hover:to-green-500 active:scale-95 text-slate-950 shadow-lg shadow-emerald-500/20 disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              立即购买
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
