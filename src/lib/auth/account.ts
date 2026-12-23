import 'server-only';

import { createClient } from '@/lib/supabase/server';
import { authConfig } from './config';
import { knownRoles, type AccountRole } from './policy';
import type { Tables } from '@/lib/supabase/database.types';

export type Account = {
  id: string;
  email: string;
  profile: Tables<'profiles'>;
  roles: AccountRole[];
};

type AccountResult =
  | {
      status: 'active';
      account: Account;
    }
  | {
      status:
        | 'disabled'
        | 'signed-out'
        | 'forbidden'
        | 'unavailable';
    };

export async function readAccount(): Promise<AccountResult> {
  if (!authConfig()) {
    return { status: 'disabled' };
  }

  try {
    const client = await createClient();

    const {
      data: { user },
      error,
    } = await client.auth.getUser();

    if (
      error ||
      !user ||
      user.is_anonymous ||
      !user.email ||
      !user.email_confirmed_at
    ) {
      return { status: 'signed-out' };
    }

    const profile = await client
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (profile.error) {
      return { status: 'unavailable' };
    }

    if (
      !profile.data ||
      profile.data.account_status !== 'ACTIVE'
    ) {
      return { status: 'forbidden' };
    }

    const roles = await client
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id);

    if (roles.error) {
      return { status: 'unavailable' };
    }

    const assigned = knownRoles(
      (roles.data ?? []).map(row => row.role)
    );

    if (!assigned.length) {
      return { status: 'forbidden' };
    }

    return {
      status: 'active',
      account: {
        id: user.id,
        email: user.email,
        profile: profile.data,
        roles: assigned,
      },
    };

  } catch {
    return { status: 'unavailable' };
  }
}
