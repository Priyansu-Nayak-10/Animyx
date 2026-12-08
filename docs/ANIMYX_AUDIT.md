# Animyx Codebase Audit

Generated: 2026-12-08 (commit `a8dd5cd`, read-only audit).

---

## 1) Project Snapshot

- **Stack & Versions (`package.json`)**:
  - `next`: `^15.2.0` (installed `15.5.29`, Turbopack enabled for `dev`, Webpack for `build`)
  - `react` / `react-dom`: `^19.0.0`
  - `tailwindcss`: `^4.0.9` + `@tailwindcss/postcss`: `^4.0.9` + `tailwind-merge` + `clsx`
  - `@supabase/ssr`: `^0.6.1`, `@supabase/supabase-js`: `^2.49.1`
  - `framer-motion`: `^12.4.7`, `lucide-react`: `^0.475.0`, `typescript`: `^5.7.3`
- **Folder Structure**:
  - `src/app/` — App Router pages (`page.tsx`, `discover`, `search`, `calendar`, `news`, `library`, `wishlist`, `lists`, `lists/[id]`, `anime/[id]`, `profile`, `settings`, `login`, `signup`, `privacy`, `terms`, `contact`, `alerts`) + API routes (`api/search`, `api/cron/check`, `api/telegram/webhook`, `api/health/anilist`, legacy `api/anilist/*`).
  - `src/components/` — UI organized by feature (`anime/`, `calendar/`, `discover/`, `home/`, `layout/`, `news/`, `profile/`, `providers/`, `settings/`, `tracking/`, `ui/`).
  - `src/hooks/` — `useAnimeSearch.ts`.
  - `src/lib/` — `anilist/` (GraphQL client + types), `actions/` (Server Actions), `news/` (RSS/Atom parser + `og:image` fetcher), `notifications/` (Telegram Bot API), `supabase/` (browser/server/admin clients), `utils.ts`.
  - `supabase/` — `reset.sql` and `migrations/0001_init.sql`.
  - `scripts/` — `set-telegram-webhook.mjs`.
- **Data Sources**:
  - **AniList GraphQL (`https://graphql.anilist.co`)**: `src/lib/anilist/client.ts` (server-only, 700ms start spacing, max 3 concurrent, 9s timeout, 2 retries, `unstable_cache`, in-memory stale fallback).
  - **RSS/Atom Feeds**: `src/lib/news/sources.ts` (Anime News Network, MyAnimeList News, Anime Corner, Anime Trending) parsed by `src/lib/news/parser.ts` + `fetchOgImage` in `src/lib/news/fetchNews.ts` (1h `revalidate`).
  - **Supabase Postgres (`supabase/migrations/0001_init.sql`)**:
    - `profiles`: `id`, `username`, `timezone`, `xp`, `level`, timestamps.
    - `library_entries`: user-anime tracking (`anilist_id`, nullable `mal_id`, `status`, `progress`, `rating`, `tags`, `notes`, `started_at`, `completed_at`, snapshot fields).
    - `wishlist`: saved anime (`anilist_id`, nullable `mal_id`, `alert_new_release`, `alert_next_season`, `alert_finished`, snapshot fields).
    - `lists` & `list_items`: user custom collections (`position`, `anilist_id`, snapshot fields).
    - `alerts`: server-inserted notifications with `(user_id, type, anilist_id, dedupe_key)` unique index.
    - `anime_watch_state`: server-only cron state (`anilist_id`, `last_status`, `last_sequel_anilist_id`, `last_checked_at`).
    - `telegram_links`: `user_id`, `chat_id`, `link_token`, `link_token_expires_at`, `linked_at`, `send_enabled`.
- **Auth Method**: Supabase Auth email/password (`@supabase/ssr` cookie sessions, `src/middleware.ts` protects `/profile` and `/settings`).
- **Environment Variables Referenced** (names only):
  - Public: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_ALERTS_ENABLED`
  - Server-only: `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL`, `CRON_SECRET`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET`, `DEBUG_LOGS`
  - Runtime/Platform: `NODE_ENV`, `VERCEL_URL`
- **Third-Party Services & Deployment State**:
  - Supabase (Auth + Postgres), AniList GraphQL, Telegram Bot API, Vercel (`https://animyx-ani.vercel.app`, `vercel.json`), GitHub Actions (`.github/workflows/check-alerts.yml`, schedule paused).
  - Build/Lint checks run during audit: `npx tsc --noEmit` (`0`), `npm run lint` (`0` warnings/errors), `npm run build` (`0`, `24/24` routes).

---

## 2) Feature Inventory Table

| Feature | Route / Files | Status | Evidence | Notes |
| --- | --- | --- | --- | --- |
| Home — Hero Carousel | `src/app/page.tsx`, `src/components/anime/HeroCarousel.tsx`, `getHeroTrendingAnime` | WORKING | `src/app/page.tsx`, `npm run build` | Top 5 trending airing + seasonal fallback; 6s autoplay, swipe, dots, arrows. |
| Home — Trending & Season Rows | `src/components/home/HorizontalAnimeRow.tsx`, `src/components/anime/AnimeCard.tsx` | WORKING | `src/app/page.tsx`, `HorizontalAnimeRow.tsx` | 20-item 176px scrollable rows, hover arrows, rank `#1–#20` on Trending. |
| Home — Airing This Week | `src/components/home/HomeAiringWeek.tsx` | WORKING | `src/app/page.tsx` | 7-col Mon–Sun (2/day, followed first), timezone footnote, mobile list. |
| Home — Latest News & Telegram Card | `src/components/home/HomeNewsSection.tsx` | WORKING | `src/app/page.tsx`, `HomeNewsSection.tsx` | 70/30 layout, top 3 stories + Telegram card linking to `/settings`. |
| Home — Latest Alerts (Flagged) | `src/components/home/HomeLatestAlerts.tsx` | STUB/PLACEHOLDER | `HomeLatestAlerts.tsx` | Hidden behind `NEXT_PUBLIC_ALERTS_ENABLED`; never passed real items. |
| Home — Recommended & Import Banner | `HomeRecommended.tsx`, `HomeImportBanner.tsx` | NOT VERIFIED | `src/app/page.tsx` | Client-gated on auth + `>= 3` Completed / `<= 20` entries; auth not tested live. |
| Discover (Filters, Shuffle, 21/pg) | `src/app/discover/page.tsx`, `DiscoverClient.tsx`, `FilterPanel.tsx`, `Paginator.tsx` | WORKING | `npm run build`, live `/discover` `200` | URL-synced `?page=&seed=`, 150-item shuffle pool, 2–7 col grid, 21/page. |
| Search (Top Bar, Ctrl+K, `/api/search`, `/search`) | `src/hooks/useAnimeSearch.ts`, `SearchBar.tsx`, `api/search/route.ts`, `app/search/page.tsx` | PARTIAL | Live `/api/search` probe | Works for `frieren`, `sousou no frieren`, `naruto`, `進撃の巨人` (5/5); typo `one pece` returned `0` results. |
| Calendar | `src/app/calendar/page.tsx`, `src/components/calendar/CalendarClient.tsx` | WORKING | Live `/calendar` `200` | User timezone, Up next banner, 7-day selector, Morning/Evening/Night timeline, Following toggle. |
| News | `src/app/news/page.tsx`, `NewsClient.tsx`, `fetchNews.ts`, `parser.ts` | PARTIAL | Live `/news` `200` (`imgTags=1`) | 10 stories, 1h revalidate; some article `og:image` fetches hit 4s timeout (gradient fallback shown). |
| Library (List/Grid, Stats, Progress) | `src/app/library/page.tsx`, `LibraryRowCard.tsx`, `LibraryEditModal.tsx`, `actions/library.ts` | NOT VERIFIED | `npm run build`, `library/page.tsx` | Signed-out state renders `EmptyState`; authenticated CRUD/stats/grid not verified live. |
| Wishlist | `src/app/wishlist/page.tsx`, `src/lib/actions/wishlist.ts` | NOT VERIFIED | `npm run build`, `wishlist/page.tsx` | 4-col `PosterCard` grid, status tabs, sort, Move to library; signed-in mutations not verified. |
| Lists & List Detail | `src/app/lists/page.tsx`, `src/app/lists/[id]/page.tsx`, `src/lib/actions/lists.ts` | NOT VERIFIED | `npm run build` | Create/edit/delete list, 2x2 collage, reorder & remove; auth required to test. |
| Anime Detail | `src/app/anime/[id]/page.tsx`, `AnimeDetailClient.tsx` | PARTIAL | Live `/anime/154587` `200` | Hero, 4 tabs, compact click-to-load trailer, Info, Characters, Where to watch, Relations; Alert checkboxes tied to paused cron. |
| Profile / Insights | `src/app/profile/page.tsx`, `ProfileClient.tsx`, `actions/profile.ts` | NOT VERIFIED | `npm run build` | Protected by middleware; XP/level, persona, top genres, recommendations. |
| Settings | `src/app/settings/page.tsx`, `SettingsClient.tsx`, `TelegramCard.tsx`, `actions/settings.ts` | PARTIAL | `settings/page.tsx`, `actions/settings.ts` | Account/TZ/MAL import/Delete logic present; **CSV export (`exportUserDataAction`) reads `r.mal_id` instead of `anilist_id`**. |
| Navigation (Rail, Dock, Command Palette) | `src/components/layout/AppShell.tsx`, `SearchBar.tsx` | WORKING | `npm run build`, live probes | 56px icon rail, top bar + avatar menu, mobile floating dock + `You` sheet, `Ctrl K` palette. |
| Auth (Login, Signup, Sign Out) | `src/app/login/page.tsx`, `src/app/signup/page.tsx`, `src/middleware.ts` | NOT VERIFIED | Live `/login`, `/signup` `200` | Forms/validation/email-confirm UI built; live Supabase auth roundtrip not executed. |
| Alerts Page (`/alerts`) | `src/app/alerts/page.tsx`, `src/lib/actions/alerts.ts` | STUB/PLACEHOLDER | `src/app/alerts/page.tsx` | Redirects immediately to `/`; `alerts/loading.tsx` is orphaned. |
| Telegram & Cron (`/api/cron/check`, webhook) | `api/cron/check/route.ts`, `api/telegram/webhook/route.ts`, `lib/notifications/telegram.ts` | STUB/PLACEHOLDER | `vercel.json`, `.github/workflows/check-alerts.yml` | Backend code exists, but both Vercel cron and GH Actions schedule are disabled. |
| Legal / Static Pages (`/privacy`, `/terms`, `/contact`) | `src/app/privacy/page.tsx`, `terms/page.tsx`, `contact/page.tsx` | STUB/PLACEHOLDER | Built in `npm run build` | Placeholder copy marked with `// TODO:` comments. |
| Dev Health Route (`/api/health/anilist`) | `src/app/api/health/anilist/route.ts` | WORKING | Live `200` (`372ms`) | Dev-only (`404` in production); reports AniList reachability & latency. |

---

## 3) Design System Check

- **Followed**: `src/app/globals.css` defines the new tokens (`#0a0a0f`, `#0d0d13`, `#13131c`, `#23232f`, `#f4f4f8`, `#9a9ab0`, `#8e8ea8`, `#7c3aed` → `#c026d3`, `#c4b5fd`), and `Sora` + `Inter` are loaded via `next/font/google` in `src/app/layout.tsx`. `AppShell`, `Home`, `Discover`, `Search`, `Calendar`, `News`, `AnimeDetailClient`, `SettingsClient`, and `ProfileClient` mostly use `@theme` tokens.
- **Old Colors / Hard-Coded Hex Still Present**:
  - `src/app/layout.tsx:27` (`bg-[#0B0B10] text-[#F2F2F7]`)
  - `src/app/library/page.tsx` (20 hex matches: `#0B0B10`, `#14141C`, `#1C1C27`, `#2A2A38`, `#F2F2F7`, `#9A9AB0`, `#A78BFA`)
  - `src/app/lists/page.tsx` (20 hex matches) & `src/app/lists/[id]/page.tsx` (21 hex matches)
  - `src/components/tracking/LibraryRowCard.tsx` (19 hex matches) & `LibraryEditModal.tsx` (9 hex matches)
  - `src/components/anime/AddToListMenu.tsx` (5 hex matches), `LibraryProvider.tsx` (5 hex matches), `Toast.tsx` (6 hex matches), `global-error.tsx` (5 hex matches), `signup/page.tsx` (4 hex matches), `AnimeDetailClient.tsx` (`accent-[#7c3aed]`).
- **Inconsistent Components**: `src/components/ui/primitives.tsx` defines `Card`, `Button`, `Pill`, `Input`, `Label`, `StatCard`, but pages largely still use raw `<button>`/`<input>`/`<div>` markup instead of those primitives.
- **Spacing & Accessibility**:
  - `AppShell.tsx` left-aligns `max-w-[1680px]` with `px-4 md:px-6` and sets `devIndicators.position: 'bottom-right'` in `next.config.ts`.
  - Contrast: `#9a9ab0` on `#0a0a0f` / `#13131c` meets AA (`> 5.5:1`), but `#8e8ea8` (`--label`) on `#1c1c27` (`--elevated`) drops near the `4.5:1` boundary for 10–11px text.
  - Accessibility: `LibraryRowCard.tsx` grid rating/status selects exist in list view only; `NewsClient.tsx` and `HomeNewsSection.tsx` use `alt=""` on secondary thumbnails (acceptable decorative) and `referrerPolicy="no-referrer"`.

---

## 4) Safe to Remove

| Path | Evidence Unused | Risk | Affected |
| --- | --- | --- | --- |
| `src/components/anime/AnimeDetailActions.tsx` | 0 external imports (`Select-String` = 1 self-match) | None | Nothing |
| `src/components/anime/AlertToggle.tsx` | 0 external imports (`Select-String` = 1 self-match) | None | Nothing |
| `src/components/anime/WatchLinks.tsx` | 0 external imports (`Select-String` = 1 self-match) | None | Nothing |
| `src/components/anime/AnimeRow.tsx` | 0 external imports (replaced by `HorizontalAnimeRow`) | None | Nothing |
| `src/components/layout/ComingNext.tsx` | 0 external imports (old phase placeholder) | None | Nothing |
| `src/lib/news/categories.ts` | 0 imports in `src/` | None | Nothing |
| `src/app/alerts/loading.tsx` | `/alerts/page.tsx` immediately calls `redirect('/')` | Low | Remove only if `/alerts` stays disabled |
| `src/app/api/anilist/search/route.ts` | 0 callers (replaced by `/api/search`) | None | Nothing |
| `src/app/api/anilist/genres/route.ts` | 0 callers (`discover/page.tsx` calls `getAnimeGenres()` directly) | Low | Only external callers if any |
| `src/app/api/anilist/schedules/route.ts` | 0 callers (`calendar/page.tsx` calls `getWeeklyAiringSchedule()` directly) | Low | Only external callers if any |

---

## 5) Contradictions & Conflicts

1. **Alerts Paused vs. Telegram UI Active**: `/alerts` redirects to `/`, Alerts is gone from nav, and both Vercel cron + GitHub Actions `schedule` are off—yet `HomeNewsSection.tsx` promotes `"Connect Telegram, never miss an episode"`, `SettingsClient.tsx` renders `<TelegramCard />`, and `AnimeDetailClient.tsx` renders `"Alert me for"` checkboxes.
2. **Telegram Webhook Copy (`src/app/api/telegram/webhook/route.ts:43,58`)**: Replies `"Use Connect Telegram on the Animyx Alerts page"`, even though `/alerts` redirects to `/` and Telegram lives on `/settings`.
3. **CSV Export Bug (`src/lib/actions/settings.ts:221-232`)**: `exportUserDataAction('csv')` outputs header `mal_id` and reads `r.mal_id`, `w.mal_id`, `li.mal_id` instead of `anilist_id`, producing empty IDs for AniList-added entries.
4. **Duplicate Search Routes**: `/api/search` (active, `status_not: NOT_YET_RELEASED`) coexists with unused `/api/anilist/search`.
5. **Wishlist vs. Library `Plan to Watch`**: Both store `anilist_id` + identical snapshot columns in Supabase; Wishlist adds `alert_*` boolean flags (currently dormant without cron) and a separate UI tab/page, creating overlap for non-alert users.
6. **Signed-Out UX Inconsistency**: `/library` shows a `"Sign in to view your library"` CTA when logged out, while `/wishlist` and `/lists` show `"Your wishlist is empty"` / `"No custom lists yet"` without mentioning sign-in.
7. **`HomeRecommended` Double-Work**: `HomeRecommended.tsx` calls `getProfileDashboardAction()`, which runs profile stats RPC + up to 25 snapshot backfills + 3 AniList recommendation calls just to render 6 Home cards.
8. **News Source Policy**: `src/lib/news/sources.ts:20-21` still fetches `MyAnimeList News` RSS (`myanimelist.net/rss/news.xml`) despite removing MAL image hosts elsewhere.

---

## 6) Risks & Tech Debt

- **Security**:
  - `anime_watch_state` has RLS enabled with no policies (good, service-role only), and `alerts` restricts client inserts (good).
  - `src/app/api/cron/check/route.ts` and `api/telegram/webhook/route.ts` require `CRON_SECRET` / `TELEGRAM_WEBHOOK_SECRET`; if env vars are empty, `timingSafeCompare` rejects empty secrets (safe), but `.env.local` completeness on Vercel isn't audited here.
- **Performance**:
  - `HomeRecommended.tsx` triggers `getProfileDashboardAction()` on mount for every Home visit when `completedCount >= 3`, potentially running sequential DB updates + 3 AniList calls client-side.
  - `NewsClient.tsx` / `HomeNewsSection.tsx` use raw `<img>` tags without width/height attributes on `<img>` itself (though parent containers have fixed aspect/height, preventing CLS).
  - `staleCache` in `src/lib/anilist/client.ts` and `searchMemoryCache` in `useAnimeSearch.ts` are unbounded `Map`s.
- **Reliability**:
  - `src/lib/news/fetchNews.ts` fetches up to 10 external article HTML pages for `og:image` on cache miss with a 4s timeout; slow/anti-bot hosts time out (observed during `next build` and live `/news` probe).
  - AniList `SEARCH_MATCH` does not fuzzy-match typos (`"one pece"` returned `0` results).
  - `backfillMissingSnapshotsAction` caps at 20 items; large MAL imports (100+ items) populate snapshots via `getAnimeByMalIds` during import, which is good, though unmatched MAL IDs are skipped.

---

## 7) Open Questions for You

1. **Alerts & Telegram**: Do you want to re-enable the GitHub Actions cron + `/alerts` inbox now, or hide `<TelegramCard />`, the Home Telegram promo, and Detail `"Alert me for"` checkboxes until Phase 3 is turned back on? **Recommendation:** Hide the Detail checkboxes and Home Telegram promo while cron is paused, or re-enable `schedule` in `.github/workflows/check-alerts.yml` now.
2. **Wishlist vs. Plan to Watch**: Should Wishlist stay separate (upcoming/release tracking) or merge into Library `Plan to Watch`? **Recommendation:** Keep Wishlist focused on *Upcoming / Airing alerts* once alerts are enabled, or merge if alerts stay off.
3. **Unused API Routes (`/api/anilist/*`) & Dead Components**: Can I delete the 10 unused files listed in Section 4? **Recommendation:** Yes—delete all 6 dead components/helpers and `/api/anilist/{search,genres,schedules}`.
4. **CSV Export (`settings.ts`)**: Should CSV export include both `anilist_id` and `mal_id` columns? **Recommendation:** Yes, export `anilist_id,mal_id,...` so imports/exports stay lossless.
5. **Legal Pages (`/privacy`, `/terms`, `/contact`)**: Ready to provide real copy and contact email? **Recommendation:** Replace placeholder text before public launch.

---

## 8) Suggested Next Upgrades (Ordered by Value / Effort)

1. **Fix `exportUserDataAction('csv')` to use `anilist_id` (+ `mal_id`)** — *Small* — Fixes broken blank IDs in CSV exports.
2. **Delete the 10 dead files (`AnimeDetailActions`, `AlertToggle`, `WatchLinks`, `AnimeRow`, `ComingNext`, `categories.ts`, `/api/anilist/*`)** — *Small* — Cuts dead code and maintenance confusion.
3. **Update Telegram webhook `/start` reply copy (`alerts` → `settings`)** — *Small* — Prevents users from being sent to a redirecting route.
4. **Clean up remaining old hex colors (`#0B0B10`, `#14141C`, `#2A2A38`) in `library`, `lists`, `LibraryRowCard`, `Toast`, `layout.tsx`** — *Small* — Finishes design-token consistency.
5. **Add signed-out `EmptyState` CTAs to `/wishlist` and `/lists` (matching `/library`)** — *Small* — Eliminates misleading "empty" screens when logged out.
6. **Extract a lightweight `getHomeRecommendationsAction(anilistIds)`** — *Small* — Stops `HomeRecommended` from running full profile stats + 25-row backfill on Home.
7. **Add typo-tolerant fallback for `/api/search` (e.g. token edit-distance / retry on 0 results)** — *Medium* — Fixes queries like `"one pece"`.
8. **Adopt `primitives.tsx` (`Card`, `Button`, `Pill`, `Input`, `StatCard`) across `library`, `lists`, `settings`** — *Medium* — Unifies UI behavior and focus rings.
9. **Add `LRU` / max-size cap (e.g. 200 entries) to `staleCache` and `searchMemoryCache`** — *Small* — Prevents unbounded memory growth.
10. **Decide & wire Alerts v2 (re-enable cron + `/alerts` page or remove dormant UI)** — *Medium* (*depends on Question 1*).
11. **Add Playwright E2E smoke tests for auth, `/library`, `/discover`, `/search`, `/anime/[id]`** — *Large* — Verifies authenticated flows automatically.
