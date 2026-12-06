import React from 'react';
import { formatCurrency } from '../utils/boardLayout.js';

export function DebtActions({ remaining, canMortgage }: { remaining: number; canMortgage: boolean }) {
  return <div data-testid="debt-actions" className="w-full my-auto flex flex-col gap-2 text-center text-xs">
    <strong className="text-rose-300">剩余欠款 {formatCurrency(remaining)}</strong>
    {canMortgage && <p className="text-slate-300">点击高亮地块抵押。</p>}
  </div>;
}
