import React from 'react';
import { getTile, calculateMortgageValue, calculateUnmortgageCost, type TileRuntimeState } from '@monopoly/core';
import { formatCurrency } from '../utils/boardLayout.js';
import { DeedDialog } from './DeedDialog.js';

interface MortgageConfirmModalProps {
  tileId: number;
  mode: 'MORTGAGE' | 'UNMORTGAGE';
  tileRuntime?: TileRuntimeState;
  playerCash: number;
  disabled?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function MortgageConfirmModal({
  tileId, mode, tileRuntime, playerCash, disabled = false, onConfirm, onCancel,
}: MortgageConfirmModalProps) {
  const tile = getTile(tileId);
  const runtime = tileRuntime ?? { id: tileId, ownerId: null, houses: 0, isMortgaged: false };
  const isMortgage = mode === 'MORTGAGE';
  const action = isMortgage ? '抵押' : '赎回';
  const amount = isMortgage ? calculateMortgageValue(tile, runtime.houses) : calculateUnmortgageCost(tile, runtime);
  const insufficientCash = !isMortgage && playerCash < amount;

  return <DeedDialog label={action + '地产确认'} title={action + tile.name} tile={tile}
    cardClass="deed-confirmation-card" onClose={onCancel}>
    <div className="deed-body deed-confirmation-body text-slate-800">
      <div className="deed-notes buy-summary rounded-xl border border-slate-300 bg-white/90">
        <span>{isMortgage ? '抵押金额' : '赎回金额（含利息）'}</span>
        <strong className="block text-xl text-blue-700">{formatCurrency(amount)}</strong>
      </div>
      <p className="text-sm text-slate-600">
        {isMortgage ? '抵押期间停租，建筑冻结。' : insufficientCash ? '现金不足。' : '赎回后恢复收租。'}
      </p>
      <div className="buy-actions deed-confirmation-actions">
        <button type="button" autoFocus className="deed-cancel" onClick={onCancel}>取消</button>
        <button type="button" className="deed-confirm" disabled={disabled || insufficientCash} onClick={onConfirm}>{isMortgage ? '确认' : '确认赎回'}</button>
      </div>
    </div>
  </DeedDialog>;
}
