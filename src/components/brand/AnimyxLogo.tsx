import Image from 'next/image';
import { cn } from '@/lib/utils';

interface AnimyxLogoProps {
  size?: number;
  className?: string;
  withWordmark?: boolean;
  priority?: boolean;
}

export function AnimyxLogo({
  size = 40,
  className,
  withWordmark = false,
  priority = false,
}: AnimyxLogoProps) {
  const src = size <= 64 ? '/brand/logo-128.png' : '/brand/logo-256.png';

  return (
    <span className={cn('inline-flex shrink-0 items-center gap-2.5', className)}>
      <Image
        src={src}
        alt={withWordmark ? '' : 'Animyx'}
        width={size}
        height={size}
        priority={priority}
        className="shrink-0 object-contain"
        style={{ width: size, height: size }}
      />
      {withWordmark && (
        <span className="font-heading text-xl font-bold tracking-tight text-text">
          ANIM<span className="text-accent">YX</span>
        </span>
      )}
    </span>
  );
}
