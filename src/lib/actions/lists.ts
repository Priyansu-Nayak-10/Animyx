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
  malId: number;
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
      .eq('mal_id', input.malId);

    if (error) return { error: error.message };
    return { removed: true };
  }

  const { count } = await supabase
    .from('list_items')
    .select('*', { count: 'exact', head: true })
    .eq('list_id', input.listId);

  const snap = input.snapshot?.title ? input.snapshot : await fetchAnimeSnapshot(input.malId);

  const { data, error } = await supabase
    .from('list_items')
    .upsert(
      {
        list_id: input.listId,
        user_id: user.id,
        mal_id: input.malId,
        position: count ?? 0,
        title: snap.title ?? null,
        image_url: snap.image_url ?? null,
        type: snap.type ?? null,
        episodes_total: snap.episodes_total ?? null,
        score: snap.score ?? null,
        airing_status: snap.airing_status ?? null,
      },
      { onConflict: 'list_id,mal_id' },
    )
    .select()
    .single();

  if (error) return { error: error.message };
  return { data };
}

export async function reorderListItemsAction(listId: string, orderedMalIds: number[]) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  await Promise.all(
    orderedMalIds.map((malId, idx) =>
      supabase
        .from('list_items')
        .update({ position: idx })
        .eq('list_id', listId)
        .eq('user_id', user.id)
        .eq('mal_id', malId),
    ),
  );

  return { ok: true };
}
