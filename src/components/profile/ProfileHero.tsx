'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Check, Edit3, X } from 'lucide-react';
import { KanjiWatermark } from '@/components/ui/KanjiWatermark';

interface ProfileHeroProps {
  displayName: string;
  initial: string;
  level: number;
  xp: number;
  nextLevelXp: number;
  xpPct: number;
  editingName: boolean;
  draftName: string;
  savingName: boolean;
  onStartEdit: () => void;
  onDraftChange: (value: string) => void;
  onSaveName: (e: FormEvent) => void;
  onCancelEdit: () => void;
}

export function ProfileHero({
  displayName,
  initial,
  level,
  xp,
  nextLevelXp,
  xpPct,
  editingName,
  draftName,
  savingName,
  onStartEdit,
  onDraftChange,
  onSaveName,
  onCancelEdit,
}: ProfileHeroProps) {
  const [fillWidth, setFillWidth] = useState(0);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      const id = window.setTimeout(() => setFillWidth(xpPct), 0);
      return () => window.clearTimeout(id);
    }
    const id = window.setTimeout(() => setFillWidth(xpPct), 150);
    return () => window.clearTimeout(id);
  }, [xpPct]);

  return (
    <section className="ax-hero px-4 py-5 sm:px-6 sm:py-[26px]">
      {/* Speed lines */}
      <div aria-hidden="true" className="ax-speed-lines pointer-events-none absolute inset-0" />

      {/* Halftone dots */}
      <div
        aria-hidden="true"
        className="ax-halftone pointer-events-none absolute -top-5 -right-5 h-[210px] w-[340px]"
      />

      {/* Giant faint kanji watermark */}
      <KanjiWatermark
        char="夢"
        className="absolute right-1.5 -top-4 text-[7rem] opacity-10 sm:right-[60px] sm:-top-[30px] sm:text-[12rem] sm:opacity-[0.14]"
      />

      <div className="relative z-10 grid grid-cols-[auto_1fr] items-center gap-[18px] md:grid-cols-[auto_1fr_minmax(260px,420px)] md:gap-6">
        {/* Avatar + Outer Ring + LV Badge */}
        <div className="font-ax-display relative grid h-[68px] w-[68px] shrink-0 place-items-center rounded-[20px] bg-[linear-gradient(135deg,#7c3aed,#c026d3)] text-[2.4rem] leading-none text-white shadow-[0_8px_28px_rgba(192,38,211,0.5)] before:pointer-events-none before:absolute before:-inset-1.5 before:rounded-[25px] before:border before:border-[rgba(196,181,253,0.35)] md:h-[92px] md:w-[92px] md:rounded-[26px] md:text-[3.4rem] md:before:rounded-[31px]">
          <span>{initial}</span>
          <span className="font-ax-display absolute -right-2.5 -bottom-2.5 rounded-full border border-[var(--ax-violet)] bg-[#0d0d15] px-2.5 py-[3px] text-base leading-none tracking-[0.08em] text-[var(--ax-accent)] tabular-nums">
            LV {level}
          </span>
        </div>

        {/* Name Row + Level XP Summary */}
        <div className="min-w-0">
          {editingName ? (
            <form onSubmit={onSaveName} className="flex flex-wrap items-center gap-2">
              <input
                autoFocus
                type="text"
                minLength={3}
                value={draftName}
                onChange={(e) => onDraftChange(e.target.value)}
                aria-label="Edit username"
                className="h-10 rounded-xl border border-[var(--ax-line)] bg-[#0d0d15] px-3 text-sm font-semibold text-[var(--ax-text)] outline-none focus:border-[var(--ax-magenta)]"
              />
              <button
                type="submit"
                disabled={savingName}
                aria-label="Save username"
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-[linear-gradient(135deg,#7c3aed,#c026d3)] text-white shadow-[0_4px_14px_rgba(192,38,211,0.4)] transition-opacity hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Cancel edit"
                onClick={onCancelEdit}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--ax-line)] bg-[var(--ax-card)] text-[var(--ax-muted)] transition-colors hover:border-[var(--ax-violet)] hover:text-[var(--ax-text)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          ) : (
            <div className="flex items-center gap-2.5">
              <h1 className="truncate text-[1.5rem] font-semibold leading-[1.1] text-[var(--ax-text)] md:text-[2.1rem]">
                {displayName}
              </h1>
              <button
                type="button"
                aria-label="Edit name"
                onClick={onStartEdit}
                className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full border border-[var(--ax-line)] bg-[rgba(19,19,28,0.7)] text-[var(--ax-accent)] transition-colors hover:border-[var(--ax-violet)] hover:bg-[rgba(124,58,237,0.28)] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7c3aed] cursor-pointer motion-reduce:transition-none"
              >
                <Edit3 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          <p className="mt-2 text-[0.88rem] font-medium text-[var(--ax-accent)] tabular-nums">
            Level {level} · {xp.toLocaleString()} / {nextLevelXp.toLocaleString()} XP
          </p>
        </div>

        {/* XP Progress Block */}
        <div className="col-span-full w-full md:col-span-1 md:max-w-[420px]">
          <div className="mb-2.5 flex items-center justify-between text-[0.8rem] tabular-nums">
            <b className="font-semibold text-[var(--ax-accent)]">Level {level}</b>
            <span className="text-[var(--ax-muted)]">
              {xpPct}% to Level {level + 1}
            </span>
          </div>

          <div
            role="progressbar"
            aria-valuenow={xpPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Level ${level} XP progress`}
            className="h-3 w-full rounded-full bg-white/[0.07]"
          >
            <div
              className="relative h-full rounded-full bg-[linear-gradient(135deg,#7c3aed,#c026d3)] shadow-[0_0_18px_rgba(192,38,211,0.65)] transition-[width] duration-[1300ms] ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:shadow-none motion-reduce:transition-none"
              style={{ width: `${fillWidth}%` }}
            >
              <span
                aria-hidden="true"
                className="ax-xp-shimmer pointer-events-none absolute inset-0 rounded-full motion-reduce:hidden"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -right-2.5 top-1/2 -translate-y-1/2 text-[1.15rem] leading-none text-white [text-shadow:0_0_10px_#e879f9]"
              >
                ✦
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
