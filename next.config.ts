import type { NextConfig } from 'next';

// Compatible baseline CSP; a nonce-based script policy needs separate browser QA.
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'" },
];
const config: NextConfig = {
  poweredByHeader: false,
  // 3 MiB PDF limit; multipart overhead must fit below the hosting request limit.
  experimental: { serverActions: { bodySizeLimit: '4mb' } },
  async headers() { return [{ source: '/:path*', headers: securityHeaders }]; },
};
export default config;
