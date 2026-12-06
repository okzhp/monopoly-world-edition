import { useEffect, useState } from 'react';

type AwakeStatus = 'off' | 'pending' | 'native' | 'fallback' | 'unavailable';
type Fallback = { enable(): Promise<unknown>; disable(): void; isEnabled: boolean };

/** Visible active games stay awake, including AI turns and human takeover. */
export function useScreenAwake(active: boolean) {
  const [status, setStatus] = useState<AwakeStatus>('off');
  useEffect(() => {
    if (!active) { setStatus('off'); return; }
    let disposed = false, pending = false, lock: WakeLockSentinel | null = null;
    let fallback: Fallback | null = null;
    const wakeLock = (navigator as unknown as { wakeLock?: WakeLock }).wakeLock;
    const visible = () => !disposed && document.visibilityState === 'visible';
    const acquire = () => {
      if (!visible() || pending || (lock && !lock.released) || fallback?.isEnabled) return;
      if (wakeLock) {
        pending = true; setStatus('pending');
        void wakeLock.request('screen').then(async sentinel => {
          if (!visible()) { await sentinel.release(); return; }
          lock = sentinel; setStatus('native');
          sentinel.addEventListener('release', () => { if (lock === sentinel) { lock = null; if (!disposed) setStatus('off'); } });
        }).catch(() => { if (!disposed) setStatus('unavailable'); }).finally(() => { pending = false; });
      } else if (fallback) {
        pending = true;
        try {
          void fallback.enable().then(() => {
            if (!visible()) fallback?.disable(); else setStatus('fallback');
          }).catch(() => { if (!disposed) setStatus('unavailable'); }).finally(() => { pending = false; });
        } catch { pending = false; if (!disposed) setStatus('unavailable'); }
      }
    };
    const release = () => { const current = lock; lock = null; void current?.release().catch(() => {}); fallback?.disable(); };
    const restore = () => { if (visible()) acquire(); else { release(); setStatus('off'); } };
    const hide = () => { release(); setStatus('off'); };
    document.addEventListener('visibilitychange', restore);
    document.addEventListener('fullscreenchange', restore);
    document.addEventListener('pointerup', acquire, true);
    document.addEventListener('touchend', acquire, true);
    document.addEventListener('click', acquire, true);
    document.addEventListener('keydown', acquire, true);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', restore);
    if (wakeLock) acquire();
    else if (!/OS [1-9]_/.test(navigator.userAgent)) {
      // HTTP/older browsers: lazy, local silent video fallback; no network stream.
      void import('nosleep.js/dist/NoSleep.min.js').then(({ default: NoSleep }) => {
        if (!disposed) { fallback = new NoSleep(); acquire(); }
      }).catch(() => { if (!disposed) setStatus('unavailable'); });
    } else setStatus('unavailable');
    return () => {
      disposed = true; release();
      document.removeEventListener('visibilitychange', restore);
      document.removeEventListener('fullscreenchange', restore);
      document.removeEventListener('pointerup', acquire, true);
      document.removeEventListener('touchend', acquire, true);
      document.removeEventListener('click', acquire, true);
      document.removeEventListener('keydown', acquire, true);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', restore);
    };
  }, [active]);
  return status;
}
