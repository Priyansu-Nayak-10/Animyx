'use client';

import type { CSSProperties, ReactNode } from 'react';
import Link from 'next/link';
import { Send } from 'lucide-react';
import { AnimyxLogo } from '@/components/brand/AnimyxLogo';
import { AuthEmailProvider } from './AuthEmailContext';

const THUMB_GRADIENTS: Array<[string, string]> = [
  ['#7f1d1d', '#ea580c'],
  ['#1e1b4b', '#7c3aed'],
  ['#052e2b', '#0d9488'],
  ['#3b0764', '#c026d3'],
];

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <AuthEmailProvider>
      <main className="theme-anime grid min-h-dvh grid-cols-1 gap-3 bg-[#0a0a0f] p-3 text-[#f5f3ff] min-[960px]:grid-cols-[1.05fr_1fr] min-[960px]:p-5">
        {/* Left Showcase Panel */}
        <section
          className="relative flex flex-col justify-between overflow-hidden rounded-[22px] border border-[rgba(196,181,253,0.12)] p-[22px] min-[960px]:rounded-[28px] min-[960px]:p-8"
          style={{
            background:
              'radial-gradient(620px 420px at 30% 22%, rgba(124,58,237,.5), transparent 70%), radial-gradient(480px 340px at 95% 85%, rgba(192,38,211,.28), transparent 70%), linear-gradient(165deg, #1a1033, #0f0c1c 55%, #0a0a0f)',
          }}
        >
          {/* Speed lines */}
          <div aria-hidden="true" className="ax-speed-lines pointer-events-none absolute inset-0" />

          {/* Screentone dots bottom-left */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-0 h-[45%] w-[60%]"
            style={{
              background:
                'radial-gradient(circle, rgba(192,38,211,.5) 1.3px, transparent 1.9px) 0 0 / 11px 11px',
              maskImage: 'linear-gradient(20deg, #000, transparent 70%)',
              WebkitMaskImage: 'linear-gradient(20deg, #000, transparent 70%)',
            }}
          />

          {/* Faint decorative 星 watermark (same style as Calendar day-tab watermarks) */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-[30px] -right-2.5 select-none font-heading text-[11rem] font-bold leading-none text-[#7c3aed] opacity-[0.13] min-[960px]:text-[20rem]"
          >
            星
          </span>

          {/* Brand Logo + Wordmark */}
          <div className="relative z-10">
            <Link
              href="/"
              aria-label="Animyx home"
              className="inline-flex items-center gap-3 text-[1.6rem] font-bold tracking-tight text-[#f5f3ff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]"
            >
              <AnimyxLogo size={46} priority />
              <span>
                Anim
                <b className="bg-[linear-gradient(135deg,#c4b5fd,#e879f9)] bg-clip-text font-bold text-transparent">
                  yx
                </b>
              </span>
            </Link>
          </div>

          {/* Floating Showcase Cards (hidden below 960px) */}
          <div aria-hidden="true" className="relative z-10 my-2.5 hidden min-h-[330px] flex-1 min-[960px]:block">
            {/* Card 1: Up next */}
            <div
              style={{ '--r': '-3deg' } as CSSProperties}
              className="ax-float absolute top-[4%] left-0 w-[min(330px,86%)] rounded-2xl border border-[rgba(196,181,253,0.12)] bg-[rgba(19,19,28,0.74)] px-4 py-3.5 shadow-[0_18px_40px_rgba(0,0,0,0.45)] backdrop-blur-[10px] motion-reduce:animate-none"
            >
              <span className="inline-flex items-center gap-2 rounded-full bg-[linear-gradient(135deg,#7c3aed,#c026d3)] px-[13px] py-1.5 text-[0.78rem] font-semibold text-white shadow-[0_4px_16px_rgba(192,38,211,0.5)]">
                <span className="relative h-2 w-2 rounded-full bg-white">
                  <span className="absolute -inset-1 animate-ping rounded-full border-2 border-white opacity-75 motion-reduce:hidden" />
                </span>
                Up next in 1h 10m
              </span>
              <p className="mt-2.5 text-[0.95rem] font-semibold text-[#f5f3ff]">
                Star Detective Precure!
              </p>
              <p className="text-[0.74rem] text-[#7a76a0]">Episode 45 · Today</p>
            </div>

            {/* Card 2: My library */}
            <div
              style={{ '--r': '3deg', animationDelay: '-2s' } as CSSProperties}
              className="ax-float absolute top-[34%] right-0 w-[min(310px,84%)] rounded-2xl border border-[rgba(196,181,253,0.12)] bg-[rgba(19,19,28,0.74)] px-4 py-3.5 shadow-[0_18px_40px_rgba(0,0,0,0.45)] backdrop-blur-[10px] motion-reduce:animate-none"
            >
              <span className="text-[0.66rem] tracking-[0.16em] text-[#7a76a0] uppercase">
                My library · Watching
              </span>
              <div className="mt-2.5 flex gap-2">
                {THUMB_GRADIENTS.map(([a, b], i) => (
                  <span
                    key={i}
                    className="aspect-[2/3] flex-1"
                    style={{
                      clipPath:
                        'polygon(0 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%)',
                      background: `radial-gradient(circle at 25% 18%, ${b}, transparent 60%), linear-gradient(160deg, ${a}, #0a0a0f)`,
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Card 3: Telegram alert */}
            <div
              style={{ '--r': '-1.5deg', animationDelay: '-4s' } as CSSProperties}
              className="ax-float absolute bottom-0 left-[6%] flex w-[min(340px,90%)] items-start gap-3 rounded-2xl border border-[rgba(196,181,253,0.12)] bg-[rgba(19,19,28,0.74)] px-4 py-3.5 shadow-[0_18px_40px_rgba(0,0,0,0.45)] backdrop-blur-[10px] motion-reduce:animate-none"
            >
              <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-xl bg-[linear-gradient(135deg,#7c3aed,#c026d3)] shadow-[0_4px_14px_rgba(192,38,211,0.5)]">
                <Send className="h-[18px] w-[18px] text-white" strokeWidth={2} />
              </span>
              <div>
                <span className="text-[0.66rem] tracking-[0.16em] text-[#7a76a0] uppercase">
                  Telegram alert · now
                </span>
                <p className="mt-0.5 text-[0.86rem] leading-[1.35] text-[#f5f3ff]">
                  Episode 12 of <b>Umayuru: Full Gate!</b> just aired ✦
                </p>
              </div>
            </div>
          </div>

          {/* Headline + Chips */}
          <div className="relative z-10 mt-6 min-[960px]:mt-0">
            <h2 className="font-ax-display m-0 text-[2.25rem] leading-[0.95] tracking-[0.02em] text-[#f5f3ff] sm:text-[3rem] min-[960px]:text-[4.6rem]">
              Every episode.
              <span className="block bg-[linear-gradient(90deg,#c4b5fd,#e879f9)] bg-clip-text text-transparent">
                Never miss a drop.
              </span>
            </h2>
            <p className="mt-3.5 max-w-[430px] text-[0.9rem] leading-[1.55] text-[#b9b5d6] min-[960px]:text-[0.98rem]">
              Track what you watch, follow upcoming releases and get Telegram alerts the moment a new episode airs.
            </p>
            <div className="mt-4 hidden flex-wrap gap-2 min-[960px]:flex">
              {['Library', 'Calendar', 'Telegram alerts'].map((chip) => (
                <span
                  key={chip}
                  className="rounded-full border border-[rgba(124,58,237,0.38)] bg-[rgba(124,58,237,0.16)] px-3 py-[5px] text-[0.72rem] tracking-[0.06em] text-[#c4b5fd]"
                >
                  {chip}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Right Form Side */}
        <section className="flex items-center justify-center px-2 py-[26px] min-[960px]:px-6 min-[960px]:py-8">
          <div className="w-full max-w-[440px]">{children}</div>
        </section>
      </main>
    </AuthEmailProvider>
  );
}
