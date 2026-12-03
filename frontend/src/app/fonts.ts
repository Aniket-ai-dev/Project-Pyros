import localFont from 'next/font/local';

export const oswald = localFont({
  src: './fonts/oswald-latin.woff2',
  weight: '500 700',
  style: 'normal',
  variable: '--font-terminal-display',
  display: 'swap',
  adjustFontFallback: 'Arial',
});

export const ibmPlexMono = localFont({
  src: [
    { path: './fonts/ibm-plex-mono-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/ibm-plex-mono-500.woff2', weight: '500', style: 'normal' },
    { path: './fonts/ibm-plex-mono-600.woff2', weight: '600', style: 'normal' },
    { path: './fonts/ibm-plex-mono-700.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-terminal-mono',
  display: 'swap',
  adjustFontFallback: 'Arial',
});

export const rajdhani = localFont({
  src: [
    { path: './fonts/rajdhani-500.woff2', weight: '500', style: 'normal' },
    { path: './fonts/rajdhani-600.woff2', weight: '600', style: 'normal' },
    { path: './fonts/rajdhani-700.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-terminal-ui',
  display: 'swap',
  adjustFontFallback: 'Arial',
});

export const inter = localFont({
  src: './fonts/inter-latin.woff2',
  weight: '400 700',
  style: 'normal',
  variable: '--font-terminal-sans',
  display: 'swap',
  adjustFontFallback: 'Arial',
});

export const TERMINAL_FONT_VARS = [
  oswald.variable,
  ibmPlexMono.variable,
  rajdhani.variable,
  inter.variable,
].join(' ');
