import { useEffect, useRef } from 'react';
import { useGameViewport } from './gameViewport.js';

/** One short pattern per visible dice animation; unsupported devices simply skip it. */
export function useDiceHaptics(rolling: boolean, paused: boolean, manualOwnRoll: boolean) {
  const { mobile, portrait } = useGameViewport();
  const started = useRef(false);
  useEffect(() => {
    if (!rolling) started.current = false;
    if (mobile && !portrait && manualOwnRoll && rolling && !paused && !started.current && document.visibilityState === 'visible') {
      started.current = true;
      try { navigator.vibrate?.([20, 35, 20]); } catch { /* Device/browser may decline vibration. */ }
    }
    return () => { if (started.current) { try { navigator.vibrate?.(0); } catch {} } };
  }, [mobile, portrait, rolling, paused, manualOwnRoll]);
}
