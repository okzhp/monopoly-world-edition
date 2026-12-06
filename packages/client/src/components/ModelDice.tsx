import React, { useEffect, useRef } from 'react';
import { modelFrame } from '../three/models.js';

export function ModelDice({
  value,
  rolling,
  alternate = false,
  paused = false,
  compact = false
}: {
  value: number;
  rolling: boolean;
  alternate?: boolean;
  paused?: boolean;
  compact?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const elapsed = useRef(0);

  useEffect(() => {
    let id = 0;
    let last = 0;
    if (!rolling) elapsed.current = 0;

    const draw = (now: number) => {
      if (!paused) elapsed.current += last ? Math.min(now - last, 32) : 16;
      last = now;
      const reduced =
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
        document.documentElement.classList.contains('reduced-motion');
      const angle = rolling && !reduced ? elapsed.current * 0.008 * (alternate ? -1 : 1) : 0;
      const frame = modelFrame('dice', '#f4ecdc', value, angle, alternate);
      const ctx = ref.current?.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, 160, 160);
        if (frame) {
          ctx.drawImage(frame, 0, 0);
        } else {
          ctx.fillStyle = '#efe8d9';
          ctx.fillRect(18, 18, 124, 124);
          ctx.fillStyle = '#18283b';
          ctx.font = 'bold 70px sans-serif';
          ctx.fillText(String(value), 60, 108);
        }
      }
      if (rolling && !paused) id = requestAnimationFrame(draw);
    };

    id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, [value, rolling, alternate, paused]);

  return (
    <canvas
      ref={ref}
      width={160}
      height={160}
      data-testid="dice-cube"
      data-value={value}
      data-rolling={rolling}
      aria-label={`骰子 ${value} 点`}
      className={`model-dice shrink-0 ${compact ? 'model-dice-compact' : ''}`}
    />
  );
}
