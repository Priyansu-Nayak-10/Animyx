import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../features/auth/AuthContext';
import { supabase } from '../lib/supabase';
import type { UserNotificationPrefsRow, UserProfileRow, UserSettingsRow } from '../types/anime';

export function useUserAccount() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id ?? '';

  const profileQuery = useQuery({
    queryKey: ['user_profile', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('user_profiles')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw error;
      return data as UserProfileRow | null;
    },
  });

  const settingsQuery = useQuery({
    queryKey: ['user_settings', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('user_settings')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw error;
      return data as UserSettingsRow | null;
    },
  });

  const notifPrefsQuery = useQuery({
    queryKey: ['user_notification_prefs', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('user_notification_prefs')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw error;
      return data as UserNotificationPrefsRow | null;
    },
  });

  const telegramQuery = useQuery({
    queryKey: ['user_telegram', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('user_telegram')
        .select('user_id, username, is_active, connected_at')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw error;
      return data as { user_id: string; username: string | null; is_active: boolean; connected_at: string } | null;
    },
  });

  const updateProfile = useMutation({
    mutationFn: async (patch: Partial<UserProfileRow>) => {
      if (!userId) throw new Error('Not authenticated');
      const { error } = await supabase
        .from('user_profiles')
        .upsert({ user_id: userId, ...patch, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      if (error) throw error;
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['user_profile', userId] }),
  });

  const updateSettings = useMutation({
    mutationFn: async (patch: Partial<UserSettingsRow>) => {
      if (!userId) throw new Error('Not authenticated');
      const { error } = await supabase
        .from('user_settings')
        .upsert({ user_id: userId, ...patch, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      if (error) throw error;
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['user_settings', userId] }),
  });

  const updateNotifPrefs = useMutation({
    mutationFn: async (patch: Partial<UserNotificationPrefsRow>) => {
      if (!userId) throw new Error('Not authenticated');
      const { error } = await supabase
        .from('user_notification_prefs')
        .upsert({ user_id: userId, ...patch, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      if (error) throw error;
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['user_notification_prefs', userId] }),
  });

  return {
    profile: profileQuery.data ?? null,
    settings: settingsQuery.data ?? null,
    notifPrefs: notifPrefsQuery.data ?? null,
    telegram: telegramQuery.data ?? null,
    updateProfile,
    updateSettings,
    updateNotifPrefs,
  };
}
