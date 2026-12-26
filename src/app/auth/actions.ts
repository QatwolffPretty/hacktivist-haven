'use server';

import { redirect } from 'next/navigation';
import { authConfig } from '@/lib/auth/config';
import { createClient } from '@/lib/supabase/server';

import {
  emailValue,
  loginPassword,
  newPassword,
  firstDashboard,
} from '@/lib/auth/policy';

import { readAccount } from '@/lib/auth/account';

import {
  validRecovery,
  clearRecovery,
  issueRecoveryIntent,
} from '@/lib/auth/recovery';

export async function signIn(form: FormData) {
  if (!authConfig()) {
    redirect('/login?notice=disabled');
  }

  const email = emailValue(form.get('email'));
  const password = loginPassword(form.get('password'));

  if (!email || !password) {
    redirect('/login?notice=invalid');
  }

  let success = false;

  try {
    const client = await createClient();

    const { error } =
      await client.auth.signInWithPassword({
        email,
        password,
      });

    success = !error;
  } catch {}

  if (!success) {
    redirect('/login?notice=invalid');
  }

  const state = await readAccount();

  if (state.status !== 'active') {
    try {
      await (await createClient()).auth.signOut({
        scope: 'local',
      });
    } catch {}

    redirect('/login?notice=invalid');
  }

  redirect(
    firstDashboard(state.account.roles) ??
    '/login?notice=invalid'
  );
}

export async function signUp(form: FormData) {
  const config = authConfig();

  if (!config?.signup) {
    redirect('/register?notice=disabled');
  }

  const email = emailValue(form.get('email'));

  const password = newPassword(
    form.get('password'),
    form.get('confirm')
  );

  if (
    !email ||
    !password ||
    form.get('adult') !== 'yes'
  ) {
    redirect('/register?notice=invalid');
  }

  try {
    const client = await createClient();

    const { data } = await client.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: config.site + '/auth/callback',
      },
    });

    if (data.session) {
      await client.auth.signOut({ scope: 'local' });
    }
  } catch {}

  redirect('/register?notice=email');
}

export async function requestReset(form: FormData) {
  const config = authConfig();

  if (!config) {
    redirect('/forgot-password?notice=disabled');
  }

  const email = emailValue(form.get('email'));

  if (!email) {
    redirect('/forgot-password?notice=invalid');
  }

  try {
    const client = await createClient();

    const { error } =
      await client.auth.resetPasswordForEmail(email, {
        redirectTo:
          config.site + '/auth/callback?flow=recovery',
      });

    if (!error) {
      await issueRecoveryIntent(email);
    }
  } catch {}

  redirect('/forgot-password?notice=email');
}

export async function resetPassword(form: FormData) {
  if (!authConfig()) {
    redirect('/login?notice=disabled');
  }

  const password = newPassword(
    form.get('password'),
    form.get('confirm')
  );

  if (!password) {
    redirect('/reset-password?notice=invalid');
  }

  let success = false;
  let revoked = false;

  try {
    const client = await createClient();

    if (await validRecovery(client)) {
      const { error } = await client.auth.updateUser({
        password,
      });

      if (!error) {
        success = true;
        await clearRecovery();

        const { error: signOutError } =
          await client.auth.signOut({ scope: 'global' });

        revoked = !signOutError;
      }
    }
  } catch {}

  redirect(
    success
      ? revoked
        ? '/login?notice=reset'
        : '/login?notice=reset-warning'
      : '/forgot-password?notice=link'
  );
}

export async function signOut() {
  if (!authConfig()) {
    redirect('/login');
  }

  try {
    const client = await createClient();

    const { error } = await client.auth.signOut({
      scope: 'local',
    });

    if (error) throw error;
  } catch {
    redirect('/login?notice=logout-failed');
  }

  redirect('/login?notice=logout');
}
