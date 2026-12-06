import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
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
};

export default nextConfig;
