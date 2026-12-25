'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowLeftRight,
  BarChart3,
  Bell,
  Check,
  LayoutGrid,
  Mic,
  Send,
  Sparkles,
} from 'lucide-react';
import { AnimyxLogo } from '@/components/brand/AnimyxLogo';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/utils';

type AlertPreviewKey = 'episode' | 'sequel' | 'dub';

const ALERT_PREVIEWS: Record<
  AlertPreviewKey,
  {
    tabLabel: string;
    badge: string;
    pillRight: string;
    progressClass: string;
    counter: string;
    title: string;
    desc: string;
  }
> = {
  episode: {
    tabLabel: 'Episode 8',
    badge: 'Jujutsu Kaisen • S3',
    pillRight: 'Just now',
    progressClass: 'w-2/3',
    counter: 'EP 8 / 12',
    title: 'Episode 8 is out now',
    desc: 'Added to your Watching list. Watch it, then mark it done.',
  },
  sequel: {
    tabLabel: 'Sequel',
    badge: 'Frieren • Season 2',
    pillRight: 'Sequel',
    progressClass: 'w-full',
    counter: 'ANNOUNCED',
    title: 'Season 2 release confirmed',
    desc: 'A show you completed has a new sequel announced. Track it now.',
  },
  dub: {
    tabLabel: 'Dub Out',
    badge: 'Dandadan • EN Dub',
    pillRight: 'EN Dub',
    progressClass: 'w-5/12',
    counter: 'DUB EP 5',
    title: 'English dub Episode 5 is live',
    desc: 'New English dub episode arrived on your Dub Watch list.',
  },
};

function AlertBannerArt({ variant }: { variant: AlertPreviewKey }) {
  if (variant === 'sequel') {
    return (
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 400 180"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="skySeq" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#0F172A" />
            <stop offset="55%" stopColor="#311C59" />
            <stop offset="100%" stopColor="#6B21A8" />
          </linearGradient>
        </defs>
        <rect width="400" height="180" fill="url(#skySeq)" />
        <circle cx="110" cy="60" r="36" fill="#C084FC" fillOpacity="0.18" />
        <path d="M0,150 Q140,85 260,130 T400,90 L400,180 L0,180 Z" fill="#08060F" />
        <path d="M180,35 L184,48 L197,52 L184,56 L180,69 L176,56 L163,52 L176,48 Z" fill="#F0ABFC" />
        <path d="M310,48 L313,56 L321,59 L313,62 L310,70 L307,62 L299,59 L307,56 Z" fill="#E9D5FF" />
      </svg>
    );
  }

  if (variant === 'dub') {
    return (
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 400 180"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="skyDub" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1E103A" />
            <stop offset="50%" stopColor="#4A1D6B" />
            <stop offset="100%" stopColor="#9D174D" />
          </linearGradient>
        </defs>
        <rect width="400" height="180" fill="url(#skyDub)" />
        <circle cx="200" cy="86" r="52" stroke="#F0ABFC" strokeOpacity="0.22" strokeWidth="1.5" fill="none" />
        <circle cx="200" cy="86" r="76" stroke="#C084FC" strokeOpacity="0.14" strokeWidth="1" fill="none" />
        <path d="M0,152 L90,118 L180,144 L290,108 L400,140 L400,180 L0,180 Z" fill="#08060F" />
      </svg>
    );
  }

  return (
    <svg
      className="absolute inset-0 h-full w-full"
      viewBox="0 0 400 180"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="skyEp" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#191130" />
          <stop offset="55%" stopColor="#2E1A4D" />
          <stop offset="100%" stopColor="#531A4F" />
        </linearGradient>
        <radialGradient id="moonGlow" cx="74%" cy="35%" r="32%">
          <stop offset="0%" stopColor="#F5D0FE" stopOpacity="0.95" />
          <stop offset="55%" stopColor="#D946EF" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#D946EF" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="400" height="180" fill="url(#skyEp)" />
      <circle cx="296" cy="62" r="64" fill="url(#moonGlow)" />
      <circle cx="296" cy="62" r="22" fill="#FDF4FF" fillOpacity="0.92" />
      <circle cx="58" cy="34" r="1.4" fill="#E9D5FF" />
      <circle cx="122" cy="24" r="1.1" fill="#FFFFFF" fillOpacity="0.7" />
      <circle cx="182" cy="52" r="1.5" fill="#F0ABFC" />
      <circle cx="228" cy="26" r="1.1" fill="#E9D5FF" fillOpacity="0.8" />
      <path d="M0,142 L82,94 L162,130 L248,88 L330,132 L400,104 L400,180 L0,180 Z" fill="#120C22" fillOpacity="0.88" />
      <g transform="translate(244, 86)" fill="#08060F">
        <rect x="0" y="6" width="52" height="4" rx="1" />
        <path d="M-4,3 Q26,8 56,3 L54,0 Q26,4 -2,0 Z" />
        <rect x="6" y="13" width="40" height="2.8" />
        <rect x="11" y="6" width="4.5" height="32" />
        <rect x="36.5" y="6" width="4.5" height="32" />
      </g>
      <path d="M0,152 Q120,136 220,154 T400,144 L400,180 L0,180 Z" fill="#08060F" />
    </svg>
  );
}

export function LandingPage() {
  const { showToast } = useToast();
  const [alertKey, setAlertKey] = useState<AlertPreviewKey>('episode');
  const [sampleCompleted, setSampleCompleted] = useState(false);
  const [sampleMuted, setSampleMuted] = useState(false);
  const [stepWatching, setStepWatching] = useState(false);
  const [stepBellOn, setStepBellOn] = useState(true);

  const preview = ALERT_PREVIEWS[alertKey];

  return (
    <div id="top" className="relative flex min-h-screen flex-col overflow-x-hidden bg-[#08060F] text-[#F8FAFC]">
      {/* 1. Sticky Glass Navbar */}
      <header className="sticky top-0 z-50 w-full border-b border-purple-400/15 bg-[#08060F]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-8">
          <Link
            href="/"
            aria-label="Animyx home"
            className="group inline-flex shrink-0 items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <AnimyxLogo size={36} withWordmark priority />
            <span className="hidden font-mono text-[9px] font-semibold tracking-[0.22em] text-[#C084FC]/70 sm:inline">
              アニメクス
            </span>
          </Link>

          <nav aria-label="Primary Navigation" className="flex items-center gap-2 sm:gap-6">
            <a
              href="#features"
              className="hidden text-sm font-medium text-slate-300 transition-colors hover:text-white md:inline-block"
            >
              Features
            </a>
            <a
              href="#how-it-works"
              className="hidden text-sm font-medium text-slate-300 transition-colors hover:text-white md:inline-block"
            >
              How it works
            </a>
            <Link
              href="/explore"
              className="hidden text-sm font-medium text-slate-300 transition-colors hover:text-white sm:inline-block"
            >
              Explore
            </Link>
            <Link
              href="/login"
              className="inline-flex shrink-0 whitespace-nowrap items-center rounded-full border border-purple-300/20 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-white transition-all hover:border-purple-300/45 hover:bg-white/[0.09] sm:px-4 sm:text-sm"
            >
              Sign in
            </Link>
            <div className="drop-shadow-[0_6px_18px_rgba(168,85,247,0.45)]">
              <Link
                href="/signup"
                className="chamfer-btn inline-flex shrink-0 whitespace-nowrap items-center rounded-tl-xl rounded-tr-xl rounded-bl-xl bg-gradient-to-r from-[#A855F7] to-[#D946EF] px-3.5 py-2.5 font-heading text-xs font-bold tracking-wide text-white transition-all hover:from-[#C084FC] hover:to-[#E879F9] active:scale-[0.98] sm:px-5 sm:text-sm"
              >
                Get started
              </Link>
            </div>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* 2. Hero Section */}
        <section className="landing-atmosphere relative overflow-hidden border-b border-purple-400/10">
          <div aria-hidden="true" className="manga-speedlines pointer-events-none absolute inset-0" />
          <div aria-hidden="true" className="halftone-corner-tl pointer-events-none absolute top-0 left-0 h-72 w-72" />
          <div aria-hidden="true" className="halftone-corner-br pointer-events-none absolute right-0 bottom-0 h-80 w-80" />

          {/* Faint Kanji Watermarks */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 right-[6%] select-none font-heading text-[240px] leading-none font-bold text-purple-300/[0.03] sm:text-[320px]"
          >
            星
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-2 left-[42%] hidden select-none font-heading text-[180px] leading-none font-bold text-fuchsia-300/[0.025] lg:block"
          >
            番
          </div>

          {/* Drifting Spark Petals */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            <svg
              className="landing-petal h-3.5 w-3.5 text-fuchsia-400/45"
              style={{ left: '12%', animationDuration: '13s', animationDelay: '0s' }}
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M12 2C9 6 6 9 6 13a6 6 0 0012 0c0-4-3-7-6-11z" />
            </svg>
            <svg
              className="landing-petal h-2.5 w-2.5 text-purple-300/45"
              style={{ left: '34%', animationDuration: '16s', animationDelay: '3s' }}
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z" />
            </svg>
            <svg
              className="landing-petal h-3 w-3 text-pink-400/40"
              style={{ left: '62%', animationDuration: '14.5s', animationDelay: '1.5s' }}
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M12 2C9 6 6 9 6 13a6 6 0 0012 0c0-4-3-7-6-11z" />
            </svg>
            <svg
              className="landing-petal h-2.5 w-2.5 text-fuchsia-300/50"
              style={{ left: '84%', animationDuration: '18s', animationDelay: '5s' }}
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z" />
            </svg>
          </div>

          <div className="relative z-10 mx-auto grid max-w-[1440px] grid-cols-1 items-center gap-12 px-4 pt-14 pb-20 sm:px-8 sm:pt-20 sm:pb-24 lg:grid-cols-12 lg:gap-10">
            {/* Left Column */}
            <div className="max-w-2xl space-y-6 lg:col-span-7">
              <div className="inline-flex items-center gap-2.5 rounded-full border border-purple-400/30 bg-[#110D1E]/90 px-3.5 py-1.5 backdrop-blur-md">
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  <span className="pulse-beacon absolute inline-flex h-full w-full rounded-full bg-[#D946EF]" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#D946EF]" />
                </span>
                <span className="font-mono text-[11px] font-bold tracking-[0.14em] uppercase text-[#C084FC]">
                  ANIME TRACKER WITH TELEGRAM ALERTS
                </span>
              </div>

              <h1 className="font-heading text-4xl leading-[1.04] font-bold tracking-tight text-white sm:text-6xl lg:text-[64px]">
                Never miss an <br />
                <span className="bg-gradient-to-r from-[#C084FC] via-[#A855F7] to-[#D946EF] bg-clip-text pr-1 italic text-transparent">
                  episode again.
                </span>
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-slate-300/90 sm:text-lg">
                Track what you watch, and get a Telegram message the moment a new episode, sequel or
                dub is out.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <div className="drop-shadow-[0_10px_28px_rgba(168,85,247,0.48)]">
                  <Link
                    href="/signup"
                    className="chamfer-btn inline-flex items-center rounded-tl-xl rounded-tr-xl rounded-bl-xl bg-gradient-to-r from-[#A855F7] to-[#D946EF] px-7 py-3.5 font-heading text-sm font-bold tracking-wide text-white transition-all hover:from-[#C084FC] hover:to-[#E879F9] active:scale-[0.98] sm:text-base"
                  >
                    Start tracking
                  </Link>
                </div>

                <Link
                  href="/login"
                  className="rounded-xl border border-purple-300/20 bg-[#110D1E] px-6 py-3.5 text-sm font-semibold text-white transition-all hover:border-purple-300/45 hover:bg-[#19132B] sm:text-base"
                >
                  Sign in
                </Link>

                <a
                  href="#features"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-[#C084FC] transition-colors hover:text-white"
                >
                  <span>See features</span>
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs font-medium text-slate-300/85">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-[#D946EF]" aria-hidden="true" />
                  <span>Instant Telegram Bot</span>
                </span>
                <span className="hidden text-purple-400/40 sm:inline">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-[#C084FC]" aria-hidden="true" />
                  <span>MAL / AniList Import</span>
                </span>
                <span className="hidden text-purple-400/40 sm:inline">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-[#A855F7]" aria-hidden="true" />
                  <span>Dub &amp; Sequel Radar</span>
                </span>
              </div>
            </div>

            {/* Right Column: Interactive Sample Alert Card */}
            <div className="flex justify-center lg:col-span-5 lg:justify-end">
              <div className="relative w-full max-w-[435px]">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-4 rounded-[34px] bg-gradient-to-tr from-[#A855F7]/25 via-purple-700/15 to-[#D946EF]/25 blur-2xl"
                />

                <div className="relative space-y-4 rounded-3xl border border-purple-400/25 bg-[#110D1E]/95 p-5 shadow-[0_28px_65px_-12px_rgba(4,2,10,0.92)] backdrop-blur-2xl sm:p-6">
                  {/* Key-Animation Corner Reticles */}
                  <span className="reticle-corner pointer-events-none absolute top-2.5 left-2.5 h-3 w-3 rounded-tl-sm border-t-2 border-l-2 border-[#C084FC]/60" />
                  <span className="reticle-corner pointer-events-none absolute top-2.5 right-2.5 h-3 w-3 rounded-tr-sm border-t-2 border-r-2 border-[#C084FC]/60" />
                  <span className="reticle-corner pointer-events-none absolute bottom-2.5 left-2.5 h-3 w-3 rounded-bl-sm border-b-2 border-l-2 border-[#D946EF]/60" />
                  <span className="reticle-corner pointer-events-none absolute right-2.5 bottom-2.5 h-3 w-3 rounded-br-sm border-r-2 border-b-2 border-[#D946EF]/60" />

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="inline-flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-[#D946EF] shadow-[0_0_8px_#D946EF]" />
                      <span className="font-mono text-[10px] font-bold tracking-[0.16em] uppercase text-[#C084FC]">
                        SAMPLE ALERT
                      </span>
                    </div>

                    <div
                      role="tablist"
                      aria-label="Sample alert preview"
                      className="inline-flex items-center rounded-lg border border-purple-400/20 bg-[#08060F] p-0.5 font-mono text-[10px]"
                    >
                      {(Object.keys(ALERT_PREVIEWS) as AlertPreviewKey[]).map((key) => {
                        const active = alertKey === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setAlertKey(key)}
                            className={cn(
                              'cursor-pointer rounded-md px-2 py-1 transition-all sm:px-2.5',
                              active
                                ? 'border border-purple-400/35 bg-gradient-to-r from-[#A855F7]/30 to-[#D946EF]/30 font-semibold text-white'
                                : 'border border-transparent text-slate-400 hover:text-white',
                            )}
                          >
                            {ALERT_PREVIEWS[key].tabLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Dynamic Illustrated Banner */}
                  <div className="relative h-44 w-full overflow-hidden rounded-2xl border border-purple-300/20 bg-[#19122E] transition-all duration-300">
                    <AlertBannerArt variant={alertKey} />

                    <div className="absolute top-3 right-3 left-3 z-10 flex items-center justify-between gap-2">
                      <span className="rounded-lg border border-purple-300/20 bg-[#08060F]/80 px-2.5 py-1 font-mono text-[10px] font-bold text-purple-100 backdrop-blur-md">
                        {preview.badge}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-fuchsia-400/30 bg-[#08060F]/80 px-2.5 py-1 font-mono text-[10px] font-semibold text-fuchsia-200 backdrop-blur-md">
                        <Send className="h-3 w-3" aria-hidden="true" />
                        <span>{preview.pillRight}</span>
                      </span>
                    </div>

                    <div className="absolute inset-x-3 bottom-3 z-10 flex items-center gap-3 rounded-xl border border-purple-300/15 bg-[#08060F]/85 px-3 py-1.5 backdrop-blur-md">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                        <div
                          className={cn(
                            'h-full rounded-full bg-gradient-to-r from-[#A855F7] to-[#D946EF] transition-all duration-500',
                            preview.progressClass,
                          )}
                        />
                      </div>
                      <span className="shrink-0 font-mono text-[10px] font-bold text-slate-100 tabular-nums">
                        {preview.counter}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <h2 className="font-heading text-xl font-bold tracking-tight text-white">
                      {preview.title}
                    </h2>
                    <p className="text-xs leading-relaxed text-slate-300/80 sm:text-sm">
                      {preview.desc}
                    </p>
                  </div>

                  <div className="space-y-2.5 pt-1">
                    <Link
                      href="/signup"
                      className="flex w-full items-center justify-center rounded-xl bg-gradient-to-r from-[#A855F7] to-[#D946EF] px-4 py-3 font-heading text-sm font-bold text-white shadow-[0_10px_30px_-6px_rgba(168,85,247,0.55)] transition-all hover:from-[#C084FC] hover:to-[#E879F9] active:scale-[0.99]"
                    >
                      Open in Animyx
                    </Link>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        aria-pressed={sampleCompleted}
                        onClick={() => {
                          setSampleCompleted((v) => {
                            const next = !v;
                            if (next) showToast('Marked as completed on your Watching list!', 'success');
                            return next;
                          });
                        }}
                        className={cn(
                          'flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-all sm:text-sm',
                          sampleCompleted
                            ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-300'
                            : 'border-purple-300/20 bg-[#08060F]/85 text-white hover:border-emerald-400/50 hover:bg-[#19132B]',
                        )}
                      >
                        <span>{sampleCompleted ? '✓ Completed' : 'Complete'}</span>
                      </button>

                      <button
                        type="button"
                        aria-pressed={sampleMuted}
                        onClick={() => {
                          setSampleMuted((v) => {
                            const next = !v;
                            if (next) showToast('Alerts muted for this anime.', 'info');
                            return next;
                          });
                        }}
                        className={cn(
                          'flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-all sm:text-sm',
                          sampleMuted
                            ? 'border-[#C084FC]/55 bg-purple-500/20 text-[#C084FC]'
                            : 'border-purple-300/20 bg-[#08060F]/85 text-white hover:border-[#C084FC]/50 hover:bg-[#19132B]',
                        )}
                      >
                        <span>{sampleMuted ? 'Muted' : 'Mute'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Core Capabilities (3x2 Grid) */}
        <section id="features" aria-labelledby="features-heading" className="mx-auto max-w-[1440px] px-4 py-20 sm:px-8 sm:py-24">
          <div className="mb-12 max-w-2xl">
            <span className="font-mono text-[11px] font-bold tracking-[0.18em] uppercase text-[#C084FC]">
              CORE CAPABILITIES
            </span>
            <h2 id="features-heading" className="mt-2 font-heading text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Everything your watchlist needs
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {/* Card 1: Your library */}
            <article className="animyx-glass-card relative flex flex-col justify-between space-y-6 rounded-2xl p-6">
              <span className="reticle-corner pointer-events-none absolute top-2.5 left-2.5 h-3 w-3 border-t border-l border-purple-400/35" />
              <span className="reticle-corner pointer-events-none absolute right-2.5 bottom-2.5 h-3 w-3 border-r border-b border-purple-400/35" />
              <div className="space-y-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#A855F7]/35 bg-[#A855F7]/15 text-[#C084FC]">
                  <LayoutGrid className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-heading text-lg font-bold text-white">Your library</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                    Keep Watching, Completed and Plan to Watch lists in one place.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-purple-400/10 pt-3">
                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] font-semibold">
                  <span className="rounded border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 text-sky-300">Watching</span>
                  <span className="rounded border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-emerald-300">Completed</span>
                  <span className="rounded border border-amber-400/30 bg-amber-500/15 px-2 py-0.5 text-amber-300">Plan to Watch</span>
                </div>
                <div className="flex -space-x-2" aria-hidden="true">
                  <span className="h-7 w-5 rounded border border-[#110D1E] bg-gradient-to-b from-purple-500 to-indigo-900" />
                  <span className="h-7 w-5 rounded border border-[#110D1E] bg-gradient-to-b from-fuchsia-500 to-purple-900" />
                  <span className="h-7 w-5 rounded border border-[#110D1E] bg-gradient-to-b from-pink-400 to-rose-900" />
                </div>
              </div>
            </article>

            {/* Card 2: Episode alerts */}
            <article className="animyx-glass-card relative flex flex-col justify-between space-y-6 rounded-2xl p-6">
              <span className="reticle-corner pointer-events-none absolute top-2.5 left-2.5 h-3 w-3 border-t border-l border-purple-400/35" />
              <span className="reticle-corner pointer-events-none absolute right-2.5 bottom-2.5 h-3 w-3 border-r border-b border-purple-400/35" />
              <div className="space-y-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#D946EF]/35 bg-[#D946EF]/15 text-[#F0ABFC]">
                  <Bell className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-heading text-lg font-bold text-white">Episode alerts</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                    Get a Telegram message when a new episode of a show you follow airs.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 border-t border-purple-400/10 pt-3 font-mono text-[11px] font-semibold text-[#C084FC]">
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  <span className="pulse-beacon absolute inline-flex h-full w-full rounded-full bg-[#D946EF]" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#D946EF]" />
                </span>
                <span>Live airdate ping →</span>
              </div>
            </article>

            {/* Card 3: Sequel alerts */}
            <article className="animyx-glass-card relative flex flex-col justify-between space-y-6 rounded-2xl p-6">
              <span className="reticle-corner pointer-events-none absolute top-2.5 left-2.5 h-3 w-3 border-t border-l border-purple-400/35" />
              <span className="reticle-corner pointer-events-none absolute right-2.5 bottom-2.5 h-3 w-3 border-r border-b border-purple-400/35" />
              <div className="space-y-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#A855F7]/35 bg-[#A855F7]/15 text-[#C084FC]">
                  <Sparkles className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-heading text-lg font-bold text-white">Sequel alerts</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                    Finished a show? Hear when its next season is announced or starts.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 border-t border-purple-400/10 pt-3 font-mono text-[10px]">
                <span className="rounded border border-purple-400/20 bg-[#08060F] px-2 py-0.5 font-bold text-slate-300">S1</span>
                <span className="font-bold text-[#D946EF]">→</span>
                <span className="rounded border border-fuchsia-400/40 bg-gradient-to-r from-[#A855F7]/25 to-[#D946EF]/25 px-2.5 py-0.5 font-bold text-fuchsia-200">
                  S2 Announced
                </span>
              </div>
            </article>

            {/* Card 4: Dub Watch */}
            <article className="animyx-glass-card relative flex flex-col justify-between space-y-6 rounded-2xl p-6">
              <span className="reticle-corner pointer-events-none absolute top-2.5 left-2.5 h-3 w-3 border-t border-l border-purple-400/35" />
              <span className="reticle-corner pointer-events-none absolute right-2.5 bottom-2.5 h-3 w-3 border-r border-b border-purple-400/35" />
              <div className="space-y-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#D946EF]/35 bg-[#D946EF]/15 text-[#F0ABFC]">
                  <Mic className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-heading text-lg font-bold text-white">Dub Watch</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                    Follow shows you want in English and get told when a dub arrives.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-purple-400/10 pt-3">
                <span className="font-mono text-[11px] font-semibold text-[#C084FC]">
                  English dub release tracking →
                </span>
                <div className="flex h-4 shrink-0 items-end gap-[3px]" aria-hidden="true">
                  <span className="wave-bar w-[3px] rounded-full bg-[#A855F7]" style={{ animationDelay: '0s' }} />
                  <span className="wave-bar w-[3px] rounded-full bg-[#D946EF]" style={{ animationDelay: '0.2s' }} />
                  <span className="wave-bar w-[3px] rounded-full bg-[#C084FC]" style={{ animationDelay: '0.4s' }} />
                  <span className="wave-bar w-[3px] rounded-full bg-[#D946EF]" style={{ animationDelay: '0.15s' }} />
                </div>
              </div>
            </article>

            {/* Card 5: Insights */}
            <article className="animyx-glass-card relative flex flex-col justify-between space-y-6 rounded-2xl p-6">
              <span className="reticle-corner pointer-events-none absolute top-2.5 left-2.5 h-3 w-3 border-t border-l border-purple-400/35" />
              <span className="reticle-corner pointer-events-none absolute right-2.5 bottom-2.5 h-3 w-3 border-r border-b border-purple-400/35" />
              <div className="space-y-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#A855F7]/35 bg-[#A855F7]/15 text-[#C084FC]">
                  <BarChart3 className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-heading text-lg font-bold text-white">Insights</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                    See what you watch most and how your taste changes over time.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-purple-400/10 pt-3">
                <span className="font-mono text-[11px] font-semibold text-[#C084FC]">
                  Genres, studios &amp; pace stats →
                </span>
                <div className="flex h-4 shrink-0 items-end gap-1" aria-hidden="true">
                  <span className="h-2 w-1.5 rounded-sm bg-purple-500/40" />
                  <span className="h-3.5 w-1.5 rounded-sm bg-purple-400/70" />
                  <span className="h-2.5 w-1.5 rounded-sm bg-fuchsia-400/60" />
                  <span className="h-4 w-1.5 rounded-sm bg-gradient-to-t from-[#A855F7] to-[#D946EF]" />
                </div>
              </div>
            </article>

            {/* Card 6: Import and export */}
            <article className="animyx-glass-card relative flex flex-col justify-between space-y-6 rounded-2xl p-6">
              <span className="reticle-corner pointer-events-none absolute top-2.5 left-2.5 h-3 w-3 border-t border-l border-purple-400/35" />
              <span className="reticle-corner pointer-events-none absolute right-2.5 bottom-2.5 h-3 w-3 border-r border-b border-purple-400/35" />
              <div className="space-y-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#D946EF]/35 bg-[#D946EF]/15 text-[#F0ABFC]">
                  <ArrowLeftRight className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-heading text-lg font-bold text-white">Import and export</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                    Bring your list in, or take a copy of it out, whenever you like.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 border-t border-purple-400/10 pt-3 font-mono text-[10px] font-bold">
                <span className="rounded border border-blue-400/40 bg-[#2E51A2]/30 px-2 py-0.5 text-blue-200">MAL XML</span>
                <span className="rounded border border-purple-400/35 bg-purple-500/20 px-2 py-0.5 text-purple-200">JSON</span>
                <span className="rounded border border-fuchsia-400/35 bg-fuchsia-500/20 px-2 py-0.5 text-fuchsia-200">CSV</span>
              </div>
            </article>
          </div>
        </section>

        {/* 4. Three Steps */}
        <section id="how-it-works" aria-labelledby="steps-heading" className="mx-auto max-w-[1440px] border-t border-purple-400/10 px-4 py-20 sm:px-8 sm:py-24">
          <div className="mb-12 max-w-2xl">
            <span className="font-mono text-[11px] font-bold tracking-[0.18em] uppercase text-[#D946EF]">
              HOW IT WORKS
            </span>
            <h2 id="steps-heading" className="mt-2 font-heading text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Three steps
            </h2>
          </div>

          <div className="relative grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-14 right-[18%] left-[18%] hidden h-px bg-gradient-to-r from-[#A855F7]/50 via-[#D946EF]/55 to-[#A855F7]/50 lg:block"
            />

            {/* Step 01 */}
            <div className="storyboard-card animyx-glass-card relative flex flex-col justify-between space-y-6 rounded-2xl p-6 sm:p-7">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="ep-numeral-outline font-heading text-5xl leading-none font-bold transition-all duration-200">
                    01
                  </span>
                  <span className="rounded-full border border-purple-400/25 bg-[#08060F] px-2.5 py-1 font-mono text-[10px] font-bold text-[#C084FC]">
                    STEP 01
                  </span>
                </div>
                <div>
                  <h3 className="font-heading text-xl font-bold text-white">Add a show</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                    Search and put it on your Watching list.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-purple-400/20 bg-[#08060F] px-3.5 py-2.5 text-xs">
                <span className="truncate font-medium text-slate-200">Frieren: Beyond Journey&apos;s End</span>
                <button
                  type="button"
                  onClick={() => {
                    setStepWatching((v) => {
                      const next = !v;
                      if (next) showToast('Added Frieren to your Watching list!', 'success');
                      return next;
                    });
                  }}
                  className={cn(
                    'shrink-0 cursor-pointer rounded-md border px-2.5 py-1 font-mono text-[10px] font-bold transition-all',
                    stepWatching
                      ? 'border-emerald-400/45 bg-emerald-500/20 text-emerald-300'
                      : 'border-purple-400/40 bg-purple-500/20 text-purple-200 hover:bg-purple-500/35',
                  )}
                >
                  {stepWatching ? '✓ Watching' : '+ Watching'}
                </button>
              </div>
            </div>

            {/* Step 02 */}
            <div className="storyboard-card animyx-glass-card relative flex flex-col justify-between space-y-6 rounded-2xl p-6 sm:p-7">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="ep-numeral-outline font-heading text-5xl leading-none font-bold transition-all duration-200">
                    02
                  </span>
                  <span className="rounded-full border border-purple-400/25 bg-[#08060F] px-2.5 py-1 font-mono text-[10px] font-bold text-[#C084FC]">
                    STEP 02
                  </span>
                </div>
                <div>
                  <h3 className="font-heading text-xl font-bold text-white">Connect Telegram</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                    Link your chat once and turn the bell on.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-purple-400/20 bg-[#08060F] px-3.5 py-2.5 text-xs">
                <span className="inline-flex items-center gap-2 font-medium text-slate-200">
                  <span className="pulse-beacon h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
                  <span>Animyx Bot</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setStepBellOn((v) => {
                      const next = !v;
                      showToast(next ? 'Telegram alert bell turned ON!' : 'Telegram alert bell paused.', 'info');
                      return next;
                    });
                  }}
                  className={cn(
                    'shrink-0 cursor-pointer rounded-md border px-2.5 py-1 font-mono text-[10px] font-bold transition-all',
                    stepBellOn
                      ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-300'
                      : 'border-slate-700 bg-slate-800 text-slate-400',
                  )}
                >
                  {stepBellOn ? 'Bell ON' : 'Bell OFF'}
                </button>
              </div>
            </div>

            {/* Step 03 */}
            <div className="storyboard-card animyx-glass-card relative flex flex-col justify-between space-y-6 rounded-2xl p-6 sm:p-7">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="ep-numeral-outline font-heading text-5xl leading-none font-bold transition-all duration-200">
                    03
                  </span>
                  <span className="rounded-full border border-purple-400/25 bg-[#08060F] px-2.5 py-1 font-mono text-[10px] font-bold text-[#C084FC]">
                    STEP 03
                  </span>
                </div>
                <div>
                  <h3 className="font-heading text-xl font-bold text-white">Get the alert</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                    New episode out? Your phone buzzes, one tap opens Animyx.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-fuchsia-400/35 bg-[#08060F] px-3.5 py-2.5 text-xs">
                <span className="truncate font-medium text-white">Episode 8 is out now</span>
                <span className="shrink-0 font-mono text-[10px] font-bold text-[#D946EF]">1-tap open</span>
              </div>
            </div>
          </div>
        </section>

        {/* 5. Final CTA Banner */}
        <section aria-label="Get Started" className="mx-auto max-w-[1440px] px-4 pt-4 pb-20 sm:px-8">
          <div className="relative overflow-hidden rounded-3xl border border-purple-400/25 bg-gradient-to-br from-[#191032] via-[#110D1E] to-[#240F2F] px-6 py-16 text-center shadow-[0_28px_70px_-14px_rgba(4,2,10,0.92)] sm:px-12 sm:py-22">
            <div aria-hidden="true" className="halftone-cta pointer-events-none absolute inset-0" />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-10 right-6 select-none font-heading text-[200px] leading-none font-bold text-fuchsia-300/[0.045] sm:right-14 sm:text-[260px]"
            >
              次
            </div>

            <svg aria-hidden="true" className="pulse-beacon absolute top-10 left-12 h-5 w-5 text-purple-300/45" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z" />
            </svg>
            <svg
              aria-hidden="true"
              className="pulse-beacon absolute bottom-14 left-24 h-3.5 w-3.5 text-fuchsia-400/50"
              style={{ animationDelay: '0.7s' }}
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z" />
            </svg>
            <svg
              aria-hidden="true"
              className="pulse-beacon absolute top-16 right-20 h-4 w-4 text-purple-200/40"
              style={{ animationDelay: '1.2s' }}
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z" />
            </svg>

            <div className="relative z-10 mx-auto max-w-xl space-y-5">
              <h2 className="font-heading text-3xl leading-[1.08] font-bold tracking-tight text-white sm:text-5xl">
                Your next episode is{' '}
                <span className="bg-gradient-to-r from-[#C084FC] to-[#D946EF] bg-clip-text italic text-transparent">
                  waiting.
                </span>
              </h2>
              <p className="text-sm leading-relaxed text-slate-300/85 sm:text-base">
                Set up your list in a few minutes and let Animyx do the watching for the release dates.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3.5 pt-3">
                <div className="drop-shadow-[0_12px_30px_rgba(168,85,247,0.5)]">
                  <Link
                    href="/signup"
                    className="chamfer-btn inline-flex items-center rounded-tl-xl rounded-tr-xl rounded-bl-xl bg-gradient-to-r from-[#A855F7] to-[#D946EF] px-7 py-3.5 font-heading text-sm font-bold text-white transition-all hover:from-[#C084FC] hover:to-[#E879F9] active:scale-[0.98] sm:text-base"
                  >
                    Create free account
                  </Link>
                </div>

                <Link
                  href="/login"
                  className="rounded-xl border border-purple-300/25 bg-[#08060F]/85 px-6 py-3.5 text-sm font-semibold text-white transition-all hover:border-purple-300/50 hover:bg-[#19132B] sm:text-base"
                >
                  Sign in
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 6. Footer */}
      <footer className="border-t border-purple-400/15 bg-[#08060F]">
        <div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-5 px-4 py-8 sm:px-8 md:flex-row md:items-center">
          <div className="flex flex-wrap items-center gap-3">
            <AnimyxLogo size={26} withWordmark />
            <span className="text-xs text-slate-400 sm:text-sm">Anime tracking with alerts.</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-400 sm:text-sm">
            <a href="#features" className="transition-colors hover:text-[#C084FC]">
              Features
            </a>
            <a href="#how-it-works" className="transition-colors hover:text-[#C084FC]">
              How it works
            </a>
            <Link href="/explore" className="transition-colors hover:text-[#C084FC]">
              Explore
            </Link>
            <Link href="/login" className="transition-colors hover:text-[#C084FC]">
              Sign in
            </Link>
            <Link href="/signup" className="font-semibold text-white transition-colors hover:text-[#D946EF]">
              Sign up
            </Link>
            <Link href="/privacy" className="transition-colors hover:text-[#C084FC]">
              Privacy
            </Link>
            <Link href="/terms" className="transition-colors hover:text-[#C084FC]">
              Terms
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
