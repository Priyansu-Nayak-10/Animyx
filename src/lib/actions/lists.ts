'use server';

import { createClient } from '@/lib/supabase/server';
import { fetchAnimeSnapshot, type AnimeSnapshot } from './snapshot';

export async function createListAction(input: { name: string; description?: string; tags?: string[] }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const cleanName = input.name.trim();
  if (!cleanName) return { error: 'List name is required' };

  const { data, error } = await supabase
    .from('lists')
    .insert({
      user_id: user.id,
      name: cleanName,
      description: input.description?.trim() || null,
      tags: input.tags ?? [],
      updated_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (error) return { error: error.message };
  return { data };
}

export async function updateListAction(
  listId: string,
  patch: { name?: string; description?: string | null; tags?: string[] },
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const { data, error } = await supabase
    .from('lists')
    .update({
      ...patch,
      updated_at: new Date().toISOString(),
    })
    .eq('id', listId)
    .eq('user_id', user.id)
    .select()
    .single();

  if (error) return { error: error.message };
  return { data };
}

export async function deleteListAction(listId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const { error } = await supabase
    .from('lists')
    .delete()
    .eq('id', listId)
    .eq('user_id', user.id);

  if (error) return { error: error.message };
  return { ok: true };
}

export async function toggleListItemAction(input: {
  listId: string;
  anilistId: number;
  inList: boolean;
  snapshot?: Partial<AnimeSnapshot>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  if (input.inList) {
    const { error } = await supabase
      .from('list_items')
      .delete()
      .eq('list_id', input.listId)
      .eq('user_id', user.id)
      .eq('anilist_id', input.anilistId);

    if (error) return { error: error.message };
    return { removed: true };
  }

  const { count } = await supabase
    .from('list_items')
    .select('*', { count: 'exact', head: true })
    .eq('list_id', input.listId);

  const snap = input.snapshot?.title ? input.snapshot : await fetchAnimeSnapshot(input.anilistId);

  const { data, error } = await supabase
    .from('list_items')
    .upsert(
      {
        list_id: input.listId,
        user_id: user.id,
        anilist_id: input.anilistId,
        mal_id: snap.mal_id ?? null,
        position: count ?? 0,
        title: snap.title ?? null,
        image_url: snap.image_url ?? null,
        format: snap.format ?? null,
        episodes_total: snap.episodes_total ?? null,
        duration_minutes: snap.duration_minutes ?? null,
        score: snap.score ?? null,
        genres: snap.genres ?? [],
        airing_status: snap.airing_status ?? null,
        synopsis: snap.synopsis ?? null,
        year: snap.year ?? null,
      },
      { onConflict: 'list_id,anilist_id' },
    )
    .select()
    .single();

  if (error) return { error: error.message };
  return { data };
}

export async function reorderListItemsAction(listId: string, orderedAniListIds: number[]) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  await Promise.all(
    orderedAniListIds.map((anilistId, idx) =>
      supabase
        .from('list_items')
        .update({ position: idx })
        .eq('list_id', listId)
        .eq('user_id', user.id)
        .eq('anilist_id', anilistId),
    ),
  );

  return { ok: true };
}
