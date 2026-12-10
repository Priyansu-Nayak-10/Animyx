'use client';

import { useEffect, useState } from 'react';

interface StatCardsProps {
  total: number;
  watching: number;
  completed: number;
  meanScore: string | null;
}

function CountUpNumber({ target }: { target: number }) {
  const [display, setDisplay] = useState(target);

  useEffect(() => {
    if (target <= 0) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    let frame = 0;
    const steps = Math.min(18, Math.max(6, target));
    let rafId = 0;
    const step = () => {
      frame += 1;
      const next = Math.round((frame / steps) * target);
      setDisplay(next);
      if (frame < steps) {
        rafId = window.requestAnimationFrame(step);
      }
    };
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [target]);

  return <>{display}</>;
}

export function StatCards({ total, watching, completed, meanScore }: StatCardsProps) {
  const items: Array<{ label: string; numeric?: number; text?: string }> = [
    { label: 'Total anime', numeric: total },
    { label: 'Watching', numeric: watching },
    { label: 'Completed', numeric: completed },
    { label: 'Mean score', text: meanScore ?? '—' },
  ];

  return (
    <section
      aria-label="Library statistics"
      className="mt-[18px] grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3.5"
    >
      {items.map((item) => (
        <div
          key={item.label}
          className="ax-stat pt-4 pr-[18px] pb-3.5 pl-[22px]"
        >
          <small className="block text-[0.7rem] tracking-[0.16em] text-[var(--ax-muted)] uppercase">
            {item.label}
          </small>
          <b className="font-ax-display ax-stat-num mt-1 block text-[2.3rem] leading-none tracking-[0.03em] tabular-nums sm:text-[2.9rem]">
            {typeof item.numeric === 'number' ? (
              <CountUpNumber target={item.numeric} />
            ) : (
              item.text
            )}
          </b>
        </div>
      ))}
    </section>
  );
}
