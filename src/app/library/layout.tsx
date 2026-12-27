import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Library',
  description: 'Manage your tracked anime, ratings, tags, stacks, and dub watches.',
};

export default function LibraryLayout({ children }: { children: ReactNode }) {
  return children;
}
