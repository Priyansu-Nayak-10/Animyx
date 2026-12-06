export interface NewsSource {
  id: string;
  name: string;
  url: string;
}

/**
 * Public anime news RSS/Atom feeds.
 * All URLs verified to return valid XML.
 * (Crunchyroll /newsrss was excluded because it returns HTML rather than XML.)
 */
export const NEWS_SOURCES: NewsSource[] = [
  {
    id: 'ann',
    name: 'Anime News Network',
    url: 'https://www.animenewsnetwork.com/all/rss.xml',
  },
  {
    id: 'mal',
    name: 'MyAnimeList News',
    url: 'https://myanimelist.net/rss/news.xml',
  },
  {
    id: 'animecorner',
    name: 'Anime Corner',
    url: 'https://animecorner.me/feed/',
  },
  {
    id: 'anitrendz',
    name: 'Anime Trending',
    url: 'https://anitrendz.net/news/feed/',
  },
];
