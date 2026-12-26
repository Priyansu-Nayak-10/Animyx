import type { Metadata, Viewport } from 'next';
import { Bebas_Neue, Inter, Noto_Sans_JP, Outfit, Sora } from 'next/font/google';
import './globals.css';
import { ToastProvider } from '@/components/ui/Toast';
import { LibraryProvider } from '@/components/providers/LibraryProvider';
import { AppShell } from '@/components/layout/AppShell';
import { ServiceWorkerRegister } from '@/components/pwa/ServiceWorkerRegister';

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

export const viewport: Viewport = {
  themeColor: '#0b0a10',
};

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://animyx-ani.vercel.app'),
  title: {
    default: 'Animyx',
    template: '%s - Animyx',
  },
  description: 'Track anime, explore seasonal releases, and get release alerts with Animyx.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Animyx',
  },
  icons: {
    icon: [
      { url: '/icon.png', type: 'image/png', sizes: '512x512' },
      { url: '/favicon.ico', sizes: 'any' },
    ],
    apple: [{ url: '/apple-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    title: 'Animyx',
    description: 'Track anime, explore seasonal releases, and get release alerts with Animyx.',
    images: [{ url: '/brand/logo-512.png', width: 512, height: 512, alt: 'Animyx' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Animyx',
    description: 'Track anime, explore seasonal releases, and get release alerts with Animyx.',
    images: ['/brand/logo-512.png'],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${sora.variable} ${bebasNeue.variable} ${outfit.variable} ${notoSansJp.variable}`}
    >
      <body className="min-h-screen bg-bg text-text antialiased">
        <ServiceWorkerRegister />
        <ToastProvider>
          <LibraryProvider>
            <AppShell>{children}</AppShell>
          </LibraryProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
