'use server';

import { createClient } from '@/lib/supabase/server';
import { getAnimeGenresAndThemes } from '@/lib/anilist/client';
import {
  stepEntityWorksLoad,
  type EntityWorksStepResult,
} from '@/lib/anilist/entityWorksCache';
import {
  getStudiosAndCreators,
  type StudioOrCreatorItem,
} from '@/lib/anilist/features';

export async function getStudiosAndCreatorsAction(): Promise<{
  studios: StudioOrCreatorItem[];
  creators: StudioOrCreatorItem[];
  error?: string;
}> {
  try {
    return await getStudiosAndCreators();
  } catch {
    return {
      studios: [],
      creators: [],
      error: "Can't reach AniList right now. Please try again in a moment.",
    };
  }
}

export async function getAnimeGenresAndThemesAction(): Promise<{
  genres: string[];
  themes: string[];
}> {
  try {
    return await getAnimeGenresAndThemes();
  } catch {
    return { genres: [], themes: [] };
  }
}

export async function resolveAllowedEntity(params: {
  kind: 'studios' | 'creators';
  id: number;
}): Promise<{ allowed: boolean; occupations?: string[] }> {
  if (!Number.isInteger(params.id) || params.id <= 0) {
    return { allowed: false };
  }

  try {
    const catalog = await getStudiosAndCreators();
    const list = params.kind === 'studios' ? catalog.studios : catalog.creators;
    const match = list.find((item) => item.id === params.id);
    if (match) {
      return { allowed: true, occupations: match.occupations };
    }
  } catch {
    // Fall through to entity_follows check
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { allowed: false };

    const entityType = params.kind === 'studios' ? 'studio' : 'creator';
    const { data } = await supabase
      .from('entity_follows')
      .select('id')
      .eq('user_id', user.id)
      .eq('entity_type', entityType)
      .eq('entity_id', params.id)
      .maybeSingle();

    if (data) return { allowed: true };
  } catch {
    return { allowed: false };
  }

  return { allowed: false };
}

export async function getEntityWorksAction(params: {
  kind: 'studios' | 'creators';
  id: number;
  occupations?: string[];
}): Promise<EntityWorksStepResult> {
  if (!Number.isInteger(params.id) || params.id <= 0) {
    return {
      works: [],
      isFinished: true,
      isCompleteList: false,
      totalWorks: 0,
      isStale: false,
      isRefreshing: false,
      hasMoreToLoad: false,
      error: 'Invalid studio or creator ID',
    };
  }

  const check = await resolveAllowedEntity({ kind: params.kind, id: params.id });
  if (!check.allowed) {
    return {
      works: [],
      isFinished: true,
      isCompleteList: false,
      totalWorks: 0,
      isStale: false,
      isRefreshing: false,
      hasMoreToLoad: false,
      error: 'Studio or creator not found in Explore',
    };
  }

  try {
    return await stepEntityWorksLoad({
      kind: params.kind,
      id: params.id,
      occupations: check.occupations ?? params.occupations,
    });
  } catch {
    return {
      works: [],
      isFinished: false,
      isCompleteList: false,
      totalWorks: 0,
      isStale: false,
      isRefreshing: false,
      hasMoreToLoad: false,
      error: "Can't reach AniList right now. Please try again in a moment.",
    };
  }
}
