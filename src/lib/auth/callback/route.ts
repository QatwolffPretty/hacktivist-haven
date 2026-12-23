import {
  NextRequest,
  NextResponse,
} from 'next/server';

import { authConfig } from '@/lib/auth/config';
import { createClient } from '@/lib/supabase/server';

import {
  issueRecovery,
  consumeRecoveryIntent,
} from '@/lib/auth/recovery';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const config = authConfig();

  if (!config) {
    return new NextResponse(
      'Account access is unavailable.',
      {
        status: 404,
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  }

  const go = (path: string) => {
    const response = NextResponse.redirect(
      config.site + path
    );

    response.headers.set(
      'Cache-Control',
      'private, no-store'
    );

    response.headers.set(
      'Referrer-Policy',
      'no-referrer'
    );

    return response;
  };

  const code =
    request.nextUrl.searchParams.get('code');

  if (!code || code.length > 512) {
    return go('/login?notice=link');
  }

  try {
    const client = await createClient();

    const { data, error } =
      await client.auth.exchangeCodeForSession(code);

    if (error || !data.session) {
      return go('/login?notice=link');
    }

    if (
      request.nextUrl.searchParams.get('flow') === 'recovery'
    ) {
      if (
        await consumeRecoveryIntent(client) &&
        await issueRecovery(client)
      ) {
        return go('/reset-password');
      }

      await client.auth.signOut({ scope: 'local' });

      return go('/forgot-password?notice=link');
    }

    return go('/dashboard');
  } catch {
    return go('/login?notice=link');
  }
}
