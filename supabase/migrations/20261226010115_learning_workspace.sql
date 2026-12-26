-- Batch 10: class syllabus, private PDFs, verified completion and guardian summaries.
begin;
create function hh_private.active_student(p_student uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.learner_admissions a join public.profiles p on p.id=a.student_id
 join auth.users u on u.id=p.id join public.user_roles r on r.user_id=p.id and r.role='STUDENT'
 where p.id=p_student and p.account_status='ACTIVE' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false))
$$;
revoke all on function hh_private.active_student(uuid) from public,anon,authenticated;
-- Paid class eligibility is independent of attendance history. This private helper is only invoked by trusted functions.
create function hh_private.paid_class_at(p_student uuid,p_class uuid,p_time timestamptz) returns boolean language sql stable security definer set search_path='' as $$
 select hh_private.active_student(p_student) and exists(select 1 from public.breaking_barriers_placements b
 join public.classes c on c.id=b.class_id where b.student_id=p_student and c.id=p_class and c.programme_slug='special-breaking-barriers-2027'
 and (case when hh_private.manual_reconciliation_open() then exists(select 1 from public.manual_payment_records m
 join public.membership_plans p on p.id=m.plan_id where m.student_id=b.student_id and m.voided_at is null and p.programme_slug=c.programme_slug and p.kind='MONTHLY'
 and p_time>=m.billing_month::timestamp at time zone 'Asia/Kuala_Lumpur' and p_time<(m.billing_month+interval '1 month') at time zone 'Asia/Kuala_Lumpur')
 else exists(select 1 from public.qa_memberships m join public.invoices i on i.id=m.invoice_id join public.membership_plans p on p.id=i.plan_id
 where i.student_id=b.student_id and i.status='PAID' and i.method='DUITNOW_QA' and p.programme_slug=c.programme_slug and p.kind='MONTHLY'
 and p_time>=m.starts_at and p_time<m.ends_at and m.activated_at<=now()) end))
$$;
revoke all on function hh_private.paid_class_at(uuid,uuid,timestamptz) from public,anon,authenticated;
-- Explicit administrative enrolment after payment; seat allocator serializes capacity.
create or replace function hh_private.allocate_enrolment_seat() returns trigger language plpgsql security definer set search_path='' as $$
declare c public.classes%rowtype;
begin
 if not hh_private.is_active_administrator() then raise exception 'Administrator required' using errcode='42501'; end if;
 select * into c from public.classes where id=new.class_id for update;
 if c.capacity is null or not hh_private.active_student(new.student_id) or not
 ((c.programme_slug='adult' and c.manual_enrolment_allowed) or hh_private.paid_class_at(new.student_id,c.id,now()))
 then raise exception 'Eligible learner, paid placement or manual adult class required' using errcode='23514'; end if;
 select slot into new.seat_no from generate_series(1,c.capacity) slot where not exists
 (select 1 from public.enrolments e where e.class_id=c.id and e.seat_no=slot) order by slot limit 1;
 if new.seat_no is null then raise exception 'Class capacity reached' using errcode='23514'; end if;
 return new;
end $$;
-- Permanent paid enrolments are historical, not unrestricted access.
create or replace function hh_private.has_own_enrolment(p_class uuid) returns boolean language sql stable security definer set search_path='' as $$
 select hh_private.is_approved_student() and exists(select 1 from public.enrolments e join public.classes c on c.id=e.class_id
 where e.student_id=auth.uid() and e.class_id=p_class and c.programme_slug='adult' and c.manual_enrolment_allowed)
$$;
create function hh_private.can_study_class(p_class uuid) returns boolean language sql stable security definer set search_path='' as $$
 select hh_private.has_own_enrolment(p_class) or hh_private.paid_class_at(auth.uid(),p_class,now())
$$;
revoke all on function hh_private.can_study_class(uuid) from public,anon,authenticated;
grant execute on function hh_private.can_study_class(uuid) to authenticated;
create function public.own_learning_classes() returns table(id uuid,title text) language sql stable security invoker set search_path='' as $$
 select c.id,c.title from public.classes c where hh_private.can_study_class(c.id) order by c.title,c.id limit 101
$$;
revoke all on function public.own_learning_classes() from public,anon,authenticated;
grant execute on function public.own_learning_classes() to authenticated;
-- Existing attendance/progress tables are reused (no redundant tracking store).
create function hh_private.check_paid_tracking() returns trigger language plpgsql security definer set search_path='' as $$
declare kind text; at_time timestamptz;
begin
 select programme_slug into kind from public.classes where id=new.class_id;
 if kind='special-breaking-barriers-2027' then
 if tg_table_name='attendance' then select starts_at into at_time from public.sessions where id=new.session_id;
 -- Existing marks can be corrected with audited revision; new attendance must have been paid at session start.
 if tg_op='UPDATE' then return new; end if;
 else at_time:=now(); end if;
 if not hh_private.paid_class_at(new.student_id,new.class_id,at_time) then raise exception 'Paid cohort eligibility required' using errcode='23514'; end if;
 end if;
 return new;
end $$;
revoke all on function hh_private.check_paid_tracking() from public,anon,authenticated;
create trigger paid_attendance_guard before insert or update on public.attendance for each row execute function hh_private.check_paid_tracking();
create trigger paid_progress_guard before insert on public.progress_records for each row execute function hh_private.check_paid_tracking();

create table public.learning_modules(
 id uuid primary key default gen_random_uuid(),class_id uuid not null references public.classes(id) on delete restrict,
 title text not null check(char_length(btrim(title)) between 1 and 150),
 sequence_no int not null check(sequence_no between 1 and 500),
 objectives text not null default '' check(char_length(objectives)<=4000),
 instructions text not null default '' check(char_length(instructions)<=8000),
 published boolean not null default false,archived_at timestamptz,
 created_by uuid not null references public.profiles(id),updated_by uuid not null references public.profiles(id),
 revision int not null default 1 check(revision>0),updated_at timestamptz not null default now(),
 unique(class_id,sequence_no),unique(id,class_id)
);
create table public.learning_resources(
 id uuid primary key default gen_random_uuid(),module_id uuid not null references public.learning_modules(id) on delete restrict,
 title text not null check(char_length(btrim(title)) between 1 and 150),
 object_path text generated always as (id::text||'.pdf') stored,
 status text not null default 'PENDING' check(status in ('PENDING','READY','ARCHIVED')),
 created_by uuid not null references public.profiles(id),created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index learning_resources_module_idx on public.learning_resources(module_id);
create table public.module_completions(
 module_id uuid not null, class_id uuid not null,student_id uuid not null,
 completed boolean not null,revision int not null check(revision>0),
 marked_by uuid not null references public.profiles(id),updated_at timestamptz not null default now(),
 primary key(module_id,student_id),
 foreign key(module_id,class_id) references public.learning_modules(id,class_id),
 foreign key(class_id,student_id) references public.enrolments(class_id,student_id)
);
create table public.learning_workspace_audit(
 id uuid primary key default gen_random_uuid(),class_id uuid not null references public.classes(id),
 actor_id uuid not null references public.profiles(id),target_id uuid not null,
 event text not null,student_id uuid references public.profiles(id),revision int,reason text not null default '',created_at timestamptz not null default now()
);
create index learning_workspace_audit_idx on public.learning_workspace_audit(class_id,created_at desc);
create table public.instructor_notes(
 id uuid primary key default gen_random_uuid(),class_id uuid not null,student_id uuid not null,
 author_id uuid not null references public.profiles(id),note text not null check(char_length(btrim(note)) between 1 and 2000),
 created_at timestamptz not null default now(),
 foreign key(class_id,student_id) references public.enrolments(class_id,student_id)
);
create index instructor_notes_class_idx on public.instructor_notes(class_id,student_id);
alter table public.learning_modules enable row level security;
alter table public.learning_resources enable row level security;
alter table public.module_completions enable row level security;
alter table public.learning_workspace_audit enable row level security;
alter table public.instructor_notes enable row level security;
revoke all on public.learning_modules,public.learning_resources,public.module_completions,public.learning_workspace_audit,public.instructor_notes from public,anon,authenticated;
grant select on public.learning_modules,public.learning_resources,public.module_completions,public.learning_workspace_audit,public.instructor_notes to authenticated;
create policy modules_staff_read on public.learning_modules for select to authenticated using(hh_private.can_manage_learning_class(class_id));
create policy modules_student_read on public.learning_modules for select to authenticated using(published and archived_at is null and hh_private.can_study_class(class_id));
create function hh_private.can_manage_module(p_module uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.learning_modules m where m.id=p_module and hh_private.can_manage_learning_class(m.class_id))
$$;
create function hh_private.can_study_module(p_module uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.learning_modules m where m.id=p_module and m.published and m.archived_at is null and hh_private.can_study_class(m.class_id))
$$;
revoke all on function hh_private.can_manage_module(uuid),hh_private.can_study_module(uuid) from public,anon,authenticated;
grant execute on function hh_private.can_manage_module(uuid),hh_private.can_study_module(uuid) to authenticated;
create policy resources_staff_read on public.learning_resources for select to authenticated using(hh_private.can_manage_module(module_id));
create policy resources_student_read on public.learning_resources for select to authenticated using(status='READY' and hh_private.can_study_module(module_id));
create policy completion_staff_read on public.module_completions for select to authenticated using(hh_private.can_manage_learning_class(class_id));
create policy completion_learner_read on public.module_completions for select to authenticated using(student_id=auth.uid() and hh_private.is_approved_student());
create policy learning_audit_read on public.learning_workspace_audit for select to authenticated using(hh_private.can_manage_learning_class(class_id));
create policy notes_staff_read on public.instructor_notes for select to authenticated using(hh_private.is_active_administrator() or (author_id=auth.uid() and hh_private.can_manage_learning_class(class_id)));

create function hh_private.save_learning_module(p_class uuid,p_id uuid,p_expected int,p_title text,p_sequence int,p_objectives text,p_instructions text,p_publish boolean,p_archive boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare m public.learning_modules%rowtype;
begin
 if not hh_private.can_manage_learning_class(p_class) then raise exception 'Denied' using errcode='42501'; end if;
 if p_expected is null or p_expected<0 or p_title is null or char_length(btrim(p_title)) not between 1 and 150 or p_sequence is null or p_sequence not between 1 and 500 or p_objectives is null or char_length(p_objectives)>4000 or p_instructions is null or char_length(p_instructions)>8000 or p_publish is null or p_archive is null then raise exception 'Invalid module' using errcode='22023'; end if;
 if p_id is null then
 if p_expected<>0 or p_archive then raise exception 'Invalid new module'; end if;
 insert into public.learning_modules(class_id,title,sequence_no,objectives,instructions,published,created_by,updated_by)
 values(p_class,btrim(p_title),p_sequence,btrim(p_objectives),btrim(p_instructions),p_publish,auth.uid(),auth.uid()) returning * into m;
 else
 update public.learning_modules set title=btrim(p_title),sequence_no=p_sequence,objectives=btrim(p_objectives),instructions=btrim(p_instructions),
 published=p_publish and not p_archive,archived_at=case when p_archive then now() else null end,revision=revision+1,updated_by=auth.uid(),updated_at=now()
 where id=p_id and class_id=p_class and revision=p_expected and archived_at is null returning * into m;
 if not found then raise exception 'Stale or unavailable module'; end if;
 end if;
 insert into public.learning_workspace_audit(class_id,actor_id,target_id,event,revision) values(p_class,auth.uid(),m.id,case when p_archive then 'MODULE_ARCHIVED' when p_id is null then 'MODULE_CREATED' else 'MODULE_EDITED' end,m.revision);
 return m.id;
end $$;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('hh-learning-pdfs','hh-learning-pdfs',false,3145728,array['application/pdf']);
-- Reservation controls object path, upload ownership, ready state, and class assignment.
create function hh_private.resource_storage_allowed(p_path text,p_upload boolean) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.learning_resources r join public.learning_modules m on m.id=r.module_id
 where r.object_path=p_path and (case when p_upload then r.status='PENDING' and r.created_by=auth.uid() and m.archived_at is null and hh_private.can_manage_module(m.id)
 else hh_private.can_manage_module(m.id) or (r.status='READY' and hh_private.can_study_module(m.id)) end))
$$;
revoke all on function hh_private.resource_storage_allowed(text,boolean) from public,anon,authenticated;
grant execute on function hh_private.resource_storage_allowed(text,boolean) to authenticated;
create policy learning_pdf_upload on storage.objects for insert to authenticated with check(bucket_id='hh-learning-pdfs' and hh_private.resource_storage_allowed(name,true));
create policy learning_pdf_read on storage.objects for select to authenticated using(bucket_id='hh-learning-pdfs' and hh_private.resource_storage_allowed(name,false));
create function hh_private.reserve_learning_resource(p_module uuid,p_title text) returns uuid language plpgsql security definer set search_path='' as $$
declare item uuid; c uuid;
begin
 select class_id into c from public.learning_modules where id=p_module and archived_at is null for update;
 if c is null or not hh_private.can_manage_learning_class(c) then raise exception 'Denied' using errcode='42501'; end if;
 if p_title is null or char_length(btrim(p_title)) not between 1 and 150 then raise exception 'Invalid title'; end if;
 if (select count(*) from public.learning_resources where module_id=p_module and status<>'ARCHIVED')>=30 then raise exception 'Resource limit'; end if;
 insert into public.learning_resources(module_id,title,created_by) values(p_module,btrim(p_title),auth.uid()) returning id into item;
 return item;
end $$;
create function hh_private.finish_learning_resource(p_id uuid,p_archive boolean) returns boolean language plpgsql security definer set search_path='' as $$
declare r public.learning_resources%rowtype;c uuid;
begin
 select * into r from public.learning_resources where id=p_id for update;
 if not found or not hh_private.can_manage_module(r.module_id) or p_archive is null then return false; end if;
 select class_id into c from public.learning_modules where id=r.module_id;
 if p_archive then
 if r.status='ARCHIVED' then return true; end if;
 else
 if r.created_by<>auth.uid() or r.status='ARCHIVED' or not exists(select 1 from public.learning_modules where id=r.module_id and archived_at is null) then return false; end if;
 if r.status='READY' then return true; end if;
 if not exists(select 1 from storage.objects where bucket_id='hh-learning-pdfs' and name=r.object_path and metadata->>'mimetype'='application/pdf' and case when metadata->>'size'~'^[0-9]{1,9}$' then (metadata->>'size')::int between 5 and 3145728 else false end) then return false; end if;
 end if;
 update public.learning_resources set status=case when p_archive then 'ARCHIVED' else 'READY' end,updated_at=now() where id=p_id;
 insert into public.learning_workspace_audit(class_id,actor_id,target_id,event) values(c,auth.uid(),p_id,case when p_archive then 'RESOURCE_ARCHIVED' else 'RESOURCE_READY' end);
 return true;
end $$;
create function hh_private.mark_module_completion(p_module uuid,p_student uuid,p_completed boolean,p_expected int,p_reason text) returns boolean language plpgsql security definer set search_path='' as $$
declare c uuid; old_row public.module_completions%rowtype;
begin
 select class_id into c from public.learning_modules where id=p_module and published and archived_at is null;
 if c is null or not hh_private.can_manage_learning_class(c) or p_student=auth.uid() or p_completed is null or p_expected is null or p_expected<0 or p_reason is null or char_length(p_reason)>500 then return false; end if;
 perform 1 from public.enrolments where class_id=c and student_id=p_student for update;
 if not found or not hh_private.active_student(p_student) then return false; end if;
 if exists(select 1 from public.classes where id=c and programme_slug='special-breaking-barriers-2027') and not hh_private.paid_class_at(p_student,c,now()) then return false; end if;
 select * into old_row from public.module_completions where module_id=p_module and student_id=p_student;
 if coalesce(old_row.revision,0)<>p_expected then return false; end if;
 if old_row.completed=p_completed then return true; end if;
 if p_expected>0 and btrim(p_reason)='' then return false; end if;
 insert into public.module_completions(module_id,class_id,student_id,completed,revision,marked_by) values(p_module,c,p_student,p_completed,p_expected+1,auth.uid())
 on conflict(module_id,student_id) do update set completed=excluded.completed,revision=excluded.revision,marked_by=excluded.marked_by,updated_at=now();
 insert into public.learning_workspace_audit(class_id,actor_id,target_id,event,student_id,revision,reason) values(c,auth.uid(),p_module,case when p_completed then 'MODULE_COMPLETED' else 'MODULE_REOPENED' end,p_student,p_expected+1,btrim(p_reason));
 return true;
end $$;
create function hh_private.add_instructor_note(p_class uuid,p_student uuid,p_note text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not hh_private.can_manage_learning_class(p_class) or not hh_private.active_student(p_student) or p_note is null or char_length(btrim(p_note)) not between 1 and 2000 or not exists(select 1 from public.enrolments where class_id=p_class and student_id=p_student) then return false; end if;
 insert into public.instructor_notes(class_id,student_id,author_id,note) values(p_class,p_student,auth.uid(),btrim(p_note));
 return true;
end $$;

-- Guardian links require independently verified identity and offline evidence/consent
-- attested by Super Admin. No unrestricted child profile access or self-grant.
create table public.guardian_relationships(
 id uuid primary key default gen_random_uuid(),guardian_id uuid not null references public.profiles(id),
 student_id uuid not null references public.learner_admissions(student_id),created_by uuid not null references public.profiles(id),
 verified_at timestamptz not null default now(),revoked_at timestamptz,revoked_by uuid references public.profiles(id),
 check(guardian_id<>student_id),check((revoked_at is null)=(revoked_by is null))
);
create unique index guardian_active_link_idx on public.guardian_relationships(guardian_id,student_id) where revoked_at is null;
create index guardian_link_student_idx on public.guardian_relationships(student_id);
alter table public.guardian_relationships enable row level security;
revoke all on public.guardian_relationships from public,anon,authenticated;
grant select on public.guardian_relationships to authenticated;
create policy guardian_link_admin on public.guardian_relationships for select to authenticated using(hh_private.is_active_super_admin());
create function hh_private.link_guardian(p_guardian uuid,p_student uuid,p_verified boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare g uuid;
begin
 if not hh_private.is_active_super_admin() or p_verified is distinct from true or p_guardian=p_student or p_guardian=auth.uid() or not hh_private.active_student(p_student) then raise exception 'Denied' using errcode='42501'; end if;
 perform 1 from public.profiles p join auth.users u on u.id=p.id where p.id=p_guardian and p.account_status='ACTIVE' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) for update of p;
 if not found then raise exception 'Verified guardian required'; end if;
 select id into g from public.guardian_relationships where guardian_id=p_guardian and student_id=p_student and revoked_at is null;
 if found then return g; end if;
 insert into public.user_roles(user_id,role) values(p_guardian,'GUARDIAN') on conflict do nothing;
 insert into public.guardian_relationships(guardian_id,student_id,created_by) values(p_guardian,p_student,auth.uid()) returning id into g;
 return g;
end $$;
create function hh_private.revoke_guardian_link(p_id uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not hh_private.is_active_super_admin() then return false; end if;
 update public.guardian_relationships set revoked_at=now(),revoked_by=auth.uid() where id=p_id and revoked_at is null;
 return found;
end $$;
create function hh_private.guardian_summary() returns table(student_id uuid,display_name text,class_id uuid,class_title text,marked_count bigint,present_count bigint,progress_percent int,completed_modules bigint) language sql stable security definer set search_path='' as $$
 select g.student_id,p.display_name,c.id,c.title,
 (select count(*) from public.attendance a join public.sessions s on s.id=a.session_id where a.class_id=c.id and a.student_id=g.student_id and s.cancelled_at is null),
 (select count(*) from public.attendance a join public.sessions s on s.id=a.session_id where a.class_id=c.id and a.student_id=g.student_id and s.cancelled_at is null and a.status in ('PRESENT','LATE')),
 (select pr.progress_percent from public.progress_records pr where pr.class_id=c.id and pr.student_id=g.student_id order by revision desc limit 1),
 (select count(*) from public.module_completions mc where mc.student_id=g.student_id and mc.class_id=c.id and mc.completed)
 from public.guardian_relationships g join public.profiles p on p.id=g.student_id
 left join public.enrolments en on en.student_id=g.student_id left join public.classes c on c.id=en.class_id
 where g.guardian_id=auth.uid() and g.revoked_at is null and hh_private.active_student(g.student_id)
 and exists(select 1 from public.profiles gp join auth.users u on u.id=gp.id join public.user_roles r on r.user_id=gp.id and r.role='GUARDIAN' where gp.id=auth.uid() and gp.account_status='ACTIVE' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false))
 order by g.student_id,c.title,c.id limit 101
$$;

-- Exposed wrappers remain invoker; only authenticated callers reach checked private functions.
revoke all on function hh_private.save_learning_module(uuid,uuid,int,text,int,text,text,boolean,boolean) from public,anon,authenticated;
grant execute on function hh_private.save_learning_module(uuid,uuid,int,text,int,text,text,boolean,boolean) to authenticated;
create function public.save_learning_module(p_class uuid,p_id uuid,p_expected int,p_title text,p_sequence int,p_objectives text,p_instructions text,p_publish boolean,p_archive boolean) returns uuid language sql security invoker set search_path='' as $$ select hh_private.save_learning_module(p_class,p_id,p_expected,p_title,p_sequence,p_objectives,p_instructions,p_publish,p_archive) $$;
revoke all on function public.save_learning_module(uuid,uuid,int,text,int,text,text,boolean,boolean) from public,anon,authenticated;
grant execute on function public.save_learning_module(uuid,uuid,int,text,int,text,text,boolean,boolean) to authenticated;
revoke all on function hh_private.reserve_learning_resource(uuid,text) from public,anon,authenticated;
grant execute on function hh_private.reserve_learning_resource(uuid,text) to authenticated;
create function public.reserve_learning_resource(p_module uuid,p_title text) returns uuid language sql security invoker set search_path='' as $$ select hh_private.reserve_learning_resource(p_module,p_title) $$;
revoke all on function public.reserve_learning_resource(uuid,text) from public,anon,authenticated;
grant execute on function public.reserve_learning_resource(uuid,text) to authenticated;
revoke all on function hh_private.finish_learning_resource(uuid,boolean) from public,anon,authenticated;
grant execute on function hh_private.finish_learning_resource(uuid,boolean) to authenticated;
create function public.finish_learning_resource(p_id uuid,p_archive boolean) returns boolean language sql security invoker set search_path='' as $$ select hh_private.finish_learning_resource(p_id,p_archive) $$;
revoke all on function public.finish_learning_resource(uuid,boolean) from public,anon,authenticated;
grant execute on function public.finish_learning_resource(uuid,boolean) to authenticated;
revoke all on function hh_private.mark_module_completion(uuid,uuid,boolean,int,text) from public,anon,authenticated;
grant execute on function hh_private.mark_module_completion(uuid,uuid,boolean,int,text) to authenticated;
create function public.mark_module_completion(p_module uuid,p_student uuid,p_completed boolean,p_expected int,p_reason text) returns boolean language sql security invoker set search_path='' as $$ select hh_private.mark_module_completion(p_module,p_student,p_completed,p_expected,p_reason) $$;
revoke all on function public.mark_module_completion(uuid,uuid,boolean,int,text) from public,anon,authenticated;
grant execute on function public.mark_module_completion(uuid,uuid,boolean,int,text) to authenticated;
revoke all on function hh_private.add_instructor_note(uuid,uuid,text) from public,anon,authenticated;
grant execute on function hh_private.add_instructor_note(uuid,uuid,text) to authenticated;
create function public.add_instructor_note(p_class uuid,p_student uuid,p_note text) returns boolean language sql security invoker set search_path='' as $$ select hh_private.add_instructor_note(p_class,p_student,p_note) $$;
revoke all on function public.add_instructor_note(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.add_instructor_note(uuid,uuid,text) to authenticated;
revoke all on function hh_private.link_guardian(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function hh_private.link_guardian(uuid,uuid,boolean) to authenticated;
create function public.link_guardian(p_guardian uuid,p_student uuid,p_verified boolean) returns uuid language sql security invoker set search_path='' as $$ select hh_private.link_guardian(p_guardian,p_student,p_verified) $$;
revoke all on function public.link_guardian(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.link_guardian(uuid,uuid,boolean) to authenticated;
revoke all on function hh_private.revoke_guardian_link(uuid) from public,anon,authenticated;
grant execute on function hh_private.revoke_guardian_link(uuid) to authenticated;
create function public.revoke_guardian_link(p_id uuid) returns boolean language sql security invoker set search_path='' as $$ select hh_private.revoke_guardian_link(p_id) $$;
revoke all on function public.revoke_guardian_link(uuid) from public,anon,authenticated;
grant execute on function public.revoke_guardian_link(uuid) to authenticated;
revoke all on function hh_private.guardian_summary() from public,anon,authenticated;
grant execute on function hh_private.guardian_summary() to authenticated;
create function public.guardian_summary() returns table(student_id uuid,display_name text,class_id uuid,class_title text,marked_count bigint,present_count bigint,progress_percent int,completed_modules bigint) language sql security invoker set search_path='' as $$ select * from hh_private.guardian_summary() $$;
revoke all on function public.guardian_summary() from public,anon,authenticated;
grant execute on function public.guardian_summary() to authenticated;
create function hh_private.link_guardian_email(p_guardian_email text,p_student_email text,p_verified boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare g uuid; st uuid;
begin
 if not hh_private.is_active_super_admin() or p_verified is distinct from true then raise exception 'Denied' using errcode='42501'; end if;
 select id into g from auth.users where lower(email)=lower(btrim(p_guardian_email)) and email_confirmed_at is not null and not coalesce(is_anonymous,false);
 select id into st from auth.users where lower(email)=lower(btrim(p_student_email)) and email_confirmed_at is not null and not coalesce(is_anonymous,false);
 if g is null or st is null then raise exception 'Verified accounts required'; end if;
 return hh_private.link_guardian(g,st,true);
end $$;
revoke all on function hh_private.link_guardian_email(text,text,boolean) from public,anon,authenticated;
grant execute on function hh_private.link_guardian_email(text,text,boolean) to authenticated;
create function public.link_guardian_email(p_guardian_email text,p_student_email text,p_verified boolean) returns uuid language sql security invoker set search_path='' as $$ select hh_private.link_guardian_email(p_guardian_email,p_student_email,p_verified) $$;
revoke all on function public.link_guardian_email(text,text,boolean) from public,anon,authenticated;
grant execute on function public.link_guardian_email(text,text,boolean) to authenticated;
commit;
