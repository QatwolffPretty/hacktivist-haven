-- Batch 8C: attendance and teacher-reported learning progress for enrolled adults.
-- No certificates, assessment scores, private notes, child access or payment fulfilment.
begin;

alter table public.sessions add constraint sessions_id_class_unique unique(id,class_id);
create table public.attendance(
 id uuid primary key default gen_random_uuid(),
 session_id uuid not null,
 class_id uuid not null,
 student_id uuid not null,
 status text not null check(status in ('PRESENT','ABSENT','LATE','EXCUSED')),
 revision integer not null check(revision>0),
 marked_by uuid not null references public.profiles(id) on delete restrict,
 updated_at timestamptz not null default now(),
 unique(session_id,student_id),
 foreign key(session_id,class_id) references public.sessions(id,class_id) on delete restrict,
 foreign key(class_id,student_id) references public.enrolments(class_id,student_id) on delete restrict
);
create index attendance_student_idx on public.attendance(student_id);
create index attendance_class_idx on public.attendance(class_id);
create table public.attendance_audit(
 id uuid primary key default gen_random_uuid(),
 attendance_id uuid not null references public.attendance(id) on delete restrict,
 class_id uuid not null references public.classes(id) on delete restrict,
 actor_id uuid not null references public.profiles(id) on delete restrict,
 old_status text check(old_status in ('PRESENT','ABSENT','LATE','EXCUSED')),
 new_status text not null check(new_status in ('PRESENT','ABSENT','LATE','EXCUSED')),
 revision integer not null check(revision>0),
 reason text not null check(char_length(reason)<=500 and (revision=1 or char_length(btrim(reason))>0)),
 changed_at timestamptz not null default now(),
 unique(attendance_id,revision),
 check(old_status is distinct from new_status)
);
create index attendance_audit_class_idx on public.attendance_audit(class_id,changed_at desc);

-- Append-only feedback, with revision history. Percentage is instructor-reported
-- learning progress, not attendance, an assessment score, or certificate eligibility.
create table public.progress_records(
 id uuid primary key default gen_random_uuid(),
 class_id uuid not null,
 student_id uuid not null,
 revision integer not null check(revision>0),
 progress_percent integer not null check(progress_percent between 0 and 100),
 feedback text not null check(char_length(feedback)<=1000),
 recorded_by uuid not null references public.profiles(id) on delete restrict,
 recorded_at timestamptz not null default now(),
 unique(class_id,student_id,revision),
 foreign key(class_id,student_id) references public.enrolments(class_id,student_id) on delete restrict
);
create index progress_student_idx on public.progress_records(student_id);
alter table public.attendance enable row level security;
alter table public.attendance_audit enable row level security;
alter table public.progress_records enable row level security;
revoke all on public.attendance,public.attendance_audit,public.progress_records from public,anon,authenticated;
grant select on public.attendance,public.attendance_audit,public.progress_records to authenticated;

create function hh_private.can_manage_learning_class(p_class uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and
 (hh_private.is_active_administrator() or
  (hh_private.is_active_instructor() and exists(
    select 1 from public.classes c where c.id=p_class and c.instructor_id=auth.uid()
  )))
$$;
revoke all on function hh_private.can_manage_learning_class(uuid) from public,anon,authenticated;
grant execute on function hh_private.can_manage_learning_class(uuid) to authenticated;

create policy attendance_staff_read on public.attendance for select to authenticated
 using (hh_private.can_manage_learning_class(class_id));
create policy attendance_learner_read on public.attendance for select to authenticated
 using (student_id=(select auth.uid()) and (select hh_private.is_approved_student()));
create policy attendance_audit_staff_read on public.attendance_audit for select to authenticated
 using (hh_private.can_manage_learning_class(class_id));
create policy progress_staff_read on public.progress_records for select to authenticated
 using (hh_private.can_manage_learning_class(class_id));
create policy progress_learner_read on public.progress_records for select to authenticated
 using (student_id=(select auth.uid()) and (select hh_private.is_approved_student()));

create view public.latest_learning_progress with (security_invoker=true) as
 select distinct on (class_id,student_id) id,class_id,student_id,revision,progress_percent,feedback,recorded_by,recorded_at
 from public.progress_records order by class_id,student_id,revision desc;
revoke all on public.latest_learning_progress from public,anon,authenticated;
grant select on public.latest_learning_progress to authenticated;

-- Expose only the enrolled learner display name, never email or unrelated profile.
create function hh_private.learning_roster(p_class uuid)
returns table(student_id uuid,display_name text,enrolled_at timestamptz)
language sql stable security definer set search_path='' as $$
 select e.student_id,p.display_name,e.created_at from public.enrolments e
 join public.profiles p on p.id=e.student_id join auth.users u on u.id=p.id
 join public.user_roles r on r.user_id=p.id and r.role='STUDENT'
 where e.class_id=p_class and hh_private.can_manage_learning_class(p_class)
 and p.account_status='ACTIVE' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
 order by e.seat_no
$$;
revoke all on function hh_private.learning_roster(uuid) from public,anon,authenticated;
grant execute on function hh_private.learning_roster(uuid) to authenticated;
create function public.learning_roster(p_class uuid)
returns table(student_id uuid,display_name text,enrolled_at timestamptz)
language sql stable security invoker set search_path='' as $$
 select * from hh_private.learning_roster(p_class)
$$;
revoke all on function public.learning_roster(uuid) from public,anon,authenticated;
grant execute on function public.learning_roster(uuid) to authenticated;

-- Lock the actual enrolment before writing. Check active identity and role again.
create function hh_private.record_attendance(p_session uuid,p_student uuid,p_status text,p_expected integer,p_reason text)
returns text language plpgsql security definer set search_path='' as $$
declare
 target_class uuid; row_id uuid; old_status text; old_revision integer;
 reason_value text:=btrim(coalesce(p_reason,''));
begin
 if p_status is null or p_status not in ('PRESENT','ABSENT','LATE','EXCUSED')
 or p_expected is null or p_expected<0 or char_length(reason_value)>500 then return 'invalid'; end if;
 select s.class_id into target_class from public.sessions s
 where s.id=p_session and s.starts_at<=now();
 if target_class is null or not hh_private.can_manage_learning_class(target_class) then return 'denied'; end if;
 perform 1 from public.enrolments e join public.sessions s on s.class_id=e.class_id and s.id=p_session
 join public.profiles p on p.id=e.student_id join auth.users u on u.id=p.id
 join public.user_roles r on r.user_id=p.id and r.role='STUDENT'
 where e.class_id=target_class and e.student_id=p_student and e.created_at<=s.starts_at
 and p.account_status='ACTIVE' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
 for update of e;
 if not found then return 'denied'; end if;
 select a.id,a.status,a.revision into row_id,old_status,old_revision
 from public.attendance a where a.session_id=p_session and a.student_id=p_student;
 if coalesce(old_revision,0)<>p_expected then return 'stale'; end if;
 if old_status=p_status then return 'unchanged'; end if;
 if row_id is not null and reason_value='' then return 'reason-required'; end if;
 if row_id is null then
   insert into public.attendance(session_id,class_id,student_id,status,revision,marked_by)
   values(p_session,target_class,p_student,p_status,1,auth.uid()) returning id into row_id;
 else
   update public.attendance set status=p_status,revision=old_revision+1,
     marked_by=auth.uid(),updated_at=now() where id=row_id and revision=p_expected;
   if not found then return 'stale'; end if;
 end if;
 insert into public.attendance_audit(attendance_id,class_id,actor_id,old_status,new_status,revision,reason)
 values(row_id,target_class,auth.uid(),old_status,p_status,p_expected+1,reason_value);
 return 'saved';
end;
$$;
revoke all on function hh_private.record_attendance(uuid,uuid,text,integer,text) from public,anon,authenticated;
grant execute on function hh_private.record_attendance(uuid,uuid,text,integer,text) to authenticated;
create function public.record_attendance(p_session uuid,p_student uuid,p_status text,p_expected integer,p_reason text)
returns text language sql security invoker set search_path='' as $$
 select hh_private.record_attendance(p_session,p_student,p_status,p_expected,p_reason)
$$;
revoke all on function public.record_attendance(uuid,uuid,text,integer,text) from public,anon,authenticated;
grant execute on function public.record_attendance(uuid,uuid,text,integer,text) to authenticated;

create function hh_private.record_learning_progress(p_class uuid,p_student uuid,p_percent integer,p_feedback text,p_expected integer)
returns text language plpgsql security definer set search_path='' as $$
declare old_revision integer; old_percent integer; old_feedback text; feedback_value text:=btrim(coalesce(p_feedback,''));
begin
 if p_percent is null or p_percent not between 0 and 100 or p_expected is null or p_expected<0
 or char_length(feedback_value)>1000 then return 'invalid'; end if;
 if not hh_private.can_manage_learning_class(p_class) then return 'denied'; end if;
 perform 1 from public.enrolments e join public.profiles p on p.id=e.student_id
 join auth.users u on u.id=p.id join public.user_roles r on r.user_id=p.id and r.role='STUDENT'
 where e.class_id=p_class and e.student_id=p_student and p.account_status='ACTIVE'
 and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) for update of e;
 if not found then return 'denied'; end if;
 select revision,progress_percent,feedback into old_revision,old_percent,old_feedback
 from public.progress_records where class_id=p_class and student_id=p_student order by revision desc limit 1;
 if coalesce(old_revision,0)<>p_expected then return 'stale'; end if;
 if old_percent=p_percent and old_feedback=feedback_value then return 'unchanged'; end if;
 insert into public.progress_records(class_id,student_id,revision,progress_percent,feedback,recorded_by)
 values(p_class,p_student,p_expected+1,p_percent,feedback_value,auth.uid());
 return 'saved';
end;
$$;
revoke all on function hh_private.record_learning_progress(uuid,uuid,integer,text,integer) from public,anon,authenticated;
grant execute on function hh_private.record_learning_progress(uuid,uuid,integer,text,integer) to authenticated;
create function public.record_learning_progress(p_class uuid,p_student uuid,p_percent integer,p_feedback text,p_expected integer)
returns text language sql security invoker set search_path='' as $$
 select hh_private.record_learning_progress(p_class,p_student,p_percent,p_feedback,p_expected)
$$;
revoke all on function public.record_learning_progress(uuid,uuid,integer,text,integer) from public,anon,authenticated;
grant execute on function public.record_learning_progress(uuid,uuid,integer,text,integer) to authenticated;
commit;
