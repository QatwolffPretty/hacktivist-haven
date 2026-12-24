'use server';

import { notFound, redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { readAccount } from '@/lib/auth/account';
import { hasRoute } from '@/lib/auth/policy';
import { createClient } from '@/lib/supabase/server';
import { managementEnabled } from '@/lib/admin/config';
import {
  isAdminRoute,
  parsePrice,
  parseUuid,
} from '@/lib/admin/policy';

export async function updateCataloguePrice(form: FormData) {
  const route = form.get('route');

  if (
    !managementEnabled() ||
    typeof route !== 'string' ||
    !isAdminRoute(route)
  ) {
    notFound();
  }

  const result = await readAccount();

  if (
    result.status !== 'active' ||
    !hasRoute(result.account.roles, route)
  ) {
    notFound();
  }

  const base =
    '/dashboard/' + route + '?section=pricing&notice=';

  const id = parseUuid(form.get('id'));
  const price = parsePrice(form.get('price'));
  const oldPrice = parsePrice(form.get('previous'));

  if (!id || price === null || oldPrice === null) {
    redirect(base + 'invalid');
  }

  if (price === oldPrice) {
    redirect(base + 'unchanged');
  }

  let notice = 'failed';

  try {
    const client = await createClient();

    const { data, error } = await client
      .from('membership_plans')
      .update({ price_sen: price })
      .eq('id', id)
      .eq('price_sen', oldPrice)
      .select('id');

    if (!error) {
      notice = data.length === 1 ? 'saved' : 'stale';
    }
  } catch {
    // Do not expose private database errors.
  }

  if (notice === 'saved') {
    revalidatePath('/');
  }

  redirect(base + notice);
}
