import React, { useEffect, useRef, useState } from 'react';
import { formatCurrency } from '../utils/boardLayout.js';

export function AnimatedMoney({ value, showCurrency = true, showDelta = true }: { value: number; showCurrency?: boolean; showDelta?: boolean }) {
  const previous = useRef(value);
  const displayed = useRef(value);
  const [shown, setShown] = useState(value);
  const [delta, setDelta] = useState(0);

  useEffect(() => {
    const change = value - previous.current;
    previous.current = value;
    if (change === 0) return;
    const from = displayed.current;
    if (showDelta) setDelta(change);
    let id = 0;
    const start = performance.now();
    const draw = (now: number) => {
      const t = Math.min(1, (now - start) / 420);
      const interpolated = from + (value - from) * (1 - Math.pow(1 - t, 3));
      displayed.current = t === 1 ? value : interpolated;
      setShown(displayed.current);
      if (t < 1) id = requestAnimationFrame(draw);
    };
    id = requestAnimationFrame(draw);
    const timer = showDelta ? setTimeout(() => setDelta(0), 1100) : undefined;
    return () => { cancelAnimationFrame(id); clearTimeout(timer); };
  }, [value, showDelta]);

  const format = (amount: number) => showCurrency ? formatCurrency(amount) : formatCurrency(amount).replace('$', '');
  return <span className="money-counter">{format(shown)}{showDelta && delta !== 0 &&
    <small key={value} className={`money-delta ${delta > 0 ? 'income' : 'expense'}`}>
      {delta > 0 ? '+' : '−'}{format(Math.abs(delta))}
    </small>}
  </span>;
}
