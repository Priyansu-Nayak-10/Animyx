import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Offline',
  description: 'You are currently offline. Reconnect to sync your anime library.',
};

export default function OfflineLayout({ children }: { children: ReactNode }) {
  return children;
}
