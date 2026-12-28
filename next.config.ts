import { networkInterfaces } from 'node:os';
import type { NextConfig } from 'next';

/** This computer's own Wi-Fi addresses, so `npm run local:phone` accepts a phone on the same network. */
const ownAddresses = () =>
  Object.values(networkInterfaces())
    .flatMap((addresses) => addresses ?? [])
    .filter((address) => address.family === 'IPv4' && !address.internal)
    .map((address) => address.address);

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '*.public.blob.vercel-storage.com' },
      { protocol: 'https', hostname: 'img.clerk.com' },
    ],
  },
  // The local-mode database loads its own WebAssembly files, which bundling would break.
  serverExternalPackages: ['@electric-sql/pglite', 'pglite-prisma-adapter'],
  ...(process.env.STACKS_LOCAL === '1' ? { allowedDevOrigins: ownAddresses(), devIndicators: false as const } : {}),
};

export default nextConfig;
