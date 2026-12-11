# Animyx Codebase Health Check-up

**Generated:** 2026-12-10 (Read-only audit; no project files modified)

---

## 1. Summary

- **Overall Health Score:** **8.4 / 10**
- **What Is in Good Shape:**
  - `tsc --noEmit`, `npm run lint`, and `npm run build` all pass with **0 errors and 0 warnings**.
  - `npm audit` reports **0 vulnerabilities** across 469 dependencies; zero explicit `any` or `@ts-ignore` suppressions in `src/`.
  - AniList GraphQL client (`src/lib/anilist/client.ts`) has solid concurrency/spacing throttling, `Retry-After` retries, `unstable_cache`, and stale-cache fallback.
  - RLS is enabled on all 9 Supabase tables, `createAdminClient()` is strictly server-only, and no `dangerouslySetInnerHTML` exists.
  - Card UI is unified on `AnimeCard`, navigation is consistent via `AppShell`, and `CalendarClient` uses timezone-safe UTC comparisons with `visibilitychange` timer cleanup.
- **Top 5 Risks:**
  1. **[High] Stale DB setup in `README.md` (`README.md:25-27`):** Omits `0002_notifications.sql` and `0003_synopsis_metadata.sql`, which will break `release_follows`, `notify_episodes`, `synopsis`, and `year` on a fresh database.
  2. **[Medium] Non-constant-time secret checks (`src/app/api/cron/check/route.ts:520`, `src/app/api/telegram/webhook/route.ts:164`):** Uses `!==` instead of `crypto.timingSafeEqual` for `CRON_SECRET` and `TELEGRAM_WEBHOOK_SECRET`.
  3. **[Medium] Unbounded `start`/`end` cache-key churn on `/api/schedule` (`src/app/api/schedule/route.ts:1-25`):** Public endpoint with no rate limiting accepts arbitrary Unix timestamps, allowing `unstable_cache` key churn.
  4. **[Medium] Missing HTTP security headers (`next.config.ts`):** No `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, or `Permissions-Policy` headers configured.
  5. **[Low] Unused `alerts` count query on every sign-in (`src/components/providers/LibraryProvider.tsx:156`):** Queries `alerts` unread count on every auth load even though no Alerts UI exists, plus 4 orphaned files and unused CSS utilities.

---

## 2. Findings by Area (A–G)

### A) Dead Code
| ID | Severity | File & Line | What is wrong | Why it matters | Recommended fix | Effort | Risk |
|---|---|---|---|---|---|---|---|
| A1 | Low | `src/components/tracking/LibraryRowCard.tsx` | Replaced by `LibraryRow.tsx`; 0 importers | Dead component maintenance | Delete file | S | Low |
| A2 | Low | `src/components/ui/GradientPill.tsx`, `src/components/ui/StatusChip.tsx` | Created in foundation pass; 0 importers | Unused UI primitives | Delete or adopt in future pages | S | Low |
| A3 | Low | `src/hooks/useAnimeSearch.ts` | Orphaned when `SearchBar.tsx` became inline-only | Dead hook code | Delete file | S | Low |
| A4 | Low | `public/og-image.png` | Replaced by `/brand/logo-512.png` in `layout.tsx` | Stale 1200x630 asset in `public/` | Delete file | S | Low |
| A5 | Low | `src/app/globals.css:154-224` | `.cut-corner`, `.speed-lines`, `.halftone`, `.title-gradient`, `.card-shine` unused (`.ax-*` used instead) | Duplicate CSS utilities | Remove unused non-`.ax-` classes | S | Low |
| A6 | Info | `src/app/lists/*`, `src/app/settings/*` | Redirected permanently in `next.config.ts:22-39`; page files still exist | Legacy route stubs | Keep or remove after confirming no direct imports | S | Low |
| A7 | Info | `src/lib/anilist/client.ts:243` | `console.log` gated by `DEBUG_LOGS === 'true'` | Intentional debug logging | Keep (env-gated) | S | Low |

### B) Correctness & Bugs
| ID | Severity | File & Line | What is wrong | Why it matters | Recommended fix | Effort | Risk |
|---|---|---|---|---|---|---|---|
| B1 | Low | `src/components/providers/LibraryProvider.tsx:156` | Queries `alerts` unread count on every login with no Alerts UI consuming it | Unnecessary Supabase round-trip | Remove query until an Alerts UI exists | S | Low |
| B2 | Low | `src/lib/anilist/client.ts:1152` | `getWeeklyAiringSchedule` caps at 4 pages (200 entries) | Heavy premiere weeks could drop late-week shows | Monitor or raise cap to 5–6 pages if needed | S | Low |
| B3 | Info | `src/components/home/HomeRecommended.tsx` | Fetches recommendations client-side after mount | Extra client waterfall for logged-in users | Acceptable for optional section; keep or move to RSC | M | Low |
| B4 | Info | `src/lib/libraryStatus.ts`, `src/lib/actions/library.ts:45` | Status rules & no-manual-progress enforced on both client and server | Verified consistent | None needed | — | — |

### C) Security
| ID | Severity | File & Line | What is wrong | Why it matters | Recommended fix | Effort | Risk |
|---|---|---|---|---|---|---|---|
| C1 | Medium | `src/app/api/cron/check/route.ts:520`, `src/app/api/telegram/webhook/route.ts:164` | `!==` string comparison for `CRON_SECRET` and `TELEGRAM_WEBHOOK_SECRET` | Theoretical timing side-channel | Use `crypto.timingSafeEqual` on equal-length Buffers | S | Low |
| C2 | Medium | `src/app/api/schedule/route.ts:6-20` | Public endpoint accepts arbitrary `start`/`end` Unix seconds without quantization or rate limit | Cache-key churn in `unstable_cache` | Quantize `start`/`end` to hour/day buckets or add rate limiting | S | Low |
| C3 | Medium | `next.config.ts` | No HTTP security headers configured (`headers()`) | Missing clickjacking/MIME-sniffing protections | Add `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy` | S | Low |
| C4 | Info | `src/app/api/search/route.ts` | Public search endpoint relies on AniList rate limiter + `s-maxage=3600` | Low risk due to caching, no per-IP limiter | Optional Upstash/edge rate limit if abused | M | Low |
| C5 | Info | `npm audit` | 0 vulnerabilities across 469 packages | Clean dependency tree | None needed | — | — |

### D) Data & Migrations
| ID | Severity | File & Line | What is wrong | Why it matters | Recommended fix | Effort | Risk |
|---|---|---|---|---|---|---|---|
| D1 | High | `README.md:25-27` | Setup instructions omit `0002_notifications.sql` and `0003_synopsis_metadata.sql` | Fresh DB setup fails on `release_follows`, `notify_episodes`, `synopsis`, `year` | Update `README.md` with exact migration order: `reset.sql` → `0001` → `0002` → `0003` | S | Low |
| D2 | Low | `supabase/migrations/0001_init.sql:40` | `library_entries` has `(user_id, anilist_id)` index but no `(user_id, status)` index | Status-filtered queries/cron scans do extra filtering | Add `CREATE INDEX IF NOT EXISTS idx_library_entries_user_status ON public.library_entries (user_id, status)` | S | Low |
| D3 | Info | `supabase/migrations/0001_init.sql:44`, `0002_notifications.sql:5` | `wishlist` table and `library_entries.progress` column remain unused by UI | Legacy schema retained intentionally for safety | Drop in a future cleanup migration once verified | S | Medium |

### E) Performance
| ID | Severity | File & Line | What is wrong | Why it matters | Recommended fix | Effort | Risk |
|---|---|---|---|---|---|---|---|
| E1 | Low | `src/components/anime/AnimeCard.tsx`, `src/components/library/PosterVisual.tsx` | `next/image` uses `unoptimized` everywhere | Serves full-res AniList images instead of resized WebP/AVIF | Remove `unoptimized` on AniList `s4.anilist.co` images (verify Vercel Image Optimization quota) | S | Low |
| E2 | Info | `vercel.json` | No Vercel function region specified (`unknown`) | Potential cross-region latency if Vercel (`iad1`) differs from Supabase region | Verify Supabase region matches Vercel Functions region in dashboards | S | Low |
| E3 | Info | `src/app/library/page.tsx` | Entire `/library` page is `'use client'` | Acceptable since data lives in `LibraryProvider`; `getBatchedAnimeCardsAction` enriches lazily | Keep as-is unless moving library fetch to RSC | L | Medium |

### F) UI Consistency & Accessibility
| ID | Severity | File & Line | What is wrong | Why it matters | Recommended fix | Effort | Risk |
|---|---|---|---|---|---|---|---|
| F1 | Info | `src/components/anime/AnimeCard.tsx` | All card grids now share `AnimeCard` | Consistent look, focus-visible rings, and reduced-motion | None needed | — | — |
| F2 | Info | `src/components/ui/PageHero.tsx`, `CalendarClient.tsx` | Decorative `aria-hidden="true"` kanji watermarks | Allowed decorative watermarks; no UI text in Japanese | None needed | — | — |
| F3 | Info | `src/app/contact/page.tsx`, `privacy/page.tsx`, `terms/page.tsx` | Clean copy, no TODO placeholders | Ready for production | None needed | — | — |

### G) Housekeeping
| ID | Severity | File & Line | What is wrong | Why it matters | Recommended fix | Effort | Risk |
|---|---|---|---|---|---|---|---|
| G1 | Low | `README.md:7` | Documents `/api/anilist/search`, `/api/anilist/genres`, `/api/anilist/schedules` (actual routes are `/api/search` and `/api/schedule`) | Misleading contributor docs | Update `README.md` route paths | S | Low |
| G2 | Info | `.gitignore:34-35` | Duplicate `.vercel` and `.env*` lines | Minor clutter | Deduplicate `.gitignore` | S | Low |
| G3 | Info | `.github/workflows/check-alerts.yml` | Uses `secrets.CRON_SECRET` and `secrets.APP_URL` on `*/30` and `0 6 * * *` | Healthy workflow | Verify GitHub Secrets are populated | — | — |

---

## 3. Safe-Delete List

### SAFE TO DELETE
- `src/components/tracking/LibraryRowCard.tsx` — Proof: `knip` unused file; `Select-String` across `src/` shows 0 importers (replaced by `src/components/library/LibraryRow.tsx`).
- `src/hooks/useAnimeSearch.ts` — Proof: `knip` unused file; `Select-String` across `src/` shows 0 importers (formerly used only by `SearchBar.tsx`).
- `public/og-image.png` — Proof: `Select-String` across `src/` and `public/` shows 0 references (replaced by `/brand/logo-512.png` in `src/app/layout.tsx`).
- Unused CSS classes in `src/app/globals.css:154-224` (`.cut-corner`, `.speed-lines`, `.halftone`, `.title-gradient`, `.card-shine`) — Proof: `Select-String` across `src/` shows 0 usages (components use `.ax-*` variants).

### PROBABLY SAFE (needs a manual look)
- `src/components/ui/GradientPill.tsx` & `src/components/ui/StatusChip.tsx` — Proof: `knip` unused files; 0 importers today, created during theme foundation for future page redesigns.
- `src/components/ui/primitives.tsx` exports `SegmentedControl` and `StatCard`; `src/components/ui/StatusBadge.tsx` export `StatusBadge` — Proof: `knip` reports 0 external importers after Library/AnimeCard unification.
- `src/lib/anilist/client.ts` unused exports (`getMostHypedHero`, `searchAnime`, `getAnimeWatchSnapshot`, `ANILIST_REVALIDATE`, `stripHtml`, `mapAniListStatus`, `normalizeAnime`), `src/lib/anilist/searchTypo.ts` (`findTypoCorrection`), `src/lib/utils.ts` (`stripHtmlTags`), `src/lib/libraryStatus.ts` (`STATUS_LABELS`, `normalizeAiringState`), `src/lib/news/parser.ts` (`decodeEntities`, `stripHtmlToSummary`), `src/components/calendar/scheduleUtils.ts` (`DAYS_META`, `getDayKeyForDate`, `formatMonthDayUpper`) — Proof: `knip` unused exports; several are used internally in their own files and only need `export` removed.

### KEEP
- `@tailwindcss/postcss` and `tailwindcss` in `package.json` — Proof: `depcheck` flagged them as unused devDependencies, but they are required by `postcss.config.mjs` and `@import "tailwindcss"` in `src/app/globals.css`.
- `src/app/lists/*` and `src/app/settings/*` — Proof: kept as route targets alongside permanent redirects in `next.config.ts`.
- `src/app/**/page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`, `global-error.tsx`, `not-found.tsx`, `icon.png`, `apple-icon.png`, `favicon.ico`, `src/proxy.ts`, `public/manifest.webmanifest` — Proof: Next.js App Router framework conventions.

---

## 4. Proposed Cleanup Order (Small Batches)

1. **Batch 1 — Zero-Risk Deletions & Docs (`S`, low risk)**
   - Delete `LibraryRowCard.tsx`, `useAnimeSearch.ts`, `public/og-image.png`, and unexported/unused CSS classes in `globals.css`; update `README.md` (correct API routes + migration order `0001` → `0002` → `0003`) and deduplicate `.gitignore`.
   - *Verify*: `npx tsc --noEmit && npm run lint && npm run build`.
   - *Rollback*: `git checkout -- <files>`.
2. **Batch 2 — Security Hardening (`S`, low risk)**
   - Replace `!==` with `crypto.timingSafeEqual` in `src/app/api/cron/check/route.ts` and `src/app/api/telegram/webhook/route.ts`; quantize `start`/`end` in `src/app/api/schedule/route.ts`; add security `headers()` in `next.config.ts`.
   - *Verify*: `npm run lint && npm run build` + test `/api/cron/check` and `/api/telegram/webhook` 401/200 responses.
   - *Rollback*: `git revert <commit>`.
3. **Batch 3 — DB & Performance Tweaks (`S`, low risk)**
   - Remove unused `alerts` count query from `LibraryProvider.tsx`; add `idx_library_entries_user_status` in a new migration `0004_indexes.sql`.
   - *Verify*: `npm run lint && npm run build` + run `0004_indexes.sql` in Supabase SQL Editor.
   - *Rollback*: Restore query / `DROP INDEX IF EXISTS idx_library_entries_user_status`.

---

## 5. Things That Could Not Be Verified (Check Manually)

- **Supabase Live Database**: Confirm `0002_notifications.sql` and `0003_synopsis_metadata.sql` have been executed on your production Supabase project (`library_entries.synopsis`, `library_entries.year`, `list_items.synopsis`, `list_items.year`, `release_follows`).
- **Vercel & Supabase Region Alignment**: Check **Vercel → Project Settings → Functions** and **Supabase → Project Settings → General** to ensure both are in the same region (e.g., `iad1` / `us-east-1` or `sin1` / `ap-southeast-1`).
- **GitHub Actions Secrets**: Confirm `CRON_SECRET` and `APP_URL` are set in **GitHub → Settings → Secrets and variables → Actions** for `.github/workflows/check-alerts.yml`.
- **Live Browser & Auth Flows**: Interactive testing of signed-in/signed-out flows, Telegram linking, and `0`/`1`/`100+` library items in production.
