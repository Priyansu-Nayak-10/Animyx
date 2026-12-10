import type { Metadata } from 'next';
import { Bebas_Neue, Inter, Noto_Sans_JP, Outfit, Sora } from 'next/font/google';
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

const bebasNeue = Bebas_Neue({
  subsets: ['latin'],
  weight: '400',
  display: 'swap',
  variable: '--font-display',
});

const outfit = Outfit({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  display: 'swap',
  variable: '--font-body',
});

const notoSansJp = Noto_Sans_JP({
  subsets: ['latin'],
  weight: '900',
  preload: false,
  display: 'swap',
  variable: '--font-kanji',
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://animyx.vercel.app'),
  title: 'Animyx • Anime Tracker & Discovery',
  description: 'Track anime, explore seasonal releases, and get release alerts with Animyx.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    title: 'Animyx • Anime Tracker & Discovery',
    description: 'Track anime, explore seasonal releases, and get release alerts with Animyx.',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'Animyx' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Animyx • Anime Tracker & Discovery',
    description: 'Track anime, explore seasonal releases, and get release alerts with Animyx.',
    images: ['/og-image.png'],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${sora.variable} ${bebasNeue.variable} ${outfit.variable} ${notoSansJp.variable}`}
    >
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
