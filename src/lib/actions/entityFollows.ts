'use server';

import { createClient } from '@/lib/supabase/server';

export type FollowEntityType = 'studio' | 'creator';

export interface EntityFollowRow {
  id: string;
  user_id: string;
  entity_type: FollowEntityType;
  entity_id: number;
  entity_name: string;
  entity_image: string | null;
  created_at: string;
}

export async function getEntityFollowsAction(): Promise<{
  data: EntityFollowRow[];
  error?: string;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { data: [] };

  const { data, error } = await supabase
    .from('entity_follows')
    .select('id, user_id, entity_type, entity_id, entity_name, entity_image, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  if (error) return { data: [], error: error.message };
  return { data: (data ?? []) as EntityFollowRow[] };
}

export async function toggleEntityFollowAction(input: {
  entityType: FollowEntityType;
  entityId: number;
  entityName: string;
  entityImage?: string | null;
}): Promise<{ following?: boolean; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  if (
    (input.entityType !== 'studio' && input.entityType !== 'creator') ||
    !Number.isInteger(input.entityId) ||
    input.entityId <= 0
  ) {
    return { error: 'Invalid studio or creator' };
  }

  const cleanName = input.entityName.trim().slice(0, 200);
  if (!cleanName) return { error: 'Missing studio or creator name' };

  const { data: existing, error: selectErr } = await supabase
    .from('entity_follows')
    .select('id')
    .eq('user_id', user.id)
    .eq('entity_type', input.entityType)
    .eq('entity_id', input.entityId)
    .maybeSingle();

  if (selectErr) return { error: selectErr.message };

  if (existing) {
    const { error: deleteErr } = await supabase
      .from('entity_follows')
      .delete()
      .eq('id', existing.id)
      .eq('user_id', user.id);
    if (deleteErr) return { error: deleteErr.message };
    return { following: false };
  }

  const { error: insertErr } = await supabase.from('entity_follows').insert({
    user_id: user.id,
    entity_type: input.entityType,
    entity_id: input.entityId,
    entity_name: cleanName,
    entity_image: input.entityImage ?? null,
  });

  if (insertErr) return { error: insertErr.message };
  return { following: true };
}
