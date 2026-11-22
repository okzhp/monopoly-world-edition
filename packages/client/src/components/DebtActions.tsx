import React, { useState } from 'react';
import { MonopolyEngine, DebtState, PlayerState, getTile } from '@monopoly/core';
import { formatCurrency } from '../utils/boardLayout.js';

/** Debt management stays on the board, with the actual debtor as operator. */
export const DebtActions: React.FC<{
  engine: Pick<MonopolyEngine, 'getTileRuntime' | 'canSellHouse' | 'canMortgageProperty'>; debt: DebtState; player: PlayerState; disabled: boolean;
  onMortgage: (id: number) => void; onSellHouse: (id: number) => void;
  onResolve: () => void;
}> = ({ engine, debt, player, disabled, onMortgage, onSellHouse, onResolve }) => {
  const [selection, setSelection] = useState<number | null>(null);
  const tileId = selection !== null && player.properties.includes(selection) ? selection : player.properties[0];
  const sell = tileId !== undefined ? engine.canSellHouse(player.id, tileId) : null;
  const mortgage = tileId !== undefined ? engine.canMortgageProperty(player.id, tileId) : null;
  const balance = player.cash - debt.amount;
  return <div data-testid="debt-actions" className="w-full flex flex-col flex-1 min-h-0 overflow-y-auto gap-1 text-xs">
    <div className="text-center text-rose-300 font-bold">
      待付 {formatCurrency(debt.amount)} · 结算后现金 {formatCurrency(balance)}
    </div>
    {player.properties.length > 0 ? <>
      <select aria-label="筹资地产" value={tileId} disabled={disabled}
        onChange={event => setSelection(Number(event.target.value))}
        className="w-full rounded-lg p-1 bg-slate-800 text-white border border-slate-600">
        {player.properties.map(id => {
          const runtime = engine.getTileRuntime(id);
          return <option key={id} value={id}>{getTile(id).name} · {runtime.isMortgaged ? '已抵押' : runtime.houses ? `${runtime.houses}级建筑` : '空地'}</option>;
        })}
      </select>
      <div className="grid grid-cols-2 gap-1.5">
        <button disabled={disabled || !sell?.success} title={sell?.message}
          onClick={() => onSellHouse(tileId)} className="py-1 rounded-lg bg-amber-500 text-slate-950 font-bold disabled:bg-slate-800 disabled:text-slate-500">拆卖一栋</button>
        <button disabled={disabled || !mortgage?.success} title={mortgage?.message}
          onClick={() => onMortgage(tileId)} className="py-1 rounded-lg bg-rose-700 text-white font-bold disabled:bg-slate-800 disabled:text-slate-500">抵押所选地产</button>
      </div>
      {!mortgage?.success && <div className="text-[10px] text-amber-300 leading-tight">{mortgage?.message}</div>}
    </> : <div className="text-center text-slate-400">无可变现地产</div>}
    {mortgage?.success&&<div className="text-[10px] text-slate-300">整体抵押可得 {formatCurrency(Number(mortgage.data?.mortgageValue??0))} · 建筑保留并冻结</div>}
    <button onClick={onResolve} disabled={disabled || balance < 0}
      className="py-1 rounded-lg bg-emerald-600 text-white font-bold disabled:bg-slate-800 disabled:text-slate-500">偿还债务</button>
  </div>;
};
