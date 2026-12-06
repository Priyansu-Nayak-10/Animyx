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
import type { User } from '@supabase/supabase-js';
import { LogIn, X } from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import type { LibraryStatus } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/Toast';

export interface LibraryEntry {
  mal_id: number;
  status: LibraryStatus;
  progress: number;
  rating: number | null;
  updated_at: string;
}

export interface WishlistEntry {
  mal_id: number;
  alert_new_release: boolean;
  alert_next_season: boolean;
  alert_finished: boolean;
}

interface LibraryContextValue {
  user: User | null;
  authLoading: boolean;
  entries: Map<number, LibraryEntry>;
  wishlist: Map<number, WishlistEntry>;
  saveLibraryStatus: (malId: number, status: LibraryStatus) => Promise<void>;
  removeLibraryEntry: (malId: number) => Promise<void>;
  toggleWishlist: (malId: number) => Promise<void>;
  updateWishlistAlerts: (
    malId: number,
    patch: Partial<Pick<WishlistEntry, 'alert_new_release' | 'alert_next_season' | 'alert_finished'>>,
  ) => Promise<void>;
  openSignInPrompt: () => void;
  signOut: () => Promise<void>;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

export function LibraryProvider({ children }: { children: ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const { showToast } = useToast();

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [entries, setEntries] = useState<Map<number, LibraryEntry>>(new Map());
  const [wishlist, setWishlist] = useState<Map<number, WishlistEntry>>(new Map());
  const [promptOpen, setPromptOpen] = useState(false);

  const loadUserData = useCallback(
    async (uid: string) => {
      if (!isSupabaseConfigured()) return;
      const [libRes, wishRes] = await Promise.all([
        supabase.from('library_entries').select('mal_id, status, progress, rating, updated_at').eq('user_id', uid),
        supabase
          .from('wishlist')
          .select('mal_id, alert_new_release, alert_next_season, alert_finished')
          .eq('user_id', uid),
      ]);

      if (!libRes.error && libRes.data) {
        setEntries(new Map((libRes.data as LibraryEntry[]).map((r) => [r.mal_id, r])));
      }
      if (!wishRes.error && wishRes.data) {
        setWishlist(new Map((wishRes.data as WishlistEntry[]).map((r) => [r.mal_id, r])));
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
        setWishlist(new Map());
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [supabase, loadUserData]);

  const saveLibraryStatus = useCallback(
    async (malId: number, status: LibraryStatus) => {
      if (!user) {
        setPromptOpen(true);
        return;
      }

      const prev = entries.get(malId);
      const optimistic: LibraryEntry = {
        mal_id: malId,
        status,
        progress: prev?.progress ?? 0,
        rating: prev?.rating ?? null,
        updated_at: new Date().toISOString(),
      };

      setEntries((cur) => new Map(cur).set(malId, optimistic));

      const { error } = await supabase.from('library_entries').upsert(
        {
          user_id: user.id,
          mal_id: malId,
          status,
          progress: optimistic.progress,
          rating: optimistic.rating,
          updated_at: optimistic.updated_at,
        },
        { onConflict: 'user_id,mal_id' },
      );

      if (error) {
        setEntries((cur) => {
          const rollback = new Map(cur);
          if (prev) rollback.set(malId, prev);
          else rollback.delete(malId);
          return rollback;
        });
        showToast('Could not update library. Check your Supabase connection.', 'error');
        return;
      }

      showToast('Library updated', 'success');
    },
    [user, entries, supabase, showToast],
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

      const { error } = await supabase
        .from('library_entries')
        .delete()
        .eq('user_id', user.id)
        .eq('mal_id', malId);

      if (error) {
        if (prev) setEntries((cur) => new Map(cur).set(malId, prev));
        showToast('Failed to remove from library.', 'error');
        return;
      }

      showToast('Removed from library', 'info');
    },
    [user, entries, supabase, showToast],
  );

  const toggleWishlist = useCallback(
    async (malId: number) => {
      if (!user) {
        setPromptOpen(true);
        return;
      }

      const prev = wishlist.get(malId);
      if (prev) {
        setWishlist((cur) => {
          const next = new Map(cur);
          next.delete(malId);
          return next;
        });

        const { error } = await supabase.from('wishlist').delete().eq('user_id', user.id).eq('mal_id', malId);
        if (error) {
          setWishlist((cur) => new Map(cur).set(malId, prev));
          showToast('Could not update wishlist.', 'error');
          return;
        }
        showToast('Removed from wishlist', 'info');
      } else {
        const optimistic: WishlistEntry = {
          mal_id: malId,
          alert_new_release: true,
          alert_next_season: true,
          alert_finished: true,
        };
        setWishlist((cur) => new Map(cur).set(malId, optimistic));

        const { error } = await supabase
          .from('wishlist')
          .upsert({ user_id: user.id, ...optimistic }, { onConflict: 'user_id,mal_id' });

        if (error) {
          setWishlist((cur) => {
            const rollback = new Map(cur);
            rollback.delete(malId);
            return rollback;
          });
          showToast('Could not add to wishlist.', 'error');
          return;
        }
        showToast('Added to wishlist', 'success');
      }
    },
    [user, wishlist, supabase, showToast],
  );

  const updateWishlistAlerts = useCallback(
    async (
      malId: number,
      patch: Partial<Pick<WishlistEntry, 'alert_new_release' | 'alert_next_season' | 'alert_finished'>>,
    ) => {
      if (!user) {
        setPromptOpen(true);
        return;
      }

      const prev = wishlist.get(malId);
      const next: WishlistEntry = {
        mal_id: malId,
        alert_new_release: prev?.alert_new_release ?? true,
        alert_next_season: prev?.alert_next_season ?? true,
        alert_finished: prev?.alert_finished ?? true,
        ...patch,
      };

      setWishlist((cur) => new Map(cur).set(malId, next));

      const { error } = await supabase
        .from('wishlist')
        .upsert({ user_id: user.id, ...next, updated_at: new Date().toISOString() }, { onConflict: 'user_id,mal_id' });

      if (error) {
        setWishlist((cur) => {
          const rollback = new Map(cur);
          if (prev) rollback.set(malId, prev);
          else rollback.delete(malId);
          return rollback;
        });
        showToast('Could not save alert preference.', 'error');
        return;
      }
      showToast('Alert preference saved', 'success');
    },
    [user, wishlist, supabase, showToast],
  );

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setUser(null);
    setEntries(new Map());
    setWishlist(new Map());
    showToast('Signed out', 'info');
  }, [supabase, showToast]);

  return (
    <LibraryContext.Provider
      value={{
        user,
        authLoading,
        entries,
        wishlist,
        saveLibraryStatus,
        removeLibraryEntry,
        toggleWishlist,
        updateWishlistAlerts,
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
          <div className="w-full max-w-sm rounded-2xl border border-[#2A2A38] bg-[#1C1C27] p-6 shadow-2xl">
            <div className="mb-3 flex items-start justify-between">
              <h2 className="font-heading text-lg font-semibold text-[#F2F2F7]">Sign in to save anime</h2>
              <button
                type="button"
                aria-label="Close sign-in prompt"
                onClick={() => setPromptOpen(false)}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-[#9A9AB0] hover:bg-white/5 hover:text-[#F2F2F7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-sm text-[#9A9AB0]">
              Create a free Animyx account or sign in to add anime to your library, wishlist, and release alerts.
            </p>
            <div className="mt-5 flex gap-3">
              <Link
                href="/login"
                onClick={() => setPromptOpen(false)}
                className="accent-gradient flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white"
              >
                <LogIn className="h-4 w-4" />
                Sign In
              </Link>
              <Link
                href="/signup"
                onClick={() => setPromptOpen(false)}
                className="flex min-h-11 flex-1 items-center justify-center rounded-xl border border-[#2A2A38] bg-[#14141C] px-4 text-sm font-medium text-[#F2F2F7] hover:border-[#A78BFA]/50"
              >
                Sign Up
              </Link>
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
