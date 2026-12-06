import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '../components/ui';
import { useAuth } from '../features/auth/AuthContext';
import { supabase } from '../lib/supabase';
import type { NotificationRow } from '../types/anime';

export function useNotifications() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const userId = user?.id ?? '';

  const query = useQuery({
    queryKey: ['notifications', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(40);
      if (error) throw error;
      return (data ?? []) as NotificationRow[];
    },
  });

  // Subscribe to Supabase Realtime inserts on notifications
  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as NotificationRow;
          queryClient.setQueryData<NotificationRow[]>(['notifications', userId], (prev = []) => {
            if (prev.some((n) => n.id === row.id)) return prev;
            return [row, ...prev];
          });
          showToast(row.message, 'info');
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, queryClient, showToast]);

  const markAllRead = useMutation({
    mutationFn: async () => {
      if (!userId) return;
      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', userId)
        .eq('is_read', false);
      if (error) throw error;
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications', userId] }),
  });

  const clearAll = useMutation({
    mutationFn: async () => {
      if (!userId) return;
      const { error } = await supabase.from('notifications').delete().eq('user_id', userId);
      if (error) throw error;
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications', userId] }),
  });

  const items = query.data ?? [];
  const unreadCount = items.filter((n) => !n.is_read).length;

  return {
    items,
    unreadCount,
    isLoading: query.isLoading,
    markAllRead,
    clearAll,
  };
}
