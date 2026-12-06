import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DeedDialog } from './DeedDialog.js';

/** Explicit confirmation belongs to the selected seat and expires when it loses permission. */
export function SurrenderButton({ playerLabel, disabled, onConfirm }: {
  playerLabel: string; disabled: boolean; onConfirm: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => { setConfirming(false); }, [disabled, playerLabel]);
  const cancel = () => { setConfirming(false); button.current?.focus(); };
  return <>
    <button ref={button} type="button" disabled={disabled} aria-label={`${playerLabel}投降`}
      className="hud-secondary-button surrender-button shrink-0 rounded-lg px-2 py-1 text-xs font-bold active:translate-y-px"
      title="本人回合可投降，全部地产归公" onClick={() => setConfirming(true)}>投降</button>
    {confirming && !disabled && createPortal(
      <DeedDialog label="投降确认" title={playerLabel + ' 确认投降？'} theme={{ border: '#9f1239', header: '#be123c' }}
        cardClass="deed-confirmation-card" onClose={cancel}>
        <div className="deed-body deed-confirmation-body text-slate-800">
          <p className="deed-notes rounded-xl border border-slate-300 bg-white/90 text-sm">投降后退出本局，全部地产归公。操作无法撤销。</p>
          <div className="buy-actions deed-confirmation-actions">
            <button type="button" autoFocus className="deed-cancel" onClick={cancel}>继续游戏</button>
            <button type="button" className="deed-confirm deed-confirm-danger" onClick={() => { setConfirming(false); onConfirm(); }}>确认投降</button>
          </div>
        </div>
      </DeedDialog>, button.current?.closest('.game-screen') ?? document.body)}
  </>;
}
