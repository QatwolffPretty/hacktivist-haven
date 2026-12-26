-- Batch 11: persisted, non-executing guided/challenge exercises; runtime disabled.
begin;
create table hh_private.lab_gate (singleton boolean primary key default true check(singleton), enabled boolean not null default false);
insert into hh_private.lab_gate default values;
alter table hh_private.lab_gate enable row level security;
revoke all on hh_private.lab_gate from public,anon,authenticated;
create function hh_private.labs_open() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select enabled from hh_private.lab_gate where singleton),false) and auth.uid() is not null and not hh_private.manual_reconciliation_open()
$$;
revoke all on function hh_private.labs_open() from public,anon,authenticated;
grant execute on function hh_private.labs_open() to authenticated;
create table public.lab_assignments (
 id uuid primary key default gen_random_uuid(), class_id uuid not null references public.classes(id),
 title text not null check(char_length(btrim(title)) between 1 and 150),
 kind text not null check(kind in ('GUIDED','CHALLENGE')),
 instructions text not null check(char_length(btrim(instructions)) between 1 and 8000),
 max_attempts int not null check(max_attempts between 1 and 10),
 published boolean not null default false, archived_at timestamptz, due_at timestamptz,
 revision int not null default 1 check(revision>0), created_by uuid not null references public.profiles(id),
 updated_at timestamptz not null default now(), unique(id,class_id)
);
create table public.lab_attempts (
 id uuid primary key default gen_random_uuid(), lab_id uuid not null, class_id uuid not null,
 student_id uuid not null references public.profiles(id), attempt_no int not null check(attempt_no between 1 and 10),
 status text not null default 'OPEN' check(status in ('OPEN','SUBMITTED','ABANDONED')),
 evidence text check(char_length(evidence)<=8000), created_at timestamptz not null default now(), submitted_at timestamptz,
 foreign key(lab_id,class_id) references public.lab_assignments(id,class_id),
 unique(lab_id,student_id,attempt_no),
 check((status='SUBMITTED' and submitted_at is not null and char_length(btrim(evidence))>0) or (status in ('OPEN','ABANDONED') and submitted_at is null and evidence is null))
);
create unique index lab_one_open on public.lab_attempts(lab_id,student_id) where status='OPEN';
create index lab_attempts_class_idx on public.lab_attempts(class_id,student_id);
create index lab_assignments_class_idx on public.lab_assignments(class_id);
create table public.lab_results (
 attempt_id uuid primary key references public.lab_attempts(id),
 outcome text not null check(outcome in ('COMPLETED','NEEDS_REVISION')),
 feedback text not null check(char_length(btrim(feedback)) between 1 and 2000),
 reviewed_by uuid not null references public.profiles(id), reviewed_at timestamptz not null default now()
);
-- Reserved for a future trusted provider. No application-side mutation or launch API.
create table public.runtime_instances (
 id uuid primary key default gen_random_uuid(), attempt_id uuid not null unique references public.lab_attempts(id),
 state text not null check(state in ('REQUESTED','PROVISIONING','READY','RUNNING','STOPPING','STOPPED','EXPIRED','FAILED')),
 provider_kind text not null check(provider_kind='ISOLATED'), expires_at timestamptz not null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), check(expires_at>created_at)
);
create table public.runtime_audit_events (
 id uuid primary key default gen_random_uuid(), instance_id uuid not null references public.runtime_instances(id),
 state text not null check(state in ('REQUESTED','PROVISIONING','READY','RUNNING','STOPPING','STOPPED','EXPIRED','FAILED')),
 created_at timestamptz not null default now()
);
create table public.lab_audit_events (
 id uuid primary key default gen_random_uuid(), class_id uuid not null references public.classes(id),
 lab_id uuid not null references public.lab_assignments(id), attempt_id uuid references public.lab_attempts(id),
 actor_id uuid not null references public.profiles(id), event text not null, created_at timestamptz not null default now()
);
create index lab_audit_class_idx on public.lab_audit_events(class_id,created_at desc);
alter table public.lab_assignments enable row level security;
alter table public.lab_attempts enable row level security;
alter table public.lab_results enable row level security;
alter table public.runtime_instances enable row level security;
alter table public.runtime_audit_events enable row level security;
alter table public.lab_audit_events enable row level security;
revoke all on public.lab_assignments, public.lab_attempts, public.lab_results, public.runtime_instances, public.runtime_audit_events, public.lab_audit_events from public,anon,authenticated;
grant select on public.lab_assignments,public.lab_attempts,public.lab_results,public.runtime_instances,public.lab_audit_events to authenticated;
create policy lab_staff on public.lab_assignments for select to authenticated using(hh_private.labs_open() and hh_private.can_manage_learning_class(class_id));
create policy lab_student on public.lab_assignments for select to authenticated using(hh_private.labs_open() and published and archived_at is null and hh_private.can_study_class(class_id));
create policy attempt_staff on public.lab_attempts for select to authenticated using(hh_private.labs_open() and hh_private.can_manage_learning_class(class_id));
create policy attempt_student on public.lab_attempts for select to authenticated using(hh_private.labs_open() and student_id=auth.uid() and hh_private.is_approved_student());
create policy result_read on public.lab_results for select to authenticated using(hh_private.labs_open() and exists(select 1 from public.lab_attempts a where a.id=lab_results.attempt_id and (hh_private.can_manage_learning_class(a.class_id) or (a.student_id=auth.uid() and hh_private.is_approved_student()))));
create policy runtime_read on public.runtime_instances for select to authenticated using(hh_private.labs_open() and exists(select 1 from public.lab_attempts a where a.id=runtime_instances.attempt_id and (hh_private.can_manage_learning_class(a.class_id) or (a.student_id=auth.uid() and hh_private.is_approved_student()))));
create policy lab_audit_staff on public.lab_audit_events for select to authenticated using(hh_private.labs_open() and hh_private.can_manage_learning_class(class_id));

create function hh_private.save_lab(p_class uuid,p_id uuid,p_expected int,p_title text,p_kind text,p_instructions text,p_max int,p_publish boolean,p_due timestamptz,p_archive boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare l public.lab_assignments%rowtype;
begin
 if not hh_private.labs_open() or not hh_private.can_manage_learning_class(p_class) then raise exception 'Denied' using errcode='42501'; end if;
 if p_expected is null or p_expected<0 or p_title is null or char_length(btrim(p_title)) not between 1 and 150 or p_kind is null or p_kind not in ('GUIDED','CHALLENGE') or p_instructions is null or char_length(btrim(p_instructions)) not between 1 and 8000 or p_max is null or p_max not between 1 and 10 or p_publish is null or p_archive is null or (p_due is not null and not isfinite(p_due)) then raise exception 'Invalid lab'; end if;
 if p_id is null then
  if p_expected<>0 or p_archive then raise exception 'Invalid new lab'; end if;
  insert into public.lab_assignments(class_id,title,kind,instructions,max_attempts,published,due_at,created_by) values(p_class,btrim(p_title),p_kind,btrim(p_instructions),p_max,p_publish,p_due,auth.uid()) returning * into l;
 else
  select * into l from public.lab_assignments where id=p_id and class_id=p_class for update;
  if not found or l.revision<>p_expected or l.archived_at is not null then raise exception 'Stale or missing lab'; end if;
  if p_archive then
   update public.lab_assignments set archived_at=now(),published=false,revision=revision+1,updated_at=now() where id=l.id returning * into l;
  else
   if exists(select 1 from public.lab_attempts where lab_id=l.id) then raise exception 'Lab with attempts is immutable; archive and create another'; end if;
   update public.lab_assignments set title=btrim(p_title),kind=p_kind,instructions=btrim(p_instructions),max_attempts=p_max,published=p_publish,due_at=p_due,revision=revision+1,updated_at=now() where id=l.id returning * into l;
  end if;
 end if;
 insert into public.lab_audit_events(class_id,lab_id,actor_id,event) values(p_class,l.id,auth.uid(),case when p_archive then 'ARCHIVED' when p_id is null then 'CREATED' else 'UPDATED' end);
 return l.id;
end $$;
create function hh_private.start_lab(p_lab uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare l public.lab_assignments%rowtype; a public.lab_attempts%rowtype; n int;
begin
 select * into l from public.lab_assignments where id=p_lab for update;
 if not found or not hh_private.labs_open() or not hh_private.is_approved_student() or not hh_private.can_study_class(l.class_id) or not l.published or l.archived_at is not null or (l.due_at is not null and l.due_at<=now()) then raise exception 'Lab unavailable' using errcode='42501'; end if;
 select * into a from public.lab_attempts where lab_id=p_lab and student_id=auth.uid() and status='OPEN';
 if found then return a.id; end if;
 if exists(select 1 from public.lab_attempts t join public.lab_results r on r.attempt_id=t.id where t.lab_id=p_lab and t.student_id=auth.uid() and r.outcome='COMPLETED') then raise exception 'Already completed'; end if;
 if exists(select 1 from public.lab_attempts t where t.lab_id=p_lab and t.student_id=auth.uid() and t.status='SUBMITTED' and not exists(select 1 from public.lab_results r where r.attempt_id=t.id)) then raise exception 'Review pending'; end if;
 select coalesce(max(attempt_no),0)+1 into n from public.lab_attempts where lab_id=p_lab and student_id=auth.uid();
 if n>l.max_attempts then raise exception 'Attempt limit'; end if;
 insert into public.lab_attempts(lab_id,class_id,student_id,attempt_no) values(p_lab,l.class_id,auth.uid(),n) returning * into a;
 insert into public.lab_audit_events(class_id,lab_id,attempt_id,actor_id,event) values(l.class_id,l.id,a.id,auth.uid(),'ATTEMPT_STARTED');
 return a.id;
end $$;
create function hh_private.submit_lab(p_attempt uuid,p_evidence text,p_abandon boolean) returns boolean language plpgsql security definer set search_path='' as $$
declare a public.lab_attempts%rowtype; l public.lab_assignments%rowtype;
begin
 -- Lock in the same order as start/archive.
 select * into a from public.lab_attempts where id=p_attempt;
 if not found or a.student_id<>auth.uid() or not hh_private.labs_open() or not hh_private.is_approved_student() then raise exception 'Denied' using errcode='42501'; end if;
 select * into l from public.lab_assignments where id=a.lab_id for update;
 select * into a from public.lab_attempts where id=p_attempt for update;
 if a.status<>'OPEN' then return (a.status='ABANDONED' and p_abandon is true) or (a.status='SUBMITTED' and p_abandon is false and a.evidence=btrim(p_evidence)); end if;
 if p_abandon is null then raise exception 'Invalid action'; end if;
 if not p_abandon and (not hh_private.can_study_class(l.class_id) or not l.published or l.archived_at is not null or (l.due_at is not null and l.due_at<=now()) or p_evidence is null or char_length(btrim(p_evidence)) not between 1 and 8000) then raise exception 'Invalid or unavailable submission'; end if;
 update public.lab_attempts set status=case when p_abandon then 'ABANDONED' else 'SUBMITTED' end,evidence=case when p_abandon then null else btrim(p_evidence) end,submitted_at=case when p_abandon then null else now() end where id=a.id;
 insert into public.lab_audit_events(class_id,lab_id,attempt_id,actor_id,event) values(l.class_id,l.id,a.id,auth.uid(),case when p_abandon then 'ATTEMPT_ABANDONED' else 'SUBMITTED' end);
 return true;
end $$;
create function hh_private.review_lab(p_attempt uuid,p_outcome text,p_feedback text) returns boolean language plpgsql security definer set search_path='' as $$
declare a public.lab_attempts%rowtype; r public.lab_results%rowtype;
begin
 select * into a from public.lab_attempts where id=p_attempt for update;
 if not found or not hh_private.labs_open() or not hh_private.can_manage_learning_class(a.class_id) or a.student_id=auth.uid() then raise exception 'Denied' using errcode='42501'; end if;
 if a.status<>'SUBMITTED' or p_outcome is null or p_outcome not in ('COMPLETED','NEEDS_REVISION') or p_feedback is null or char_length(btrim(p_feedback)) not between 1 and 2000 then raise exception 'Invalid review'; end if;
 select * into r from public.lab_results where attempt_id=a.id;
 if found then return r.outcome=p_outcome and r.feedback=btrim(p_feedback) and r.reviewed_by=auth.uid(); end if;
 insert into public.lab_results(attempt_id,outcome,feedback,reviewed_by) values(a.id,p_outcome,btrim(p_feedback),auth.uid());
 insert into public.lab_audit_events(class_id,lab_id,attempt_id,actor_id,event) values(a.class_id,a.lab_id,a.id,auth.uid(),'REVIEWED');
 return true;
end $$;
revoke all on function hh_private.save_lab(uuid,uuid,int,text,text,text,int,boolean,timestamptz,boolean) from public,anon,authenticated;
grant execute on function hh_private.save_lab(uuid,uuid,int,text,text,text,int,boolean,timestamptz,boolean) to authenticated;
create function public.save_lab(p_class uuid,p_id uuid,p_expected int,p_title text,p_kind text,p_instructions text,p_max int,p_publish boolean,p_due timestamptz,p_archive boolean) returns uuid language sql security invoker set search_path='' as $$ select hh_private.save_lab(p_class,p_id,p_expected,p_title,p_kind,p_instructions,p_max,p_publish,p_due,p_archive) $$;
revoke all on function public.save_lab(uuid,uuid,int,text,text,text,int,boolean,timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.save_lab(uuid,uuid,int,text,text,text,int,boolean,timestamptz,boolean) to authenticated;
revoke all on function hh_private.start_lab(uuid) from public,anon,authenticated;
grant execute on function hh_private.start_lab(uuid) to authenticated;
create function public.start_lab(p_lab uuid) returns uuid language sql security invoker set search_path='' as $$ select hh_private.start_lab(p_lab) $$;
revoke all on function public.start_lab(uuid) from public,anon,authenticated;
grant execute on function public.start_lab(uuid) to authenticated;
revoke all on function hh_private.submit_lab(uuid,text,boolean) from public,anon,authenticated;
grant execute on function hh_private.submit_lab(uuid,text,boolean) to authenticated;
create function public.submit_lab(p_attempt uuid,p_evidence text,p_abandon boolean) returns boolean language sql security invoker set search_path='' as $$ select hh_private.submit_lab(p_attempt,p_evidence,p_abandon) $$;
revoke all on function public.submit_lab(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.submit_lab(uuid,text,boolean) to authenticated;
revoke all on function hh_private.review_lab(uuid,text,text) from public,anon,authenticated;
grant execute on function hh_private.review_lab(uuid,text,text) to authenticated;
create function public.review_lab(p_attempt uuid,p_outcome text,p_feedback text) returns boolean language sql security invoker set search_path='' as $$ select hh_private.review_lab(p_attempt,p_outcome,p_feedback) $$;
revoke all on function public.review_lab(uuid,text,text) from public,anon,authenticated;
grant execute on function public.review_lab(uuid,text,text) to authenticated;
create function public.lab_workspace_open() returns boolean language sql stable security invoker set search_path='' as $$ select hh_private.labs_open() $$;
revoke all on function public.lab_workspace_open() from public,anon,authenticated;
grant execute on function public.lab_workspace_open() to authenticated;
commit;
