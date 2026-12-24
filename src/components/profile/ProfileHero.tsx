'use client';

import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ProfileHeroProps {
  variant: 'full' | 'slim';
  displayName: string;
  email?: string | null;
  isAdmin?: boolean;
  initial: string;
  avatarUrl: string | null;
  memberSince: string | null;
  onEditProfile: () => void;
}

export function ProfileAvatarTile({
  avatarUrl,
  initial,
  sizeClass,
  radiusClass,
  textClass,
}: {
  avatarUrl: string | null;
  initial: string;
  sizeClass: string;
  radiusClass: string;
  textClass: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const resolvedUrl = avatarUrl;
  const showImage = Boolean(resolvedUrl) && !imgFailed;

  return (
    <div
      className={cn(
        'relative flex shrink-0 items-center justify-center overflow-hidden bg-[linear-gradient(135deg,#a855f7,#7c3aed)] font-bold text-[#f2f0fa] shadow-[0_8px_24px_rgba(124,58,237,0.35)]',
        sizeClass,
        radiusClass,
        textClass,
      )}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={resolvedUrl!}
          alt=""
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span aria-hidden="true">{initial}</span>
      )}
    </div>
  );
}

export function ProfileHero({
  variant,
  displayName,
  email,
  isAdmin = false,
  initial,
  avatarUrl,
  memberSince,
  onEditProfile,
}: ProfileHeroProps) {
  const isFull = variant === 'full';

  return (
    <section
      className={cn(
        'relative overflow-hidden rounded-[20px] border border-[#3a2a63]',
        isFull ? 'p-5 sm:p-[30px]' : 'px-5 py-4 sm:px-6',
      )}
      style={{
        background: 'linear-gradient(135deg, #2b1559 0%, #15131f 100%)',
      }}
    >
      {/* Subtle diagonal line pattern */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'repeating-linear-gradient(115deg, transparent 0 22px, rgba(196,181,253,0.04) 22px 24px)',
        }}
      />

      <div
        className={cn(
          'relative z-10 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between',
        )}
      >
        <div className="flex min-w-0 items-center gap-4 sm:gap-5">
          {isFull ? (
            <div className="relative shrink-0">
              <ProfileAvatarTile
                avatarUrl={avatarUrl}
                initial={initial}
                sizeClass="h-24 w-24 sm:h-[112px] sm:w-[112px]"
                radiusClass="rounded-[28px]"
                textClass="text-4xl sm:text-[44px]"
              />
              <button
                type="button"
                aria-label="Change avatar"
                onClick={onEditProfile}
                className="absolute -right-1.5 -bottom-1.5 flex h-10 w-10 items-center justify-center rounded-full border border-[#3a2a63] bg-[#14131c] text-[#f2f0fa] shadow-md transition-colors hover:border-[#a855f7] hover:bg-[#1e1a2e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] cursor-pointer"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <ProfileAvatarTile
              avatarUrl={avatarUrl}
              initial={initial}
              sizeClass="h-14 w-14"
              radiusClass="rounded-[16px]"
              textClass="text-xl"
            />
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1
                className={cn(
                  'min-w-0 truncate font-bold tracking-tight text-[#f2f0fa]',
                  isFull ? 'text-2xl sm:text-[36px] sm:leading-[1.15]' : 'text-[22px] leading-tight',
                )}
              >
                {displayName}
              </h1>
              {isAdmin && (
                <span className="shrink-0 rounded-full border border-[#c084fc]/50 bg-[#7c3aed]/30 px-2.5 py-0.5 font-mono text-[11px] font-bold tracking-wider text-[#e9d5ff] uppercase">
                  Admin
                </span>
              )}
            </div>
            {email && (
              <p
                title={email}
                className={cn(
                  'mt-0.5 max-w-full truncate text-[#c4b5fd]/90',
                  isFull ? 'text-xs sm:text-sm' : 'text-xs',
                )}
              >
                {email}
              </p>
            )}
            {memberSince && (
              <p className={cn('mt-1 text-[#a9a5c4]', isFull ? 'text-sm' : 'text-xs')}>
                Member since {memberSince}
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onEditProfile}
          className={cn(
            'inline-flex shrink-0 items-center justify-center rounded-[12px] font-semibold transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] cursor-pointer',
            isFull
              ? 'self-start sm:self-auto bg-[linear-gradient(135deg,#a855f7,#7c3aed)] px-5 py-2.5 text-sm text-white hover:opacity-95'
              : 'self-start sm:self-auto border border-[#3a2a63] bg-[#14131c]/80 px-4 py-2 text-xs text-[#f2f0fa] hover:border-[#a855f7]',
          )}
        >
          Edit profile
        </button>
      </div>
    </section>
  );
}
