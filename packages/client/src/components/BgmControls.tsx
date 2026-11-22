import React from 'react';
import { BGM_TRACKS, type BgmId } from '@monopoly/protocol';
import type { BgmPlayer } from '../utils/bgm.js';

export function BgmAudio({ player }: { player: BgmPlayer }) {
  return <audio ref={player.audioRef} src={player.track.src} loop preload="none" hidden data-testid="bgm-audio"/>;
}
export function BgmControls({ player, onChange }: { player: BgmPlayer; onChange?: (id: BgmId) => void }) {
  return <details className="bgm-controls">
    <summary aria-label="BGM控制">♫ BGM</summary>
    <div className="bgm-popover">
      {onChange ? <label>BGM<select aria-label="本地BGM" value={player.track.id} onChange={event => onChange(event.target.value as BgmId)}>{BGM_TRACKS.map(track => <option key={track.id} value={track.id}>{track.title}</option>)}</select></label> : <p>房间BGM：{player.track.title}</p>}
      <button type="button" onClick={player.toggle} aria-label={player.enabled && !player.blocked && !player.error ? '暂停BGM' : '播放BGM'}>{player.enabled && !player.blocked && !player.error ? '暂停音乐' : '播放音乐'}</button>
      {player.blocked && <p role="status">点击“播放音乐”开始播放。</p>}
      {player.error && <p role="status">{player.error}</p>}
    </div>
  </details>;
}
