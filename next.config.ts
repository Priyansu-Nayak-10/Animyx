import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  devIndicators: {
    position: 'bottom-right',
  },
  logging: {
    incomingRequests: false,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 's4.anilist.co',
      },
      {
        protocol: 'https',
        hostname: '*.anilist.co',
      },
    ],
  },
  async redirects() {
    return [
      {
        source: '/lists',
        destination: '/library?tab=lists',
        permanent: true,
      },
      {
        source: '/lists/:id',
        destination: '/library/lists/:id',
        permanent: true,
      },
      {
        source: '/settings',
        destination: '/profile?tab=settings',
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
