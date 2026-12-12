import type { Metadata, Viewport } from 'next';
import RoverModelPreloader from '@/components/rover/RoverModelPreloader';
import ServiceWorkerCleanup from '@/components/layout/ServiceWorkerCleanup';
import GuideProvider from '@/components/guide/GuideProvider';
import './globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: '#000000',
};

export const metadata: Metadata = {
  title: 'PROJECT PYROS // NASA Microgravity Combustion Laboratory',
  description: 'Photorealistic 3D Space Station, Planetary Environments & Combustion Physics Intelligence Platform',
  icons: {
    icon: '/logo.png',
    shortcut: '/logo.png',
    apple: '/apple-touch-icon.png',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link
          rel="preload"
          href="/fonts/NasalizationRg.otf"
          as="font"
          type="font/otf"
          crossOrigin="anonymous"
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="clean-ui-body">
        <ServiceWorkerCleanup />
        <RoverModelPreloader />
        <GuideProvider>{children}</GuideProvider>
      </body>
    </html>
  );
}
