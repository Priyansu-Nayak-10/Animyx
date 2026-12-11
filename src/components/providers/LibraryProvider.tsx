'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import { LogIn, X } from 'lucide-react';
import { safeNext } from '@/lib/auth/safeNext';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import type { LibraryStatus } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/Toast';
import {
  backfillMissingSnapshotsAction,
  createListAction,
  deleteListAction,
  removeLibraryEntryAction,
  reorderListItemsAction,
  toggleFollowAction,
  toggleLibraryBellAction,
  toggleListItemAction,
  updateListAction,
  upsertLibraryEntryAction,
  type AnimeSnapshot,
} from '@/lib/actions';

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

export interface CustomList {
  id: string;
  name: string;
  description: string | null;
  tags: string[];
  created_at: string;
  updated_at: string;
}

export interface CustomListItem {
  list_id: string;
  anilist_id: number;
  mal_id?: number | null;
  position: number;
  title: string | null;
  image_url: string | null;
  format: string | null;
  episodes_total: number | null;
  score: number | null;
  airing_status: string | null;
  synopsis?: string | null;
  year?: number | null;
}

interface LibraryContextValue {
  user: User | null;
  authLoading: boolean;
  dataLoading: boolean;
  entries: Map<number, LibraryEntry>;
  follows: Map<number, ReleaseFollowEntry>;
  lists: CustomList[];
  listItems: CustomListItem[];
  profileTimezone: string | null;
  profileUsername: string | null;
  profileAvatarUrl: string | null;
  profileLevel: number;
  setProfileIdentity: (patch: { username?: string | null; avatarUrl?: string | null }) => void;
  clearLocalUserData: () => void;
  saveLibraryStatus: (malId: number, status: LibraryStatus, snapshot?: Partial<AnimeSnapshot>) => Promise<void>;
  updateLibraryEntry: (
    malId: number,
    patch: Partial<Pick<LibraryEntry, 'status' | 'rating' | 'tags' | 'notes'>>,
    snapshot?: Partial<AnimeSnapshot>,
  ) => Promise<void>;
  removeLibraryEntry: (malId: number) => Promise<void>;
  toggleBell: (anilistId: number) => Promise<void>;
  toggleFollow: (
    anilistId: number,
    snapshot?: Partial<AnimeSnapshot> & { start_date?: string | null },
  ) => Promise<void>;
  createList: (input: { name: string; description?: string; tags?: string[] }) => Promise<CustomList | null>;
  updateList: (listId: string, patch: { name?: string; description?: string | null; tags?: string[] }) => Promise<void>;
  deleteList: (listId: string) => Promise<boolean>;
  toggleListItem: (listId: string, malId: number, snapshot?: Partial<AnimeSnapshot>) => Promise<void>;
  reorderListItems: (listId: string, orderedMalIds: number[]) => Promise<void>;
  openSignInPrompt: () => void;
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
  const [entries, setEntries] = useState<Map<number, LibraryEntry>>(new Map());
  const [follows, setFollows] = useState<Map<number, ReleaseFollowEntry>>(new Map());
  const [lists, setLists] = useState<CustomList[]>([]);
  const [listItems, setListItems] = useState<CustomListItem[]>([]);
  const [profileTimezone, setProfileTimezone] = useState<string | null>(null);
  const [profileUsername, setProfileUsername] = useState<string | null>(null);
  const [profileAvatarUrl, setProfileAvatarUrl] = useState<string | null>(null);
  const [profileLevel, setProfileLevel] = useState<number>(1);
  const [promptOpen, setPromptOpen] = useState(false);

  const loadUserData = useCallback(
    async (uid: string) => {
      if (!isSupabaseConfigured()) return;
      setDataLoading(true);
      try {
        const [libRes, followRes, listsRes, listItemsRes, profileRes] = await Promise.all([
          supabase.from('library_entries').select('*').eq('user_id', uid).order('updated_at', { ascending: false }),
          supabase.from('release_follows').select('*').eq('user_id', uid).order('created_at', { ascending: false }),
          supabase.from('lists').select('*').eq('user_id', uid).order('created_at', { ascending: false }),
          supabase.from('list_items').select('*').eq('user_id', uid).order('position', { ascending: true }),
          supabase.from('profiles').select('username, avatar_url, level, timezone').eq('id', uid).maybeSingle(),
        ]);

        const libRows = (!libRes.error && libRes.data ? libRes.data : []) as LibraryEntry[];
        const followRows = (!followRes.error && followRes.data ? followRes.data : []) as ReleaseFollowEntry[];
        const listRows = (!listsRes.error && listsRes.data ? listsRes.data : []) as CustomList[];
        const itemRows = (!listItemsRes.error && listItemsRes.data ? listItemsRes.data : []) as CustomListItem[];

        setEntries(new Map(libRows.map((r) => [r.anilist_id, { ...r, tags: r.tags ?? [] }])));
        setFollows(new Map(followRows.map((r) => [r.anilist_id, r])));
        setLists(listRows.map((l) => ({ ...l, tags: l.tags ?? [] })));
        setListItems(itemRows);
        let resolvedProfile = profileRes.data as {
          username?: string | null;
          avatar_url?: string | null;
          level?: number | null;
          timezone?: string | null;
        } | null;
        if (profileRes.error) {
          const fallbackProfile = await supabase
            .from('profiles')
            .select('username, level, timezone')
            .eq('id', uid)
            .maybeSingle();
          resolvedProfile = fallbackProfile.data as typeof resolvedProfile;
        }

        setProfileTimezone((resolvedProfile?.timezone as string | null) ?? null);
        setProfileUsername((resolvedProfile?.username as string | null) ?? null);
        setProfileAvatarUrl((resolvedProfile?.avatar_url as string | null) ?? null);
        setProfileLevel(Number(resolvedProfile?.level ?? 1));

        // Lazy backfill for rows missing snapshots
        const missingIds = [
          ...libRows.filter((r) => !r.title).map((r) => r.anilist_id),
          ...followRows.filter((r) => !r.title).map((r) => r.anilist_id),
          ...itemRows.filter((r) => !r.title).map((r) => r.anilist_id),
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
            setListItems((cur) =>
              cur.map((li) => {
                const s = snapMap.get(li.anilist_id);
                return s && !li.title ? { ...li, ...s } : li;
              }),
            );
          });
        }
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
      const { data } = await supabase.auth.getUser();
      if (!active) return;
      setUser(data.user ?? null);
      if (data.user) await loadUserData(data.user.id);
      if (active) setAuthLoading(false);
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
        setLists([]);
        setListItems([]);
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
        return;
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

      const res = await upsertLibraryEntryAction({
        anilist_id: malId,
        status: nextStatus,
        rating: optimistic.rating,
        tags: optimistic.tags,
        notes: optimistic.notes,
        snapshot,
      });

      if (res.error || !res.data) {
        setEntries((cur) => {
          const rollback = new Map(cur);
          if (prev) rollback.set(malId, prev);
          else rollback.delete(malId);
          return rollback;
        });
        showToast(res.error || 'Could not update library.', 'error');
        return;
      }

      setEntries((cur) => new Map(cur).set(malId, { ...(res.data as LibraryEntry), tags: (res.data as LibraryEntry).tags ?? [] }));
    },
    [user, entries, showToast],
  );

  const saveLibraryStatus = useCallback(
    async (malId: number, status: LibraryStatus, snapshot?: Partial<AnimeSnapshot>) => {
      await updateLibraryEntry(malId, { status }, snapshot);
      if (user) showToast('Library updated', 'success');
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

      const res = await removeLibraryEntryAction(malId);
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

      const res = await toggleLibraryBellAction(anilistId, nextVal);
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

      const res = await toggleFollowAction(anilistId, snapshot);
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

  const createList = useCallback(
    async (input: { name: string; description?: string; tags?: string[] }) => {
      if (!user) {
        setPromptOpen(true);
        return null;
      }
      const res = await createListAction(input);
      if (res.error || !res.data) {
        showToast(res.error || 'Could not create list.', 'error');
        return null;
      }
      const created = { ...(res.data as CustomList), tags: (res.data as CustomList).tags ?? [] };
      setLists((cur) => [created, ...cur]);
      showToast('List created', 'success');
      return created;
    },
    [user, showToast],
  );

  const updateList = useCallback(
    async (listId: string, patch: { name?: string; description?: string | null; tags?: string[] }) => {
      const prev = lists;
      setLists((cur) => cur.map((l) => (l.id === listId ? { ...l, ...patch } : l)));
      const res = await updateListAction(listId, patch);
      if (res.error) {
        setLists(prev);
        showToast(res.error, 'error');
        return;
      }
      showToast('List updated', 'success');
    },
    [lists, showToast],
  );

  const deleteList = useCallback(
    async (listId: string) => {
      const prevLists = lists;
      const prevItems = listItems;
      setLists((cur) => cur.filter((l) => l.id !== listId));
      setListItems((cur) => cur.filter((li) => li.list_id !== listId));

      const res = await deleteListAction(listId);
      if (res.error) {
        setLists(prevLists);
        setListItems(prevItems);
        showToast(res.error, 'error');
        return false;
      }
      showToast('List deleted', 'info');
      return true;
    },
    [lists, listItems, showToast],
  );

  const toggleListItem = useCallback(
    async (listId: string, anilistId: number, snapshot?: Partial<AnimeSnapshot>) => {
      if (!user) {
        setPromptOpen(true);
        return;
      }
      const inList = listItems.some((li) => li.list_id === listId && li.anilist_id === anilistId);
      const prev = listItems;

      if (inList) {
        setListItems((cur) => cur.filter((li) => !(li.list_id === listId && li.anilist_id === anilistId)));
      } else {
        setListItems((cur) => [
          ...cur,
          {
            list_id: listId,
            anilist_id: anilistId,
            position: cur.filter((li) => li.list_id === listId).length,
            title: snapshot?.title ?? null,
            image_url: snapshot?.image_url ?? null,
            format: snapshot?.format ?? null,
            episodes_total: snapshot?.episodes_total ?? null,
            score: snapshot?.score ?? null,
            airing_status: snapshot?.airing_status ?? null,
          },
        ]);
      }

      const res = await toggleListItemAction({ listId, anilistId, inList, snapshot });
      if (res.error) {
        setListItems(prev);
        showToast(res.error, 'error');
        return;
      }
      if (res.data) {
        setListItems((cur) =>
          cur.map((li) => (li.list_id === listId && li.anilist_id === anilistId ? (res.data as CustomListItem) : li)),
        );
      }
      showToast(inList ? 'Removed from list' : 'Added to list', 'success');
    },
    [user, listItems, showToast],
  );

  const reorderListItems = useCallback(
    async (listId: string, orderedIds: number[]) => {
      const prev = listItems;
      setListItems((cur) =>
        cur.map((li) => {
          if (li.list_id !== listId) return li;
          const idx = orderedIds.indexOf(li.anilist_id);
          return idx === -1 ? li : { ...li, position: idx };
        }),
      );

      const res = await reorderListItemsAction(listId, orderedIds);
      if (res.error) {
        setListItems(prev);
        showToast(res.error, 'error');
      }
    },
    [listItems, showToast],
  );

  const signOut = useCallback(async (): Promise<boolean> => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        showToast('Could not sign out. Try again.', 'error');
        return false;
      }
      setUser(null);
      setEntries(new Map());
      setFollows(new Map());
      setLists([]);
      setListItems([]);
      setProfileTimezone(null);
      setProfileUsername(null);
      setProfileAvatarUrl(null);
      setProfileLevel(1);
      setPromptOpen(false);
      router.replace('/');
      router.refresh();
      showToast('Signed out', 'info');
      return true;
    } catch {
      showToast('Could not sign out. Try again.', 'error');
      return false;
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
    setLists([]);
    setListItems([]);
  }, []);

  return (
    <LibraryContext.Provider
      value={{
        user,
        authLoading,
        dataLoading,
        entries,
        follows,
        lists,
        listItems,
        profileTimezone,
        profileUsername,
        profileAvatarUrl,
        profileLevel,
        setProfileIdentity,
        clearLocalUserData,
        saveLibraryStatus,
        updateLibraryEntry,
        removeLibraryEntry,
        toggleBell,
        toggleFollow,
        createList,
        updateList,
        deleteList,
        toggleListItem,
        reorderListItems,
        openSignInPrompt: () => setPromptOpen(true),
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
          <div className="w-full max-w-sm rounded-2xl border border-border bg-elevated p-6 shadow-2xl">
            <div className="mb-3 flex items-start justify-between">
              <h2 className="font-heading text-lg font-semibold text-text">Sign in to save anime</h2>
              <button
                type="button"
                aria-label="Close sign-in prompt"
                onClick={() => setPromptOpen(false)}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-muted hover:bg-white/5 hover:text-text"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-sm text-muted">
              Create a free Animyx account or sign in to add anime to your library, follow upcoming releases, and build custom lists.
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
