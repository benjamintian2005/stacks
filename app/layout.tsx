import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { ClerkProvider } from '@clerk/nextjs';
import localFont from 'next/font/local';
import { isLocalMode } from '@/lib/local-mode';
import './globals.css';

/** The digits old cameras burned into the corner of a photo. */
const dseg = localFont({ src: './fonts/DSEG7Classic-Bold.woff2', variable: '--font-dseg', display: 'block', adjustFontFallback: false });

export const metadata: Metadata = {
  title: { default: 'Stacks', template: '%s | Stacks' },
  description: 'Stack the things you go and do, and see who else did exactly the same.',
  applicationName: 'Stacks',
  // Opens full screen, without Safari's bars, when added to an iPhone home screen.
  appleWebApp: { capable: true, title: 'Stacks', statusBarStyle: 'default' },
  icons: { icon: '/icon-192.png', apple: '/apple-touch-icon.png' },
};

export const viewport: Viewport = {
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ddddda' },
    { media: '(prefers-color-scheme: dark)', color: '#171716' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const page = (
    <html lang="en" className={dseg.variable}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
  if (isLocalMode) return page;
  return (
    <ClerkProvider signInUrl="/sign-in" signUpUrl="/sign-up" afterSignOutUrl="/sign-in">
      {page}
    </ClerkProvider>
  );
}
