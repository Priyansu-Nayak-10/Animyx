import { cn } from '@/lib/utils';

interface KanjiWatermarkProps {
  char?: string;
  kanji?: string;
  className?: string;
}

export function KanjiWatermark({ char, kanji, className }: KanjiWatermarkProps) {
  const glyph = char ?? kanji;
  if (!glyph) return null;

  return (
    <span
      aria-hidden="true"
      className={cn(
        'font-ax-kanji pointer-events-none select-none font-black leading-none text-[var(--violet)]',
        className,
      )}
    >
      {glyph}
    </span>
  );
}
