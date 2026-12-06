import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../features/auth/AuthContext';
import { supabase } from '../lib/supabase';
import type { AnimeStatus, CustomListItemRow, CustomListRow, FollowedAnimeRow } from '../types/anime';

export function useLibrary() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id ?? '';

  const libraryQuery = useQuery({
    queryKey: ['followed_anime', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('followed_anime')
        .select('*')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as FollowedAnimeRow[];
    },
  });

  const upsertAnime = useMutation({
    mutationFn: async (input: {
      mal_id: number;
      title: string;
      image?: string;
      status: AnimeStatus;
      next_episode?: number;
      total_episodes?: number;
      is_airing?: boolean;
      user_rating?: number | null;
      tags?: string[];
    }) => {
      if (!userId) throw new Error('Not authenticated');
      const now = new Date().toISOString();
      const { data, error } = await supabase
        .from('followed_anime')
        .upsert(
          {
            user_id: userId,
            mal_id: input.mal_id,
            title: input.title,
            image: input.image ?? null,
            status: input.status,
            next_episode: input.next_episode ?? 0,
            total_episodes: input.total_episodes ?? 0,
            is_airing: input.is_airing ?? false,
            user_rating: input.user_rating ?? null,
            tags: input.tags ?? [],
            completed_at: input.status === 'completed' ? now : null,
            updated_at: now,
          },
          { onConflict: 'user_id,mal_id' },
        )
        .select()
        .single();
      if (error) throw error;
      return data as FollowedAnimeRow;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['followed_anime', userId] });
    },
  });

  const removeAnime = useMutation({
    mutationFn: async (malId: number) => {
      if (!userId) throw new Error('Not authenticated');
      const { error } = await supabase
        .from('followed_anime')
        .delete()
        .eq('user_id', userId)
        .eq('mal_id', malId);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['followed_anime', userId] });
    },
  });

  const listsQuery = useQuery({
    queryKey: ['custom_lists', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('custom_lists')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return (data ?? []) as CustomListRow[];
    },
  });

  const listItemsQuery = useQuery({
    queryKey: ['custom_list_items', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase.from('custom_list_items').select('*');
      if (error) throw error;
      return (data ?? []) as CustomListItemRow[];
    },
  });

  const createList = useMutation({
    mutationFn: async ({ name, color }: { name: string; color?: string }) => {
      if (!userId) throw new Error('Not authenticated');
      const { data, error } = await supabase
        .from('custom_lists')
        .insert({ user_id: userId, name: name.trim(), color: color || '#7C3AED' })
        .select()
        .single();
      if (error) throw error;
      return data as CustomListRow;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['custom_lists', userId] });
    },
  });

  const toggleListItem = useMutation({
    mutationFn: async ({ listId, malId, inList }: { listId: string; malId: number; inList: boolean }) => {
      if (inList) {
        const { error } = await supabase
          .from('custom_list_items')
          .delete()
          .eq('list_id', listId)
          .eq('mal_id', malId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('custom_list_items')
          .upsert({ list_id: listId, mal_id: malId }, { onConflict: 'list_id,mal_id' });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['custom_list_items', userId] });
    },
  });

  return {
    items: libraryQuery.data ?? [],
    isLoading: libraryQuery.isLoading,
    upsertAnime,
    removeAnime,
    lists: listsQuery.data ?? [],
    listItems: listItemsQuery.data ?? [],
    createList,
    toggleListItem,
  };
}
