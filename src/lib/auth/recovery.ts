import 'server-only';

import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { authConfig } from './config';

const cookieName = 'hh-recovery';
const cookiePath = '/reset-password';
const intentName = 'hh-recovery-intent';
const intentPath = '/auth/callback';

const intentLifetime = 1800;
const lifespan = 600;

function signature(value: string, secret: string) {
  return createHmac('sha256', secret)
    .update(value)
    .digest('hex');
}

async function recoveryIdentity(
  client: Awaited<ReturnType<typeof createClient>>
) {
  const {
    data: { user },
    error,
  } = await client.auth.getUser();

  if (
    error ||
    !user ||
    user.is_anonymous ||
    !user.email_confirmed_at
  ) return null;

  const claims = await client.auth.getClaims();
  const session = claims.data?.claims.session_id;

  if (
    claims.error ||
    claims.data?.claims.sub !== user.id ||
    typeof session !== 'string'
  ) return null;

  return { id: user.id, session };
}

export async function issueRecovery(
  client: Awaited<ReturnType<typeof createClient>>
) {
  const config = authConfig();
  if (!config) return false;

  const identity = await recoveryIdentity(client);
  if (!identity) return false;

  const expires =
    Math.floor(Date.now() / 1000) + lifespan;

  const token = [
    identity.id,
    identity.session,
    expires,
  ].join('.');

  (await cookies()).set(
    cookieName,
    token + '.' + signature(token, config.recoverySecret),
    {
      httpOnly: true,
      secure: config.cookieSecure,
      sameSite: 'lax',
      maxAge: lifespan,
      path: cookiePath,
    }
  );

  return true;
}

export async function validRecovery(
  client: Awaited<ReturnType<typeof createClient>>
) {
  const config = authConfig();
  const cookie = (await cookies()).get(cookieName)?.value;

  if (!config || !cookie || cookie.length > 300) {
    return false;
  }

  const parts = cookie.split('.');

  if (
    parts.length !== 4 ||
    !/^\d{10}$/.test(parts[2]) ||
    !/^[a-f0-9]{64}$/.test(parts[3])
  ) return false;

  const now = Math.floor(Date.now() / 1000);

  if (
    Number(parts[2]) <= now ||
    Number(parts[2]) > now + lifespan
  ) return false;

  const expected = signature(
    parts.slice(0, 3).join('.'),
    config.recoverySecret
  );

  if (
    !timingSafeEqual(
      Buffer.from(expected),
      Buffer.from(parts[3])
    )
  ) return false;

  const identity = await recoveryIdentity(client);

  return !!identity &&
    identity.id === parts[0] &&
    identity.session === parts[1];
}

export async function clearRecovery() {
  const config = authConfig();

  (await cookies()).set(cookieName, '', {
    httpOnly: true,
    secure: config?.cookieSecure ?? true,
    sameSite: 'lax',
    maxAge: 0,
    path: cookiePath,
  });
}

export async function issueRecoveryIntent(email: string) {
  const config = authConfig();
  if (!config) return;

  const expires =
    Math.floor(Date.now() / 1000) + intentLifetime;

  const value =
    signature('email:' + email, config.recoverySecret) +
    '.' + expires;

  (await cookies()).set(
    intentName,
    value + '.' +
      signature('intent:' + value, config.recoverySecret),
    {
      httpOnly: true,
      secure: config.cookieSecure,
      sameSite: 'lax',
      maxAge: intentLifetime,
      path: intentPath,
    }
  );
}

export async function consumeRecoveryIntent(
  client: Awaited<ReturnType<typeof createClient>>
) {
  const config = authConfig();
  const store = await cookies();
  const token = store.get(intentName)?.value;

  store.set(intentName, '', {
    httpOnly: true,
    secure: config?.cookieSecure ?? true,
    sameSite: 'lax',
    maxAge: 0,
    path: intentPath,
  });

  if (!config || !token || token.length > 150) {
    return false;
  }

  const parts = token.split('.');

  if (
    parts.length !== 3 ||
    !/^[a-f0-9]{64}$/.test(parts[0]) ||
    !/^\d{10}$/.test(parts[1]) ||
    !/^[a-f0-9]{64}$/.test(parts[2])
  ) return false;

  const now = Math.floor(Date.now() / 1000);

  if (
    Number(parts[1]) <= now ||
    Number(parts[1]) > now + intentLifetime
  ) return false;

  const expected = signature(
    'intent:' + parts.slice(0, 2).join('.'),
    config.recoverySecret
  );

  if (
    !timingSafeEqual(
      Buffer.from(expected),
      Buffer.from(parts[2])
    )
  ) return false;

  const {
    data: { user },
    error,
  } = await client.auth.getUser();

  if (
    error ||
    !user?.email ||
    !user.email_confirmed_at ||
    user.is_anonymous
  ) return false;

  return timingSafeEqual(
    Buffer.from(parts[0]),
    Buffer.from(
      signature(
        'email:' + user.email.trim().toLowerCase(),
        config.recoverySecret
      )
    )
  );
}
