import React from 'react';
import { getTile, TileRuntimeState, calculateMortgageValue, calculateUnmortgageCost } from '@monopoly/core';
import { formatCurrency } from '../utils/boardLayout.js';

interface MortgageConfirmModalProps {
  tileId: number;
  mode: 'MORTGAGE' | 'UNMORTGAGE';
  tileRuntime?: TileRuntimeState;
  playerCash: number;
  onConfirm: () => void;
  onCancel: () => void;
}

export const MortgageConfirmModal: React.FC<MortgageConfirmModalProps> = ({
  tileId,
  mode,
  tileRuntime,
  playerCash,
  onConfirm,
  onCancel,
}) => {
  const def = getTile(tileId);
  const runtime=tileRuntime??{id:tileId,ownerId:null,houses:0,isMortgaged:false};
  const mortgageValue = calculateMortgageValue(def,runtime.houses);
  const unmortgageCost = calculateUnmortgageCost(def,runtime);

  const isMortgage = mode === 'MORTGAGE';
  const canAffordUnmortgage = playerCash >= unmortgageCost;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-slate-900 border-2 border-slate-700 w-full max-w-sm rounded-3xl p-6 shadow-2xl flex flex-col items-center text-center space-y-4">
        {/* 顶部图标与模式 */}
        <div
          className={`w-16 h-16 rounded-2xl flex items-center justify-center text-3xl shadow-lg ${
            isMortgage
              ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
              : 'bg-sky-500/20 text-sky-400 border border-sky-500/40'
          }`}
        >
          {isMortgage ? '🏦' : '🔓'}
        </div>

        <div>
          <h2 className="text-xl font-black text-white">
            {isMortgage ? '抵押地产确认' : '赎回地产确认'}
          </h2>
          <p className="text-base font-bold text-amber-300 mt-1">【{def.name}】</p>
          <p className="text-xs text-slate-400">{def.nameEn}</p>
        </div>

        {/* 金额高亮卡片 */}
        <div
          className={`w-full py-4 px-6 rounded-2xl border flex flex-col items-center justify-center ${
            isMortgage
              ? 'bg-amber-950/40 border-amber-500/50'
              : 'bg-sky-950/40 border-sky-500/50'
          }`}
        >
          <span className="text-xs font-bold text-slate-300 mb-1">
            {isMortgage ? '可获得抵押现金' : '需支付赎回款 (含10%利息)'}
          </span>
          <span
            className={`text-3xl font-black tracking-tight ${
              isMortgage ? 'text-amber-300' : 'text-sky-300'
            }`}
          >
            {formatCurrency(isMortgage ? mortgageValue : unmortgageCost)}
          </span>
          {!isMortgage && (
            <span className="text-[11px] text-slate-400 mt-1">
              当前持有现金：{formatCurrency(playerCash)}
            </span>
          )}
        </div>

        {/* 规则说明 */}
        <p className="text-xs text-slate-300 leading-relaxed px-2">
          {isMortgage
            ? '抵押后保留并冻结建筑，期间停租，不能盖房或拆房。可支付实际抵押本金+10%利息赎回。'
            : '赎回后地产将立即解除抵押状态，恢复正常向路过玩家收取租金，并可继续盖房。'}
        </p>

        {/* 操作按钮 */}
        <div className="w-full flex gap-3 pt-2">
          <button
            onClick={onCancel}
            className="flex-1 py-3 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl transition text-sm active:scale-95"
          >
            取消
          </button>
          <button
            onClick={onConfirm}
            disabled={!isMortgage && !canAffordUnmortgage}
            className={`flex-1 py-3 font-black rounded-xl transition text-sm active:scale-95 shadow-lg ${
              isMortgage
                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-amber-500/30'
                : canAffordUnmortgage
                ? 'bg-sky-500 hover:bg-sky-400 text-slate-950 shadow-sky-500/30'
                : 'bg-slate-800 text-slate-500 cursor-not-allowed shadow-none'
            }`}
          >
            {isMortgage ? '确认抵押' : '确认赎回'}
          </button>
        </div>
      </div>
    </div>
  );
};
