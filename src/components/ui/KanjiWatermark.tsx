import { cn } from '@/lib/utils';

interface KanjiWatermarkProps {
  kanji?: string;
  className?: string;
}

export function KanjiWatermark({ kanji, className }: KanjiWatermarkProps) {
  if (!kanji) return null;

  return (
    <span
      aria-hidden="true"
      className={cn(
        'font-ax-kanji pointer-events-none select-none font-black leading-none text-[var(--violet)]',
        className,
      )}
    >
      {kanji}
    </span>
  );
}
