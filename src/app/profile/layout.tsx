import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Profile',
  description: 'Manage your Animyx profile, Telegram alerts, and account settings.',
};

export default function ProfileLayout({ children }: { children: ReactNode }) {
  return children;
}
