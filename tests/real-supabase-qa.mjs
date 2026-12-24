import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const url = new URL(process.env.API_URL ?? '');

assert.equal(process.env.HH_DISPOSABLE_QA, 'true');

assert(
  ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname),
  'Refusing non-local database'
);

assert.equal(url.protocol, 'http:');
assert(!url.username && !url.password && !url.search && !url.hash);

const pub =
  process.env.PUBLISHABLE_KEY || process.env.ANON_KEY;

const key =
  process.env.SECRET_KEY || process.env.SERVICE_ROLE_KEY;

assert(pub && key, 'Local keys required');

const client = k => createClient(url.origin, k, {
  auth: {
    persistSession: false,
    autoRefreshToken: false
  }
});

const owner = client(key);
const anon = client(pub);

function must({ data, error }, label) {
  assert(
    !error,
    label + ': ' + (error?.code || error?.name || 'failed')
  );

  return data;
}

function denied({ data, error }, label) {
  assert(
    error || (Array.isArray(data) && data.length === 0),
    label
  );
}

const initial = must(
  await owner.auth.admin.listUsers({ page:1, perPage:1 }),
  'fresh Auth'
);

assert.equal(initial.users.length, 0, 'Disposable fresh stack only');

assert.equal(
  must(await anon.from('membership_plans').select('id'),
    'initial catalogue').length,
  0
);

assert.equal(
  must(await owner.from('catalogue_price_audit').select('id'),
    'fresh audit').length,
  0
);

const users = [];

for (const role of [
  'SUPER_ADMIN',
  'ADMIN',
  'INSTRUCTOR',
  'STUDENT',
  'GUARDIAN'
]) {
  const email = 'qa-' + randomUUID() + '@example.test';
  const password = 'HH-QA-' + randomUUID();

  const { user } = must(
    await owner.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { role: 'SUPER_ADMIN' }
    }),
    'create local fixture'
  );

  const assigned = must(
    await owner.from('user_roles')
      .select('role')
      .eq('user_id', user.id),
    'default role'
  );

  assert.deepEqual(assigned.map(x => x.role), ['STUDENT']);

  if (role !== 'STUDENT') {
    must(
      await owner.from('user_roles')
        .delete()
        .eq('user_id', user.id),
      'fixture role reset'
    );

    must(
      await owner.from('user_roles')
        .insert({ user_id: user.id, role }),
      'fixture role seed'
    );
  }

  const session = client(pub);

  must(
    await session.auth.signInWithPassword({ email, password }),
    'login ' + role
  );

  must(
    await session.auth.refreshSession(),
    'refresh ' + role
  );

  assert.equal(
    must(await session.auth.getUser(), 'validated user').user.id,
    user.id
  );

  const own = must(
    await session.from('user_roles')
      .select('role')
      .eq('user_id', user.id),
    'assigned roles'
  );

  assert.deepEqual(own.map(x => x.role), [role]);

  users.push({ role, id: user.id, session });
}

must(
  await owner.from('programmes')
    .update({ active: true })
    .eq('slug', 'adult'),
  'publish fixture'
);

must(
  await owner.from('membership_plans')
    .update({ active: true })
    .eq('programme_slug', 'adult')
    .eq('kind', 'MONTHLY'),
  'publish fixture plan'
);

const [plan] = must(
  await anon.from('membership_plans').select('id,price_sen'),
  'published plan'
);

assert.equal(plan.price_sen, 19900);

assert((await anon.from('profiles').select('id')).error);

assert((await anon.from('catalogue_price_audit').select('id')).error);

assert((await anon.from('membership_plans')
  .update({ price_sen: 0 })
  .eq('id', plan.id)).error);

for (const { role, id, session } of users) {
  const privileged = ['ADMIN', 'SUPER_ADMIN'].includes(role);
  const other = users.find(x => x.id !== id);

  const profiles = must(
    await session.from('profiles').select('id'),
    'profiles ' + role
  );

  assert.equal(profiles.length, privileged ? 5 : 1);

  const cross = must(
    await session.from('profiles')
      .select('id')
      .eq('id', other.id),
    'cross-profile read'
  );

  assert.equal(cross.length, privileged ? 1 : 0);

  const plans = must(
    await session.from('membership_plans').select('id'),
    'plans'
  );

  assert.equal(plans.length, privileged ? 6 : 1);

  assert(
    (await session.from('user_roles').insert({
      user_id: id,
      role: role === 'SUPER_ADMIN' ? 'ADMIN' : 'SUPER_ADMIN'
    })).error
  );

  assert(
    (await session.from('profiles')
      .update({ account_status: 'DISABLED' })
      .eq('id', id)).error
  );

  assert(
    (await session.from('membership_plans')
      .update({ active: false })
      .eq('id', plan.id)).error
  );

  if (!privileged) {
    denied(
      await session.from('membership_plans')
        .update({ price_sen: 0 })
        .eq('id', plan.id)
        .select('id'),
      'non-admin write'
    );

    assert.equal(
      must(
        await session.from('catalogue_price_audit').select('id'),
        'restricted audit'
      ).length,
      0
    );
  }
}

const a = users.find(x => x.role === 'ADMIN');
const s = users.find(x => x.role === 'SUPER_ADMIN');

const change = (session, from, to) =>
  session.from('membership_plans')
    .update({ price_sen: to })
    .eq('id', plan.id)
    .eq('price_sen', from)
    .select('id');

assert.equal(
  must(await change(a.session, 19900, 20550), 'admin update').length,
  1
);

assert.equal(
  must(await change(a.session, 19900, 20550), 'stale update').length,
  0
);

assert.equal(
  must(await change(a.session, 20550, 20550), 'unchanged update').length,
  1
);

assert.equal(
  must(await change(s.session, 20550, 19900), 'super-admin update').length,
  1
);

const audit = must(
  await s.session.from('catalogue_price_audit')
    .select('actor_id,plan_id,old_price_sen,new_price_sen')
    .eq('plan_id', plan.id),
  'audit'
);

assert.equal(audit.length, 2);

assert(audit.some(r =>
  r.actor_id === a.id &&
  r.old_price_sen === 19900 &&
  r.new_price_sen === 20550
));

assert(audit.some(r =>
  r.actor_id === s.id &&
  r.old_price_sen === 20550 &&
  r.new_price_sen === 19900
));

assert(
  (await s.session.from('catalogue_price_audit')
    .delete()
    .eq('plan_id', plan.id)).error
);

assert(
  (await s.session.from('catalogue_price_audit')
    .update({ new_price_sen: 1 })
    .eq('plan_id', plan.id)).error
);

assert(
  (await s.session.from('catalogue_price_audit').insert({
    actor_id: s.id,
    plan_id: plan.id,
    old_price_sen: 0,
    new_price_sen: 1
  })).error
);

must(
  await owner.from('profiles')
    .update({ account_status: 'SUSPENDED' })
    .eq('id', a.id),
  'suspend fixture'
);

denied(
  await change(a.session, 19900, 1),
  'suspended administrator write'
);

assert.equal(
  must(
    await a.session.from('catalogue_price_audit').select('id'),
    'suspended audit'
  ).length,
  0
);

assert.equal(
  must(
    await anon.from('membership_plans').select('price_sen'),
    'public restored price'
  )[0].price_sen,
  19900
);

for (const { session } of users) {
  must(await session.auth.signOut(), 'logout');
}

console.log(
  'PASS: local Auth, refresh, five roles, catalogue permissions, immutable audit and stale writes.'
);
