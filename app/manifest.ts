import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Stacks',
    short_name: 'Stacks',
    description: 'Stack the things you go and do, and see who else did exactly the same.',
    start_url: '/',
    display: 'standalone',
    background_color: '#ddddda',
    theme_color: '#ddddda',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
