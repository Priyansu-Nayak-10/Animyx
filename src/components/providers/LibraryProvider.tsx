'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import { LogIn, X } from 'lucide-react';
import { safeNext } from '@/lib/auth/safeNext';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { fetchAllSupabaseRows } from '@/lib/supabase/pagination';
import type { LibraryStatus } from '@/components/ui/StatusBadge';
import { useModalFocusTrap } from '@/hooks/useModalFocusTrap';
import { useToast } from '@/components/ui/Toast';
import { doneTopLoader, failTopLoader, startTopLoader } from '@/lib/topLoader';
import type { DubStatus } from '@/lib/dubs/mydublist';
import {
  backfillMissingSnapshotsAction,
  removeDubWatchAction,
  removeLibraryEntryAction,
  toggleDubWatchAction,
  toggleFollowAction,
  toggleLibraryBellAction,
  updateLibraryTagsBatchAction,
  upsertLibraryEntryAction,
  type AnimeSnapshot,
} from '@/lib/actions';
import {
  addTagToList,
  collectUniqueUserTags,
  removeTagFromList,
} from '@/lib/tagUtils';

export interface LibraryEntry {
  anilist_id: number;
  mal_id?: number | null;
  status: LibraryStatus;
  rating: number | null;
  tags: string[];
  notes: string | null;
  notify_episodes?: boolean;
  started_at: string | null;
  completed_at: string | null;
  updated_at: string;
  title: string | null;
  image_url: string | null;
  format: string | null;
  episodes_total: number | null;
  duration_minutes?: number | null;
  score: number | null;
  genres?: string[];
  airing_status: string | null;
  synopsis?: string | null;
  year?: number | null;
}

export interface ReleaseFollowEntry {
  anilist_id: number;
  mal_id?: number | null;
  title: string | null;
  image_url: string | null;
  format: string | null;
  episodes_total: number | null;
  genres?: string[];
  airing_status: string | null;
  start_date: string | null;
  created_at?: string;
}

export interface DubWatchEntry {
  anilist_id: number;
  mal_id?: number | null;
  title: string | null;
  image_url: string | null;
  format: string | null;
  episodes_total: number | null;
  score: number | null;
  genres?: string[];
  airing_status: string | null;
  synopsis?: string | null;
  year?: number | null;
  initial_dub_status: DubStatus;
  last_dub_status: DubStatus;
  dub_updated_at: string | null;
  created_at?: string;
  updated_at: string;
}

interface LibraryContextValue {
  user: User | null;
  authLoading: boolean;
  dataLoading: boolean;
  dataError: string | null;
  retryLoadUserData: () => Promise<void>;
  entries: Map<number, LibraryEntry>;
  allTags: string[];
  follows: Map<number, ReleaseFollowEntry>;
  dubWatches: Map<number, DubWatchEntry>;
  profileTimezone: string | null;
  profileUsername: string | null;
  profileAvatarUrl: string | null;
  setProfileIdentity: (patch: { username?: string | null; avatarUrl?: string | null }) => void;
  clearLocalUserData: () => void;
  saveLibraryStatus: (malId: number, status: LibraryStatus, snapshot?: Partial<AnimeSnapshot>) => Promise<void>;
  updateLibraryEntry: (
    malId: number,
    patch: Partial<Pick<LibraryEntry, 'status' | 'rating' | 'tags' | 'notes'>>,
    snapshot?: Partial<AnimeSnapshot>,
  ) => Promise<boolean>;
  updateSeriesTags: (
    anilistIds: number[],
    op: { type: 'add' | 'remove'; tag: string },
  ) => Promise<boolean>;
  removeLibraryEntry: (malId: number) => Promise<void>;
  toggleBell: (anilistId: number) => Promise<void>;
  toggleFollow: (
    anilistId: number,
    snapshot?: Partial<AnimeSnapshot> & { start_date?: string | null },
  ) => Promise<void>;
  toggleDubWatch: (
    anilistId: number,
    snapshot?: Partial<AnimeSnapshot>,
    knownDubStatus?: DubStatus,
  ) => Promise<void>;
  removeDubWatch: (anilistId: number) => Promise<void>;
  openSignInPrompt: () => void;
  signingOut: boolean;
  signOut: () => Promise<boolean>;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

export function LibraryProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const { showToast } = useToast();

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [entries, setEntries] = useState<Map<number, LibraryEntry>>(new Map());
  const [follows, setFollows] = useState<Map<number, ReleaseFollowEntry>>(new Map());
  const [dubWatches, setDubWatches] = useState<Map<number, DubWatchEntry>>(new Map());
  const [profileTimezone, setProfileTimezone] = useState<string | null>(null);
  const [profileUsername, setProfileUsername] = useState<string | null>(null);
  const [profileAvatarUrl, setProfileAvatarUrl] = useState<string | null>(null);
  const [promptOpen, setPromptOpen] = useState(false);
  const promptDialogRef = useRef<HTMLDivElement>(null);
  useModalFocusTrap(promptOpen, promptDialogRef, () => setPromptOpen(false));
  const [signingOut, setSigningOut] = useState(false);
  const signingOutRef = useRef(false);

  const loadUserData = useCallback(
    async (uid: string) => {
      if (!isSupabaseConfigured()) return;
      setDataLoading(true);
      setDataError(null);
      try {
        const [libRes, followRes, dubRes, profileRes] = await Promise.all([
          fetchAllSupabaseRows<LibraryEntry>((from, to) =>
            supabase
              .from('library_entries')
              .select('*')
              .eq('user_id', uid)
              .order('anilist_id', { ascending: true })
              .range(from, to),
          ),
          fetchAllSupabaseRows<ReleaseFollowEntry>((from, to) =>
            supabase
              .from('release_follows')
              .select('*')
              .eq('user_id', uid)
              .order('anilist_id', { ascending: true })
              .range(from, to),
          ),
          fetchAllSupabaseRows<DubWatchEntry>((from, to) =>
            supabase
              .from('dub_watches')
              .select('*')
              .eq('user_id', uid)
              .order('anilist_id', { ascending: true })
              .range(from, to),
          ),
          supabase.from('profiles').select('username, avatar_url, timezone').eq('id', uid).maybeSingle(),
        ]);

        if (libRes.error || followRes.error || dubRes.error) {
          setDataError('Could not load your library right now. Please try again.');
        }

        const libRows = libRes.error ? null : libRes.data;
        const followRows = followRes.error ? null : followRes.data;
        const dubRows = dubRes.error ? null : dubRes.data;

        if (libRows) {
          setEntries(new Map(libRows.map((r) => [r.anilist_id, { ...r, tags: r.tags ?? [] }])));
        }
        if (followRows) {
          setFollows(new Map(followRows.map((r) => [r.anilist_id, r])));
        }
        if (dubRows) {
          setDubWatches(new Map(dubRows.map((r) => [r.anilist_id, { ...r, genres: r.genres ?? [] }])));
        }
        let resolvedProfile = profileRes.data as {
          username?: string | null;
          avatar_url?: string | null;
          timezone?: string | null;
        } | null;
        if (profileRes.error) {
          const fallbackProfile = await supabase
            .from('profiles')
            .select('username, timezone')
            .eq('id', uid)
            .maybeSingle();
          resolvedProfile = fallbackProfile.data as typeof resolvedProfile;
        }

        setProfileTimezone((resolvedProfile?.timezone as string | null) ?? null);
        setProfileUsername((resolvedProfile?.username as string | null) ?? null);
        setProfileAvatarUrl((resolvedProfile?.avatar_url as string | null) ?? null);

        // Lazy backfill for rows missing snapshots
        const missingIds = [
          ...(libRows ?? []).filter((r) => !r.title).map((r) => r.anilist_id),
          ...(followRows ?? []).filter((r) => !r.title).map((r) => r.anilist_id),
        ];
        if (missingIds.length > 0) {
          void backfillMissingSnapshotsAction(missingIds).then(({ updated }) => {
            if (!updated.length) return;
            const snapMap = new Map(updated.map((u) => [u.anilist_id, u]));
            setEntries((cur) => {
              const next = new Map(cur);
              for (const [id, row] of next) {
                const s = snapMap.get(id);
                if (s && !row.title) next.set(id, { ...row, ...s });
              }
              return next;
            });
            setFollows((cur) => {
              const next = new Map(cur);
              for (const [id, row] of next) {
                const s = snapMap.get(id);
                if (s && !row.title) next.set(id, { ...row, ...s });
              }
              return next;
            });
          });
        }
      } catch {
        setDataError('Could not load your library right now. Please try again.');
      } finally {
        setDataLoading(false);
      }
    },
    [supabase],
  );

  useEffect(() => {
    let active = true;
    async function init() {
      if (!isSupabaseConfigured()) {
        setAuthLoading(false);
        return;
      }
      try {
        const { data, error } = await supabase.auth.getUser();
        if (!active) return;
        if (error && (error.code === 'refresh_token_not_found' || error.message?.includes('Refresh Token'))) {
          await supabase.auth.signOut({ scope: 'local' }).catch(() => null);
          if (!active) return;
          setUser(null);
        } else {
          setUser(data.user ?? null);
          if (data.user) await loadUserData(data.user.id);
        }
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setAuthLoading(false);
      }
    }
    void init();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      if (nextUser) {
        void loadUserData(nextUser.id);
      } else {
        setEntries(new Map());
        setFollows(new Map());
        setDubWatches(new Map());
        setProfileTimezone(null);
        setProfileUsername(null);
        setProfileAvatarUrl(null);
        setDataError(null);
        setPromptOpen(false);
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [supabase, loadUserData]);

  const updateLibraryEntry = useCallback(
    async (
      malId: number,
      patch: Partial<Pick<LibraryEntry, 'status' | 'rating' | 'tags' | 'notes'>>,
      snapshot?: Partial<AnimeSnapshot>,
    ) => {
      if (!user) {
        setPromptOpen(true);
        return false;
      }

      const prev = entries.get(malId);
      const now = new Date().toISOString();
      const nextStatus = patch.status ?? prev?.status ?? 'plan_to_watch';

      const optimistic: LibraryEntry = {
        anilist_id: malId,
        status: nextStatus,
        rating: patch.rating !== undefined ? patch.rating : (prev?.rating ?? null),
        tags: patch.tags ?? prev?.tags ?? [],
        notes: patch.notes !== undefined ? patch.notes : (prev?.notes ?? null),
        started_at: prev?.started_at ?? (nextStatus === 'watching' ? now : null),
        completed_at: nextStatus === 'completed' ? (prev?.completed_at ?? now) : null,
        updated_at: now,
        title: snapshot?.title ?? prev?.title ?? null,
        image_url: snapshot?.image_url ?? prev?.image_url ?? null,
        format: snapshot?.format ?? prev?.format ?? null,
        episodes_total: snapshot?.episodes_total ?? prev?.episodes_total ?? null,
        score: snapshot?.score ?? prev?.score ?? null,
        airing_status: snapshot?.airing_status ?? prev?.airing_status ?? null,
      };

      setEntries((cur) => new Map(cur).set(malId, optimistic));

      let res: Awaited<ReturnType<typeof upsertLibraryEntryAction>>;
      try {
        res = await upsertLibraryEntryAction({
          anilist_id: malId,
          status: nextStatus,
          rating: optimistic.rating,
          tags: optimistic.tags,
          notes: optimistic.notes,
          snapshot,
        });
      } catch {
        setEntries((cur) => {
          const rollback = new Map(cur);
          if (prev) rollback.set(malId, prev);
          else rollback.delete(malId);
          return rollback;
        });
        showToast('Could not update library. Please try again.', 'error');
        return false;
      }

      if (res.error || !res.data) {
        setEntries((cur) => {
          const rollback = new Map(cur);
          if (prev) rollback.set(malId, prev);
          else rollback.delete(malId);
          return rollback;
        });
        showToast(res.error || 'Could not update library.', 'error');
        return false;
      }

      setEntries((cur) => new Map(cur).set(malId, { ...(res.data as LibraryEntry), tags: (res.data as LibraryEntry).tags ?? [] }));
      return true;
    },
    [user, entries, showToast],
  );

  const saveLibraryStatus = useCallback(
    async (malId: number, status: LibraryStatus, snapshot?: Partial<AnimeSnapshot>) => {
      const ok = await updateLibraryEntry(malId, { status }, snapshot);
      if (ok && user) showToast('Library updated', 'success');
    },
    [updateLibraryEntry, user, showToast],
  );

  const removeLibraryEntry = useCallback(
    async (malId: number) => {
      if (!user) {
        setPromptOpen(true);
        return;
      }
      const prev = entries.get(malId);
      setEntries((cur) => {
        const next = new Map(cur);
        next.delete(malId);
        return next;
      });

      let res: Awaited<ReturnType<typeof removeLibraryEntryAction>>;
      try {
        res = await removeLibraryEntryAction(malId);
      } catch {
        if (prev) setEntries((cur) => new Map(cur).set(malId, prev));
        showToast('Could not remove from library. Please try again.', 'error');
        return;
      }
      if (res.error) {
        if (prev) setEntries((cur) => new Map(cur).set(malId, prev));
        showToast(res.error, 'error');
        return;
      }
      showToast('Removed from library', 'info');
    },
    [user, entries, showToast],
  );

  const toggleBell = useCallback(
    async (anilistId: number) => {
      if (!user) {
        setPromptOpen(true);
        return;
      }
      const prev = entries.get(anilistId);
      if (!prev) return;
      const nextVal = !(prev.notify_episodes ?? true);
      setEntries((cur) => new Map(cur).set(anilistId, { ...prev, notify_episodes: nextVal }));

      let res: Awaited<ReturnType<typeof toggleLibraryBellAction>>;
      try {
        res = await toggleLibraryBellAction(anilistId, nextVal);
      } catch {
        setEntries((cur) => new Map(cur).set(anilistId, prev));
        showToast('Could not update episode alerts. Please try again.', 'error');
        return;
      }
      if (res.error) {
        setEntries((cur) => new Map(cur).set(anilistId, prev));
        showToast(res.error, 'error');
        return;
      }
      if (res.data) {
        setEntries((cur) =>
          new Map(cur).set(anilistId, {
            ...(res.data as LibraryEntry),
            tags: (res.data as LibraryEntry).tags ?? [],
          }),
        );
      }
      showToast(nextVal ? 'Episode alerts turned on' : 'Episode alerts muted', 'info');
    },
    [user, entries, showToast],
  );

  const toggleFollow = useCallback(
    async (
      anilistId: number,
      snapshot?: Partial<AnimeSnapshot> & { start_date?: string | null },
    ) => {
      if (!user) {
        setPromptOpen(true);
        return;
      }
      const prev = follows.get(anilistId);
      if (prev) {
        setFollows((cur) => {
          const next = new Map(cur);
          next.delete(anilistId);
          return next;
        });
      } else {
        setFollows((cur) =>
          new Map(cur).set(anilistId, {
            anilist_id: anilistId,
            title: snapshot?.title ?? null,
            image_url: snapshot?.image_url ?? null,
            format: snapshot?.format ?? null,
            episodes_total: snapshot?.episodes_total ?? null,
            genres: snapshot?.genres ?? [],
            airing_status: snapshot?.airing_status ?? 'Not yet aired',
            start_date: snapshot?.start_date ?? null,
          }),
        );
      }

      let res: Awaited<ReturnType<typeof toggleFollowAction>>;
      try {
        res = await toggleFollowAction(anilistId, snapshot);
      } catch {
        setFollows((cur) => {
          const rollback = new Map(cur);
          if (prev) rollback.set(anilistId, prev);
          else rollback.delete(anilistId);
          return rollback;
        });
        showToast('Could not update follow status. Please try again.', 'error');
        return;
      }
      if (res.error) {
        setFollows((cur) => {
          const rollback = new Map(cur);
          if (prev) rollback.set(anilistId, prev);
          else rollback.delete(anilistId);
          return rollback;
        });
        showToast(res.error, 'error');
        return;
      }
      if (res.following && res.data) {
        setFollows((cur) => new Map(cur).set(anilistId, res.data as ReleaseFollowEntry));
        showToast('Following for release alerts', 'success');
      } else {
        showToast('Unfollowed release alerts', 'info');
      }
    },
    [user, follows, showToast],
  );

  const toggleDubWatch = useCallback(
    async (anilistId: number, snapshot?: Partial<AnimeSnapshot>, knownDubStatus?: DubStatus) => {
      if (!user) {
        setPromptOpen(true);
        return;
      }

      const prev = dubWatches.get(anilistId);
      const now = new Date().toISOString();

      if (prev) {
        setDubWatches((cur) => {
          const next = new Map(cur);
          next.delete(anilistId);
          return next;
        });
      } else {
        const initDub: DubStatus = knownDubStatus ?? 'none';
        const optimistic: DubWatchEntry = {
          anilist_id: anilistId,
          mal_id: snapshot?.mal_id ?? null,
          title: snapshot?.title ?? null,
          image_url: snapshot?.image_url ?? null,
          format: snapshot?.format ?? null,
          episodes_total: snapshot?.episodes_total ?? null,
          score: snapshot?.score ?? null,
          genres: snapshot?.genres ?? [],
          airing_status: snapshot?.airing_status ?? null,
          synopsis: snapshot?.synopsis ?? null,
          year: snapshot?.year ?? null,
          initial_dub_status: initDub,
          last_dub_status: initDub,
          dub_updated_at: initDub !== 'none' ? now : null,
          updated_at: now,
        };
        setDubWatches((cur) => new Map(cur).set(anilistId, optimistic));
      }

      let res: Awaited<ReturnType<typeof toggleDubWatchAction>>;
      try {
        res = await toggleDubWatchAction(anilistId, snapshot, knownDubStatus);
      } catch {
        setDubWatches((cur) => {
          const next = new Map(cur);
          if (prev) next.set(anilistId, prev);
          else next.delete(anilistId);
          return next;
        });
        showToast('Could not update Dub Watch. Please try again.', 'error');
        return;
      }
      if (res.error) {
        setDubWatches((cur) => {
          const next = new Map(cur);
          if (prev) next.set(anilistId, prev);
          else next.delete(anilistId);
          return next;
        });
        showToast(res.error, 'error');
        return;
      }

      if (res.watching && res.data) {
        setDubWatches((cur) => new Map(cur).set(anilistId, res.data as DubWatchEntry));
      }
      showToast(
        res.watching ? 'Added to Dub Watch' : 'Removed from Dub Watch',
        res.watching ? 'success' : 'info',
      );
    },
    [user, dubWatches, showToast],
  );

  const removeDubWatch = useCallback(
    async (anilistId: number) => {
      if (!user) {
        setPromptOpen(true);
        return;
      }
      const prev = dubWatches.get(anilistId);
      setDubWatches((cur) => {
        const next = new Map(cur);
        next.delete(anilistId);
        return next;
      });
      let res: Awaited<ReturnType<typeof removeDubWatchAction>>;
      try {
        res = await removeDubWatchAction(anilistId);
      } catch {
        if (prev) setDubWatches((cur) => new Map(cur).set(anilistId, prev));
        showToast('Could not remove from Dub Watch. Please try again.', 'error');
        return;
      }
      if (res.error) {
        if (prev) setDubWatches((cur) => new Map(cur).set(anilistId, prev));
        showToast(res.error, 'error');
        return;
      }
      showToast('Removed from Dub Watch', 'info');
    },
    [user, dubWatches, showToast],
  );

  const signOut = useCallback(async (): Promise<boolean> => {
    if (signingOutRef.current) return false;
    signingOutRef.current = true;
    setSigningOut(true);

    let timedOut = false;
    let timeoutId: number | null = null;
    const loaderToken = startTopLoader({
      id: 'signout',
      slowAfterMs: 8000,
      timeoutMs: 15000,
      timeoutMessage: 'Sign out is taking too long. Please try again.',
    });

    try {
      const result = await Promise.race([
        supabase.auth.signOut(),
        new Promise<{ error: { message: string } }>((resolve) => {
          timeoutId = window.setTimeout(() => {
            timedOut = true;
            resolve({ error: { message: 'timeout' } });
          }, 15000);
        }),
      ]);

      if (timeoutId !== null) window.clearTimeout(timeoutId);

      if (result.error) {
        const msg = timedOut
          ? 'Sign out timed out. Please try again.'
          : 'Could not sign out. Try again.';
        failTopLoader(msg, undefined, loaderToken);
        showToast(msg, 'error');
        return false;
      }

      setUser(null);
      setEntries(new Map());
      setFollows(new Map());
      setDubWatches(new Map());
      setProfileTimezone(null);
      setProfileUsername(null);
      setProfileAvatarUrl(null);
      setPromptOpen(false);
      doneTopLoader(loaderToken);
      router.replace('/');
      router.refresh();
      showToast('Signed out', 'info');
      return true;
    } catch {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      failTopLoader('Could not sign out. Try again.', undefined, loaderToken);
      showToast('Could not sign out. Try again.', 'error');
      return false;
    } finally {
      signingOutRef.current = false;
      setSigningOut(false);
    }
  }, [supabase, showToast, router]);

  const setProfileIdentity = useCallback(
    (patch: { username?: string | null; avatarUrl?: string | null }) => {
      if (patch.username !== undefined) setProfileUsername(patch.username);
      if (patch.avatarUrl !== undefined) setProfileAvatarUrl(patch.avatarUrl);
    },
    [],
  );

  const clearLocalUserData = useCallback(() => {
    setEntries(new Map());
    setFollows(new Map());
    setDubWatches(new Map());
  }, []);

  const allTags = useMemo(() => collectUniqueUserTags(entries.values()), [entries]);

  const updateSeriesTags = useCallback(
    async (
      anilistIds: number[],
      op: { type: 'add' | 'remove'; tag: string },
    ): Promise<boolean> => {
      if (!user) {
        setPromptOpen(true);
        return false;
      }
      const prevSnapshots = new Map<number, LibraryEntry>();
      setEntries((cur) => {
        const next = new Map(cur);
        for (const id of anilistIds) {
          const existing = next.get(id);
          if (!existing) continue;
          prevSnapshots.set(id, existing);
          if (op.type === 'add') {
            const res = addTagToList(existing.tags ?? [], op.tag);
            if (res.ok) {
              next.set(id, { ...existing, tags: res.tags });
            }
          } else {
            next.set(id, {
              ...existing,
              tags: removeTagFromList(existing.tags ?? [], op.tag),
            });
          }
        }
        return next;
      });

      let res: Awaited<ReturnType<typeof updateLibraryTagsBatchAction>>;
      try {
        res = await updateLibraryTagsBatchAction(anilistIds, op);
      } catch {
        setEntries((cur) => {
          const reconciled = new Map(cur);
          for (const [id, prev] of prevSnapshots) {
            reconciled.set(id, prev);
          }
          return reconciled;
        });
        showToast('Could not update tags. Please try again.', 'error');
        return false;
      }
      if (res.error) {
        setEntries((cur) => {
          const reconciled = new Map(cur);
          for (const [id, prev] of prevSnapshots) {
            const serverTags = res.tagsById?.[id];
            if (serverTags) {
              const current = reconciled.get(id) ?? prev;
              reconciled.set(id, { ...current, tags: serverTags });
            } else {
              reconciled.set(id, prev);
            }
          }
          return reconciled;
        });
        showToast(res.error, 'error');
        return false;
      }

      if (res.tagsById) {
        const tagsById = res.tagsById;
        setEntries((cur) => {
          const next = new Map(cur);
          for (const [idStr, serverTags] of Object.entries(tagsById)) {
            const id = Number(idStr);
            const existing = next.get(id);
            if (existing) {
              next.set(id, { ...existing, tags: serverTags });
            }
          }
          return next;
        });
      }
      return true;
    },
    [user, showToast],
  );

  const retryLoadUserData = useCallback(async () => {
    if (!user) return;
    await loadUserData(user.id);
  }, [user, loadUserData]);

  return (
    <LibraryContext.Provider
      value={{
        user,
        authLoading,
        dataLoading,
        dataError,
        retryLoadUserData,
        entries,
        allTags,
        follows,
        dubWatches,
        profileTimezone,
        profileUsername,
        profileAvatarUrl,
        setProfileIdentity,
        clearLocalUserData,
        saveLibraryStatus,
        updateLibraryEntry,
        updateSeriesTags,
        removeLibraryEntry,
        toggleBell,
        toggleFollow,
        toggleDubWatch,
        removeDubWatch,
        openSignInPrompt: () => setPromptOpen(true),
        signingOut,
        signOut,
      }}
    >
      {children}

      {promptOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Sign in required"
        >
          <div
            ref={promptDialogRef}
            className="w-full max-w-sm rounded-2xl border border-border bg-elevated p-6 shadow-2xl"
          >
            <div className="mb-3 flex items-start justify-between">
              <h2 className="font-heading text-lg font-semibold text-text">Sign in to save anime</h2>
              <button
                type="button"
                aria-label="Close sign-in prompt"
                onClick={() => setPromptOpen(false)}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-muted hover:bg-white/5 hover:text-text cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-sm text-muted">
              Create a free Animyx account or sign in to add anime to your library, follow upcoming releases, and track dubs.
            </p>
            <div className="mt-5 flex gap-3">
              {(() => {
                const rawReturn =
                  typeof window !== 'undefined'
                    ? `${window.location.pathname}${window.location.search}`
                    : pathname || '/';
                const safeReturn = safeNext(rawReturn);
                const nextParam =
                  safeReturn !== '/' ? `?next=${encodeURIComponent(safeReturn)}` : '';
                return (
                  <>
                    <Link
                      href={`/login${nextParam}`}
                      onClick={() => setPromptOpen(false)}
                      className="accent-gradient flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white"
                    >
                      <LogIn className="h-4 w-4" />
                      Sign In
                    </Link>
                    <Link
                      href={`/signup${nextParam}`}
                      onClick={() => setPromptOpen(false)}
                      className="flex min-h-11 flex-1 items-center justify-center rounded-xl border border-border bg-surface px-4 text-sm font-medium text-text hover:border-accent/50"
                    >
                      Sign Up
                    </Link>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </LibraryContext.Provider>
  );
}

export function useLibrary() {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error('useLibrary must be used within LibraryProvider');
  return ctx;
}
