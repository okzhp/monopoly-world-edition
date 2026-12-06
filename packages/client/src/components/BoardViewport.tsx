import React, { useLayoutEffect, useRef } from 'react';
import { FIXED_BOARD_SIZE } from '../utils/boardLayout.js';
import { useGameViewport } from '../utils/gameViewport.js';
import { clampCamera, fitBoard } from '../utils/mobileLayout.js';

type Point = { x: number; y: number };
export function BoardViewport({ children, overlay, onBoardTap }: { children: React.ReactNode; overlay: React.ReactNode; onBoardTap?: (clientX: number, clientY: number) => void }) {
  const { mobile } = useGameViewport();
  const root = useRef<HTMLDivElement>(null), surface = useRef<HTMLDivElement>(null);
  const viewport = useRef({ width: 0, height: 0, fit: 1 });
  const camera = useRef({ zoom: 1, x: 0, y: 0 });
  const pointers = useRef(new Map<number, Point>()), moved = useRef(false), frame = useRef(0);
  const tapOnCanvas = useRef(false), suppressClickUntil = useRef(0);
  const clearCompatibilityClick = useRef<(() => void) | null>(null);
  const suppressCompatibilityClick = (x: number, y: number) => {
    clearCompatibilityClick.current?.();
    // React may mount a modal before the touch's compatibility click arrives.
    // Capture it at document level so it cannot hit the new modal's backdrop.
    const stop = (event: MouseEvent) => {
      if (Math.abs(event.clientX-x)<6 && Math.abs(event.clientY-y)<6) {
        event.preventDefault(); event.stopImmediatePropagation(); cleanup();
      }
    };
    const timer = setTimeout(() => cleanup(), 500);
    const cleanup = () => { clearTimeout(timer); document.removeEventListener('click', stop, true); clearCompatibilityClick.current = null; };
    document.addEventListener('click', stop, true); clearCompatibilityClick.current = cleanup;
  };
  const gesture = useRef({ x: 0, y: 0, distance: 0, zoom: 1, tx: 0, ty: 0, anchorX: 0, anchorY: 0 });
  const paint = () => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const c = camera.current, v = viewport.current;
      if (surface.current) { surface.current.style.transformOrigin = '0 0'; surface.current.style.transform = `translate(${c.x}px,${c.y}px) scale(${v.fit * c.zoom})`; }
      if (root.current) root.current.dataset.zoom = c.zoom.toFixed(3);
    });
  };
  const move = (nextZoom: number, x: number, y: number) => {
    const v = viewport.current;
    camera.current = { zoom: nextZoom, ...clampCamera(x, y, v.fit * nextZoom, v.width, v.height) };
    paint();
  };
  useLayoutEffect(() => {
    if (!mobile) {
      clearCompatibilityClick.current?.();
      if (surface.current) { surface.current.style.transform = ''; surface.current.style.transformOrigin = ''; }
      return;
    }
    const measure = () => {
      if (!root.current) return;
      const width = root.current.clientWidth, height = root.current.clientHeight;
      if (!width || !height) return;
      const old = viewport.current, c = camera.current;
      const cx = old.width ? (old.width / 2 - c.x) / (old.fit * c.zoom) : FIXED_BOARD_SIZE.width / 2;
      const cy = old.height ? (old.height / 2 - c.y) / (old.fit * c.zoom) : FIXED_BOARD_SIZE.height / 2;
      const fit = fitBoard(width, height); viewport.current = { width, height, fit };
      move(c.zoom, width / 2 - cx * fit * c.zoom, height / 2 - cy * fit * c.zoom);
    };
    measure(); const observer = new ResizeObserver(measure); observer.observe(root.current!);
    return () => { observer.disconnect(); cancelAnimationFrame(frame.current); frame.current = 0; pointers.current.clear(); clearCompatibilityClick.current?.(); };
  }, [mobile]);
  const localPoint = (event: React.PointerEvent) => { const r = root.current!.getBoundingClientRect(); return { x: event.clientX - r.left, y: event.clientY - r.top }; };
  const startGesture = () => {
    const points = [...pointers.current.values()], c = camera.current, v = viewport.current;
    if (!points.length) return;
    const midpoint = points.length > 1 ? { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 } : points[0];
    gesture.current = { x: midpoint.x, y: midpoint.y, distance: points.length > 1 ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) : 0,
      zoom: c.zoom, tx: c.x, ty: c.y, anchorX: (midpoint.x - c.x) / (v.fit * c.zoom), anchorY: (midpoint.y - c.y) / (v.fit * c.zoom) };
  };
  return <div ref={root} className={`board-viewport w-full h-full min-h-0 relative select-none flex ${mobile ? 'overflow-hidden' : 'overflow-auto'}`}
    onClickCapture={event => { if (mobile && (moved.current || performance.now() < suppressClickUntil.current) && !(event.target as HTMLElement).closest('button')) { event.stopPropagation(); event.preventDefault(); } }}
    onPointerDown={event => {
      if (!mobile || (event.target as HTMLElement).closest('button,input,select,a')) return;
      if (!pointers.current.size) { moved.current = false; tapOnCanvas.current = (event.target as HTMLElement).tagName === 'CANVAS'; }
      pointers.current.set(event.pointerId, localPoint(event));
      try { (event.target as HTMLElement).setPointerCapture(event.pointerId); } catch { /* Synthetic events need no pointer capture. */ }
      if (pointers.current.size > 1) moved.current = true;
      startGesture();
    }}
    onPointerMove={event => {
      if (!mobile || !pointers.current.has(event.pointerId)) return;
      pointers.current.set(event.pointerId, localPoint(event));
      const points = [...pointers.current.values()], g = gesture.current, v = viewport.current;
      if (points.length > 1 && g.distance) {
        const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
        const next = Math.max(1, Math.min(3, g.zoom * distance / g.distance));
        move(next, (points[0].x + points[1].x) / 2 - g.anchorX * v.fit * next, (points[0].y + points[1].y) / 2 - g.anchorY * v.fit * next);
      } else {
        const dx = points[0].x - g.x, dy = points[0].y - g.y;
        if (Math.hypot(dx, dy) > 6) moved.current = true;
        move(g.zoom, g.tx + dx, g.ty + dy);
      }
    }}
    onPointerUp={event => {
      const tapped = mobile && pointers.current.has(event.pointerId) && pointers.current.size === 1 && !moved.current && tapOnCanvas.current;
      pointers.current.delete(event.pointerId); startGesture();
      if (tapped && onBoardTap) { suppressClickUntil.current = performance.now() + 500; suppressCompatibilityClick(event.clientX,event.clientY); onBoardTap(event.clientX, event.clientY); }
    }}
    onPointerCancel={event => { pointers.current.delete(event.pointerId); moved.current = true; startGesture(); }}>
    <div ref={surface} className="relative inline-flex items-center justify-center shrink-0 m-auto board-surface" style={mobile ? { position: 'absolute', left: 0, top: 0, margin: 0, width: FIXED_BOARD_SIZE.width, height: FIXED_BOARD_SIZE.height } : undefined}>
      {children}{!mobile && overlay}
    </div>
    {mobile && overlay}
  </div>;
}
