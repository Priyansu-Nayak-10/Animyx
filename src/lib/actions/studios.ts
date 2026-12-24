'use server';

import {
  fetchFullEntityWorks,
  type EntityWorkItem,
} from '@/lib/anilist/studios';

export async function getEntityWorksAction(params: {
  kind: 'studios' | 'creators';
  id: number;
  occupations?: string[];
}): Promise<{
  works: EntityWorkItem[];
  isCompleteList: boolean;
  totalWorks: number;
  error?: string;
}> {
  if (!Number.isInteger(params.id) || params.id <= 0) {
    return {
      works: [],
      isCompleteList: true,
      totalWorks: 0,
      error: 'Invalid studio or creator ID',
    };
  }

  try {
    const res = await fetchFullEntityWorks(params);
    return res;
  } catch {
    return {
      works: [],
      isCompleteList: false,
      totalWorks: 0,
      error: "Can't reach AniList right now. Please try again in a moment.",
    };
  }
}
