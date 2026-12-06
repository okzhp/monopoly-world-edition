import React, { useState, useEffect } from 'react';
import { AuctionState, PlayerState, getTile } from '@monopoly/core';
import { formatFullCurrency, toDisplayMoney, fromDisplayMoney } from '../utils/boardLayout.js';
import { useColorGroupPalette } from '../theme/ColorTheme.js';

interface AuctionModalProps {
  auction: AuctionState;
  players: readonly PlayerState[];
  onBid: (amount: number) => void;
  onPass: () => void;
  disabled?: boolean;
}

export const AuctionModal: React.FC<AuctionModalProps> = ({
  auction,
  players,
  onBid,
  onPass,
  disabled,
}) => {
  const tile = getTile(auction.tileId);
  const COLOR_GROUP_PALETTE = useColorGroupPalette();
  const palette = tile.colorGroup ? COLOR_GROUP_PALETTE[tile.colorGroup] : null;
  const currentBidder = players.find((p) => p.id === auction.currentBidderId);
  const highestBidder = auction.highestBidderId ? players.find((p) => p.id === auction.highestBidderId) : null;

  const minNextBid = auction.highestBid + auction.minIncrement;
  const [customBid, setCustomBid] = useState<number>(minNextBid);

  // 监听拍卖推进：他人加价后自动同步刷新应叫价格，避免输入框过期导致按钮被禁用
  useEffect(() => {
    setCustomBid(minNextBid);
  }, [auction.highestBid, auction.minIncrement]);

  const canAffordMinBid = (currentBidder?.cash || 0) >= minNextBid;

  const handleQuickAdd = (inc: number) => {
    const val = Math.max(minNextBid, auction.highestBid + inc);
    setCustomBid(val);
  };

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-amber-500/40 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col">
        {/* 顶部拍卖横幅 */}
        <div className="bg-gradient-to-r from-amber-600 via-yellow-600 to-amber-700 p-4 text-slate-950 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-2xl">🔨</span>
            <div>
              <h2 className="text-lg font-black tracking-wide">全员公开竞价拍卖</h2>
              <div className="text-xs font-semibold opacity-90">有玩家放弃购买，进入拍卖程序</div>
            </div>
          </div>
          <div className="text-right">
            <span className="text-xs block font-medium opacity-80">拍品地产</span>
            <span className="font-bold text-sm bg-slate-950/20 px-2 py-0.5 rounded">
              {tile.name}
            </span>
          </div>
        </div>

        {/* 拍品与竞价状态 */}
        <div className="p-5 flex flex-col gap-4 text-slate-200">
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-slate-800/60 p-3 rounded-xl border border-slate-700/50">
              <span className="text-xs text-slate-400 block">当前最高出价</span>
              <span className="text-xl font-black text-amber-400">
                {formatFullCurrency(auction.highestBid)}
              </span>
              <div className="text-xs text-slate-300 mt-0.5">
                最高出价者：{highestBidder ? highestBidder.name : '（暂无，起拍阶段）'}
              </div>
            </div>

            <div className="bg-slate-800/60 p-3 rounded-xl border border-slate-700/50">
              <span className="text-xs text-slate-400 block">轮到出价发言</span>
              <div className="flex items-center gap-2 mt-1">
                <span
                  className="w-3.5 h-3.5 rounded-full inline-block"
                  style={{ backgroundColor: currentBidder?.color || '#ccc' }}
                />
                <span className="font-bold text-base text-slate-100">
                  {currentBidder?.name} {currentBidder?.isAI ? '(AI)' : ''}
                </span>
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                可用现金：<span className="text-emerald-400 font-medium">{formatFullCurrency(currentBidder?.cash || 0)}</span>
              </div>
            </div>
          </div>

          {/* 活跃竞价玩家徽章 */}
          <div>
            <div className="text-xs text-slate-400 mb-1.5">活跃竞标玩家列表：</div>
            <div className="flex flex-wrap gap-2">
              {players.map((p) => {
                const isActive = auction.activeBidderIds.includes(p.id);
                const isCurrent = auction.currentBidderId === p.id;
                return (
                  <div
                    key={p.id}
                    className={`text-xs px-2.5 py-1 rounded-full flex items-center gap-1.5 border transition ${
                      isCurrent
                        ? 'border-amber-400 bg-amber-500/20 text-amber-300 font-bold scale-105'
                        : isActive
                        ? 'border-slate-700 bg-slate-800 text-slate-300'
                        : 'border-slate-800 bg-slate-950/60 text-slate-600 line-through'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
                    <span>{p.name}</span>
                    {!isActive && <span className="text-[10px]">(已弃权)</span>}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 出价加价操作区 */}
          {currentBidder && !currentBidder.isAI && (
            <div className="flex flex-col gap-3 p-3 rounded-xl bg-slate-950/50 border border-slate-800">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>最低应叫价格：{formatFullCurrency(minNextBid)}</span>
                <span>加价阶梯：+{formatFullCurrency(auction.minIncrement)}</span>
              </div>

              {/* 快捷加价 */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => handleQuickAdd(100_000)}
                  disabled={disabled}
                  className="py-1.5 text-xs bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-200 font-semibold"
                >
                  +$10
                </button>
                <button
                  onClick={() => handleQuickAdd(500_000)}
                  disabled={disabled}
                  className="py-1.5 text-xs bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-200 font-semibold"
                >
                  +$50
                </button>
                <button
                  onClick={() => handleQuickAdd(1_000_000)}
                  disabled={disabled}
                  className="py-1.5 text-xs bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-200 font-semibold"
                >
                  +$100
                </button>
              </div>

              {/* 输入框与出价确认 */}
              <div className="flex gap-2">
                <input
                  type="number"
                  value={toDisplayMoney(customBid)}
                  min={toDisplayMoney(minNextBid)}
                  step={toDisplayMoney(auction.minIncrement)}
                  onChange={(e) => setCustomBid(fromDisplayMoney(Number(e.target.value)))}
                  className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-sm font-bold text-amber-400 focus:outline-none focus:border-amber-500"
                />
                <button
                  onClick={() => onBid(customBid)}
                  disabled={disabled || customBid < minNextBid || customBid > (currentBidder?.cash || 0)}
                  className="px-4 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-bold text-sm rounded-lg shadow transition"
                >
                  确认叫价
                </button>
              </div>
            </div>
          )}

          {currentBidder?.isAI && (
            <div className="text-center py-3 text-xs text-amber-400/80 animate-pulse font-medium">
              🤖 {currentBidder.name} 正在思考评估叫价...
            </div>
          )}

          {/* 弃权退出按钮 */}
          <div className="pt-2">
            <button
              onClick={onPass}
              disabled={disabled || (currentBidder?.isAI ?? false)}
              className="w-full py-2.5 px-4 rounded-xl font-bold text-sm bg-slate-800 hover:bg-red-950/60 hover:text-red-300 hover:border-red-800/60 border border-slate-700 text-slate-400 transition"
            >
              弃权退出本轮竞拍
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
