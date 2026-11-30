import { IBM_Plex_Mono, Inter, Oswald, Rajdhani } from 'next/font/google';

export const oswald = Oswald({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-terminal-display',
  display: 'swap',
});

export const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-terminal-mono',
  display: 'swap',
});

export const rajdhani = Rajdhani({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-terminal-ui',
  display: 'swap',
});

export const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-terminal-sans',
  display: 'swap',
});

export const TERMINAL_FONT_VARS = [
  oswald.variable,
  ibmPlexMono.variable,
  rajdhani.variable,
  inter.variable,
].join(' ');
