import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { ClerkProvider } from '@clerk/nextjs';
import { Archivo } from 'next/font/google';
import { isLocalMode } from '@/lib/local-mode';
import './globals.css';

const archivo = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--font-archivo' });

export const metadata: Metadata = {
  title: { default: 'Stacks', template: '%s | Stacks' },
  description: 'Stack the things you go and do, pit them against each other, and see what your friends thought.',
  applicationName: 'Stacks',
  // Opens full screen, without Safari's bars, when added to an iPhone home screen.
  appleWebApp: { capable: true, title: 'Stacks', statusBarStyle: 'default' },
  icons: { icon: '/icon-192.png', apple: '/apple-touch-icon.png' },
};

export const viewport: Viewport = {
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#101010' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const page = (
    <html lang="en" className={archivo.variable}>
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
