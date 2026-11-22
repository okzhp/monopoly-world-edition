import React from 'react';
import { PlayerState, getTile, calculateMortgageValue } from '@monopoly/core';
import { COLOR_GROUP_PALETTE, formatCurrency } from '../utils/boardLayout.js';

interface BuyDecisionModalProps {
  tileId: number;
  player: PlayerState;
  onBuy: () => void;
  onPass: () => void;
  disabled?: boolean;
  isAuctionEnabled?: boolean;
}

// 绿色立体小房子 SVG (与 PropertyModal 保持 100% 一致)
const GreenHouseIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" className="inline-block shrink-0 drop-shadow-sm" fill="none">
    {/* 三角屋顶 */}
    <path d="M12 2.5L2 11.5H5V21H19V11.5H22L12 2.5Z" fill="#16a34a" stroke="#14532d" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M12 4.2L4.5 11H6.5V19.5H17.5V11H19.5L12 4.2Z" fill="#22c55e" />
    {/* 门 */}
    <rect x="10" y="13.5" width="4" height="6" rx="0.5" fill="#0f3d20" />
    <rect x="10.8" y="14.5" width="2.4" height="5" rx="0.2" fill="#86efac" />
  </svg>
);

// 红色立体大厦 SVG (与 PropertyModal 保持 100% 一致)
const RedHotelIcon: React.FC<{ size?: number }> = ({ size = 22 }) => (
  <svg width={size} height={size * 1.15} viewBox="0 0 24 28" className="inline-block shrink-0 drop-shadow-sm" fill="none">
    {/* 大厦楼体 */}
    <rect x="4" y="6" width="16" height="20" rx="1.5" fill="#dc2626" stroke="#7f1d1d" strokeWidth="1.2" />
    {/* 楼顶装饰 */}
    <rect x="8" y="2" width="8" height="4" rx="0.5" fill="#b91c1c" stroke="#7f1d1d" strokeWidth="1" />
    <line x1="12" y1="0.5" x2="12" y2="2" stroke="#7f1d1d" strokeWidth="1.2" />
    {/* 金黄窗户 */}
    <rect x="6.5" y="8.5" width="3" height="3" fill="#fde047" rx="0.2" />
    <rect x="14.5" y="8.5" width="3" height="3" fill="#fde047" rx="0.2" />
    <rect x="6.5" y="13" width="3" height="3" fill="#fde047" rx="0.2" />
    <rect x="14.5" y="13" width="3" height="3" fill="#fde047" rx="0.2" />
    <rect x="6.5" y="17.5" width="3" height="3" fill="#fde047" rx="0.2" />
    <rect x="14.5" y="17.5" width="3" height="3" fill="#fde047" rx="0.2" />
    {/* 大门 */}
    <rect x="10" y="21" width="4" height="5" fill="#450a0a" />
  </svg>
);

export const BuyDecisionModal: React.FC<BuyDecisionModalProps> = ({
  tileId,
  player,
  onBuy,
  onPass,
  disabled,
  isAuctionEnabled = false,
}) => {
  const tile = getTile(tileId);
  const palette = tile.colorGroup ? COLOR_GROUP_PALETTE[tile.colorGroup] : null;
  const price = tile.price || 0;
  const canAfford = player.cash >= price;
  const mortgagePrice = calculateMortgageValue(tile);

  const themeBorder = palette?.bg || (tile.type === 'UTILITY' ? '#0d9488' : '#2563eb');
  const themeHeader = palette?.bg || (tile.type === 'UTILITY' ? '#0f766e' : '#1d4ed8');

  return (
    <div role="dialog" aria-modal="true" aria-label={`购买${tile.name}`} className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
      {/* 卡片主体：外框与底色与 PropertyModal 完全一致 (浅蓝紫底色 #eef2ff，色组主题外框) */}
      <div
        className="rounded-3xl overflow-hidden shadow-2xl flex flex-col w-full max-w-[360px] border-4 transition-transform relative"
        style={{
          borderColor: themeBorder,
          backgroundColor: '#eef2ff',
        }}
      >
        {/* 顶部色块条与大标题 (与 PropertyModal 保持 100% 一致) */}
        <div
          className="py-3 px-4 text-center relative shadow-sm flex items-center justify-center"
          style={{ backgroundColor: themeHeader }}
        >
          <h2 className="text-2xl md:text-3xl font-black text-white tracking-wider drop-shadow-sm px-4 select-none">
            {tile.name}
          </h2>
        </div>

        {/* 内部主体内容 */}
        <div className="p-4 flex flex-col gap-2.5 text-slate-800">
          {/* 土地价格与当前现金横条 */}
          <div className="flex items-center justify-between px-3 py-2 rounded-2xl bg-white/90 border border-slate-300/80 shadow-xs">
            <div>
              <span className="text-[11px] font-bold text-slate-500 block">售价</span>
              <span className="text-xl font-black text-blue-700">
                {formatCurrency(price)}
              </span>
            </div>
            <div className="text-right">
              <span className="text-[11px] font-bold text-slate-500 block">当前现金</span>
              <span className={`text-base font-black ${canAfford ? 'text-emerald-600' : 'text-rose-600'}`}>
                {formatCurrency(player.cash)}
              </span>
            </div>
          </div>

          {/* 顶部说明与“租金”表头 (对齐图二) */}
          <div className="flex items-end justify-between px-1 pb-1 border-b border-slate-300">
            <span className="text-[12px] text-slate-500 font-semibold leading-tight max-w-[190px]">
              {tile.type === 'PROPERTY'
                ? '拥有所有同一色地块时，租金翻倍'
                : tile.type === 'AIRPORT'
                ? '按拥有火车站数量计算租金'
                : '根据投掷两枚骰子点数之和计算租金'}
            </span>
            <span className="text-2xl font-black text-slate-900 tracking-tight">
              租金
            </span>
          </div>

          {/* 普通地产租金阶梯 (空地、1~4 栋绿房子、5 栋红大厦) */}
          {tile.type === 'PROPERTY' && tile.rentTiers && (
            <div className="flex flex-col gap-1 py-0.5">
              {/* 0 栋 (空地) */}
              <div className="flex items-center justify-between px-2 py-0.5 rounded-xl text-slate-700 font-bold">
                <span className="text-sm text-slate-500 font-semibold">空地</span>
                <span className="text-lg font-black">{formatCurrency(tile.rentTiers[0])}</span>
              </div>

              {/* 1 栋小房子 */}
              <div className="flex items-center justify-between px-2 py-0.5 rounded-xl text-slate-700 font-bold">
                <div className="flex items-center gap-1">
                  <GreenHouseIcon size={20} />
                </div>
                <span className="text-lg font-black">{formatCurrency(tile.rentTiers[1])}</span>
              </div>

              {/* 2 栋小房子 */}
              <div className="flex items-center justify-between px-2 py-0.5 rounded-xl text-slate-700 font-bold">
                <div className="flex items-center gap-1">
                  <GreenHouseIcon size={20} />
                  <GreenHouseIcon size={20} />
                </div>
                <span className="text-lg font-black">{formatCurrency(tile.rentTiers[2])}</span>
              </div>

              {/* 3 栋小房子 */}
              <div className="flex items-center justify-between px-2 py-0.5 rounded-xl text-slate-700 font-bold">
                <div className="flex items-center gap-1">
                  <GreenHouseIcon size={20} />
                  <GreenHouseIcon size={20} />
                  <GreenHouseIcon size={20} />
                </div>
                <span className="text-lg font-black">{formatCurrency(tile.rentTiers[3])}</span>
              </div>

              {/* 4 栋小房子 */}
              <div className="flex items-center justify-between px-2 py-0.5 rounded-xl text-slate-700 font-bold">
                <div className="flex items-center gap-1">
                  <GreenHouseIcon size={18} />
                  <GreenHouseIcon size={18} />
                  <GreenHouseIcon size={18} />
                  <GreenHouseIcon size={18} />
                </div>
                <span className="text-lg font-black">{formatCurrency(tile.rentTiers[4])}</span>
              </div>

              {/* 5 栋：红色大厦 (Hotel) */}
              <div className="flex items-center justify-between px-2 py-0.5 rounded-xl text-slate-700 font-bold">
                <div className="flex items-center gap-1">
                  <RedHotelIcon size={21} />
                </div>
                <span className="text-lg font-black text-rose-600">{formatCurrency(tile.rentTiers[5])}</span>
              </div>
            </div>
          )}

          {/* 火车站租金 */}
          {tile.type === 'AIRPORT' && (
            <div className="flex flex-col gap-1 py-1 text-sm font-bold text-slate-700">
              <div className="flex justify-between py-0.5"><span>拥有 1 座火车站</span><span>$25</span></div>
              <div className="flex justify-between py-0.5"><span>拥有 2 座火车站</span><span>$50</span></div>
              <div className="flex justify-between py-0.5"><span>拥有 3 座火车站</span><span>$100</span></div>
              <div className="flex justify-between py-0.5 text-emerald-600 font-black"><span>拥有 4 座火车站</span><span>$200</span></div>
            </div>
          )}

          {/* 公用事业租金 */}
          {tile.type === 'UTILITY' && (
            <div className="flex flex-col gap-1.5 py-1 text-xs md:text-sm font-bold text-slate-700">
              <div className="p-2 bg-white/70 rounded-xl border border-slate-200 flex justify-between items-center">
                <span>拥有 1 处公共事业</span>
                <span className="text-teal-700 font-black">点数和 × 4</span>
              </div>
              <div className="p-2 bg-white/70 rounded-xl border border-slate-200 flex justify-between items-center">
                <span>拥有 2 处公共事业</span>
                <span className="text-teal-700 font-black">点数和 × 10</span>
              </div>
            </div>
          )}

          {/* 最下方抵押金额 (与 PropertyModal 保持一致) */}
          <div className="pt-2 border-t border-slate-300 text-center">
            <span className="text-sm font-extrabold text-slate-600 tracking-wide">
              抵押价格 {formatCurrency(mortgagePrice)}
            </span>
          </div>

          {!canAfford && (
            <div className="text-xs font-bold text-rose-600 bg-rose-50 p-2 rounded-xl border border-rose-200 text-center">
              {isAuctionEnabled
                ? '⚠️ 当前现金不足！您可以先抵押名下其他地产，或放弃购买触发公开拍卖。'
                : '⚠️ 当前现金不足！您可以先抵押名下其他地产，或放弃购买。'}
            </div>
          )}

          {/* 决策操作按钮 */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onPass}
              disabled={disabled}
              className="py-2.5 px-3 rounded-2xl font-bold text-sm bg-slate-200 hover:bg-slate-300 active:scale-95 text-slate-800 transition cursor-pointer"
            >
              {isAuctionEnabled ? '放弃购买 (公开拍卖)' : '放弃购买'}
            </button>
            <button
              type="button"
              onClick={onBuy}
              disabled={disabled || !canAfford}
              className="py-2.5 px-3 rounded-2xl font-black text-sm bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white shadow-lg shadow-emerald-600/30 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
            >
              立即购买 {formatCurrency(price)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
