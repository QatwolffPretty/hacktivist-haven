-- Batch 9C-A: guarded class and session editing, placement capacity and audit history.
begin;
alter table public.classes add column revision integer not null default 0 check(revision>=0);
alter table public.sessions add column revision integer not null default 0 check(revision>=0);
alter table public.sessions add column cancelled_at timestamptz;
alter table public.sessions add column cancelled_by uuid references public.profiles(id) on delete restrict;
alter table public.sessions add constraint sessions_cancellation_pair check((cancelled_at is null)=(cancelled_by is null));
alter table public.sessions drop constraint sessions_class_id_starts_at_key;
create unique index sessions_active_start_unique on public.sessions(class_id,starts_at) where cancelled_at is null;
create table public.class_schedule_audit(
 id uuid primary key default gen_random_uuid(),
 class_id uuid not null references public.classes(id) on delete restrict,
 session_id uuid references public.sessions(id) on delete restrict,
 actor_id uuid not null references public.profiles(id) on delete restrict,
 action text not null check(action in ('EDIT_CLASS','EDIT_SESSION','CANCEL_SESSION')),
 reason text not null check(char_length(btrim(reason)) between 1 and 500),
 before_state jsonb not null,
 after_state jsonb not null,
 changed_at timestamptz not null default now()
);
alter table public.class_schedule_audit enable row level security;
revoke all on public.class_schedule_audit from public,anon,authenticated;
grant select on public.class_schedule_audit to authenticated;
create policy schedule_audit_super_admin on public.class_schedule_audit for select to authenticated using ((select hh_private.is_active_super_admin()));
create index schedule_audit_class_idx on public.class_schedule_audit(class_id,changed_at desc);
create index schedule_audit_session_idx on public.class_schedule_audit(session_id);
create index schedule_audit_actor_idx on public.class_schedule_audit(actor_id);
create index sessions_cancelled_by_idx on public.sessions(cancelled_by);

create function hh_private.increment_schedule_revision() returns trigger language plpgsql set search_path='' as $$
begin new.revision:=old.revision+1; return new; end; $$;
revoke all on function hh_private.increment_schedule_revision() from public,anon,authenticated;
create trigger classes_revision before update on public.classes for each row execute function hh_private.increment_schedule_revision();
create trigger sessions_revision before update on public.sessions for each row execute function hh_private.increment_schedule_revision();

-- Serialize scheduling and capacity changes on the class row. No overlapping
-- active sessions of the same class; historical cancelled rows are retained.
create function hh_private.check_session_overlap() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.classes where id=new.class_id for update;
 if new.cancelled_at is null and exists(
   select 1 from public.sessions s where s.class_id=new.class_id and s.id<>new.id
     and s.cancelled_at is null and s.starts_at<new.ends_at and s.ends_at>new.starts_at
 ) then raise exception 'Class schedule overlaps an existing session' using errcode='23514'; end if;
 return new;
end; $$;
revoke all on function hh_private.check_session_overlap() from public,anon,authenticated;
create trigger session_overlap before insert or update of starts_at,ends_at,class_id on public.sessions for each row execute function hh_private.check_session_overlap();

create function hh_private.edit_class(p_class uuid,p_expected integer,p_title text,p_window text,p_tutor uuid,p_capacity integer,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare old_row public.classes%rowtype; new_row public.classes%rowtype;
begin
 if not hh_private.is_active_super_admin() then raise exception 'Super Admin required' using errcode='42501'; end if;
 if p_expected is null or p_expected<0 or p_title is null or char_length(btrim(p_title)) not between 1 and 120
 or p_reason is null or char_length(btrim(p_reason)) not between 1 and 500
 or (p_tutor is null)<>(p_capacity is null) or (p_capacity is not null and p_capacity not between 1 and 500)
 then raise exception 'Invalid class details' using errcode='22023'; end if;
 select * into old_row from public.classes where id=p_class for update;
 if not found or old_row.revision<>p_expected then return false; end if;
 if (old_row.cohort_code is null and p_window is not null) or
    (old_row.cohort_code is not null and (p_window is null or char_length(btrim(p_window)) not between 1 and 120)) then
   raise exception 'Invalid preferred window' using errcode='22023'; end if;
 if old_row.instructor_id is not null and p_tutor is null then raise exception 'Cannot unassign a staffed class' using errcode='23514'; end if;
 if old_row.instructor_id is not null and old_row.instructor_id is distinct from p_tutor and (
   exists(select 1 from public.enrolments where class_id=p_class) or
   exists(select 1 from public.sessions where class_id=p_class and cancelled_at is null and starts_at<=now())
 ) then raise exception 'Tutor reassignment requires a separate historical transfer workflow' using errcode='23514'; end if;
 if p_capacity is not null and (
   p_capacity<coalesce((select max(seat_no) from public.enrolments where class_id=p_class),0)
   or p_capacity<(select count(*) from public.breaking_barriers_placements where class_id=p_class)
 ) then raise exception 'Capacity below existing assignments' using errcode='23514'; end if;
 if p_tutor is not distinct from old_row.instructor_id then
   update public.classes set title=btrim(p_title),preferred_window=btrim(p_window),capacity=p_capacity where id=p_class returning * into new_row;
 else
   update public.classes set title=btrim(p_title),preferred_window=btrim(p_window),instructor_id=p_tutor,capacity=p_capacity,
    assigned_by=auth.uid(),assigned_at=now() where id=p_class returning * into new_row;
 end if;
 insert into public.class_schedule_audit(class_id,actor_id,action,reason,before_state,after_state)
 values(p_class,auth.uid(),'EDIT_CLASS',btrim(p_reason),to_jsonb(old_row),to_jsonb(new_row));
 return true;
end; $$;
revoke all on function hh_private.edit_class(uuid,integer,text,text,uuid,integer,text) from public,anon,authenticated;
grant execute on function hh_private.edit_class(uuid,integer,text,text,uuid,integer,text) to authenticated;
create function public.edit_class(p_class uuid,p_expected integer,p_title text,p_window text,p_tutor uuid,p_capacity integer,p_reason text)
returns boolean language sql security invoker set search_path='' as $$
 select hh_private.edit_class(p_class,p_expected,p_title,p_window,p_tutor,p_capacity,p_reason)
$$;
revoke all on function public.edit_class(uuid,integer,text,text,uuid,integer,text) from public,anon,authenticated;
grant execute on function public.edit_class(uuid,integer,text,text,uuid,integer,text) to authenticated;

create function hh_private.edit_session(p_session uuid,p_expected integer,p_title text,p_start timestamptz,p_end timestamptz,p_cancel boolean,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare target_class uuid; old_row public.sessions%rowtype; new_row public.sessions%rowtype;
begin
 if not hh_private.is_active_super_admin() then raise exception 'Super Admin required' using errcode='42501'; end if;
 if p_expected is null or p_expected<0 or p_cancel is null or p_reason is null or char_length(btrim(p_reason)) not between 1 and 500 then
   raise exception 'Invalid session change' using errcode='22023'; end if;
 select class_id into target_class from public.sessions where id=p_session;
 if target_class is null then return false; end if;
 perform 1 from public.classes where id=target_class for update;
 select * into old_row from public.sessions where id=p_session for update;
 if not found or old_row.revision<>p_expected then return false; end if;
 if old_row.cancelled_at is not null or old_row.starts_at<=now() or exists(select 1 from public.attendance where session_id=p_session)
 then raise exception 'Only future, active sessions can be changed' using errcode='23514'; end if;
 if p_cancel then
   update public.sessions set cancelled_at=now(),cancelled_by=auth.uid() where id=p_session returning * into new_row;
 else
   if p_title is null or char_length(btrim(p_title)) not between 1 and 120 or p_start is null or p_end is null
     or not isfinite(p_start) or not isfinite(p_end) or p_start<=now() or p_end<=p_start then
     raise exception 'Invalid future session dates' using errcode='22023'; end if;
   update public.sessions set title=btrim(p_title),starts_at=p_start,ends_at=p_end where id=p_session returning * into new_row;
 end if;
 insert into public.class_schedule_audit(class_id,session_id,actor_id,action,reason,before_state,after_state)
 values(target_class,p_session,auth.uid(),case when p_cancel then 'CANCEL_SESSION' else 'EDIT_SESSION' end,
 btrim(p_reason),to_jsonb(old_row),to_jsonb(new_row));
 return true;
end; $$;
revoke all on function hh_private.edit_session(uuid,integer,text,timestamptz,timestamptz,boolean,text) from public,anon,authenticated;
grant execute on function hh_private.edit_session(uuid,integer,text,timestamptz,timestamptz,boolean,text) to authenticated;
create function public.edit_session(p_session uuid,p_expected integer,p_title text,p_start timestamptz,p_end timestamptz,p_cancel boolean,p_reason text)
returns boolean language sql security invoker set search_path='' as $$
 select hh_private.edit_session(p_session,p_expected,p_title,p_start,p_end,p_cancel,p_reason)
$$;
revoke all on function public.edit_session(uuid,integer,text,timestamptz,timestamptz,boolean,text) from public,anon,authenticated;
grant execute on function public.edit_session(uuid,integer,text,timestamptz,timestamptz,boolean,text) to authenticated;

-- Cancellation does not delete a session or permit later attendance.
create function hh_private.prevent_cancelled_attendance() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.sessions where id=new.session_id and cancelled_at is null for share;
 if not found then raise exception 'Cancelled session' using errcode='23514'; end if;
 return new;
end; $$;
revoke all on function hh_private.prevent_cancelled_attendance() from public,anon,authenticated;
create trigger attendance_no_cancelled before insert or update on public.attendance for each row execute function hh_private.prevent_cancelled_attendance();

-- Enforce planning capacity in BOTH existing admissions and new class UI.
create function hh_private.check_placement_capacity() returns trigger language plpgsql security definer set search_path='' as $$
declare cap integer;
begin
 select capacity into cap from public.classes where id=new.class_id for update;
 if cap is not null and (select count(*) from public.breaking_barriers_placements where class_id=new.class_id and student_id<>new.student_id)>=cap
 then raise exception 'Cohort planning capacity reached' using errcode='23514'; end if;
 return new;
end; $$;
revoke all on function hh_private.check_placement_capacity() from public,anon,authenticated;
create trigger placement_capacity before insert or update of class_id on public.breaking_barriers_placements for each row execute function hh_private.check_placement_capacity();
-- Existing first assignment route also must honor already planned students.
create or replace function hh_private.assign_cohort_tutor(p_class uuid,p_tutor uuid,p_capacity integer)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not hh_private.is_active_super_admin() then raise exception 'Super Admin required' using errcode='42501'; end if;
 if p_class is null or p_tutor is null or p_capacity is null or p_capacity not between 1 and 500 then
   raise exception 'Invalid assignment' using errcode='22023'; end if;
 perform 1 from public.classes where id=p_class and programme_slug='special-breaking-barriers-2027' and cohort_code is not null and instructor_id is null for update;
 if not found then return false; end if;
 if p_capacity<(select count(*) from public.breaking_barriers_placements where class_id=p_class)
 then raise exception 'Capacity below existing assignments' using errcode='23514'; end if;
 update public.classes set instructor_id=p_tutor,capacity=p_capacity,assigned_by=auth.uid(),assigned_at=now() where id=p_class;
 return true;
end; $$;
commit;
