import { useLayoutEffect, useRef } from 'react';
import { useGameViewport } from './gameViewport.js';
import { computeBoardLayout, FIXED_BOARD_SIZE } from './boardLayout.js';

/** Place compact mobile deeds inside the visible board centre, away from road tiles. */
export function useDeedPlacement() {
  const ref = useRef<HTMLDivElement>(null);
  const { mobile, width, height } = useGameViewport();
  useLayoutEffect(() => {
    const overlay = ref.current;
    if (!mobile || !overlay) return;
    const game = overlay.closest('.game-screen');
    const pane = game?.querySelector('.mobile-map-pane');
    const canvas = pane?.querySelector('canvas');
    if (!pane || !canvas) return;
    const measure = () => {
      const p = pane.getBoundingClientRect(), c = canvas.getBoundingClientRect(), o = overlay.getBoundingClientRect();
      const corner = computeBoardLayout(FIXED_BOARD_SIZE.width,FIXED_BOARD_SIZE.height)[0].width;
      const padX = c.width * corner / FIXED_BOARD_SIZE.width, padY = c.height * corner / FIXED_BOARD_SIZE.height;
      let left=Math.max(p.left+4,c.left+padX+4),right=Math.min(p.right-4,c.right-padX-4);
      let top=Math.max(p.top+4,c.top+padY+4),bottom=Math.min(p.bottom-4,c.bottom-padY-4);
      // At a highly zoomed/panned edge there may be no visible centre left.
      if(right-left<180||bottom-top<150){left=p.left+4;right=p.right-4;top=p.top+4;bottom=p.bottom-4;}
      const values = {
        x: (left + right) / 2 - o.left,
        y: (top + bottom) / 2 - o.top,
        width: Math.min(380, right - left),
        'max-height': Math.min(224, bottom - top),
      };
      for(const [key,value] of Object.entries(values))overlay.style.setProperty(`--deed-${key}`,`${Math.max(0,value)}px`);
    };
    measure(); const observer=new ResizeObserver(measure);observer.observe(pane);observer.observe(canvas);
    return()=>observer.disconnect();
  },[mobile,width,height]);
  return ref;
}
