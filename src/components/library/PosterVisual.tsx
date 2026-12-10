'use client';

import { useState } from 'react';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { getFallbackGradient } from './libraryUtils';

interface PosterVisualProps {
  title: string;
  imageUrl?: string | null;
  sizes: string;
  priority?: boolean;
  small?: boolean;
  className?: string;
}

export function PosterVisual({
  title,
  imageUrl,
  sizes,
  priority = false,
  small = false,
  className,
}: PosterVisualProps) {
  const [imgError, setImgError] = useState(false);
  const [a, b, c] = getFallbackGradient(title);
  const initial = title.trim().slice(0, 1).toUpperCase() || 'A';

  return (
    <div
      className={cn(
        'ax-poster-shine relative aspect-[2/3] w-full overflow-hidden',
        small ? 'ax-cut-poster-sm' : 'ax-cut-poster',
        className,
      )}
      style={{
        background: `radial-gradient(circle at 25% 18%, ${b}, transparent 58%), radial-gradient(circle at 85% 92%, ${c}, transparent 55%), linear-gradient(160deg, ${a}, #0a0a0f)`,
      }}
    >
      {imageUrl && !imgError ? (
        <Image
          src={imageUrl}
          alt={title}
          fill
          unoptimized
          priority={priority}
          loading={priority ? undefined : 'lazy'}
          sizes={sizes}
          onError={() => setImgError(true)}
          className="object-cover"
        />
      ) : (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle, rgba(255,255,255,0.2) 1px, transparent 1.5px) 0 0 / 10px 10px',
              maskImage: 'linear-gradient(20deg, #000, transparent 60%)',
              WebkitMaskImage: 'linear-gradient(20deg, #000, transparent 60%)',
            }}
          />
          <span
            aria-hidden="true"
            className={cn(
              'font-ax-display pointer-events-none absolute leading-none text-white opacity-[0.13] select-none',
              small ? 'bottom-[-8px] left-1 text-[3.4rem]' : 'bottom-[-26px] left-2.5 text-[11rem]',
            )}
          >
            {initial}
          </span>
        </>
      )}
    </div>
  );
}
