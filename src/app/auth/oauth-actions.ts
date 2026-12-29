'use server';

import { redirect } from 'next/navigation';
import { authConfig } from '@/lib/auth/config';
import { createClient } from '@/lib/supabase/server';

export async function startSocialAuth(form: FormData): Promise<void> {
  const registration = form.get('intent') === 'register';
  const page = registration ? '/register' : '/login';
  const config = authConfig();
  // OAuth can create a new Auth identity even when started from login.
  // Respect the application's public signup switch on both pages.
  if (!config?.signup) redirect(page + '?notice=disabled');

  const provider = form.get('provider');
  if ((provider !== 'google' && provider !== 'github') ||
      form.get('adult') !== 'yes') {
    redirect(page + '?notice=invalid');
  }

  let destination: string | null = null;
  try {
    const client = await createClient();
    const { data, error } = await client.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: config.site + '/auth/callback',
        skipBrowserRedirect: true,
      },
    });
    if (!error && data.url) {
      const url = new URL(data.url);
      if (url.origin === config.supabaseUrl &&
          url.pathname === '/auth/v1/authorize') {
        destination = url.href;
      }
    }
  } catch {
    // Do not expose upstream provider errors or token details.
  }
  if (!destination) redirect(page + '?notice=oauth');
  redirect(destination);
}
