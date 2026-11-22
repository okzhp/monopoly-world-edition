import { useCallback, useEffect, useRef, useState } from 'react';
import { getBgmTrack, type BgmId } from '@monopoly/protocol';

export function useBgm(trackId: BgmId, active: boolean, paused = false) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [enabled, setEnabled] = useState(true), [blocked, setBlocked] = useState(false), [error, setError] = useState('');
  const generation = useRef(0);
  const status = useRef({ blocked: false, error: '' });
  const track = getBgmTrack(trackId);
  const play = useCallback(() => {
    const audio = audioRef.current; if (!audio) return;
    const request = generation.current;
    void audio.play().then(() => {
      if (request === generation.current) {
        if (status.current.blocked) { status.current.blocked = false; setBlocked(false); }
        if (status.current.error) { status.current.error = ''; setError(''); }
      }
    }).catch((cause: unknown) => {
      if (request !== generation.current) return;
      if (cause instanceof DOMException && cause.name === 'AbortError') return;
      if (cause instanceof DOMException && cause.name === 'NotAllowedError') {
        if (!status.current.blocked) { status.current.blocked = true; setBlocked(true); }
      } else if (!status.current.error) { status.current.error = '音乐暂时无法播放，请重试。'; setError(status.current.error); }
    });
  }, []);
  useEffect(() => {
    const audio = audioRef.current; if (!audio) return;
    generation.current++; status.current = { blocked: false, error: '' }; setBlocked(false); setError('');
    audio.volume = 0.25;
    if (active && enabled && !paused) play(); else audio.pause();
    return () => { generation.current++; audio.pause(); };
  }, [trackId, active, enabled, paused, play]);
  useEffect(() => {
    const unlock = (event: Event) => {
      // Explicit music buttons own their gesture; auto-unlocking first could invert play into pause.
      if ((event.target as HTMLElement | null)?.closest?.('.bgm-controls')) return;
      if (active && enabled && !paused && audioRef.current?.paused) play();
    };
    const hide = () => audioRef.current?.pause();
    document.addEventListener('pointerdown', unlock); document.addEventListener('keydown', unlock);
    window.addEventListener('pagehide', hide); window.addEventListener('pageshow', unlock);
    return () => {
      document.removeEventListener('pointerdown', unlock); document.removeEventListener('keydown', unlock);
      window.removeEventListener('pagehide', hide); window.removeEventListener('pageshow', unlock);
    };
  }, [active, enabled, paused, play]);
  const toggle = () => {
    if (enabled && !blocked && !error) { setEnabled(false); audioRef.current?.pause(); }
    else { setEnabled(true); status.current = { blocked: false, error: '' }; setBlocked(false); setError(''); if (active && !paused) play(); }
  };
  return { audioRef, track, enabled, blocked, error, toggle };
}
export type BgmPlayer = ReturnType<typeof useBgm>;
