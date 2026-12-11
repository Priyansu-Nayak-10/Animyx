import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://animyx-ani.vercel.app').replace(
    /\/+$/,
    '',
  );
  const routes = [
    '',
    '/discover',
    '/calendar',
    '/studios',
    '/updates',
    '/privacy',
    '/terms',
    '/contact',
  ];

  return routes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: route === '' || route === '/updates' || route === '/calendar' ? 'daily' : 'weekly',
    priority: route === '' ? 1 : 0.7,
  }));
}
