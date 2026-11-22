import { useCallback, useEffect, useRef, useState } from 'react';

/** Fullscreen the complete game subtree so dialogs remain usable above the board. */
export function useGameFullscreen() {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const element = ref.current;
    const sync = () => setActive(document.fullscreenElement === element);
    document.addEventListener('fullscreenchange', sync);
    sync();
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      if (element && document.fullscreenElement === element) void document.exitFullscreen().catch(() => {});
    };
  }, []);
  const toggle = useCallback(async () => {
    const element = ref.current;
    if (!element) return;
    setError('');
    try {
      if (document.fullscreenElement === element) await document.exitFullscreen();
      else if (element.requestFullscreen) await element.requestFullscreen({ navigationUI: 'hide' });
      else setError('当前浏览器不支持游戏全屏，请使用新版 Edge 或 Chrome。');
    } catch {
      setError('未能进入全屏，请再次点击全屏按钮。');
    }
  }, []);
  return { ref, active, error, toggle };
}
