import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { test } from 'node:test';
import assert from 'node:assert/strict';

// Isolated embedded PostgreSQL, with minimal mock auth schema. No Supabase network or real records.
test('fresh identity and catalogue migration: trigger, RLS, grants, price visibility', async (t) => {
 const db = new PGlite();
 await db.waitReady;
 try {
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users(id uuid primary key, is_anonymous boolean not null default false, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
  `);
  await db.exec(await readFile(new URL('../supabase/migrations/20261217134912_identity_and_catalogue.sql', import.meta.url), 'utf8'));
  const a='00000000-0000-4000-8000-000000000001', b='00000000-0000-4000-8000-000000000002', anon='00000000-0000-4000-8000-000000000003';
  const rows=async(sql)=>(await db.query(sql)).rows;
  const as=async(role,uid,callback)=>{
    await db.exec(`set role ${role}`);
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);
    try { await callback(); } finally { await db.exec('reset role'); }
  };
  await t.test('auth trigger ignores spoofed admin metadata and anonymous signup', async()=>{
    await db.query('insert into auth.users values ($1,false,$2),($3,false,$2),($4,true,$2)',[a,JSON.stringify({role:'ADMIN'}),b,anon]);
    assert.deepEqual(await rows('select role from public.user_roles order by user_id'),[{role:'STUDENT'},{role:'STUDENT'}]);
    assert.equal((await rows('select id from public.profiles')).length,2);
  });
  await t.test('public visitor cannot read or mutate identity',async()=>{
    await as('anon','',async()=>{
      await assert.rejects(db.query('select * from public.profiles'));
      await assert.rejects(db.query('select * from public.user_roles'));
      await assert.rejects(db.query(`insert into public.profiles(id) values('${anon}')`));
    });
  });
  await t.test('student sees own profile/role only, cannot write roles or account status',async()=>{
    await as('authenticated',a,async()=>{
      assert.deepEqual(await rows('select id from public.profiles'),[{id:a}]);
      assert.deepEqual(await rows('select user_id,role from public.user_roles'),[{user_id:a,role:'STUDENT'}]);
      assert.equal((await db.query(`update public.profiles set display_name='Test' where id='${a}' returning id`)).rows.length,1);
      assert.equal((await db.query(`update public.profiles set display_name='Cross-user' where id='${b}' returning id`)).rows.length,0);
      await assert.rejects(db.query(`update public.profiles set account_status='DISABLED' where id='${a}'`));
      await assert.rejects(db.query(`insert into public.user_roles(user_id,role) values('${a}','ADMIN')`));
      await assert.rejects(db.query("update public.user_roles set role='ADMIN'"));
      await assert.rejects(db.query('delete from public.user_roles'));
      await assert.rejects(db.query('delete from public.profiles'));
    });
  });
  await t.test('suspended user can read own status but cannot edit or fetch active roles',async()=>{
    await db.query(`update public.profiles set account_status='SUSPENDED' where id='${a}'`);
    await as('authenticated',a,async()=>{
      assert.deepEqual(await rows('select account_status from public.profiles'),[{account_status:'SUSPENDED'}]);
      assert.deepEqual(await rows('select role from public.user_roles'),[]);
      assert.equal((await db.query("update public.profiles set display_name='No' returning id")).rows.length,0);
    });
  });
  await t.test('public catalogue only returns published items; no client price edits',async()=>{
    await as('anon','',async()=>{assert.deepEqual(await rows('select * from public.membership_plans'),[]);});
    await db.exec("update public.programmes set active=true where slug='adult'; update public.membership_plans set active=true where kind='TRIAL'");
    await as('anon','',async()=>{
      assert.deepEqual(await rows('select programme_slug,price_sen from public.membership_plans'),[{programme_slug:'adult',price_sen:5000}]);
      await assert.rejects(db.query('update public.membership_plans set price_sen=0'));
    });
    await as('authenticated',b,async()=>{await assert.rejects(db.query('delete from public.membership_plans'));});
  });
 } finally { await db.close(); }
});

test('release hardening revokes client execution and tolerates absent platform function', async () => {
  const db = new PGlite();
  await db.waitReady;
  try {
    await db.exec('create role anon nologin; create role authenticated nologin;');
    const sql = await readFile(new URL('../supabase/migrations/20261226065214_release_security_hardening.sql', import.meta.url), 'utf8');
    await db.exec(sql);
    await db.exec("create function public.rls_auto_enable() returns integer language sql security definer as 'select 1'; grant execute on function public.rls_auto_enable() to anon, authenticated;");
    await db.exec(sql);
    await db.exec(sql);
    const {rows} = await db.query("select has_function_privilege('anon','public.rls_auto_enable()','EXECUTE') as anon, has_function_privilege('authenticated','public.rls_auto_enable()','EXECUTE') as authenticated, has_function_privilege(current_user,'public.rls_auto_enable()','EXECUTE') as owner");
    assert.deepEqual(rows, [{anon:false,authenticated:false,owner:true}]);
  } finally { await db.close(); }
});
