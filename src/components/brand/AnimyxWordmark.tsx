import Image from 'next/image';
import { cn } from '@/lib/utils';

const WORDMARK_RATIO = 13108 / 3721;

interface AnimyxWordmarkProps {
  height?: number;
  className?: string;
}

export function AnimyxWordmark({ height = 37, className }: AnimyxWordmarkProps) {
  const width = Math.round(height * WORDMARK_RATIO);

  return (
    <span
      role="img"
      aria-label="Animyx"
      className={cn('inline-flex shrink-0 items-center', className)}
    >
      <Image
        src="/brand/wordmark.svg"
        alt=""
        width={width}
        height={height}
        unoptimized
        priority
        className="block shrink-0 select-none"
        style={{ height, width }}
      />
    </span>
  );
}
