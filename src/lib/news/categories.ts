export const NEWS_CATEGORIES = [
  'All',
  'Season preview',
  'Industry',
  'Release dates',
  'Interviews',
] as const;

export type NewsCategory = (typeof NEWS_CATEGORIES)[number];

/**
 * Simple keyword rules for categorizing anime news headlines and summaries.
 * Checked in priority order; an item can match one or more categories.
 */
export const CATEGORY_KEYWORDS: Record<Exclude<NewsCategory, 'All'>, string[]> = {
  'Season preview': ['preview', 'winter', 'spring', 'summer', 'fall', 'season', 'lineup', 'key visual', 'teaser', 'pv', 'trailer'],
  'Release dates': ['premiere', 'release', 'air date', 'debut', 'delayed', 'delay', 'schedule', 'streaming', 'crunchyroll', 'netflix', 'episode'],
  'Interviews': ['interview', 'q&a', 'talks about', 'director', 'creator', 'mangaka', 'voice actor', 'seiyuu', 'staff'],
  'Industry': ['studio', 'acquisition', 'licensing', 'box office', 'revenue', 'sales', 'anniversary', 'award', 'poll', 'ranking', 'anime expo'],
};

export function matchesNewsCategory(
  item: { title: string; summary: string },
  category: NewsCategory,
): boolean {
  if (category === 'All') return true;
  const text = `${item.title} ${item.summary}`.toLowerCase();
  return CATEGORY_KEYWORDS[category].some((kw) => text.includes(kw));
}
