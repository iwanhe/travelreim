import type { NextConfig } from 'next';

const config: NextConfig = {
  poweredByHeader: false,
  // In production Nginx sends /api to the API before it gets here; this covers development and tests.
  rewrites: async () => [{ source: '/api/:path*', destination: `${process.env.API_URL ?? 'http://127.0.0.1:4000'}/api/:path*` }],
  headers: async () => [{
    source: '/:path*',
    headers: [
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'same-origin' },
    ],
  }],
};

export default config;
