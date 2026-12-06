import React from 'react';
import { DebtState, PlayerState, TileRuntimeState, MonopolyEngine, getTile,calculateMortgageValue } from '@monopoly/core';
import { formatFullCurrency } from '../utils/boardLayout.js';
import { useColorGroupPalette } from '../theme/ColorTheme.js';

interface DebtModalProps {
  debt: DebtState;
  debtor: PlayerState;
  creditor: PlayerState | null; // null if 'BANK'
  tiles: readonly TileRuntimeState[];
  engine: MonopolyEngine;
  onResolveDebt: () => void;
  onBankrupt: () => void;
  onSellHouse: (tileId: number) => void;
  onMortgage: (tileId: number) => void;
  disabled?: boolean;
}

export const DebtModal: React.FC<DebtModalProps> = ({
  debt,
  debtor,
  creditor,
  tiles,
  engine,
  onResolveDebt,
  onBankrupt,
  onSellHouse,
  onMortgage,
  disabled,
}) => {
  const COLOR_GROUP_PALETTE = useColorGroupPalette();
  const shortfall = Math.max(0, debt.amount - debtor.cash);
  const canResolve = debtor.cash >= debt.amount;
  const liquidationValue = engine.calculateLiquidationValue(debtor);
  const isTrulyInsolvent = liquidationValue < debt.amount;

  return (
    <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-rose-600/50 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        {/* 顶部警告色带 */}
        <div className="bg-gradient-to-r from-rose-700 via-red-600 to-rose-800 p-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-2xl">🚨</span>
            <div>
              <h2 className="text-lg font-black tracking-wide">债务催告与破产清算</h2>
              <div className="text-xs opacity-90">现金不足以支付债务，请筹措资金或清算</div>
            </div>
          </div>
          <div className="text-right">
            <span className="text-xs opacity-80 block">债权人</span>
            <span className="font-bold text-sm bg-black/20 px-2 py-0.5 rounded">
              {creditor ? creditor.name : '🏦 银行/公共事业'}
            </span>
          </div>
        </div>

        {/* 核心金额看板 */}
        <div className="p-4 grid grid-cols-3 gap-2 bg-slate-950/40 border-b border-slate-800 text-center">
          <div className="p-2 rounded-lg bg-slate-800/50">
            <span className="text-[11px] text-slate-400 block">应偿债务总额</span>
            <span className="text-sm font-bold text-rose-400">{formatFullCurrency(debt.amount)}</span>
          </div>
          <div className="p-2 rounded-lg bg-slate-800/50">
            <span className="text-[11px] text-slate-400 block">债务人当前现金</span>
            <span className="text-sm font-bold text-slate-200">{formatFullCurrency(debtor.cash)}</span>
          </div>
          <div className="p-2 rounded-lg bg-slate-800/50">
            <span className="text-[11px] text-slate-400 block">资金缺口</span>
            <span className={`text-sm font-bold ${shortfall > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
              {shortfall > 0 ? formatFullCurrency(shortfall) : '已结清'}
            </span>
          </div>
        </div>

        {/* 自救操作区：可变卖房产或抵押地产 */}
        <div className="p-4 flex-1 overflow-y-auto space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-300">
              自救筹资资产列表（总可清算价值：{formatFullCurrency(liquidationValue)}）：
            </span>
            {isTrulyInsolvent && (
              <span className="text-[11px] text-rose-400 font-bold animate-pulse">
                已彻底资不抵债！
              </span>
            )}
          </div>

          {debtor.properties.length === 0 ? (
            <div className="text-xs text-slate-500 py-4 text-center">名下无任何地产，无法变现</div>
          ) : (
            <div className="space-y-2">
              {debtor.properties.map((tileId) => {
                const def = getTile(tileId);
                const runtime = tiles[tileId];
                const palette = def.colorGroup ? COLOR_GROUP_PALETTE[def.colorGroup] : null;

                const sellCheck = engine.canSellHouse(debtor.id, tileId);
                const mortCheck = engine.canMortgageProperty(debtor.id, tileId);

                return (
                  <div
                    key={tileId}
                    className="p-2.5 rounded-xl bg-slate-800/60 border border-slate-700/60 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2">
                      {palette && (
                        <span
                          className="w-2.5 h-6 rounded-sm inline-block"
                          style={{ backgroundColor: palette.bg }}
                        />
                      )}
                      <div>
                        <div className="text-xs font-bold text-slate-200">{def.name}</div>
                        <div className="text-[10px] text-slate-400">
                          {runtime.isMortgaged
                            ? '已抵押'
                            : runtime.houses > 0
                            ? `已建房: ${runtime.houses === 5 ? '地标大厦' : `${runtime.houses}栋`}`
                            : '空地'}
                          {runtime.houses > 0 && !sellCheck.success && (
                            <span className="text-amber-400/90 ml-1.5" title={sellCheck.message}>
                              (暂不可拆: 需先拆多房地块)
                            </span>
                          )}
                          {!runtime.isMortgaged && runtime.houses === 0 && !mortCheck.success && (
                            <span className="text-rose-400/90 ml-1.5" title={mortCheck.message}>
                              (暂不可抵: 色组内有房)
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {/* 变卖房屋按钮 */}
                      {runtime.houses > 0 && (
                        <button
                          onClick={() => onSellHouse(tileId)}
                          disabled={disabled || !sellCheck.success}
                          title={sellCheck.success ? '折价 50% 变卖 1 栋房屋回收资金' : sellCheck.message}
                          className="px-2 py-1 text-[11px] font-semibold rounded bg-amber-600 hover:bg-amber-500 disabled:opacity-30 disabled:cursor-not-allowed text-slate-950 transition"
                        >
                          卖房 (+{formatFullCurrency(((def.houseCost || 0) * 0.5))})
                        </button>
                      )}

                      {/* 抵押地产按钮 */}
                      {!runtime.isMortgaged && runtime.houses === 0 && (
                        <button
                          onClick={() => onMortgage(tileId)}
                          disabled={disabled || !mortCheck.success}
                          title={mortCheck.success ? '抵押地产折现 50%' : mortCheck.message}
                          className="px-2 py-1 text-[11px] font-semibold rounded bg-rose-600 hover:bg-rose-500 disabled:opacity-30 disabled:cursor-not-allowed text-white transition"
                        >
                          抵押 (+{formatFullCurrency(calculateMortgageValue(def,runtime.houses))})
                        </button>
                      )}

                      {runtime.isMortgaged && (
                        <span className="text-[10px] text-slate-500 px-2 py-0.5 rounded bg-slate-900 border border-slate-800">
                          已抵押折现
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 底部结算按钮 */}
        <div className="p-4 bg-slate-950/80 border-t border-slate-800 flex gap-3">
          <button
            onClick={onBankrupt}
            disabled={disabled}
            className="flex-1 py-2.5 px-4 rounded-xl font-bold text-xs bg-slate-800 hover:bg-rose-950 hover:text-rose-300 hover:border-rose-800 border border-slate-700 text-slate-400 transition"
          >
            宣告破产清算
          </button>
          <button
            onClick={onResolveDebt}
            disabled={disabled || !canResolve}
            className="flex-1 py-2.5 px-4 rounded-xl font-bold text-xs bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-400 hover:to-green-500 disabled:opacity-30 disabled:cursor-not-allowed text-slate-950 shadow-lg shadow-emerald-500/20 transition"
          >
            结清并偿还债务
          </button>
        </div>
      </div>
    </div>
  );
};
