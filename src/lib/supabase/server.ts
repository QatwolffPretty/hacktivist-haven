import 'server-only';

import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { Database } from './database.types';
import { authConfig } from '@/lib/auth/config';
import { databaseEnvironmentAllowed } from '@/lib/release/policy';

export async function createClient() {
  const cookieStore = await cookies();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key || !databaseEnvironmentAllowed(process.env)) {
    throw new Error(
      'Supabase public configuration is missing'
    );
  }

  const config = authConfig();

  return createServerClient<Database>(url, key, {
    cookieOptions: {
      httpOnly: true,
      sameSite: 'lax',
      secure: config?.cookieSecure ??
        process.env.NODE_ENV === 'production',
      path: '/',
    },

    cookies: {
      getAll: () => cookieStore.getAll(),

      setAll(cookiesToSet) {
        try {
          for (
            const { name, value, options }
            of cookiesToSet
          ) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Session cookies are refreshed through
          // the application proxy.
        }
      },
    },
  });
}
