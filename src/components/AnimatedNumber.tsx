import { useEffect, useState } from 'react';
import { formatCompactTHB, formatInt, formatTHB } from '../utils/format';

interface AnimatedNumberProps {
  value: number;
  format?: 'thb' | 'compact' | 'int' | 'pct';
  prefix?: string;
  suffix?: string;
  decimals?: number;
  duration?: number;
  className?: string;
}

export function AnimatedNumber({
  value,
  format = 'int',
  prefix = '',
  suffix = '',
  decimals = 2,
  duration = 600,
  className = '',
}: AnimatedNumberProps) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const target = Number.isFinite(value) ? value : 0;

    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(target * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  let formatted = '';
  if (format === 'thb') formatted = formatTHB(display, decimals);
  else if (format === 'compact') formatted = formatCompactTHB(display);
  else if (format === 'pct') formatted = display.toFixed(decimals);
  else formatted = formatInt(display);

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
