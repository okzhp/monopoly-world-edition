import React, { useRef } from 'react';
import { playerLogLabel } from '@monopoly/protocol';
import type { PlayerState } from '@monopoly/core';

export function ManagedControls({ players, managedIds, onToggle, disabled = false, surrender }: {
  players: readonly PlayerState[];
  managedIds: ReadonlySet<string>;
  onToggle: (playerId: string) => void;
  disabled?: boolean;
  surrender?: React.ReactNode;
}) {
  const humanPlayers = players.filter(p => !p.isAI && !p.isBankrupt);
  const menu = useRef<HTMLDetailsElement>(null);
  if (!humanPlayers.length) return null;
  const multi = humanPlayers.length > 1;
  const toggle = (player: PlayerState) => {
    const name = playerLogLabel(player);
    const managed = managedIds.has(player.id);
    const action = managed ? '取消托管' : '托管';
    return <button key={'managed-' + player.id} type="button" className="hud-secondary-button rounded-lg px-2 py-1 text-xs font-bold"
      aria-label={name + action} aria-pressed={managed} disabled={disabled} onClick={() => {
        if (menu.current) menu.current.open = false;
        onToggle(player.id);
      }}>
      {multi ? name + ' ' : ''}{action}
    </button>;
  };
  return <div className="operation-managed" aria-label="玩家操作">
    {multi ? <details ref={menu} className="operation-managed-menu"
      onKeyDown={event => {
        if (event.key === 'Escape' && menu.current?.open) {
          menu.current.open = false;
          menu.current.querySelector('summary')?.focus();
        }
      }}>
      <summary className="hud-secondary-button rounded-lg px-2 py-1 text-xs font-bold" aria-label="选择托管玩家"
        aria-disabled={disabled} onClick={event => { if (disabled) event.preventDefault(); }}>托管 <span aria-hidden="true">▴</span></summary>
      <div className="operation-managed-choices">{humanPlayers.map(toggle)}</div>
    </details> : toggle(humanPlayers[0])}
    {surrender}
  </div>;
}
