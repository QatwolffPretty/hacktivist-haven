import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {test} from 'node:test';
import assert from 'node:assert/strict';
test('QA invoice and receipt lifecycle, isolation, immutable prices and transactional QA membership fulfilment',async()=>{
 const d=new PGlite();await d.waitReady;
 try {
 await d.exec(`create role anon nologin;create role authenticated nologin;create role service_role nologin;create schema auth;
 create table auth.users(id uuid primary key,is_anonymous boolean default false,email_confirmed_at timestamptz,email text);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;
 create schema storage;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,metadata jsonb,unique(bucket_id,name));
 alter table storage.objects enable row level security;
 grant usage on schema storage to anon,authenticated;grant select,insert,update,delete on storage.objects to anon,authenticated;`);
 const dir=new URL('../supabase/migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(x=>x.endsWith('.sql')).sort())await d.exec(await readFile(new URL(f,dir),'utf8'));
 await d.exec("update hh_private.release_mode set mode='QA'");
 const [root,admin,student,other,tutor,guardian,otherTutor]=Array.from({length:7},(_,i)=>'20000000-0000-4000-8000-00000000000'+(i+1));
 for(const [id,role] of [[root,'SUPER_ADMIN'],[admin,'ADMIN'],[student,'STUDENT'],[other,'STUDENT'],[tutor,'INSTRUCTOR'],[guardian,'GUARDIAN'],[otherTutor,'INSTRUCTOR']]){
  await d.query('insert into auth.users(id,email_confirmed_at,email) values($1,now(),$2)',[id,id+'@example.test']);
  await d.query('delete from public.user_roles where user_id=$1',[id]);await d.query('insert into public.user_roles(user_id,role) values($1,$2)',[id,role]);
 }
 const as=async(role,id,fn)=>{await d.exec('set role '+role);await d.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);try{return await fn();}finally{await d.exec('reset role');}};
 const call=async(fn,args=[])=> (await d.query('select public.'+fn+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as result',args)).rows[0].result;
 const row=async(table,id)=>(await d.query('select * from public.'+table+' where id=$1',[id])).rows[0];
 const upload=(bucket,path,mime,size=100)=>d.query("insert into storage.objects(bucket_id,name,metadata) values($1,$2,jsonb_build_object('mimetype',$3::text,'size',$4::int))",[bucket,path,mime,size]);
 await d.exec('update hh_private.reporting_gate set enabled=true');
 const month=(await d.query("select date_trunc('month',now() at time zone 'Asia/Kuala_Lumpur')::date::text m")).rows[0].m;
 await as('authenticated',root,()=>call('create_programme_draft',['special-breaking-barriers-2027','Breaking Barriers: Women in Cybersecurity 2027',1500,'2026-12-30',null]));
 const cohort=(await d.query("insert into public.classes(programme_slug,title,cohort_code,preferred_window,created_by) values('special-breaking-barriers-2027','Class A','A','Evening',$1) returning id",[root])).rows[0].id;
 for(const learner of [student,other]){
  await as('authenticated',root,()=>d.query("insert into public.learning_invitations(email,invited_role) values($1,'STUDENT')",[learner+'@example.test']));
  await as('authenticated',learner,()=>call('claim_learning_invitation',['STUDENT']));
  await as('authenticated',root,()=>call('assign_breaking_barriers_placement',[learner,cohort,0]));
 }
 const cohort2=(await d.query("insert into public.classes(programme_slug,title,cohort_code,preferred_window,created_by) values('special-breaking-barriers-2027','Class B','B','Morning',$1) returning id",[root])).rows[0].id;
 const future=(await d.query("select ($1::date+interval '1 month')::date::text m",[month])).rows[0].m;
 await d.query("insert into public.sessions(class_id,title,starts_at,ends_at,created_by) values ($1,'This month',$2::date::timestamp at time zone 'Asia/Kuala_Lumpur',($2::date+interval '1 hour') at time zone 'Asia/Kuala_Lumpur',$3),($1,'Next month',$4::date::timestamp at time zone 'Asia/Kuala_Lumpur',($4::date+interval '1 hour') at time zone 'Asia/Kuala_Lumpur',$3)",[cohort,month,root,future]);
 await as('authenticated',student,async()=>{assert.equal((await d.query('select * from public.classes')).rows.length,0);assert.equal((await d.query('select * from public.qa_membership_status')).rows.length,0);});
 const issue=(learner=student)=>call('qa_issue_invoice',[learner,month]);
 await as('authenticated',root,()=>assert.rejects(issue()));
 for(const actor of [admin,student,tutor,guardian])await as('authenticated',actor,()=>assert.rejects(call('qa_prepare_qr',['TEST','image/png'])));
 const qr=await as('authenticated',root,async()=>{
  const x=await call('qa_prepare_qr',['TEST ONLY','image/png']);const s=await row('payment_settings',x);
  assert.equal(await call('qa_activate_qr',[x]),false);
  await assert.rejects(upload('hh-qa-payment-qr','unreserved.png','image/png'));
  await upload('hh-qa-payment-qr',s.qr_path,'image/png');
  assert.equal(await call('qa_activate_qr',[x]),true);return x;
 });
 assert.equal((await d.query('select count(*)::int n from storage.buckets where public')).rows[0].n,0);
 let invoice,otherInvoice;
 await as('authenticated',root,async()=>{
  invoice=await issue();assert.equal(await issue(),invoice);
  assert.equal((await row('invoices',invoice)).amount_sen,1500);
  await assert.rejects(issue(tutor));
  await assert.rejects(d.query("update public.invoices set amount_sen=1"));
 });
 await d.query("update public.membership_plans set price_sen=2000 where programme_slug='special-breaking-barriers-2027' and kind='MONTHLY'");
 await as('authenticated',root,async()=>{assert.equal(await issue(),invoice);otherInvoice=await issue(other);assert.equal((await row('invoices',otherInvoice)).amount_sen,2000);assert.equal((await row('invoices',invoice)).amount_sen,1500);});
 await as('anon','',()=>assert.rejects(d.query('select * from public.invoices')));
 for(const actor of [tutor,guardian])await as('authenticated',actor,async()=>{assert.equal((await d.query('select * from public.invoices')).rows.length,0);await assert.rejects(call('qa_reserve_receipt',[invoice,'image/png']));});
 const reserve=(id=invoice)=>call('qa_reserve_receipt',[id,'image/png']);
 let receipt,receiptPath;
 await as('authenticated',student,async()=>{
  assert.equal((await d.query('select * from public.invoices')).rows.length,1);assert.ok(await row('payment_settings',qr));
  await assert.rejects(reserve(otherInvoice));
  receipt=await reserve();assert.equal(await reserve(),receipt);receiptPath=(await row('payment_receipts',receipt)).object_path;
  assert.equal(await call('qa_submit_receipt',[receipt]),false);
  await assert.rejects(upload('hh-qa-payment-receipts','unreserved.png','image/png'));
  await upload('hh-qa-payment-receipts',receiptPath,'image/png');
  assert.equal(await call('qa_submit_receipt',[receipt]),true);assert.equal(await call('qa_submit_receipt',[receipt]),true);
  await assert.rejects(call('qa_review_receipt',[receipt,true,1500,'TEST-123','test']));
  await assert.rejects(d.query("update public.invoices set status='PAID'"));
  assert.equal((await d.query('delete from storage.objects where name=$1 returning id',[receiptPath])).rows.length,0);
 });
 await as('authenticated',other,async()=>{assert.equal(await row('payment_receipts',receipt),undefined);assert.equal((await d.query('select * from storage.objects where name=$1',[receiptPath])).rows.length,0);await assert.rejects(call('qa_submit_receipt',[receipt]));});
 await as('authenticated',admin,async()=>{
  assert.equal((await d.query('select * from storage.objects where name=$1',[receiptPath])).rows.length,1);
  await assert.rejects(call('qa_review_receipt',[receipt,true,1,'TEST-123','wrong amount']));
  assert.equal(await call('qa_review_receipt',[receipt,false,0,'','retry']),true);
  assert.equal((await d.query('select * from public.qa_memberships')).rows.length,0);
 });
 await as('authenticated',student,async()=>{
  receipt=await reserve();const s=await row('payment_receipts',receipt);await upload('hh-qa-payment-receipts',s.object_path,'image/png');assert.equal(await call('qa_submit_receipt',[receipt]),true);
 });
 await as('authenticated',admin,async()=>{assert.equal(await call('qa_review_receipt',[receipt,true,1500,'TEST-123','verified']),true);assert.equal(await call('qa_review_receipt',[receipt,true,1500,'TEST-123','verified']),true);assert.equal((await row('invoices',invoice)).status,'PAID');assert.equal((await row('payment_receipts',receipt)).reviewed_by,admin);});
 assert.equal((await d.query('select count(*)::int n from public.enrolments')).rows[0].n,0);
 assert.equal((await d.query('select count(*)::int n from public.qa_memberships')).rows[0].n,1);
 await as('authenticated',student,async()=>{
  const terms=(await d.query('select * from public.qa_membership_status')).rows;
  assert.equal(terms.length,1);assert.equal(terms[0].state,'ACTIVE');
  assert.equal((await d.query("select (starts_at at time zone 'Asia/Kuala_Lumpur')::date::text m,(ends_at at time zone 'Asia/Kuala_Lumpur')::date::text e from public.qa_memberships")).rows[0].m,month);
  assert.equal((await d.query("select (ends_at at time zone 'Asia/Kuala_Lumpur')::date::text e from public.qa_memberships")).rows[0].e,future);
  assert.deepEqual((await d.query('select id from public.classes')).rows.map(x=>x.id),[cohort]);
  assert.deepEqual((await d.query('select title from public.sessions')).rows.map(x=>x.title),['This month']);
  await assert.rejects(d.query("update public.qa_memberships set ends_at=now()+interval '1 year'"));
  await assert.rejects(d.query('delete from public.qa_memberships'));
  await assert.rejects(d.query('insert into public.qa_memberships(invoice_id) values($1)',[otherInvoice]));
 });
 await as('anon','',()=>assert.rejects(d.query('select * from public.qa_membership_status')));
 for(const actor of [other,tutor,guardian])await as('authenticated',actor,async()=>{assert.equal((await d.query('select * from public.qa_membership_status')).rows.length,0);assert.equal((await d.query('select * from public.qa_memberships')).rows.length,0);});
 await as('authenticated',other,async()=>assert.equal((await d.query('select * from public.classes')).rows.length,0));
 // Renewals use the original invoice uniqueness constraint; a future paid term is not active yet.
 const renewal=await as('authenticated',root,async()=>{const x=await call('qa_issue_invoice',[student,future]);assert.equal(await call('qa_issue_invoice',[student,future]),x);return x;});
 const renewalReceipt=await as('authenticated',student,async()=>{const x=await reserve(renewal);const r=await row('payment_receipts',x);await upload('hh-qa-payment-receipts',r.object_path,'image/png');await call('qa_submit_receipt',[x]);return x;});
 await as('authenticated',admin,()=>call('qa_review_receipt',[renewalReceipt,true,2000,'TEST-RENEWAL','verified']));
 await as('authenticated',student,async()=>{assert.deepEqual((await d.query('select state from public.qa_membership_status order by starts_at')).rows.map(x=>x.state),['ACTIVE','SCHEDULED']);});
 // Current group moves transfer the schedule entitlement, not an enrolment record.
 await as('authenticated',root,()=>call('assign_breaking_barriers_placement',[student,cohort2,1]));
 await as('authenticated',student,async()=>{assert.deepEqual((await d.query('select id from public.classes')).rows.map(x=>x.id),[cohort2]);assert.equal((await d.query('select * from public.sessions')).rows.length,0);});
 // Fixture-only historical paid term: expire the current term using its dates;
 // future renewal remains scheduled, so no schedule access remains.
 await d.query("update public.qa_memberships set starts_at=now()-interval '2 months',ends_at=now()-interval '1 month' where invoice_id=$1",[invoice]);
 await as('authenticated',student,async()=>{assert.deepEqual((await d.query('select state from public.qa_membership_status order by starts_at')).rows.map(x=>x.state),['EXPIRED','SCHEDULED']);assert.equal((await d.query('select * from public.classes')).rows.length,0);});

 await as('authenticated',student,()=>assert.rejects(reserve()));
 const receipt2=await as('authenticated',other,async()=>{const x=await reserve(otherInvoice);const r=await row('payment_receipts',x);await upload('hh-qa-payment-receipts',r.object_path,'image/png');await call('qa_submit_receipt',[x]);return x;});
 await as('authenticated',admin,async()=>{await assert.rejects(call('qa_review_receipt',[receipt2,true,2000,'test-123','duplicate']));assert.equal((await row('invoices',otherInvoice)).status,'PENDING_VERIFICATION');});

 // Batch 9C-C: real ledger is locked by default; only disposable test DB unlocks it.
 const today=(await d.query("select (now() at time zone 'Asia/Kuala_Lumpur')::date::text d")).rows[0].d;
 const args=[student,month,1500,today,'FIXTURE-PAID-001'];
 await as('authenticated',root,async()=>{assert.equal(await call('manual_reconciliation_open'),false);await assert.rejects(call('record_manual_payment',args));await assert.rejects(d.query('update hh_private.manual_reconciliation_control set enabled=true'));});
 await d.exec('update hh_private.manual_reconciliation_control set enabled=true');
 for(const actor of [student,other,admin,tutor,guardian])await as('authenticated',actor,()=>assert.rejects(call('record_manual_payment',args)));
 await as('anon','',()=>assert.rejects(call('record_manual_payment',args)));
 let record;
 await as('authenticated',root,async()=>{record=await call('record_manual_payment',args);assert.equal(await call('record_manual_payment',args),record);await assert.rejects(call('record_manual_payment',[other,month,1500,today,'FIXTURE-PAID-001']));await assert.rejects(call('record_manual_payment',[student,month,1500,today,'FIXTURE-PAID-002']));await assert.rejects(d.query('update public.manual_payment_records set amount_sen=1'));});
 await as('authenticated',student,async()=>{const rows=(await d.query('select * from public.manual_payment_history(false,0)')).rows;assert.equal(rows.length,1);assert.equal(rows[0].id,record);assert.equal(rows[0].state,'ACTIVE');assert.equal(rows[0].bank_reference,null);assert.equal((await d.query('select * from public.manual_payment_records')).rows.length,0);assert.deepEqual((await d.query('select id from public.classes')).rows.map(x=>x.id),[cohort2]);await assert.rejects(call('void_manual_payment',[record,'test']));});
 for(const actor of [other,tutor,guardian])await as('authenticated',actor,async()=>assert.equal((await d.query('select * from public.manual_payment_history(false,0)')).rows.length,0));
 await as('authenticated',admin,async()=>{assert.equal((await d.query('select * from public.manual_payment_history(false,0)')).rows[0].bank_reference,'FIXTURE-PAID-001');await assert.rejects(call('void_manual_payment',[record,'test']));});
 // Batch 10: formal paid enrolment cannot bypass paid access; module, PDF and guardian rules.
 await as('authenticated',root,()=>call('assign_cohort_tutor',[cohort2,tutor,2]));
 await as('authenticated',root,async()=>{
  await d.query('insert into public.enrolments(class_id,student_id) values($1,$2)',[cohort2,student]);
  await assert.rejects(d.query('insert into public.enrolments(class_id,student_id) values($1,$2)',[cohort2,other]));
  await assert.rejects(d.query('insert into public.enrolments(class_id,student_id) values($1,$2)',[cohort2,student]));
 });
 const moduleArgs=[cohort2,null,0,'QA lesson',1,'Safe objectives','Synthetic practice',false,false];
 let moduleId,resourceId,linkId;
 await as('authenticated',tutor,async()=>{moduleId=await call('save_learning_module',moduleArgs);assert.ok(moduleId);await assert.rejects(call('save_learning_module',[cohort,null,0,'Other class',2,'','',true,false]));});
 for(const actor of [student,other,guardian])await as('authenticated',actor,()=>assert.rejects(call('save_learning_module',moduleArgs)));
 await as('authenticated',student,async()=>{assert.equal((await d.query('select * from public.learning_modules')).rows.length,0);await assert.rejects(d.query("update public.learning_modules set published=true"));});
 await as('authenticated',tutor,async()=>{
  assert.equal(await call('save_learning_module',[cohort2,moduleId,1,'QA lesson',1,'Objectives','Practice',true,false]),moduleId);
  await assert.rejects(call('save_learning_module',[cohort2,moduleId,1,'Stale',1,'','',true,false]));
  resourceId=await call('reserve_learning_resource',[moduleId,'QA PDF']);
  assert.equal(await call('finish_learning_resource',[resourceId,false]),false);
  await assert.rejects(upload('hh-learning-pdfs','unreserved.pdf','application/pdf'));
  await upload('hh-learning-pdfs',resourceId+'.pdf','application/pdf');
 });
 await as('authenticated',student,async()=>{assert.equal((await d.query('select * from public.learning_modules')).rows.length,1);assert.equal((await d.query('select * from public.learning_resources')).rows.length,0);assert.equal((await d.query("select * from storage.objects where bucket_id='hh-learning-pdfs'")).rows.length,0);});
 await as('authenticated',tutor,async()=>{
  assert.equal(await call('finish_learning_resource',[resourceId,false]),true);
  assert.equal(await call('mark_module_completion',[moduleId,student,true,0,'']),true);
  assert.equal(await call('mark_module_completion',[moduleId,student,false,1,'']),false);
  assert.equal(await call('mark_module_completion',[moduleId,other,true,0,'']),false);
  assert.equal(await call('add_instructor_note',[cohort2,student,'private fixture note']),true);
 });
 await as('authenticated',student,async()=>{
  assert.equal((await d.query('select * from public.learning_resources')).rows.length,1);
  assert.equal((await d.query("select * from storage.objects where bucket_id='hh-learning-pdfs'")).rows.length,1);
  assert.equal((await d.query('select * from public.module_completions')).rows[0].completed,true);
  assert.equal((await d.query('select * from public.instructor_notes')).rows.length,0);
  await assert.rejects(d.query("update public.module_completions set completed=false"));
  await assert.rejects(call('link_guardian',[guardian,student,true]));
  await assert.rejects(upload('hh-learning-pdfs','new.pdf','application/pdf'));
 });
 await as('authenticated',other,async()=>{assert.equal((await d.query('select * from public.learning_modules')).rows.length,0);assert.equal((await d.query("select * from storage.objects where bucket_id='hh-learning-pdfs'")).rows.length,0);assert.equal((await d.query('select * from public.module_completions')).rows.length,0);});
 await as('authenticated',guardian,async()=>assert.equal((await d.query('select * from public.guardian_summary()')).rows.length,0));
 await as('authenticated',root,async()=>{await assert.rejects(call('link_guardian',[guardian,student,false]));linkId=await call('link_guardian_email',[guardian+'@example.test',student+'@example.test',true]);assert.equal(await call('link_guardian',[guardian,student,true]),linkId);});
 await as('authenticated',guardian,async()=>{
  const v=(await d.query('select * from public.guardian_summary()')).rows;assert.equal(v.length,1);assert.equal(v[0].student_id,student);assert.equal(Number(v[0].completed_modules),1);
  assert.equal((await d.query('select * from public.instructor_notes')).rows.length,0);
  assert.equal((await d.query('select * from public.learning_resources')).rows.length,0);
  await assert.rejects(d.query('insert into public.guardian_relationships(guardian_id,student_id,created_by) values($1,$2,$1)',[guardian,other]));
 });
 await as('authenticated',root,()=>call('revoke_guardian_link',[linkId]));
 await as('authenticated',guardian,async()=>assert.equal((await d.query('select * from public.guardian_summary()')).rows.length,0));
 await as('authenticated',tutor,async()=>{assert.equal(await call('finish_learning_resource',[resourceId,true]),true);assert.equal(await call('mark_module_completion',[moduleId,student,false,1,'corrected fixture']),true);});
 await as('authenticated',student,async()=>{assert.equal((await d.query('select * from public.learning_resources')).rows.length,0);assert.equal((await d.query("select * from storage.objects where bucket_id='hh-learning-pdfs'")).rows.length,0);});
 await as('authenticated',root,async()=>{await call('record_manual_payment',[student,future,1500,today,'FIXTURE-RENEW-001']);assert.equal(await call('void_manual_payment',[record,'Incorrect fixture record']),true);assert.equal(await call('void_manual_payment',[record,'Incorrect fixture record']),true);await assert.rejects(call('record_manual_payment',args));});
 await as('authenticated',student,async()=>{const states=(await d.query('select state from public.manual_payment_history(true,0)')).rows.map(x=>x.state).sort();assert.deepEqual(states,['SCHEDULED','VOIDED']);assert.equal((await d.query('select * from public.classes')).rows.length,0);assert.equal((await d.query('select * from public.learning_modules')).rows.length,0);assert.equal((await d.query('select * from public.own_learning_classes()')).rows.length,0);});
 await d.exec('update hh_private.manual_reconciliation_control set enabled=false');
 // Batch 11: gated lab lifecycle, immutable outcomes, no runtime launch and direct API isolation.
 const adult=(await d.query("insert into public.classes(programme_slug,title,instructor_id,capacity,manual_enrolment_allowed,created_by) values('adult','Lab QA', $1,5,true,$2) returning id",[tutor,root])).rows[0].id;
 await as('authenticated',root,()=>d.query('insert into public.enrolments(class_id,student_id) values($1,$2)',[adult,student]));
 const labArgs=[adult,null,0,'Synthetic log review','GUIDED','Review the supplied fictional log and report defensive findings.',2,false,null,false];
 await as('authenticated',tutor,()=>assert.rejects(call('save_lab',labArgs)));
 await d.exec('update hh_private.lab_gate set enabled=true');
 let lab,attempt,attempt2;
 await as('authenticated',tutor,async()=>{lab=await call('save_lab',labArgs);assert.ok(lab);await assert.rejects(call('save_lab',[cohort,null,0,'Denied','GUIDED','Synthetic',2,true,null,false]));});
 await as('authenticated',student,async()=>{assert.equal((await d.query('select * from public.lab_assignments')).rows.length,0);await assert.rejects(call('start_lab',[lab]));await assert.rejects(d.query('update public.lab_assignments set published=true'));});
 await as('authenticated',tutor,()=>call('save_lab',[adult,lab,1,'Synthetic log review','GUIDED','Fictional log exercise',2,true,null,false]));
 for(const actor of [other,guardian,tutor])await as('authenticated',actor,()=>assert.rejects(call('start_lab',[lab])));
 await as('anon','',()=>assert.rejects(call('start_lab',[lab])));
 await as('authenticated',student,async()=>{
  attempt=await call('start_lab',[lab]);assert.equal(await call('start_lab',[lab]),attempt);
  await assert.rejects(call('submit_lab',[attempt,'',false]));
  assert.equal(await call('submit_lab',[attempt,'Synthetic evidence',false]),true);
  assert.equal(await call('submit_lab',[attempt,'Synthetic evidence',false]),true);
  assert.equal(await call('submit_lab',[attempt,'Different evidence',false]),false);
  await assert.rejects(call('start_lab',[lab]));
  await assert.rejects(call('review_lab',[attempt,'COMPLETED','self review']));
  await assert.rejects(d.query("insert into public.runtime_instances(attempt_id,state,provider_kind,expires_at) values($1, $2,$3, now()+interval '1 hour')",[attempt,'READY','ISOLATED']));
  await assert.rejects(d.query("update public.lab_attempts set status='OPEN'"));
 });
 for(const actor of [other,guardian])await as('authenticated',actor,async()=>{
  assert.equal((await d.query('select * from public.lab_attempts')).rows.length,0);
  assert.equal((await d.query('select * from public.lab_results')).rows.length,0);
  await assert.rejects(call('submit_lab',[attempt,'Stolen',false]));
  await assert.rejects(call('review_lab',[attempt,'COMPLETED','Denied']));
 });
 await as('authenticated',tutor,async()=>{
  await assert.rejects(call('save_lab',[adult,lab,2,'Changed','GUIDED','Changed',5,true,null,false]));
  assert.equal(await call('review_lab',[attempt,'NEEDS_REVISION','Add detail']),true);
  assert.equal(await call('review_lab',[attempt,'NEEDS_REVISION','Add detail']),true);
  assert.equal(await call('review_lab',[attempt,'COMPLETED','Changed']),false);
 });
 // Test result/runtime row visibility with actual rows, not only empty tables.
 const ri=(await d.query("insert into public.runtime_instances(attempt_id,state,provider_kind,expires_at) values($1,'STOPPED','ISOLATED',now()+interval '1 hour') returning id",[attempt])).rows[0].id;
 await as('authenticated',student,async()=>{assert.equal((await d.query('select * from public.runtime_instances where id=$1',[ri])).rows.length,1);});
 for(const actor of [other,guardian,otherTutor])await as('authenticated',actor,async()=>{assert.equal((await d.query('select * from public.lab_results')).rows.length,0);assert.equal((await d.query('select * from public.runtime_instances')).rows.length,0);await assert.rejects(call('review_lab',[attempt,'COMPLETED','Denied']));});
 await as('authenticated',tutor,async()=>assert.equal((await d.query('select * from public.runtime_instances')).rows.length,1));
 await as('authenticated',student,async()=>{attempt2=await call('start_lab',[lab]);assert.notEqual(attempt2,attempt);assert.equal(await call('submit_lab',[attempt2,'Revised evidence',false]),true);assert.equal((await d.query('select * from public.lab_results')).rows.length,1);});
 await as('authenticated',tutor,()=>call('review_lab',[attempt2,'COMPLETED','Verified synthetic evidence']));
 await as('authenticated',student,async()=>{await assert.rejects(call('start_lab',[lab]));assert.equal((await d.query('select * from public.lab_results')).rows.length,2);assert.equal((await d.query('select * from public.runtime_instances')).rows.length,1);});
 await as('authenticated',tutor,()=>call('save_lab',[adult,lab,2,'Synthetic log review','GUIDED','Fictional log exercise',2,false,null,true]));
 await as('authenticated',student,async()=>{assert.equal((await d.query('select * from public.lab_assignments')).rows.length,0);assert.equal((await d.query('select * from public.lab_attempts')).rows.length,2);});
 await d.exec('update hh_private.lab_gate set enabled=false');
 await as('authenticated',student,async()=>assert.equal((await d.query('select * from public.lab_attempts')).rows.length,0));
 // Batch 12: private answer keys, actual scoring, mandatory eligibility, explicit issue and revocation.
 const request=(i)=>'40000000-0000-4000-8000-00000000000'+i;
 const assessmentArgs=[adult,'Objective test','Synthetic question','AUTOMATIC',80,2,true,'correct'];
 await as('authenticated',tutor,()=>assert.rejects(call('create_assessment',assessmentArgs)));
 await d.exec('update hh_private.assessment_gate set enabled=true');
 let auto,manual,hybrid,cert;
 await as('authenticated',tutor,async()=>{
  auto=await call('create_assessment',assessmentArgs);
  manual=await call('create_assessment',[adult,'Practical','Synthetic exercise','MANUAL',70,2,true,'']);
  hybrid=await call('create_assessment',[adult,'Hybrid','Synthetic question and evidence','HYBRID',75,2,true,'correct']);
  await assert.rejects(call('set_certificate_rule',[adult,80,90]));
  for(const a of [auto,manual,hybrid])await call('publish_assessment',[a]);
 });
 await as('authenticated',root,()=>call('set_certificate_rule',[adult,80,90]));
 await as('authenticated',student,async()=>{
  await assert.rejects(d.query('select * from hh_private.assessment_keys'));
  await assert.rejects(d.query("insert into public.assessment_results(submission_id,score,passed,feedback) values($1,100,true,'fake')",[request(1)]));
  assert.equal(await call('submit_assessment',[request(1),auto,'wrong','']),request(1));
  assert.equal(await call('submit_assessment',[request(1),auto,'wrong','']),request(1));
  assert.equal((await d.query('select score from public.assessment_results')).rows[0].score,0);
  await call('submit_assessment',[request(2),auto,'CORRECT','']);
  await assert.rejects(call('submit_assessment',[request(3),auto,'correct','']));
  await call('submit_assessment',[request(3),manual,'','evidence']);
  await call('submit_assessment',[request(4),hybrid,'correct','evidence']);
  await assert.rejects(call('review_assessment',[request(3),100,'self']));
  assert.equal(await call('my_learning_rank'),'Foundation');
 });
 for(const actor of [other,guardian,otherTutor])await as('authenticated',actor,async()=>{
  assert.equal((await d.query('select * from public.assessment_submissions')).rows.length,0);
  assert.equal((await d.query('select * from public.assessment_results')).rows.length,0);
  await assert.rejects(call('review_assessment',[request(3),100,'denied']));
 });
 await as('authenticated',tutor,async()=>{
  assert.equal(await call('review_assessment',[request(3),80,'verified']),true);
  assert.equal(await call('review_assessment',[request(4),60,'verified']),true);
  assert.equal((await d.query('select score from public.assessment_results where submission_id=$1',[request(4)])).rows[0].score,80);
  await assert.rejects(call('issue_certificate',[adult,student]));
 });
 await as('authenticated',root,()=>assert.rejects(call('issue_certificate',[adult,student])));
 await d.query("update public.enrolments set created_at=now()-interval '3 hours' where class_id=$1 and student_id=$2",[adult,student]);
 const finished=(await d.query("insert into public.sessions(class_id,title,starts_at,ends_at,created_by) values($1,'Fixture',now()-interval '2 hours',now()-interval '1 hour',$2) returning id",[adult,root])).rows[0].id;
 await as('authenticated',tutor,async()=>{await call('record_attendance',[finished,student,'PRESENT',0,'']);await call('record_learning_progress',[adult,student,95,'fixture',0]);});
 await as('authenticated',root,async()=>{
  const e=(await d.query('select * from public.certificate_eligibility($1,$2)',[adult,student])).rows[0];assert.equal(e.eligible,true);
  cert=await call('issue_certificate',[adult,student]); assert.equal(await call('issue_certificate',[adult,student]),cert);
 });
 await as('authenticated',root,()=>call('link_guardian',[guardian,student,true]));
 await as('authenticated',guardian,async()=>{assert.equal((await d.query('select * from public.certificates')).rows.length,1);assert.equal((await d.query('select * from public.assessment_submissions')).rows.length,0);await assert.rejects(call('issue_certificate',[adult,student]));});
 for(const actor of [other,otherTutor])await as('authenticated',actor,async()=>assert.equal((await d.query('select * from public.certificates')).rows.length,0));
 await as('authenticated',student,async()=>{await assert.rejects(d.query('delete from public.certificates'));await assert.rejects(d.query("update public.assessment_results set score=100"));assert.equal(await call('my_learning_rank'),'Practitioner');assert.equal((await d.query('select * from public.certificates')).rows.length,1);await assert.rejects(call('revoke_certificate',[cert,'denied']));});
 await as('anon','',async()=>{await assert.rejects(call('verify_certificate',[cert]));await assert.rejects(d.query('select * from public.certificates'));});
 await d.exec('update hh_private.assessment_gate set verification_enabled=true');
 await as('authenticated',student,async()=>assert.equal(await call('verify_certificate',[cert]),'VALID'));
 await as('authenticated',root,()=>call('revoke_certificate',[cert,'Fixture correction']));
 await as('authenticated',student,async()=>assert.equal(await call('my_learning_rank'),'Foundation'));
 await as('authenticated',student,async()=>assert.equal(await call('verify_certificate',[cert]),'REVOKED'));
 // Batch 13: event-scoped team and solo registration, private flags and transactional scoring.
 const start=(await d.query("select (now()+interval '1 day')::text v")).rows[0].v,end=(await d.query("select (now()+interval '2 days')::text v")).rows[0].v;
 const eventArgs=[null,adult,'QA CTF','Synthetic educational event','CTF','TEAM',start,end,start,2,2];
 await as('authenticated',tutor,()=>assert.rejects(call('save_event',eventArgs)));
 await d.exec('update hh_private.event_gate set enabled=true');
 let event,challenge,entry;
 await as('authenticated',root,()=>d.query('insert into public.enrolments(class_id,student_id) values($1,$2)',[adult,other]));
 await as('authenticated',tutor,async()=>{
  event=await call('save_event',eventArgs);
  await assert.rejects(call('event_transition',[event,'PUBLISHED']));
  challenge=await call('create_challenge',[event,'Log puzzle','Find the synthetic clue','FORENSICS',100,20,'Look at the fictional record','HH{qa_synthetic_flag}']);
  await call('event_transition',[event,'PUBLISHED']);
  await assert.rejects(call('create_challenge',[event,'Changed','Denied','GENERAL',1,0,'','secret123']));
 });
 await as('authenticated',student,async()=>{
  assert.equal((await d.query('select * from public.challenges')).rows.length,0);
  await assert.rejects(d.query('select * from hh_private.challenge_keys'));
  await assert.rejects(call('ctf_scoreboard',[event]));
  entry=await call('register_event',[event,'Fixture team',null]);assert.equal(await call('register_event',[event,'Different alias',null]),entry);
  await assert.rejects(call('submit_ctf_flag',[request(5),challenge,'HH{qa_synthetic_flag}']));
 });
 await as('authenticated',other,async()=>assert.equal(await call('register_event',[event,'',entry]),entry));
 for(const actor of [guardian,otherTutor])await as('authenticated',actor,async()=>{assert.equal((await d.query('select * from public.events')).rows.length,0);await assert.rejects(call('register_event',[event,'Denied',null]));await assert.rejects(call('ctf_scoreboard',[event]));});
 await as('anon','',()=>assert.rejects(call('ctf_scoreboard',[event])));
 // Time advancement only in disposable database, not production.
 await d.query("update public.events set registration_closes_at=now()-interval '2 minutes',starts_at=now()-interval '1 minute' where id=$1",[event]);
 await as('authenticated',student,async()=>{
  assert.equal((await d.query('select * from public.challenges')).rows.length,1);
  assert.equal(await call('unlock_ctf_hint',[challenge]),'Look at the fictional record');
  assert.equal(await call('unlock_ctf_hint',[challenge]),'Look at the fictional record');
  assert.equal(await call('submit_ctf_flag',[request(5),challenge,'wrong']),'INCORRECT');
  assert.equal(await call('submit_ctf_flag',[request(6),challenge,'HH{qa_synthetic_flag}']),'CORRECT');
  assert.equal(await call('submit_ctf_flag',[request(6),challenge,'HH{qa_synthetic_flag}']),'CORRECT');
  assert.equal((await d.query('select * from public.my_ctf_progress($1)',[event])).rows[0].points_awarded,80);
  assert.equal((await d.query('select * from public.ctf_scoreboard($1)',[event])).rows[0].score,80);
  await assert.rejects(d.query("update public.challenges set points=1000"));
 });
 await as('authenticated',other,async()=>{
  assert.equal(await call('submit_ctf_flag',[request(7),challenge,'HH{qa_synthetic_flag}']),'ALREADY_SOLVED');
  assert.equal((await d.query('select * from public.ctf_scoreboard($1)',[event])).rows[0].score,80);
  assert.equal((await d.query('select * from public.event_registrations')).rows.length,1);
 });
 // Remaining user budget: two prior attempts, eight more allowed; ninth rejects.
 await as('authenticated',student,async()=>{
  for(let i=0;i<8;i++)assert.equal(await call('submit_ctf_flag',['50000000-0000-4000-8000-00000000000'+i,challenge,'wrong']),'ALREADY_SOLVED');
  await assert.rejects(call('submit_ctf_flag',['50000000-0000-4000-8000-000000000009',challenge,'wrong']));
  await assert.rejects(d.query('delete from public.ctf_entries'));
 });
 await as('authenticated',tutor,()=>call('event_transition',[event,'CANCELLED']));
 await as('authenticated',student,()=>assert.rejects(call('submit_ctf_flag',[request(8),challenge,'HH{qa_synthetic_flag}'])));
 // Batch 14 report/inbox assertions on actual populated fixture data.
 const begin=(await d.query("select ((now() at time zone 'Asia/Kuala_Lumpur')::date-30)::text as d")).rows[0].d;
 const reportEnd=(await d.query("select ((now() at time zone 'Asia/Kuala_Lumpur')::date+30)::text as d")).rows[0].d;
 const report=()=>call('report_rows',[begin,reportEnd,null,null,null,'day']);
 for(const actor of [student,tutor,guardian,other])await as('authenticated',actor,()=>assert.rejects(report()));
 await as('anon','',async()=>{await assert.rejects(report());await assert.rejects(d.query('select * from public.notifications'));});
 await as('authenticated',root,async()=>{
  const data=await report(), find=(label)=>data.find(r=>r.label===label&&r.period==='current');
  assert.equal(find('Verified manual receipts (sen)').value,1500);
  assert.ok(find('QA receipts only (sen)').value>0);
  assert.equal(find('Assessment submissions').value,4);
  assert.equal(find('Assessment passes').value,3);
  assert.equal(find('Certificates issued (not revoked)').value,0);
  assert.ok(find('Attendance rate (recorded marks)').denominator>=1);
  assert.equal(await call('sweep_notices')>=0,true);
  assert.equal(await call('sweep_notices'),0);
  await assert.rejects(call('report_rows',[reportEnd,begin,null,null,null,'day']));
  const scoped=await call('report_rows',[begin,reportEnd,'adult',adult,null,'month']);
  assert.equal(scoped.find(r=>r.label==='Verified manual receipts (sen)'&&r.period==='current').value,null);
 });
 let noticeId;
 await as('authenticated',student,async()=>{
  const notices=(await d.query('select * from public.notifications')).rows;assert.ok(notices.length>5);assert.ok(notices.every(n=>n.recipient_id===student));noticeId=notices[0].id;
  assert.equal(await call('mark_notice',[noticeId]),true);assert.equal(await call('mark_notice',[noticeId]),true);
  await assert.rejects(d.query("insert into public.notifications(recipient_id,kind,message,dedupe_key) values($1,'PAYMENT','fake','fake')",[student]));
  await assert.rejects(d.query("update public.notifications set message='fake'"));await assert.rejects(d.query('delete from public.notifications'));
  assert.equal(await call('set_notice_preferences',[false]),true);assert.equal((await d.query('select reminders from public.notification_preferences')).rows[0].reminders,false);
  await assert.rejects(call('sweep_notices'));await assert.rejects(call('enqueue_notice',[student,'PAYMENT','fake','fake']));
 });
 await as('authenticated',other,async()=>{assert.equal(await call('mark_notice',[noticeId]),false);assert.equal((await d.query('select * from public.notifications where id=$1',[noticeId])).rows.length,0);});
 await d.query("update public.profiles set account_status='SUSPENDED' where id=$1",[other]);
 await as('authenticated',admin,async()=>{await assert.rejects(call('qa_review_receipt',[receipt2,true,2000,'TEST-SUSPENDED','ineligible']));assert.equal((await row('invoices',otherInvoice)).status,'PENDING_VERIFICATION');assert.equal((await row('payment_receipts',receipt2)).status,'SUBMITTED');});

 // Production mode migration safety: verified manual payments may coexist with
 // separately enabled workspaces, but QA data and RPCs must be inaccessible.
 await d.exec("update hh_private.release_mode set mode='PRODUCTION'; update hh_private.manual_reconciliation_control set enabled=true; update hh_private.lab_gate set enabled=true; update hh_private.assessment_gate set enabled=true; update hh_private.event_gate set enabled=true");
 await as('authenticated',root,async()=>{
  assert.equal(await call('production_workspace_open'),true);
  assert.equal(await call('manual_reconciliation_open'),true);
  assert.equal(await call('lab_workspace_open'),true);
  assert.equal(await call('assessments_open'),true);
  assert.equal(await call('events_open'),true);
  assert.equal((await d.query('select * from public.invoices')).rows.length,0);
  const productionReports=await report();
  assert.equal(productionReports.filter(r=>r.section==='payment_status').length,0);
  assert.equal(productionReports.find(r=>r.label==='QA receipts only (sen)'&&r.period==='current').value,0);
  await assert.rejects(call('qa_prepare_qr',['FORBIDDEN','image/png']));
  await assert.rejects(call('qa_issue_invoice',[student,month]));
  await assert.rejects(call('qa_activate_qr',[qr]));
  await assert.rejects(d.query("update hh_private.release_mode set mode='QA'"));
 });
 await as('authenticated',student,async()=>{
  assert.equal((await d.query('select * from public.qa_membership_status')).rows.length,0);
  await assert.rejects(call('qa_reserve_receipt',[invoice,'image/png']));
 });
 await as('anon','',()=>assert.rejects(call('production_workspace_open')));

 // Live Stripe orders: no network or charges; service-only RPCs receive synthetic verified facts.
 const stripePrice='price_1UquDM3W3WRtjrtjXVu5odRh';
 const stripeMonth=month>='2027-01-01'?month:future;
 await as('service_role','',()=>assert.rejects(call('stripe_reserve',[other,stripeMonth,1500,stripePrice])));
 await d.query("select set_config('request.jwt.claim.sub',$1,false)",[root]);
 await d.exec("update hh_private.stripe_control set enabled=true; update public.membership_plans set price_sen=1500 where programme_slug='special-breaking-barriers-2027' and kind='MONTHLY'");
 await as('service_role','',()=>assert.rejects(call('stripe_reserve',[other,stripeMonth,1500,stripePrice]))); // suspended
 await d.query("update public.profiles set account_status='ACTIVE' where id=$1",[other]);
 await as('authenticated',other,async()=>{
  assert.equal(await call('stripe_checkout_open'),true);
  await assert.rejects(call('stripe_reserve',[other,stripeMonth,1500,stripePrice]));
  await assert.rejects(call('stripe_risk_event',['evt_fake','pi_fake','refund']));
 });
 await as('anon','',()=>assert.rejects(call('stripe_checkout_open')));
 await as('service_role','',async()=>{
  await assert.rejects(call('stripe_reserve',[other,stripeMonth,1,stripePrice]));
  await assert.rejects(call('stripe_reserve',[other,stripeMonth,1500,'price_wrong']));
 });
 let stripeOrder;
 await as('service_role','',async()=>{
  stripeOrder=await call('stripe_reserve',[other,stripeMonth,1500,stripePrice]);
  assert.equal((await call('stripe_reserve',[other,stripeMonth,1500,stripePrice])).id,stripeOrder.id);
  assert.equal(await call('stripe_bind',[stripeOrder.id,'cs_live_fixture']),true);
  await assert.rejects(call('stripe_session_event',['evt_wrong','cs_live_fixture','PAID',1,stripePrice,'pi_fixture',new Date().toISOString()]));
  assert.equal(await call('stripe_session_event',['evt_pending','cs_live_fixture','PENDING',1500,stripePrice,null,null]),true);
 });
 await as('authenticated',other,async()=>{
  const rows=(await d.query('select id,state,amount_sen from public.stripe_orders')).rows;
  assert.deepEqual(rows,[{id:stripeOrder.id,state:'PENDING',amount_sen:1500}]);
  await assert.rejects(d.query("update public.stripe_orders set state='PAID'"));
  await assert.rejects(d.query('select session_id from public.stripe_orders'));
 });
 await as('authenticated',student,async()=>assert.equal((await d.query('select id from public.stripe_orders')).rows.length,0));
 await as('authenticated',root,()=>assert.rejects(call('record_manual_payment',[other,stripeMonth,1500,today,'STRIPE-DUPLICATE'])));
 await as('service_role','',async()=>{
  const paid=['evt_paid','cs_live_fixture','PAID',1500,stripePrice,'pi_fixture',new Date().toISOString()];
  assert.equal(await call('stripe_session_event',paid),true);
  assert.equal(await call('stripe_session_event',paid),true);
  assert.equal(await call('stripe_session_event',['evt_late','cs_live_fixture','FAILED',1500,stripePrice,null,null]),true);
 });
 assert.equal((await row('stripe_orders',stripeOrder.id)).state,'PAID');
 assert.equal((await d.query("select hh_private.stripe_paid_at($1,$2,$3::date::timestamp at time zone 'Asia/Kuala_Lumpur') as allowed",[other,cohort,stripeMonth])).rows[0].allowed,true);
 await as('service_role','',()=>call('stripe_risk_event',['evt_refund','pi_fixture','refund']));
 assert.equal((await row('stripe_orders',stripeOrder.id)).state,'REVIEW');
 assert.equal((await d.query("select hh_private.stripe_paid_at($1,$2,$3::date::timestamp at time zone 'Asia/Kuala_Lumpur') as allowed",[other,cohort,stripeMonth])).rows[0].allowed,false);
 // Recurring invoice fixtures: no provider calls and no live charges.
 const subLearner='20000000-0000-4000-8000-000000000099';
 await d.query('insert into auth.users(id,email_confirmed_at,email) values($1,now(),$2)',[subLearner,subLearner+'@example.test']);
 await as('authenticated',root,()=>d.query("insert into public.learning_invitations(email,invited_role) values($1,'STUDENT')",[subLearner+'@example.test']));
 await as('authenticated',subLearner,()=>call('claim_learning_invitation',['STUDENT']));
 await as('authenticated',root,()=>call('assign_breaking_barriers_placement',[subLearner,cohort,0]));
 const recurringPrice='price_1UquEC3W3WRtjrtj2Z8OOjto';
 await as('service_role','',()=>assert.rejects(call('stripe_recurring_reserve',[subLearner,1500,recurringPrice])));
 await d.exec('update hh_private.stripe_recurring_control set enabled=true');
 await as('authenticated',subLearner,async()=>{
  assert.equal(await call('stripe_recurring_open'),true);
  await assert.rejects(call('stripe_recurring_reserve',[subLearner,1500,recurringPrice]));
 });
 let subscription;
 await as('service_role','',async()=>{
  await assert.rejects(call('stripe_recurring_reserve',[subLearner,1,recurringPrice]));
  subscription=await call('stripe_recurring_reserve',[subLearner,1500,recurringPrice]);
  assert.equal((await call('stripe_recurring_reserve',[subLearner,1500,recurringPrice])).id,subscription.id);
  assert.equal(await call('stripe_recurring_bind',[subscription.id,'cs_live_recurring']),true);
  assert.equal(await call('stripe_recurring_complete',[subscription.id,'cs_live_recurring','sub_fixture','cus_fixture','ACTIVE']),true);
  await assert.rejects(call('stripe_reserve',[subLearner,subscription.first_month,1500,stripePrice]));
 });
 await as('authenticated',root,()=>assert.rejects(call('record_manual_payment',[subLearner,subscription.first_month,1500,today,'RECURRING-DUPLICATE'])));
 await as('authenticated',other,async()=>assert.equal((await d.query('select id from public.stripe_subscriptions')).rows.length,0));
 await as('authenticated',subLearner,async()=>{
  assert.equal((await d.query('select id,state from public.stripe_subscriptions')).rows[0].state,'ACTIVE');
  await assert.rejects(d.query('select subscription_id from public.stripe_subscriptions'));
  await assert.rejects(d.query("update public.stripe_subscriptions set state='CANCELLED'"));
 });
 const renewalStart=new Date(subscription.first_month+'T00:00:00Z'),renewalEnd=new Date(renewalStart);renewalEnd.setUTCMonth(renewalEnd.getUTCMonth()+1);
 const paidArgs=['evt_recurring','sub_fixture','cus_fixture','in_fixture','pi_recurring',recurringPrice,1500,renewalStart.toISOString(),renewalEnd.toISOString(),new Date().toISOString()];
 await as('service_role','',async()=>{
  await assert.rejects(call('stripe_recurring_paid',paidArgs.map((x,i)=>i===6?1:x)));
  assert.equal(await call('stripe_recurring_paid',paidArgs),true);
  assert.equal(await call('stripe_recurring_paid',paidArgs),true);
  assert.equal(await call('stripe_recurring_sync',[subscription.id,'sub_fixture','cus_fixture','PAST_DUE']),true);
 });
 assert.equal((await d.query('select count(*)::int n from public.stripe_recurring_periods')).rows[0].n,1);
 assert.equal((await d.query('select hh_private.stripe_paid_at($1,$2,$3::timestamptz) allowed',[subLearner,cohort,renewalStart.toISOString()])).rows[0].allowed,true);
 await as('authenticated',other,async()=>assert.equal((await d.query('select id from public.stripe_recurring_periods')).rows.length,0));
 await as('service_role','',()=>call('stripe_risk_event',['evt_recurringRefund','pi_recurring','refund']));
 assert.equal((await d.query('select state from public.stripe_recurring_periods')).rows[0].state,'REVIEW');
 assert.equal((await d.query('select hh_private.stripe_paid_at($1,$2,$3::timestamptz) allowed',[subLearner,cohort,renewalStart.toISOString()])).rows[0].allowed,false);
 await as('service_role','',()=>call('stripe_recurring_sync',[subscription.id,'sub_fixture','cus_fixture','CANCELLED']));
 await as('authenticated',root,()=>assert.rejects(call('record_manual_payment',[subLearner,subscription.first_month,1500,today,'RECURRING-CANCELLED-REVIEW'])));
 await d.exec("update hh_private.release_mode set mode='LOCKED'");
 await as('authenticated',root,async()=>{
  assert.equal(await call('production_workspace_open'),false);
  assert.equal(await call('manual_reconciliation_open'),false);
  assert.equal(await call('lab_workspace_open'),false);
 });
 }finally{await d.close();}
});
