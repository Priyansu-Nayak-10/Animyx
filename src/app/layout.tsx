import type { Metadata } from 'next';
import { Inter, Sora } from 'next/font/google';
import './globals.css';
import { ToastProvider } from '@/components/ui/Toast';
import { LibraryProvider } from '@/components/providers/LibraryProvider';
import { AppShell } from '@/components/layout/AppShell';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
});

const sora = Sora({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-sora',
});

export const metadata: Metadata = {
  title: 'Animyx • Anime Tracker & Discovery',
  description: 'Track anime, explore seasonal releases, and get release alerts with Animyx.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${sora.variable}`}>
      <body className="min-h-screen bg-bg text-text antialiased">
        <ToastProvider>
          <LibraryProvider>
            <AppShell>{children}</AppShell>
          </LibraryProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
