import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { authConfig } from '@/lib/auth/config';
import { agentResponse } from '@/lib/agent-ready';
import type { Database } from '@/lib/supabase/database.types';

export async function proxy(request: NextRequest) {
  const discovery = await agentResponse(request, request.nextUrl.pathname);
  if (discovery) return discovery;
  let response = NextResponse.next({ request });
  const config = authConfig();

  const privatePage =
    request.nextUrl.pathname !== '/' || !!config;

  const protect = () => {
    if (privatePage) {
      response.headers.set(
        'Cache-Control',
        'private, no-store, max-age=0'
      );
      response.headers.set(
        'Referrer-Policy',
        'no-referrer'
      );
    }

    response.headers.set(
      'X-Content-Type-Options',
      'nosniff'
    );
    response.headers.set('X-Frame-Options', 'DENY');
    if (request.nextUrl.pathname === '/') {
      const vary = response.headers.get('Vary');
      if (!vary?.toLowerCase().split(',').some(v => v.trim() === 'accept')) response.headers.append('Vary', 'Accept');
    }
  };

  if (
    !config ||
    request.nextUrl.pathname.startsWith('/auth/')
  ) {
    protect();
    return response;
  }

  const supabase = createServerClient<Database>(
    config.supabaseUrl,
    config.key,
    {
      cookieOptions: {
        httpOnly: true,
        sameSite: 'lax',
        secure: config.cookieSecure,
        path: '/',
      },
      cookies: {
        getAll: () => request.cookies.getAll(),

        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }

          const previous = response;
          response = NextResponse.next({ request });

          for (const cookie of previous.cookies.getAll()) {
            response.cookies.set(cookie);
          }

          for (
            const { name, value, options }
            of cookiesToSet
          ) {
            response.cookies.set(name, value, options);
          }

          for (
            const [name, value]
            of Object.entries(headers)
          ) {
            response.headers.set(name, value);
          }
        },
      },
    }
  );

  try {
    await supabase.auth.getClaims();
  } catch {
    // Protected account checks fail closed.
  }

  protect();
  return response;
}

export const config = {
  matcher: [
    '/',
    '/robots.txt',
    '/sitemap.xml',
    '/about',
    '/contact',
    '/llms.txt',
    '/index.md',
    '/.well-known/mcp/server-card.json',
    '/mcp',
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
    '/auth/:path*',
    '/dashboard/:path*',
  ],
};

