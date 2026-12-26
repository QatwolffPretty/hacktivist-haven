-- Batch 12: assessment results, certificate eligibility and learning rank.
begin;
create table hh_private.assessment_gate(singleton boolean primary key default true check(singleton),enabled boolean not null default false,verification_enabled boolean not null default false);
insert into hh_private.assessment_gate default values;
alter table hh_private.assessment_gate enable row level security;
revoke all on hh_private.assessment_gate from public,anon,authenticated;
create function hh_private.assessments_open() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and not hh_private.manual_reconciliation_open() and coalesce((select enabled from hh_private.assessment_gate where singleton),false)
$$;
revoke all on function hh_private.assessments_open() from public,anon,authenticated;
grant execute on function hh_private.assessments_open() to authenticated;
create table public.assessments(
 id uuid primary key default gen_random_uuid(), class_id uuid not null references public.classes(id),
 title text not null check(char_length(btrim(title)) between 1 and 150), instructions text not null check(char_length(btrim(instructions)) between 1 and 8000),
 mode text not null check(mode in ('AUTOMATIC','MANUAL','HYBRID')), pass_score int not null check(pass_score between 1 and 100),
 max_attempts int not null check(max_attempts between 1 and 10), mandatory boolean not null,
 published boolean not null, created_by uuid not null references public.profiles(id), created_at timestamptz not null default now(), unique(id,class_id)
);
create table hh_private.assessment_keys(assessment_id uuid primary key references public.assessments(id),answer text not null check(char_length(answer) between 1 and 500));
alter table hh_private.assessment_keys enable row level security;
revoke all on hh_private.assessment_keys from public,anon,authenticated;
create table public.assessment_submissions(
 id uuid primary key, assessment_id uuid not null, class_id uuid not null, student_id uuid not null references public.profiles(id),
 attempt_no int not null check(attempt_no between 1 and 10), answer text not null check(char_length(answer)<=500), evidence text not null check(char_length(evidence)<=8000),
 submitted_at timestamptz not null default now(), foreign key(assessment_id,class_id) references public.assessments(id,class_id),unique(assessment_id,student_id,attempt_no)
);
create table public.assessment_results(
 submission_id uuid primary key references public.assessment_submissions(id),
 score int not null check(score between 0 and 100), passed boolean not null,
 feedback text not null check(char_length(feedback)<=2000), reviewed_by uuid references public.profiles(id), reviewed_at timestamptz not null default now()
);
create table public.certificate_rules(
 class_id uuid primary key references public.classes(id), attendance_percent int not null check(attendance_percent between 1 and 100),
 progress_percent int not null check(progress_percent between 1 and 100), updated_by uuid not null references public.profiles(id), updated_at timestamptz not null default now()
);
create table public.certificates(
 id uuid primary key default gen_random_uuid(), class_id uuid not null references public.classes(id), student_id uuid not null references public.profiles(id),
 title text not null, issued_at timestamptz not null default now(), issued_by uuid not null references public.profiles(id),
 attendance_percent int not null, progress_percent int not null, mandatory_passed int not null, mandatory_required int not null,
 required_attendance int not null, required_progress int not null,
 revoked_at timestamptz, revoked_by uuid references public.profiles(id), revoke_reason text,
 check((revoked_at is null and revoked_by is null and revoke_reason is null) or (revoked_at is not null and revoked_by is not null and char_length(btrim(revoke_reason)) between 1 and 500))
);
create unique index certificates_one_active on public.certificates(class_id,student_id) where revoked_at is null;
create index assessments_class_idx on public.assessments(class_id);
create index assessment_submissions_class_idx on public.assessment_submissions(class_id,student_id);
create index certificates_student_idx on public.certificates(student_id);
create table public.assessment_audit(
 id uuid primary key default gen_random_uuid(),class_id uuid not null references public.classes(id), actor_id uuid not null references public.profiles(id),event text not null,
 subject_id uuid not null, created_at timestamptz not null default now()
);
create index assessment_audit_class_idx on public.assessment_audit(class_id,created_at);
create function hh_private.linked_guardian(p_student uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.guardian_relationships g join public.profiles p on p.id=g.guardian_id join auth.users u on u.id=p.id join public.user_roles r on r.user_id=p.id and r.role='GUARDIAN'
 where g.student_id=p_student and g.guardian_id=auth.uid() and g.revoked_at is null and p.account_status='ACTIVE' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) and hh_private.active_student(p_student))
$$;
revoke all on function hh_private.linked_guardian(uuid) from public,anon,authenticated;
grant execute on function hh_private.linked_guardian(uuid) to authenticated;
alter table public.assessments enable row level security;
revoke all on public.assessments from public,anon,authenticated;
grant select on public.assessments to authenticated;
alter table public.assessment_submissions enable row level security;
revoke all on public.assessment_submissions from public,anon,authenticated;
grant select on public.assessment_submissions to authenticated;
alter table public.assessment_results enable row level security;
revoke all on public.assessment_results from public,anon,authenticated;
grant select on public.assessment_results to authenticated;
alter table public.certificate_rules enable row level security;
revoke all on public.certificate_rules from public,anon,authenticated;
grant select on public.certificate_rules to authenticated;
alter table public.certificates enable row level security;
revoke all on public.certificates from public,anon,authenticated;
grant select on public.certificates to authenticated;
alter table public.assessment_audit enable row level security;
revoke all on public.assessment_audit from public,anon,authenticated;
grant select on public.assessment_audit to authenticated;
create policy assessment_read on public.assessments for select to authenticated using(hh_private.assessments_open() and (hh_private.can_manage_learning_class(class_id) or (published and hh_private.can_study_class(class_id))));
create policy submission_read on public.assessment_submissions for select to authenticated using(hh_private.assessments_open() and (hh_private.can_manage_learning_class(class_id) or (student_id=auth.uid() and hh_private.is_approved_student())));
create policy result_read on public.assessment_results for select to authenticated using(hh_private.assessments_open() and exists(select 1 from public.assessment_submissions s where s.id=submission_id and (hh_private.can_manage_learning_class(s.class_id) or (s.student_id=auth.uid() and hh_private.is_approved_student()))));
create policy rule_read on public.certificate_rules for select to authenticated using(hh_private.assessments_open() and (hh_private.can_manage_learning_class(class_id) or hh_private.can_study_class(class_id)));
create policy cert_read on public.certificates for select to authenticated using(hh_private.assessments_open() and (hh_private.can_manage_learning_class(class_id) or (student_id=auth.uid() and hh_private.is_approved_student()) or hh_private.linked_guardian(student_id)));
create policy audit_read on public.assessment_audit for select to authenticated using(hh_private.assessments_open() and hh_private.can_manage_learning_class(class_id));
create function hh_private.create_assessment(p_class uuid,p_title text,p_instructions text,p_mode text,p_pass int,p_max int,p_mandatory boolean,p_answer text) returns uuid language plpgsql security definer set search_path='' as $$
declare a uuid;
begin
 if not hh_private.assessments_open() or not hh_private.can_manage_learning_class(p_class) then raise exception 'Denied' using errcode='42501'; end if;
 perform 1 from public.classes where id=p_class for update;
 if not found then raise exception 'Missing class'; end if;
 if p_mode is null or (p_mode in ('AUTOMATIC','HYBRID') and (p_answer is null or char_length(btrim(p_answer)) not between 1 and 500)) then raise exception 'Answer required'; end if;
 insert into public.assessments(class_id,title,instructions,mode,pass_score,max_attempts,mandatory,published,created_by)
 values(p_class,btrim(p_title),btrim(p_instructions),p_mode,p_pass,p_max,p_mandatory,false,auth.uid()) returning id into a;
 if p_mode<>'MANUAL' then insert into hh_private.assessment_keys values(a,lower(btrim(p_answer))); end if;
 insert into public.assessment_audit(class_id,actor_id,event,subject_id) values(p_class,auth.uid(),'ASSESSMENT_CREATED',a);
 return a;
end $$;
create function hh_private.publish_assessment(p_id uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare a public.assessments%rowtype;
begin
 select * into a from public.assessments where id=p_id;
 if not found or not hh_private.assessments_open() or not hh_private.can_manage_learning_class(a.class_id) then raise exception 'Denied' using errcode='42501'; end if;
 perform 1 from public.classes where id=a.class_id for update;
 update public.assessments set published=true where id=p_id and not published;
 if found then insert into public.assessment_audit(class_id,actor_id,event,subject_id) values(a.class_id,auth.uid(),'ASSESSMENT_PUBLISHED',p_id); end if;
 return true;
end $$;
create function hh_private.submit_assessment(p_id uuid,p_assessment uuid,p_answer text,p_evidence text) returns uuid language plpgsql security definer set search_path='' as $$
declare a public.assessments%rowtype; s public.assessment_submissions%rowtype; n int; score int;
begin
 select * into a from public.assessments where id=p_assessment for update;
 if not found or not hh_private.assessments_open() or not hh_private.is_approved_student() or not hh_private.can_study_class(a.class_id) or not a.published then raise exception 'Denied' using errcode='42501'; end if;
 if p_id is null or p_answer is null or p_evidence is null or char_length(p_answer)>500 or char_length(p_evidence)>8000 or (a.mode<>'MANUAL' and btrim(p_answer)='') or (a.mode<>'AUTOMATIC' and btrim(p_evidence)='') then raise exception 'Invalid submission'; end if;
 select * into s from public.assessment_submissions where id=p_id;
 if found then
  if s.student_id=auth.uid() and s.assessment_id=a.id and s.answer=btrim(p_answer) and s.evidence=btrim(p_evidence) then return s.id; end if;
  raise exception 'Invalid retry';
 end if;
 if exists(select 1 from public.assessment_submissions t left join public.assessment_results r on r.submission_id=t.id where t.assessment_id=a.id and t.student_id=auth.uid() and (r.passed or r.submission_id is null)) then raise exception 'Passed or review pending'; end if;
 select coalesce(max(attempt_no),0)+1 into n from public.assessment_submissions where assessment_id=a.id and student_id=auth.uid();
 if n>a.max_attempts then raise exception 'Attempt limit'; end if;
 insert into public.assessment_submissions(id,assessment_id,class_id,student_id,attempt_no,answer,evidence) values(p_id,a.id,a.class_id,auth.uid(),n,btrim(p_answer),btrim(p_evidence));
 if a.mode='AUTOMATIC' then
  select case when answer=lower(btrim(p_answer)) then 100 else 0 end into score from hh_private.assessment_keys where assessment_id=a.id;
  insert into public.assessment_results(submission_id,score,passed,feedback) values(p_id,score,score>=a.pass_score,'Automatic exact-answer check.');
 end if;
 insert into public.assessment_audit(class_id,actor_id,event,subject_id) values(a.class_id,auth.uid(),'SUBMITTED',p_id);
 return p_id;
end $$;
create function hh_private.review_assessment(p_submission uuid,p_score int,p_feedback text) returns boolean language plpgsql security definer set search_path='' as $$
declare s public.assessment_submissions%rowtype; a public.assessments%rowtype; score int; r public.assessment_results%rowtype;
begin
 select * into s from public.assessment_submissions where id=p_submission for update;
 if not found or not hh_private.assessments_open() or not hh_private.can_manage_learning_class(s.class_id) or s.student_id=auth.uid() then raise exception 'Denied' using errcode='42501'; end if;
 select * into a from public.assessments where id=s.assessment_id;
 if p_score is null or p_score not between 0 and 100 or p_feedback is null or char_length(btrim(p_feedback)) not between 1 and 2000 or a.mode='AUTOMATIC' then raise exception 'Invalid review'; end if;
 score=p_score;
 if a.mode='HYBRID' then select (p_score+case when answer=lower(s.answer) then 100 else 0 end)/2 into score from hh_private.assessment_keys where assessment_id=a.id; end if;
 select * into r from public.assessment_results where submission_id=s.id;
 if found then return r.score=score and r.feedback=btrim(p_feedback) and r.reviewed_by=auth.uid(); end if;
 insert into public.assessment_results values(s.id,score,score>=a.pass_score,btrim(p_feedback),auth.uid(),now());
 insert into public.assessment_audit(class_id,actor_id,event,subject_id) values(a.class_id,auth.uid(),'REVIEWED',s.id);
 return true;
end $$;
create function hh_private.set_certificate_rule(p_class uuid,p_attendance int,p_progress int) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not hh_private.assessments_open() or not hh_private.is_active_super_admin() then raise exception 'Denied' using errcode='42501'; end if;
 perform 1 from public.classes where id=p_class for update;
 if not found then raise exception 'Missing class'; end if;
 insert into public.certificate_rules values(p_class,p_attendance,p_progress,auth.uid(),now()) on conflict(class_id) do update set attendance_percent=excluded.attendance_percent,progress_percent=excluded.progress_percent,updated_by=auth.uid(),updated_at=now();
 insert into public.assessment_audit(class_id,actor_id,event,subject_id) values(p_class,auth.uid(),'RULE_UPDATED',p_class);
 return true;
end $$;
-- One consistent statement computes requirements, with all noncancelled sessions as denominator.
create function hh_private.certificate_eligibility(p_class uuid,p_student uuid) returns table(eligible boolean,attendance int,progress int,required_count int,passed_count int,required_attendance int,required_progress int) language plpgsql stable security definer set search_path='' as $$
begin
 if not hh_private.assessments_open() or not (hh_private.can_manage_learning_class(p_class) or (p_student=auth.uid() and hh_private.is_approved_student()) or hh_private.linked_guardian(p_student)) then raise exception 'Denied' using errcode='42501'; end if;
 -- Do not disclose arbitrary class metadata to a learner without their actual enrolment.
 if not exists(select 1 from public.enrolments e where e.class_id=p_class and e.student_id=p_student) then return; end if;
 return query with counts as (
 select count(*)::int total,count(*) filter(where a.status in ('PRESENT','LATE') and s.ends_at<=now())::int present,count(*) filter(where s.ends_at>now())::int future
 from public.sessions s left join public.attendance a on a.session_id=s.id and a.student_id=p_student where s.class_id=p_class and s.cancelled_at is null
 ), grading as (
 select count(*)::int required,count(*) filter(where exists(select 1 from public.assessment_submissions sub join public.assessment_results res on res.submission_id=sub.id where sub.assessment_id=a.id and sub.student_id=p_student and res.passed))::int passed
 from public.assessments a where a.class_id=p_class and a.mandatory and a.published
 ), metrics as (
 select case when c.total>0 then c.present*100/c.total else 0 end att,coalesce((select pr.progress_percent from public.progress_records pr where pr.class_id=p_class and pr.student_id=p_student order by revision desc limit 1),0) prog,c.total,c.future,g.required,g.passed
 from counts c cross join grading g
 )
 select hh_private.active_student(p_student) and m.total>0 and m.future=0 and m.required>0 and m.required=m.passed and m.att>=r.attendance_percent and m.prog>=r.progress_percent,m.att,m.prog,m.required,m.passed,r.attendance_percent,r.progress_percent
 from metrics m join public.certificate_rules r on r.class_id=p_class;
end $$;
create function hh_private.issue_certificate(p_class uuid,p_student uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare e record; c uuid; t text;
begin
 if not hh_private.assessments_open() or not hh_private.is_active_super_admin() or p_student=auth.uid() then raise exception 'Denied' using errcode='42501'; end if;
 select title into t from public.classes where id=p_class for update;
 if not found then raise exception 'Missing class'; end if;
 select id into c from public.certificates where class_id=p_class and student_id=p_student and revoked_at is null;
 if found then return c; end if;
 select * into e from hh_private.certificate_eligibility(p_class,p_student);
 if not found or e.eligible is distinct from true then raise exception 'Requirements incomplete'; end if;
 insert into public.certificates(class_id,student_id,title,issued_by,attendance_percent,progress_percent,mandatory_passed,mandatory_required,required_attendance,required_progress)
 values(p_class,p_student,t,auth.uid(),e.attendance,e.progress,e.passed_count,e.required_count,e.required_attendance,e.required_progress) returning id into c;
 insert into public.assessment_audit(class_id,actor_id,event,subject_id) values(p_class,auth.uid(),'CERTIFICATE_ISSUED',c);
 return c;
end $$;
create function hh_private.revoke_certificate(p_id uuid,p_reason text) returns boolean language plpgsql security definer set search_path='' as $$
declare c public.certificates%rowtype;
begin
 if not hh_private.assessments_open() or not hh_private.is_active_super_admin() or p_reason is null or char_length(btrim(p_reason)) not between 1 and 500 then raise exception 'Denied' using errcode='42501'; end if;
 select * into c from public.certificates where id=p_id for update;
 if not found then return false; end if;
 if c.revoked_at is not null then return c.revoke_reason=btrim(p_reason) and c.revoked_by=auth.uid(); end if;
 update public.certificates set revoked_at=now(),revoked_by=auth.uid(),revoke_reason=btrim(p_reason) where id=p_id;
 insert into public.assessment_audit(class_id,actor_id,event,subject_id) values(c.class_id,auth.uid(),'CERTIFICATE_REVOKED',c.id);
 return true;
end $$;
create function hh_private.my_learning_rank() returns text language sql stable security definer set search_path='' as $$
 select case when not hh_private.assessments_open() or not hh_private.is_approved_student() then 'Foundation' else (select case when count(*)>=3 then 'Specialist' when count(*)=2 then 'Advanced' when count(*)=1 then 'Practitioner' else 'Foundation' end from public.certificates where student_id=auth.uid() and revoked_at is null) end
$$;
-- Signed-in QA verification only: status, no identity, title, dates or listing. Anonymous release deferred.
create function hh_private.verify_certificate(p_code uuid) returns text language sql stable security definer set search_path='' as $$
 select case when not coalesce((select enabled and verification_enabled from hh_private.assessment_gate where singleton),false) or hh_private.manual_reconciliation_open() then 'UNAVAILABLE' else coalesce((select case when revoked_at is null then 'VALID' else 'REVOKED' end from public.certificates where id=p_code),'NOT_FOUND') end
$$;
revoke all on function hh_private.assessments_open() from public,anon,authenticated;
grant execute on function hh_private.assessments_open() to authenticated;
create function public.assessments_open() returns boolean language sql security invoker set search_path='' as $$ select hh_private.assessments_open() $$;
revoke all on function public.assessments_open() from public,anon,authenticated;
grant execute on function public.assessments_open() to authenticated;
revoke all on function hh_private.create_assessment(uuid,text,text,text,int,int,boolean,text) from public,anon,authenticated;
grant execute on function hh_private.create_assessment(uuid,text,text,text,int,int,boolean,text) to authenticated;
create function public.create_assessment(p_class uuid,p_title text,p_instructions text,p_mode text,p_pass int,p_max int,p_mandatory boolean,p_answer text) returns uuid language sql security invoker set search_path='' as $$ select hh_private.create_assessment(p_class,p_title,p_instructions,p_mode,p_pass,p_max,p_mandatory,p_answer) $$;
revoke all on function public.create_assessment(uuid,text,text,text,int,int,boolean,text) from public,anon,authenticated;
grant execute on function public.create_assessment(uuid,text,text,text,int,int,boolean,text) to authenticated;
revoke all on function hh_private.publish_assessment(uuid) from public,anon,authenticated;
grant execute on function hh_private.publish_assessment(uuid) to authenticated;
create function public.publish_assessment(p_id uuid) returns boolean language sql security invoker set search_path='' as $$ select hh_private.publish_assessment(p_id) $$;
revoke all on function public.publish_assessment(uuid) from public,anon,authenticated;
grant execute on function public.publish_assessment(uuid) to authenticated;
revoke all on function hh_private.submit_assessment(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function hh_private.submit_assessment(uuid,uuid,text,text) to authenticated;
create function public.submit_assessment(p_id uuid,p_assessment uuid,p_answer text,p_evidence text) returns uuid language sql security invoker set search_path='' as $$ select hh_private.submit_assessment(p_id,p_assessment,p_answer,p_evidence) $$;
revoke all on function public.submit_assessment(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.submit_assessment(uuid,uuid,text,text) to authenticated;
revoke all on function hh_private.review_assessment(uuid,int,text) from public,anon,authenticated;
grant execute on function hh_private.review_assessment(uuid,int,text) to authenticated;
create function public.review_assessment(p_submission uuid,p_score int,p_feedback text) returns boolean language sql security invoker set search_path='' as $$ select hh_private.review_assessment(p_submission,p_score,p_feedback) $$;
revoke all on function public.review_assessment(uuid,int,text) from public,anon,authenticated;
grant execute on function public.review_assessment(uuid,int,text) to authenticated;
revoke all on function hh_private.set_certificate_rule(uuid,int,int) from public,anon,authenticated;
grant execute on function hh_private.set_certificate_rule(uuid,int,int) to authenticated;
create function public.set_certificate_rule(p_class uuid,p_attendance int,p_progress int) returns boolean language sql security invoker set search_path='' as $$ select hh_private.set_certificate_rule(p_class,p_attendance,p_progress) $$;
revoke all on function public.set_certificate_rule(uuid,int,int) from public,anon,authenticated;
grant execute on function public.set_certificate_rule(uuid,int,int) to authenticated;
revoke all on function hh_private.certificate_eligibility(uuid,uuid) from public,anon,authenticated;
grant execute on function hh_private.certificate_eligibility(uuid,uuid) to authenticated;
create function public.certificate_eligibility(p_class uuid,p_student uuid) returns table(eligible boolean,attendance int,progress int,required_count int,passed_count int,required_attendance int,required_progress int) language sql security invoker set search_path='' as $$ select * from hh_private.certificate_eligibility(p_class,p_student) $$;
revoke all on function public.certificate_eligibility(uuid,uuid) from public,anon,authenticated;
grant execute on function public.certificate_eligibility(uuid,uuid) to authenticated;
revoke all on function hh_private.issue_certificate(uuid,uuid) from public,anon,authenticated;
grant execute on function hh_private.issue_certificate(uuid,uuid) to authenticated;
create function public.issue_certificate(p_class uuid,p_student uuid) returns uuid language sql security invoker set search_path='' as $$ select hh_private.issue_certificate(p_class,p_student) $$;
revoke all on function public.issue_certificate(uuid,uuid) from public,anon,authenticated;
grant execute on function public.issue_certificate(uuid,uuid) to authenticated;
revoke all on function hh_private.revoke_certificate(uuid,text) from public,anon,authenticated;
grant execute on function hh_private.revoke_certificate(uuid,text) to authenticated;
create function public.revoke_certificate(p_id uuid,p_reason text) returns boolean language sql security invoker set search_path='' as $$ select hh_private.revoke_certificate(p_id,p_reason) $$;
revoke all on function public.revoke_certificate(uuid,text) from public,anon,authenticated;
grant execute on function public.revoke_certificate(uuid,text) to authenticated;
revoke all on function hh_private.my_learning_rank() from public,anon,authenticated;
grant execute on function hh_private.my_learning_rank() to authenticated;
create function public.my_learning_rank() returns text language sql security invoker set search_path='' as $$ select hh_private.my_learning_rank() $$;
revoke all on function public.my_learning_rank() from public,anon,authenticated;
grant execute on function public.my_learning_rank() to authenticated;
revoke all on function hh_private.verify_certificate(uuid) from public,anon,authenticated;
grant execute on function hh_private.verify_certificate(uuid) to authenticated;
create function public.verify_certificate(p_code uuid) returns text language sql security invoker set search_path='' as $$ select hh_private.verify_certificate(p_code) $$;
revoke all on function public.verify_certificate(uuid) from public,anon,authenticated;
grant execute on function public.verify_certificate(uuid) to authenticated;
commit;
