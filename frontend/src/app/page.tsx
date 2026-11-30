import { IBM_Plex_Mono, Inter, Oswald, Rajdhani } from 'next/font/google';
import HomeDashboard from '@/components/home/HomeDashboard';

const oswald = Oswald({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-terminal-display',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-terminal-mono',
  display: 'swap',
});

const rajdhani = Rajdhani({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-terminal-ui',
  display: 'swap',
});

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-terminal-sans',
  display: 'swap',
});

export default function HomePage() {
  const fontVars = [
    oswald.variable,
    ibmPlexMono.variable,
    rajdhani.variable,
    inter.variable,
  ].join(' ');

  return <HomeDashboard fontClassName={fontVars} />;
}
