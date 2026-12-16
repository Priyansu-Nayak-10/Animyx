'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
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
import { cn } from '@/lib/utils';

type AlertPreviewKey = 'episode' | 'sequel' | 'dub';

const ALERT_PREVIEWS: Record<
  AlertPreviewKey,
  {
    tabLabel: string;
    show: string;
    progressClass: string;
    counter: string;
    title: string;
    desc: string;
  }
> = {
  episode: {
    tabLabel: 'Episode 8',
    show: 'Jujutsu Kaisen • S3',
    progressClass: 'w-2/3',
    counter: 'EP 8 / 12',
    title: 'Episode 8 is out now',
    desc: 'Added to your Watching list. Watch it, then mark it done.',
  },
  sequel: {
    tabLabel: 'Sequel',
    show: 'Frieren • Season 2',
    progressClass: 'w-full',
    counter: 'ANNOUNCED',
    title: 'Season 2 release date confirmed',
    desc: 'A show you completed has a new sequel scheduled. Want to track it?',
  },
  dub: {
    tabLabel: 'Dub Out',
    show: 'Dandadan • English Dub',
    progressClass: 'w-5/12',
    counter: 'DUB EP 5',
    title: 'English dub Episode 5 is live',
    desc: 'New English dub episode arrived on your Dub Watch list.',
  },
};

export function LandingPage() {
  const [alertKey, setAlertKey] = useState<AlertPreviewKey>('episode');
  const [sampleCompleted, setSampleCompleted] = useState(false);
  const [sampleMuted, setSampleMuted] = useState(false);

  const preview = ALERT_PREVIEWS[alertKey];

  return (
    <div
      id="top"
      className="relative flex min-h-screen flex-col overflow-x-hidden bg-bg text-text"
      style={{
        backgroundImage:
          'radial-gradient(circle at 20% 8%, rgba(192, 38, 211, 0.1) 0%, transparent 42%), radial-gradient(circle at 80% 14%, rgba(124, 58, 237, 0.14) 0%, transparent 46%), radial-gradient(circle at 50% 92%, rgba(124, 58, 237, 0.08) 0%, transparent 45%)',
      }}
    >
      {/* 1. Sticky Top Navigation */}
      <header className="sticky top-0 z-40 w-full border-b border-border/80 bg-bg/85 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-8">
          <Link
            href="/"
            aria-label="Animyx home"
            className="inline-flex shrink-0 items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <AnimyxLogo size={34} withWordmark priority />
          </Link>

          <nav aria-label="Primary Navigation" className="flex items-center gap-3 sm:gap-6">
            <a
              href="#features"
              className="hidden text-sm font-medium text-muted transition-colors hover:text-text md:inline-block"
            >
              Features
            </a>
            <a
              href="#how-it-works"
              className="hidden text-sm font-medium text-muted transition-colors hover:text-text md:inline-block"
            >
              How it works
            </a>
            <Link
              href="/explore"
              className="hidden text-sm font-medium text-muted transition-colors hover:text-text sm:inline-block"
            >
              Explore
            </Link>
            <Link
              href="/login"
              className="inline-flex min-h-10 items-center rounded-xl border border-border bg-card px-4 text-xs font-semibold text-text transition-colors hover:border-accent/50 hover:bg-card-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:text-sm"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="accent-gradient inline-flex min-h-10 items-center rounded-xl px-4 text-xs font-bold text-white shadow-[0_0_24px_rgba(124,58,237,0.4)] transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:px-5 sm:text-sm"
            >
              Get started
            </Link>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 sm:px-8">
        {/* 2. Hero Split */}
        <section className="grid grid-cols-1 items-center gap-12 pt-12 pb-16 sm:pt-16 sm:pb-24 lg:grid-cols-12 lg:gap-10 lg:pt-20">
          {/* Left Column */}
          <div className="max-w-2xl space-y-6 lg:col-span-7">
            <div className="inline-flex items-center gap-2.5 rounded-full border border-accent/25 bg-card px-3.5 py-1.5">
              <span className="relative flex h-2 w-2" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent-pink opacity-75 motion-reduce:animate-none" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-accent-pink" />
              </span>
              <span className="text-[11px] font-bold tracking-[0.14em] uppercase text-accent">
                ANIME TRACKER WITH TELEGRAM ALERTS
              </span>
            </div>

            <h1 className="font-heading text-4xl font-extrabold leading-[1.06] tracking-tight text-text sm:text-5xl lg:text-[62px]">
              Never miss an <br className="hidden sm:inline" />
              <span className="bg-gradient-to-r from-text via-accent to-accent-pink bg-clip-text text-transparent">
                episode again.
              </span>
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-muted sm:text-lg">
              Track what you watch, and get a Telegram message the moment a new episode, sequel or
              dub is out.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <Link
                href="/signup"
                className="accent-gradient inline-flex min-h-12 items-center rounded-xl px-7 text-sm font-bold text-white shadow-[0_10px_30px_-6px_rgba(192,38,211,0.45)] transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:text-base"
              >
                Start tracking
              </Link>

              <Link
                href="/login"
                className="inline-flex min-h-12 items-center rounded-xl border border-border bg-card px-6 text-sm font-semibold text-text transition-colors hover:border-accent/50 hover:bg-card-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:text-base"
              >
                Sign in
              </Link>

              <a
                href="#features"
                className="inline-flex min-h-12 items-center px-3 text-sm font-semibold text-muted transition-colors hover:text-accent sm:text-base"
              >
                See features
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs font-medium text-muted">
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-4 w-4 text-accent-pink" aria-hidden="true" />
                <span>Instant Telegram Bot</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-4 w-4 text-accent" aria-hidden="true" />
                <span>MAL / AniList Import</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-4 w-4 text-accent-pink" aria-hidden="true" />
                <span>Dub &amp; Sequel Radar</span>
              </span>
            </div>
          </div>

          {/* Right Column: Interactive Sample Alert Card */}
          <div className="flex justify-center lg:col-span-5 lg:justify-end">
            <div className="relative w-full max-w-[430px]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-3 rounded-[32px] bg-gradient-to-tr from-violet/25 via-magenta/15 to-accent/20 blur-2xl"
              />

              <div className="relative space-y-4 rounded-3xl border border-border bg-card/95 p-5 shadow-[0_28px_65px_-12px_rgba(4,3,12,0.9)] backdrop-blur-xl sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-accent-pink" aria-hidden="true" />
                    <span className="text-[10px] font-bold tracking-[0.16em] uppercase text-muted">
                      SAMPLE ALERT
                    </span>
                  </div>

                  <div
                    role="tablist"
                    aria-label="Sample alert preview"
                    className="inline-flex items-center rounded-lg border border-border bg-bg p-0.5 text-[10px]"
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
                            'rounded-md px-2 py-1 font-medium transition cursor-pointer',
                            active
                              ? 'bg-card-hover font-semibold text-text'
                              : 'text-muted hover:text-text',
                          )}
                        >
                          {ALERT_PREVIEWS[key].tabLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Illustrated Key-Art Banner in Animyx Palette */}
                <div className="relative h-44 w-full overflow-hidden rounded-2xl border border-border bg-card-2">
                  <svg
                    className="absolute inset-0 h-full w-full"
                    viewBox="0 0 400 190"
                    preserveAspectRatio="xMidYMid slice"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id="animyxSkyGrad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#13131c" />
                        <stop offset="55%" stopColor="#2e1065" />
                        <stop offset="100%" stopColor="#701a75" />
                      </linearGradient>
                      <radialGradient id="animyxMoon" cx="72%" cy="34%" r="32%">
                        <stop offset="0%" stopColor="#e879f9" stopOpacity="0.95" />
                        <stop offset="55%" stopColor="#c026d3" stopOpacity="0.35" />
                        <stop offset="100%" stopColor="#7c3aed" stopOpacity="0" />
                      </radialGradient>
                    </defs>
                    <rect width="400" height="190" fill="url(#animyxSkyGrad)" />
                    <circle cx="288" cy="64" r="68" fill="url(#animyxMoon)" />
                    <circle cx="288" cy="64" r="24" fill="#f5f3ff" fillOpacity="0.9" />
                    <circle cx="52" cy="34" r="1.4" fill="#c4b5fd" fillOpacity="0.8" />
                    <circle cx="115" cy="24" r="1" fill="#f5f3ff" fillOpacity="0.6" />
                    <circle cx="178" cy="48" r="1.6" fill="#e879f9" fillOpacity="0.85" />
                    <circle cx="225" cy="22" r="1.2" fill="#c4b5fd" fillOpacity="0.7" />
                    <circle cx="348" cy="32" r="1.3" fill="#f5f3ff" fillOpacity="0.75" />
                    <path
                      d="M0,145 L75,96 L150,132 L235,88 L325,134 L400,104 L400,190 L0,190 Z"
                      fill="#13131c"
                      fillOpacity="0.88"
                    />
                    <g transform="translate(248, 86)" fill="#0a0a0f">
                      <rect x="0" y="6" width="54" height="4" rx="1.5" />
                      <path d="M-4,3 Q27,8 58,3 L56,0 Q27,4 -2,0 Z" />
                      <rect x="6" y="13" width="42" height="3" />
                      <rect x="12" y="6" width="4.5" height="34" />
                      <rect x="37.5" y="6" width="4.5" height="34" />
                    </g>
                    <path
                      d="M0,158 L48,158 L48,140 L92,140 L92,162 L155,162 L155,148 L210,148 L210,166 L400,166 L400,190 L0,190 Z"
                      fill="#0a0a0f"
                    />
                    <rect x="58" y="148" width="6" height="6" rx="1" fill="#e879f9" fillOpacity="0.75" />
                    <rect x="70" y="148" width="6" height="6" rx="1" fill="#c4b5fd" fillOpacity="0.65" />
                    <rect x="168" y="154" width="8" height="5" rx="1" fill="#e879f9" fillOpacity="0.6" />
                  </svg>

                  <div className="absolute top-3 right-3 left-3 flex items-center justify-between gap-2">
                    <span className="rounded-lg border border-white/15 bg-bg/80 px-2.5 py-1 text-[10px] font-bold text-accent backdrop-blur-md">
                      {preview.show}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-accent/30 bg-bg/80 px-2.5 py-1 text-[10px] font-semibold text-accent-pink backdrop-blur-md">
                      <Send className="h-3 w-3" aria-hidden="true" />
                      <span>Just now</span>
                    </span>
                  </div>

                  <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-bg/85 px-3 py-1.5 backdrop-blur-md">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                      <div
                        className={cn(
                          'accent-gradient h-full rounded-full transition-all duration-300',
                          preview.progressClass,
                        )}
                      />
                    </div>
                    <span className="shrink-0 text-[10px] font-bold text-text tabular-nums">
                      {preview.counter}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h2 className="font-heading text-lg font-extrabold tracking-tight text-text sm:text-xl">
                    {preview.title}
                  </h2>
                  <p className="text-xs leading-relaxed text-muted sm:text-sm">{preview.desc}</p>
                </div>

                <div className="space-y-2.5 pt-1">
                  <Link
                    href="/signup"
                    className="accent-gradient flex min-h-11 w-full items-center justify-center rounded-xl px-4 text-sm font-bold text-white shadow-[0_8px_22px_rgba(124,58,237,0.35)] transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    Open in Animyx
                  </Link>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setSampleCompleted((v) => !v)}
                      aria-pressed={sampleCompleted}
                      className={cn(
                        'flex min-h-10 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-all cursor-pointer sm:text-sm',
                        sampleCompleted
                          ? 'border-success/50 bg-success/15 text-success'
                          : 'border-border bg-bg text-text hover:border-success/40 hover:bg-card-hover',
                      )}
                    >
                      <span>{sampleCompleted ? '✓ Completed' : 'Complete'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSampleMuted((v) => !v)}
                      aria-pressed={sampleMuted}
                      className={cn(
                        'flex min-h-10 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-all cursor-pointer sm:text-sm',
                        sampleMuted
                          ? 'border-accent/50 bg-accent-tint text-accent'
                          : 'border-border bg-bg text-text hover:border-accent/40 hover:bg-card-hover',
                      )}
                    >
                      <span>{sampleMuted ? 'Muted' : 'Mute'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Features Section (3x2 Symmetric Grid) */}
        <section id="features" aria-labelledby="features-heading" className="border-t border-border/80 py-14 sm:py-20">
          <div className="mb-10 max-w-2xl sm:mb-12">
            <span className="text-[11px] font-bold tracking-[0.16em] uppercase text-accent">
              CORE CAPABILITIES
            </span>
            <h2
              id="features-heading"
              className="mt-2 font-heading text-3xl font-extrabold tracking-tight text-text sm:text-4xl"
            >
              Everything your watchlist needs
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            <article className="flex flex-col justify-between space-y-5 rounded-2xl border border-border bg-card p-6 transition-all hover:-translate-y-0.5 hover:border-accent/45 hover:bg-card-hover sm:p-7 motion-reduce:hover:translate-y-0">
              <div className="space-y-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-accent-pink/30 bg-accent-pink/15 text-accent-pink">
                  <LayoutGrid className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-heading text-lg font-bold text-text">Your library</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">
                    Keep Watching, Completed and Plan to Watch lists in one place.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 pt-2 text-[10px] font-semibold">
                <span className="rounded border border-status-watching/30 bg-status-watching/15 px-2 py-0.5 text-status-watching">
                  Watching
                </span>
                <span className="rounded border border-success/30 bg-success/15 px-2 py-0.5 text-success">
                  Completed
                </span>
                <span className="rounded border border-status-plan/30 bg-status-plan/15 px-2 py-0.5 text-status-plan">
                  Plan to Watch
                </span>
              </div>
            </article>

            <article className="flex flex-col justify-between space-y-5 rounded-2xl border border-border bg-card p-6 transition-all hover:-translate-y-0.5 hover:border-accent/45 hover:bg-card-hover sm:p-7 motion-reduce:hover:translate-y-0">
              <div className="space-y-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-accent/30 bg-accent-tint text-accent">
                  <Bell className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-heading text-lg font-bold text-text">Episode alerts</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">
                    Get a Telegram message when a new episode of a show you follow airs.
                  </p>
                </div>
              </div>
              <div className="pt-2 text-[11px] font-semibold text-accent">
                Real-time airdate ping →
              </div>
            </article>

            <article className="flex flex-col justify-between space-y-5 rounded-2xl border border-border bg-card p-6 transition-all hover:-translate-y-0.5 hover:border-accent/45 hover:bg-card-hover sm:p-7 motion-reduce:hover:translate-y-0">
              <div className="space-y-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-accent-pink/30 bg-accent-pink/15 text-accent-pink">
                  <Sparkles className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-heading text-lg font-bold text-text">Sequel alerts</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">
                    Finished a show? Hear when its next season is announced or starts.
                  </p>
                </div>
              </div>
              <div className="pt-2 text-[11px] font-semibold text-accent-pink">
                Auto-linked franchise radar →
              </div>
            </article>

            <article className="flex flex-col justify-between space-y-5 rounded-2xl border border-border bg-card p-6 transition-all hover:-translate-y-0.5 hover:border-accent/45 hover:bg-card-hover sm:p-7 motion-reduce:hover:translate-y-0">
              <div className="space-y-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-accent/30 bg-accent-tint text-accent">
                  <Mic className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-heading text-lg font-bold text-text">Dub Watch</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">
                    Follow shows you want in English and get told when a dub arrives.
                  </p>
                </div>
              </div>
              <div className="pt-2 text-[11px] font-semibold text-accent">
                English dub release tracking →
              </div>
            </article>

            <article className="flex flex-col justify-between space-y-5 rounded-2xl border border-border bg-card p-6 transition-all hover:-translate-y-0.5 hover:border-accent/45 hover:bg-card-hover sm:p-7 motion-reduce:hover:translate-y-0">
              <div className="space-y-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-accent-pink/30 bg-accent-pink/15 text-accent-pink">
                  <BarChart3 className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-heading text-lg font-bold text-text">Insights</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">
                    See what you watch most and how your taste changes over time.
                  </p>
                </div>
              </div>
              <div className="pt-2 text-[11px] font-semibold text-accent-pink">
                Genres, studios &amp; pace stats →
              </div>
            </article>

            <article className="flex flex-col justify-between space-y-5 rounded-2xl border border-border bg-card p-6 transition-all hover:-translate-y-0.5 hover:border-accent/45 hover:bg-card-hover sm:p-7 motion-reduce:hover:translate-y-0">
              <div className="space-y-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-accent/30 bg-accent-tint text-accent">
                  <ArrowLeftRight className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-heading text-lg font-bold text-text">Import and export</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">
                    Bring your list in, or take a copy of it out, whenever you like.
                  </p>
                </div>
              </div>
              <div className="pt-2 text-[11px] font-semibold text-accent">
                MAL XML, JSON &amp; CSV ready →
              </div>
            </article>
          </div>
        </section>

        {/* 4. Three Steps Section */}
        <section id="how-it-works" aria-labelledby="steps-heading" className="border-t border-border/80 py-14 sm:py-20">
          <div className="mb-10 max-w-2xl sm:mb-12">
            <span className="text-[11px] font-bold tracking-[0.16em] uppercase text-accent-pink">
              HOW IT WORKS
            </span>
            <h2
              id="steps-heading"
              className="mt-2 font-heading text-3xl font-extrabold tracking-tight text-text sm:text-4xl"
            >
              Three steps
            </h2>
          </div>

          <div className="relative grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-14 right-[16%] left-[16%] hidden h-px bg-gradient-to-r from-violet/45 via-accent/45 to-magenta/45 lg:block"
            />

            <div className="relative flex flex-col justify-between space-y-6 rounded-2xl border border-border bg-card p-6 sm:p-8">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-heading text-4xl font-extrabold leading-none text-accent sm:text-5xl">
                    1
                  </span>
                  <span className="rounded-full border border-border bg-bg px-2.5 py-1 text-[10px] font-semibold text-muted">
                    STEP 01
                  </span>
                </div>
                <div className="space-y-2 pt-1">
                  <h3 className="font-heading text-xl font-bold text-text">Add a show</h3>
                  <p className="text-sm leading-relaxed text-muted">
                    Search and put it on your Watching list.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-bg px-3.5 py-2.5 text-xs">
                <span className="truncate text-text/90">Frieren: Beyond Journey&apos;s End</span>
                <span className="shrink-0 rounded bg-accent-tint px-2 py-0.5 text-[10px] font-bold text-accent">
                  + Watching
                </span>
              </div>
            </div>

            <div className="relative flex flex-col justify-between space-y-6 rounded-2xl border border-border bg-card p-6 sm:p-8">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-heading text-4xl font-extrabold leading-none text-accent sm:text-5xl">
                    2
                  </span>
                  <span className="rounded-full border border-border bg-bg px-2.5 py-1 text-[10px] font-semibold text-muted">
                    STEP 02
                  </span>
                </div>
                <div className="space-y-2 pt-1">
                  <h3 className="font-heading text-xl font-bold text-text">Connect Telegram</h3>
                  <p className="text-sm leading-relaxed text-muted">
                    Link your chat once and turn the bell on.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-bg px-3.5 py-2.5 text-xs">
                <span className="inline-flex items-center gap-2 font-medium text-accent">
                  <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />
                  <span>Animyx Bot</span>
                </span>
                <span className="text-[10px] font-bold text-success">Bell ON</span>
              </div>
            </div>

            <div className="relative flex flex-col justify-between space-y-6 rounded-2xl border border-border bg-card p-6 sm:p-8">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-heading text-4xl font-extrabold leading-none text-accent sm:text-5xl">
                    3
                  </span>
                  <span className="rounded-full border border-border bg-bg px-2.5 py-1 text-[10px] font-semibold text-muted">
                    STEP 03
                  </span>
                </div>
                <div className="space-y-2 pt-1">
                  <h3 className="font-heading text-xl font-bold text-text">Get the alert</h3>
                  <p className="text-sm leading-relaxed text-muted">
                    New episode out? Your phone buzzes, one tap opens Animyx.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-accent-pink/30 bg-bg px-3.5 py-2.5 text-xs">
                <span className="font-medium text-text">📺 Episode 8 is out now</span>
                <span className="text-[10px] font-bold text-accent-pink">1-tap open</span>
              </div>
            </div>
          </div>
        </section>

        {/* 5. Bottom CTA Banner */}
        <section aria-label="Get Started" className="py-10 sm:py-16">
          <div className="relative overflow-hidden rounded-3xl border border-border bg-card px-6 py-14 text-center shadow-[0_22px_50px_-12px_rgba(5,4,14,0.75)] sm:px-12 sm:py-20">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle at 50% 20%, rgba(192,38,211,0.16), transparent 60%), radial-gradient(circle at 20% 90%, rgba(124,58,237,0.14), transparent 55%)',
              }}
            />

            <div className="relative z-10 mx-auto max-w-xl space-y-5">
              <h2 className="font-heading text-3xl font-extrabold leading-tight tracking-tight text-text sm:text-4xl lg:text-[42px]">
                Your next episode is waiting.
              </h2>
              <p className="text-sm leading-relaxed text-muted sm:text-base">
                Set up your list in a few minutes and let Animyx do the watching for the release
                dates.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-3">
                <Link
                  href="/signup"
                  className="accent-gradient inline-flex min-h-12 items-center rounded-xl px-7 text-sm font-bold text-white shadow-[0_10px_30px_-6px_rgba(192,38,211,0.45)] transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:text-base"
                >
                  Create free account
                </Link>
                <Link
                  href="/login"
                  className="inline-flex min-h-12 items-center rounded-xl border border-border bg-bg px-6 text-sm font-semibold text-text transition-colors hover:border-accent/50 hover:bg-card-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:text-base"
                >
                  Sign in
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 6. Footer */}
      <footer className="mt-6 w-full border-t border-border/80">
        <div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-4 px-4 py-8 sm:flex-row sm:items-center sm:px-8">
          <div className="flex items-center gap-3 text-xs text-muted sm:text-sm">
            <AnimyxLogo size={24} withWordmark />
            <span>Anime tracking with alerts.</span>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs text-muted sm:text-sm">
            <a href="#features" className="transition-colors hover:text-text">
              Features
            </a>
            <a href="#how-it-works" className="transition-colors hover:text-text">
              How it works
            </a>
            <Link href="/explore" className="transition-colors hover:text-text">
              Explore
            </Link>
            <Link href="/login" className="transition-colors hover:text-text">
              Sign in
            </Link>
            <Link href="/signup" className="font-semibold text-accent transition-colors hover:text-accent-pink">
              Sign up
            </Link>
            <Link href="/privacy" className="transition-colors hover:text-text">
              Privacy
            </Link>
            <Link href="/terms" className="transition-colors hover:text-text">
              Terms
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
