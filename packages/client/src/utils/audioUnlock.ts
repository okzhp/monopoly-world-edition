import { useEffect } from 'react';
import { soundFx } from './audio.js';

export function useAudioUnlock() {
  useEffect(() => {
    const unlock = () => soundFx.unlock();
    const restore = () => { if (document.visibilityState === 'visible') unlock(); };
    // touchend/click, rather than pointerdown alone, cover mobile activation rules.
    document.addEventListener('pointerup', unlock, true);
    document.addEventListener('touchend', unlock, true);
    document.addEventListener('click', unlock, true);
    document.addEventListener('keydown', unlock, true);
    document.addEventListener('visibilitychange', restore);
    window.addEventListener('pageshow', restore);
    return () => {
      document.removeEventListener('pointerup', unlock, true);
      document.removeEventListener('touchend', unlock, true);
      document.removeEventListener('click', unlock, true);
      document.removeEventListener('keydown', unlock, true);
      document.removeEventListener('visibilitychange', restore);
      window.removeEventListener('pageshow', restore);
    };
  }, []);
}
