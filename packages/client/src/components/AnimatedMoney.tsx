import React, { useEffect, useRef, useState } from 'react';
import { formatCurrency } from '../utils/boardLayout.js';

export function AnimatedMoney({ value }: { value: number }) {
  const previous = useRef(value);
  const displayed = useRef(value);
  const [shown, setShown] = useState(value);
  const [delta, setDelta] = useState(0);

  useEffect(() => {
    const change = value - previous.current;
    previous.current = value;
    if (change === 0) return;
    const from = displayed.current;
    // Quantize in displayed dollars, not engine integers (10000 units = $1).
    // Real fractional endpoints retain their precision; whole dollars stay whole.
    const unit = [10_000, 1_000, 100].find(step => from % step === 0 && value % step === 0) ?? 100;
    setDelta(change);
    let id = 0;
    const start = performance.now();
    const draw = (now: number) => {
      const t = Math.min(1, (now - start) / 420);
      const interpolated = from + (value - from) * (1 - Math.pow(1 - t, 3));
      displayed.current = t === 1 ? value : Math.round(interpolated / unit) * unit;
      setShown(displayed.current);
      if (t < 1) id = requestAnimationFrame(draw);
    };
    id = requestAnimationFrame(draw);
    const timer = setTimeout(() => setDelta(0), 1100);
    return () => { cancelAnimationFrame(id); clearTimeout(timer); };
  }, [value]);

  return <span className="money-counter">{formatCurrency(shown)}{delta !== 0 &&
    <small key={value} className={`money-delta ${delta > 0 ? 'income' : 'expense'}`}>
      {delta > 0 ? '+' : '−'}{formatCurrency(Math.abs(delta))}
    </small>}
  </span>;
}
