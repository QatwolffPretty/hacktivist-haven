import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { test } from 'node:test';
import assert from 'node:assert/strict';

test('admin catalogue permissions and transactional audit', async t => {
  const db = new PGlite();
  await db.waitReady;

  const ids = Array.from(
    { length: 8 },
    (_, i) => '00000000-0000-4000-8000-' +
      String(i + 1).padStart(12, '0')
  );

  const [
    admin, superadmin, student, tutor,
    guardian, suspended, unconfirmed, anonUser
  ] = ids;

  const rows = async (sql, params = []) =>
    (await db.query(sql, params)).rows;

  const as = async (role, uid, fn) => {
    await db.exec('set role ' + role);

    await db.query(
      "select set_config('request.jwt.claim.sub',$1,false)",
      [uid]
    );

    try {
      await fn();
    } finally {
      await db.exec('reset role');
    }
  };

  try {
    await db.exec(`
      create role anon nologin;
      create role authenticated nologin;
      create schema auth;

      create table auth.users(
        id uuid primary key,
        is_anonymous boolean not null default false,
        email_confirmed_at timestamptz
      );

      create function auth.uid()
      returns uuid language sql stable as $$
        select nullif(
          current_setting('request.jwt.claim.sub',true),''
        )::uuid
      $$;

      grant usage on schema auth to anon, authenticated;
      grant execute on function auth.uid()
      to anon, authenticated;
    `);

    for (const name of [
      '20261217134912_identity_and_catalogue.sql',
      '20261218033100_admin_catalogue_management.sql'
    ]) {
      await db.exec(
        await readFile(
          new URL('../supabase/migrations/' + name, import.meta.url),
          'utf8'
        )
      );
    }

    for (const id of ids) {
      await db.query(
        'insert into auth.users(id,is_anonymous,email_confirmed_at) values($1,$2,$3)',
        [
          id,
          id === anonUser,
          id === unconfirmed ? null : '2026-01-01T00:00:00Z'
        ]
      );
    }

    for (const [id, role] of [
      [admin, 'ADMIN'],
      [superadmin, 'SUPER_ADMIN'],
      [tutor, 'INSTRUCTOR'],
      [guardian, 'GUARDIAN'],
      [suspended, 'ADMIN'],
      [unconfirmed, 'ADMIN']
    ]) {
      await db.query(
        'delete from public.user_roles where user_id=$1',
        [id]
      );

      await db.query(
        'insert into public.user_roles(user_id,role) values($1,$2)',
        [id, role]
      );
    }

    await db.query(
      "update public.profiles set account_status='SUSPENDED' where id=$1",
      [suspended]
    );

    await db.exec(`
      update public.programmes
      set active=true where slug='adult';

      update public.membership_plans
      set active=true
      where programme_slug='adult' and kind='MONTHLY';
    `);

    const id = (await rows(
      "select id from public.membership_plans where programme_slug='adult' and kind='MONTHLY'"
    ))[0].id;

    await t.test('public access restrictions', async () => {
      await as('anon', '', async () => {
        assert.equal(
          (await rows('select * from public.membership_plans')).length,
          1
        );

        await assert.rejects(db.query(
          'update public.membership_plans set price_sen=0'
        ));

        await assert.rejects(db.query(
          'select * from public.catalogue_price_audit'
        ));

        await assert.rejects(db.query(
          'select * from public.profiles'
        ));
      });
    });

    await t.test('unauthorised accounts cannot manage catalogue', async () => {
      for (const uid of [
        student, tutor, guardian,
        suspended, unconfirmed, anonUser
      ]) {
        await as('authenticated', uid, async () => {
          assert.equal(
            (await rows('select * from public.membership_plans')).length,
            1
          );

          assert.equal(
            (await rows(
              'update public.membership_plans set price_sen=0 returning id'
            )).length,
            0
          );

          assert.equal(
            (await rows('select * from public.catalogue_price_audit')).length,
            0
          );

          assert.ok(
            (await rows('select id from public.profiles'))
              .every(r => r.id === uid)
          );

          assert.ok(
            (await rows('select user_id from public.user_roles'))
              .every(r => r.user_id === uid)
          );

          await assert.rejects(db.query(
            "insert into public.user_roles(user_id,role) values($1,'SUPER_ADMIN')",
            [uid]
          ));
        });
      }
    });

    await t.test('administrator access and mutation restrictions', async () => {
      for (const uid of [admin, superadmin]) {
        await as('authenticated', uid, async () => {
          assert.equal(
            (await rows('select * from public.membership_plans')).length,
            6
          );

          assert.equal(
            (await rows('select * from public.programmes')).length,
            3
          );

          assert.equal(
            (await rows('select * from public.profiles')).length,
            7
          );

          assert.equal(
            (await rows('select * from public.user_roles')).length,
            7
          );

          await assert.rejects(db.query(
            "update public.user_roles set role='SUPER_ADMIN'"
          ));

          await assert.rejects(db.query(
            "update public.profiles set account_status='ACTIVE'"
          ));

          assert.equal(
            (await rows(
              "update public.profiles set display_name='incorrect' where id=$1 returning id",
              [student]
            )).length,
            0
          );

          await assert.rejects(db.query(
            'update public.membership_plans set active=false'
          ));

          await assert.rejects(db.query(
            'delete from public.membership_plans'
          ));

          await assert.rejects(db.query(
            'select * from auth.users'
          ));
        });
      }
    });

    await t.test('price audit and duplicate prevention', async () => {
      await as('authenticated', admin, async () => {
        assert.equal(
          (await rows(
            'update public.membership_plans set price_sen=20550 where id=$1 and price_sen=19900 returning id',
            [id]
          )).length,
          1
        );

        assert.equal(
          (await rows(
            'update public.membership_plans set price_sen=20550 where id=$1 and price_sen=19900 returning id',
            [id]
          )).length,
          0
        );

        await db.query(
          'update public.membership_plans set price_sen=20550 where id=$1',
          [id]
        );

        assert.deepEqual(
          await rows(
            'select actor_id,plan_id,old_price_sen,new_price_sen from public.catalogue_price_audit'
          ),
          [{
            actor_id: admin,
            plan_id: id,
            old_price_sen: 19900,
            new_price_sen: 20550
          }]
        );

        await assert.rejects(db.query(
          'update public.membership_plans set price_sen=-1 where id=$1',
          [id]
        ));

        assert.equal(
          (await rows('select * from public.catalogue_price_audit')).length,
          1
        );

        await assert.rejects(db.query(
          'delete from public.catalogue_price_audit'
        ));

        await assert.rejects(db.query(
          'update public.catalogue_price_audit set new_price_sen=0'
        ));

        await assert.rejects(db.query(
          'insert into public.catalogue_price_audit(actor_id,plan_id,old_price_sen,new_price_sen) values($1,$2,0,1)',
          [admin, id]
        ));

        await assert.rejects(db.query(
          'select hh_private.audit_price_change()'
        ));
      });

      await as('authenticated', superadmin, async () => {
        assert.equal(
          (await rows(
            'update public.membership_plans set price_sen=19900 where id=$1 returning id',
            [id]
          )).length,
          1
        );

        assert.equal(
          (await rows('select * from public.catalogue_price_audit')).length,
          2
        );
      });

      await as('authenticated', student, async () => {
        assert.deepEqual(
          await rows('select price_sen from public.membership_plans'),
          [{ price_sen: 19900 }]
        );

        assert.equal(
          (await rows('select * from public.catalogue_price_audit')).length,
          0
        );
      });

      await as('anon', '', async () => {
        assert.deepEqual(
          await rows('select price_sen from public.membership_plans'),
          [{ price_sen: 19900 }]
        );
      });
    });
  } finally {
    await db.close();
  }
});
