import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const ids = Array.from({length:8}, (_,i)=>'20000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));
const [root, admin, tutorA, tutorB, student, guardian, suspended, unverified] = ids;
const classA='30000000-0000-4000-8000-000000000001';
const classB='30000000-0000-4000-8000-000000000002';
test('Batch 8A private class and session rules', async t=>{
  const db = new PGlite();
  await db.waitReady;
  try {
    await db.exec(`
      create role anon nologin;
      create role authenticated nologin;
      create schema auth;
      create table auth.users(id uuid primary key, is_anonymous boolean default false, email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to anon, authenticated;
      grant execute on function auth.uid() to anon, authenticated;
    `);
    for(const name of ['20261217134912_identity_and_catalogue.sql','20261218033100_admin_catalogue_management.sql','20261224165848_learning_classes_sessions.sql']) {
      await db.exec(await readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8'));
    }
    for(const [i,id] of ids.entries()){
      await db.query('insert into auth.users(id,email_confirmed_at) values($1,$2)',[id,id===unverified?null:'2026-12-01T00:00:00Z']);
      await db.query('delete from public.user_roles where user_id=$1',[id]);
      await db.query('insert into public.user_roles(user_id,role) values($1,$2)',[id,['SUPER_ADMIN','ADMIN','INSTRUCTOR','INSTRUCTOR','STUDENT','GUARDIAN','INSTRUCTOR','INSTRUCTOR'][i]]);
    }
    await db.query("update public.profiles set account_status='SUSPENDED' where id=$1",[suspended]);
    const as=async(role,uid,fn)=>{
      await db.exec('set role '+role);
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);
      try {return await fn();} finally {await db.exec('reset role');}
    };
    const rows=async(sql,params=[]) => (await db.query(sql,params)).rows;
    const insertClass=(tutor,capacity=20)=>db.query("insert into public.classes(programme_slug,title,instructor_id,capacity) values('adult','Private cohort',$1,$2) returning id",[tutor,capacity]);
    let a,b;
    await t.test('Super Admin and Admin can create classes with verified tutors and assigned creator',async()=>{
      await as('authenticated',root,async()=>{a=(await insertClass(tutorA)).rows[0].id;});
      await as('authenticated',admin,async()=>{b=(await insertClass(tutorB)).rows[0].id;});
      assert.deepEqual(await rows('select created_by from public.classes order by created_by'), [{created_by:root},{created_by:admin}]);
      await as('authenticated',admin, async()=>{assert.equal((await rows('select id from public.classes')).length,2);});
    });
    await t.test('invalid target accounts and capacity fail',async()=>{
      await as('authenticated',admin,async()=>{
        for(const uid of [student,guardian,suspended,unverified]) await assert.rejects(insertClass(uid));
        await assert.rejects(insertClass(tutorA,0));
        await assert.rejects(insertClass(tutorA,501));
        await assert.rejects(db.query("insert into public.classes(programme_slug,title,instructor_id,capacity,created_by) values('adult','Fake actor',$1,10,$2)",[tutorA,root]));
      });
    });
    await t.test('session scheduling persists UTC; invalid, duplicate and missing class fail',async()=>{
      await as('authenticated',admin,async()=>{
        const create=(id,start,end)=>db.query("insert into public.sessions(class_id,title,starts_at,ends_at) values($1,'Intro',$2,$3)",[id,start,end]);
        for(const id of [a,b]) await create(id,'2027-01-02T11:00:00+08:00','2027-01-02T12:00:00+08:00');
        await assert.rejects(create(a,'2027-01-02T11:00:00+08:00','2027-01-02T13:00:00+08:00'));
        await assert.rejects(create(a,'2027-01-03T11:00:00+08:00','2027-01-03T10:00:00+08:00'));
        await assert.rejects(create(classA,'2027-01-05T11:00:00+08:00','2027-01-05T12:00:00+08:00'));
        assert.equal((await rows('select starts_at at time zone \'UTC\' = timestamp \'2027-01-02 03:00:00\' as valid from public.sessions')).every(r=>r.valid),true);
      });
    });
    await t.test('instructor A and B only see assigned class and corresponding sessions',async()=>{
      for(const [id,allowed,denied] of [[tutorA,a,b],[tutorB,b,a]]){
        await as('authenticated',id,async()=>{
          assert.deepEqual(await rows('select id from public.classes'),[{id:allowed}]);
          assert.deepEqual(await rows('select class_id from public.sessions'),[{class_id:allowed}]);
          assert.deepEqual(await rows('select id from public.classes where id=$1',[denied]),[]);
          await assert.rejects(insertClass(id));
          await assert.rejects(db.query("insert into public.sessions(class_id,title,starts_at,ends_at) values($1,'No','2027-01-04 01:00Z','2027-01-04 02:00Z')",[allowed]));
          await assert.rejects(db.query("update public.classes set capacity=50"));
          await assert.rejects(db.query("delete from public.sessions"));
        });
      }
    });
    await t.test('inactive and unverified instructors, student and guardian cannot read or create',async()=>{
      for(const uid of [student,guardian,suspended,unverified]){
        await as('authenticated',uid,async()=>{
          assert.deepEqual(await rows('select id from public.classes'),[]);
          assert.deepEqual(await rows('select id from public.sessions'),[]);
          await assert.rejects(insertClass(tutorA));
        });
      }
      await db.query("update public.profiles set account_status='SUSPENDED' where id=$1",[tutorA]);
      await as('authenticated',tutorA,async()=>assert.deepEqual(await rows('select id from public.classes'),[]));
    });
    await t.test('anon denied; even administrators cannot update/delete or impersonate creator',async()=>{
      await as('anon','',async()=>{
        for(const table of ['classes','sessions']) await assert.rejects(db.query('select * from public.'+table));
        await assert.rejects(insertClass(tutorB));
      });
      await as('authenticated',root,async()=>{
        await assert.rejects(db.query("update public.classes set title='Changed'"));
        await assert.rejects(db.query("delete from public.sessions"));
        await assert.rejects(db.query("delete from public.classes"));
        await assert.rejects(db.query("update public.sessions set class_id=$1",[classB]));
      });
    });
  } finally {await db.close();}
});
