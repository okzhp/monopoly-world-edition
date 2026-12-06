import { useSyncExternalStore } from 'react';
import { MOBILE_ADAPTATION_ENABLED } from './presentation.js';

function readViewport() {
  if (typeof window === 'undefined') return { width: 1280, height: 800, left: 0, top: 0, mobile: false, portrait: false };
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? /Mobi|Android|iPad/.test(navigator.userAgent);
  // A narrow mouse-driven desktop window keeps the desktop layout and scrolling.
  const mobile = MOBILE_ADAPTATION_ENABLED && coarse && Math.min(window.innerWidth, window.innerHeight) <= 900;
  const viewport = window.visualViewport;
  return {
    width: viewport?.width ?? window.innerWidth, height: viewport?.height ?? window.innerHeight,
    left: viewport?.offsetLeft ?? 0, top: viewport?.offsetTop ?? 0,
    mobile, portrait: window.innerHeight > window.innerWidth,
  };
}
let snapshot = readViewport();
const listeners = new Set<() => void>();
let pointerQuery: MediaQueryList | null = null;
function update() {
  const next = readViewport();
  if (Object.keys(next).some(key => next[key as keyof typeof next] !== snapshot[key as keyof typeof next])) {
    snapshot = next; listeners.forEach(listener => listener());
  }
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    window.addEventListener('resize', update);
    document.addEventListener('fullscreenchange', update);
    pointerQuery = window.matchMedia?.('(pointer: coarse)') ?? null;
    pointerQuery?.addEventListener('change', update);
    window.visualViewport?.addEventListener('resize', update);
    window.visualViewport?.addEventListener('scroll', update);
    update();
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      window.removeEventListener('resize', update);
      document.removeEventListener('fullscreenchange', update);
      pointerQuery?.removeEventListener('change', update); pointerQuery = null;
      window.visualViewport?.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('scroll', update);
    }
  };
}
export const useGameViewport = () => useSyncExternalStore(subscribe, () => snapshot, () => snapshot);
