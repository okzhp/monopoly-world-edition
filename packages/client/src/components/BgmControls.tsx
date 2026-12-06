import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BGM_TRACKS, type BgmId } from '@monopoly/protocol';
import type { BgmPlayer } from '../utils/bgm.js';

export function BgmAudio({ player }: { player: BgmPlayer }) {
  return <audio ref={player.audioRef} src={player.track.src} loop preload="none" hidden data-testid="bgm-audio"/>;
}
export function BgmControls({ player, onChange, iconOnly = false, selectionLabel = '本地BGM', selectionDisabled = false }: { player: BgmPlayer; onChange?: (id: BgmId) => void; iconOnly?: boolean; selectionLabel?: string; selectionDisabled?: boolean }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  const close = () => { if (ref.current) ref.current.open = false; setOpen(false); };
  const contents = <>
      {onChange ? <label>BGM<select aria-label={selectionLabel} disabled={selectionDisabled} value={player.track.id} onChange={event => onChange(event.target.value as BgmId)}>{BGM_TRACKS.map(track => <option key={track.id} value={track.id}>{track.title}</option>)}</select></label> : <p>房间BGM：{player.track.title}</p>}
      <button type="button" onClick={player.toggle} aria-label={player.enabled && !player.blocked && !player.error ? '暂停BGM' : '播放BGM'}>{player.enabled && !player.blocked && !player.error ? '暂停音乐' : '播放音乐'}</button>
      {player.blocked && <p role="status">点击“播放音乐”开始播放。</p>}
      {player.error && <p role="status">{player.error}</p>}
  </>;
  return <details ref={ref} className="bgm-controls" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary aria-label="BGM控制" title="BGM控制">{iconOnly ? <span aria-hidden="true">♫</span> : '♫ BGM'}</summary>
    {!iconOnly && <div className="bgm-popover">{contents}</div>}
    {iconOnly && open && createPortal(<div className="mobile-bgm-backdrop" role="dialog" aria-label="BGM设置" onClick={event => { if (event.target === event.currentTarget) close(); }}><div className="bgm-popover">{contents}<button type="button" aria-label="关闭BGM设置" onClick={close}>关闭</button></div></div>, ref.current?.closest('.game-screen') ?? document.body)}
  </details>;
}
