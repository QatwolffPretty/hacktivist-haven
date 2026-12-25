import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {test} from 'node:test';
import assert from 'node:assert/strict';

const ids=Array.from({length:10},(_,i)=>'41000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));
const [owner,admin,tutor,tutor2,alice,bob,carol,unverified,guardian,suspended]=ids;
const people=['owner','admin','tutor','tutor2','alice','bob','carol','unverified','guardian','suspended'];
test('Batch 8B verified email approval, restricted roles and seat allocation',async t=>{
  const db=new PGlite(); await db.waitReady;
  try {
    await db.exec(`
      create role anon nologin; create role authenticated nologin;
      create schema auth;
      create table auth.users(id uuid primary key,email text,is_anonymous boolean default false,email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;
    `);
    for(const name of ['20261217134912_identity_and_catalogue.sql','20261218033100_admin_catalogue_management.sql','20261224165848_learning_classes_sessions.sql','20261224175150_approved_onboarding_and_enrolments.sql']){
      await db.exec(await readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8'));
    }
    for(const [i,id] of ids.entries()){
      await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,$3)',[id,people[i]+'@example.test',id===unverified?null:'2026-12-01T00:00Z']);
      await db.query('delete from public.user_roles where user_id=$1',[id]);
      await db.query('insert into public.user_roles(user_id,role) values($1,$2)',[id,['SUPER_ADMIN','ADMIN','INSTRUCTOR','INSTRUCTOR','STUDENT','STUDENT','STUDENT','STUDENT','GUARDIAN','STUDENT'][i]]);
    }
    await db.query("update public.profiles set account_status='SUSPENDED' where id=$1",[suspended]);
    const as=async(role,uid,fn)=>{
      await db.exec('set role '+role);
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);
      try {return await fn();}finally{await db.exec('reset role');}
    };
    const rows=async(sql,params=[]) => (await db.query(sql,params)).rows;
    const invite=(name,role='STUDENT')=>rows("insert into public.learning_invitations(email,invited_role) values($1,$2) returning id",[name+'@example.test',role]);
    const claim=async(role)=> (await rows("select public.claim_learning_invitation($1) as ok",[role]))[0].ok;
    const makeClass=async(title,capacity,manual,programme='adult',inst=tutor)=>(await rows("insert into public.classes(programme_slug,title,instructor_id,capacity,manual_enrolment_allowed) values($1,$2,$3,$4,$5) returning id",[programme,title,inst,capacity,manual]))[0].id;
    const assign=async(c,s)=>rows("insert into public.enrolments(class_id,student_id) values($1,$2) returning id,seat_no",[c,s]);
    let revokedId,manual,paid,other;
    await t.test('only Super Admin creates approvals; direct role/status/actor mutation denied',async()=>{
      for(const u of [admin,tutor,alice,guardian,suspended]){
        await as('authenticated',u,async()=>{await assert.rejects(invite('alice'));assert.deepEqual(await rows('select email from public.learning_invitations'),[]);});
      }
      await as('anon','',async()=>{await assert.rejects(invite('alice'));await assert.rejects(rows('select * from public.learning_invitations'));await assert.rejects(claim('STUDENT'));});
      await as('authenticated',owner,async()=>{
        for(const name of ['alice','bob','carol','unverified','suspended']) await invite(name);
        await invite('bob','INSTRUCTOR');
        const r=await invite('carol','INSTRUCTOR');revokedId=r[0].id;
        await assert.rejects(invite('alice'));
        await assert.rejects(invite('carol','ADMIN'));
        await assert.rejects(rows("insert into public.learning_invitations(email,invited_role,created_by) values('x@example.test','STUDENT',$1)",[admin]));
        await assert.rejects(rows("update public.learning_invitations set claimed_by=$1",[alice]));
        await assert.rejects(rows('delete from public.learning_invitations'));
      });
    });
    await t.test('revocation, expiry, wrong email, unverified and suspended fail closed',async()=>{
      await as('authenticated',admin,async()=>assert.equal((await rows('select public.revoke_learning_invitation($1) ok',[revokedId]))[0].ok,false));
      await as('authenticated',owner,async()=>assert.equal((await rows('select public.revoke_learning_invitation($1) ok',[revokedId]))[0].ok,true));
      await db.query("update public.learning_invitations set created_at=now()-interval '9 days',expires_at=now()-interval '2 days' where email='carol@example.test' and invited_role='STUDENT'");
      for(const [id,role] of [[guardian,'STUDENT'],[alice,'INSTRUCTOR'],[carol,'INSTRUCTOR'],[carol,'STUDENT'],[unverified,'STUDENT'],[suspended,'STUDENT'],[bob,'SUPER_ADMIN']]){
        await as('authenticated',id,async()=>assert.equal(await claim(role),false));
      }
      assert.equal((await rows('select * from public.learner_admissions')).length,0);
    });
    await t.test('issuer suspension makes an outstanding approval unusable',async()=>{
      await as('authenticated',owner,async()=>{await invite('tutor2','INSTRUCTOR');});
      await db.query("update public.profiles set account_status='SUSPENDED' where id=$1",[owner]);
      await as('authenticated',tutor2,async()=>assert.equal(await claim('INSTRUCTOR'),false));
      await db.query("update public.profiles set account_status='ACTIVE' where id=$1",[owner]);
    });
    await t.test('verified invited users claim own email once; student admission and tutor role audited',async()=>{
      for(const u of [alice,bob])await as('authenticated',u,async()=>{
        assert.equal(await claim('STUDENT'),true);assert.equal(await claim('STUDENT'),false);
        assert.deepEqual(await rows('select student_id from public.learner_admissions'),[{student_id:u}]);
      });
      await as('authenticated',bob,async()=>{
        assert.equal(await claim('INSTRUCTOR'),true);
        assert.equal(await claim('INSTRUCTOR'),false);
        assert.deepEqual((await rows('select role from public.user_roles order by role')).map(r=>r.role),['INSTRUCTOR','STUDENT']);
      });
      await as('authenticated',alice,async()=>{
        await assert.rejects(rows("insert into public.user_roles(user_id,role) values($1,'SUPER_ADMIN')",[alice]));
        await assert.rejects(rows("insert into public.learner_admissions(student_id,invitation_id) values($1,$2)",[alice,revokedId]));
      });
      await as('authenticated',admin,async()=>{
        assert.equal((await rows('select student_id from public.learner_admissions')).length,2);
        assert.deepEqual(await rows('select email from public.learning_invitations'),[]);
      });
      assert.equal((await rows('select id from public.learning_invitations where claimed_by is not null')).length,3);
    });
    await t.test('paid/default and non-adult classes cannot accept manual access',async()=>{
      await as('authenticated',admin,async()=>{
        manual=await makeClass('Manual QA cohort',1,true);
        paid=await makeClass('Paid QA cohort',2,false);
        other=await makeClass('Other tutor',2,true,'adult',tutor2);
        await assert.rejects(makeClass('Child cohort',10,true,'kids'));
        await assert.rejects(makeClass('Student verification needed',10,true,'student'));
        await assert.rejects(assign(paid,alice));
        await assert.rejects(assign(manual,carol));
        await assert.rejects(rows("update public.classes set manual_enrolment_allowed=true where id=$1",[paid]));
      });
    });
    await t.test('one seat, no duplicate/oversubscription, spoofed seat/actor blocked',async()=>{
      await as('authenticated',admin,async()=>{
        assert.equal((await assign(manual,alice))[0].seat_no,1);
        await assert.rejects(assign(manual,alice));
        await assert.rejects(assign(manual,bob));
        assert.equal((await assign(other,bob))[0].seat_no,1);
        await assert.rejects(rows('insert into public.enrolments(class_id,student_id,seat_no) values($1,$2,2)',[other,alice]));
        await assert.rejects(rows('insert into public.enrolments(class_id,student_id,created_by) values($1,$2,$3)',[other,alice,owner]));
        assert.equal((await rows('select id from public.enrolments')).length,2);
        await rows("insert into public.sessions(class_id,title,starts_at,ends_at) values($1,'QA session','2027-01-02 01:00Z','2027-01-02 02:00Z')",[manual]);
        await rows("insert into public.sessions(class_id,title,starts_at,ends_at) values($1,'Other session','2027-01-02 01:00Z','2027-01-02 02:00Z')",[other]);
      });
    });
    await t.test('atomic multi-row allocation rolls back if a one-seat cohort cannot fit both learners',async()=>{
      await as('authenticated',admin,async()=>{
        const cohort=await makeClass('Atomic QA cohort',1,true,'adult',tutor2);
        await assert.rejects(rows('insert into public.enrolments(class_id,student_id) values($1,$2),($1,$3)',[cohort,alice,bob]));
        assert.deepEqual(await rows('select id from public.enrolments where class_id=$1',[cohort]),[]);
      });
    });
    await t.test('only enrolled students and assigned tutors see appropriate records',async()=>{
      await as('authenticated',alice,async()=>{
        assert.deepEqual(await rows('select id from public.classes'),[{id:manual}]);
        assert.deepEqual(await rows('select class_id from public.sessions'),[{class_id:manual}]);
        assert.deepEqual(await rows('select student_id from public.enrolments'),[{student_id:alice}]);
        await assert.rejects(assign(other,alice));
        await assert.rejects(rows('delete from public.enrolments'));
      });
      await as('authenticated',tutor,async()=>assert.deepEqual(await rows('select student_id from public.enrolments'),[{student_id:alice}]));
      await as('authenticated',tutor2,async()=>assert.deepEqual(await rows('select student_id from public.enrolments'),[{student_id:bob}]));
      for(const id of [carol,guardian,suspended,unverified])await as('authenticated',id,async()=>{
        assert.deepEqual(await rows('select id from public.classes'),[]);
        assert.deepEqual(await rows('select id from public.sessions'),[]);
        assert.deepEqual(await rows('select id from public.enrolments'),[]);
      });
      await as('anon','',async()=>await assert.rejects(rows('select * from public.enrolments')));
      await as('authenticated',owner,async()=>{
        await assert.rejects(rows("update public.enrolments set seat_no=4"));
        await assert.rejects(rows("delete from public.enrolments"));
      });
      await db.query("update public.profiles set account_status='SUSPENDED' where id=$1",[alice]);
      await as('authenticated',alice,async()=>assert.deepEqual(await rows('select id from public.classes'),[]));
    });
  }finally{await db.close();}
});
