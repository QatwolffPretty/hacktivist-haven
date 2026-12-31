alter table public.sessions add column if not exists lesson_instructor_id uuid references public.profiles(id), add column if not exists lesson_assistant_id uuid references public.profiles(id);
alter table public.sessions add constraint lesson_staff_distinct check (lesson_assistant_id is null or (lesson_instructor_id is not null and lesson_assistant_id <> lesson_instructor_id));
create index if not exists sessions_lesson_instructor_idx on public.sessions(lesson_instructor_id);
create index if not exists sessions_lesson_assistant_idx on public.sessions(lesson_assistant_id);
create or replace function hh_private.validate_lesson_staff() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' and new.lesson_instructor_id is null then
  select c.instructor_id,c.trainer_assistant_id into new.lesson_instructor_id,new.lesson_assistant_id from public.classes c where c.id=new.class_id;
 end if;
 if new.lesson_instructor_id is not null and not exists(select 1 from public.profiles p join public.user_roles r on r.user_id=p.id join auth.users u on u.id=p.id where p.id=new.lesson_instructor_id and r.role='INSTRUCTOR' and p.account_status='ACTIVE' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)) then raise exception 'Invalid lesson instructor' using errcode='23514'; end if;
 if new.lesson_assistant_id is not null and not exists(select 1 from public.profiles p join public.user_roles r on r.user_id=p.id join auth.users u on u.id=p.id where p.id=new.lesson_assistant_id and r.role='INSTRUCTOR' and p.account_status='ACTIVE' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)) then raise exception 'Invalid lesson assistant' using errcode='23514'; end if;
 return new;
end $$;
revoke all on function hh_private.validate_lesson_staff() from public,anon,authenticated;
create trigger validate_lesson_staff before insert or update of lesson_instructor_id,lesson_assistant_id on public.sessions for each row execute function hh_private.validate_lesson_staff();
create or replace function hh_private.has_lesson_assignment(p_class uuid) returns boolean language sql stable security definer set search_path='' as $$ select hh_private.is_active_instructor() and exists(select 1 from public.sessions s where s.class_id=p_class and s.cancelled_at is null and auth.uid() in (s.lesson_instructor_id,s.lesson_assistant_id)); $$;
revoke all on function hh_private.has_lesson_assignment(uuid) from public,anon;
grant execute on function hh_private.has_lesson_assignment(uuid) to authenticated;
create policy classes_lesson_staff_read on public.classes for select to authenticated using(hh_private.has_lesson_assignment(id));
create policy sessions_lesson_staff_read on public.sessions for select to authenticated using((select hh_private.is_active_instructor()) and (select auth.uid()) in (lesson_instructor_id,lesson_assistant_id));
create or replace function hh_private.edit_lesson_staff(p_session uuid,p_expected integer,p_instructor uuid,p_assistant uuid,p_reason text) returns boolean language plpgsql security definer set search_path='' as $$
declare old_row public.sessions%rowtype; new_row public.sessions%rowtype;
begin
 if not hh_private.is_active_super_admin() then raise exception 'Super Admin required' using errcode='42501'; end if;
 if p_expected is null or p_expected<0 or p_instructor is null or p_instructor=p_assistant or p_reason is null or char_length(btrim(p_reason)) not between 1 and 500 then raise exception 'Invalid assignment' using errcode='22023'; end if;
 select * into old_row from public.sessions where id=p_session for update;
 if not found or old_row.revision<>p_expected then return false; end if;
 if old_row.cancelled_at is not null or old_row.starts_at<=now() or exists(select 1 from public.attendance where session_id=p_session) then raise exception 'Only future lessons can be reassigned' using errcode='23514'; end if;
 update public.sessions set lesson_instructor_id=p_instructor,lesson_assistant_id=p_assistant where id=p_session returning * into new_row;
 insert into public.class_schedule_audit(class_id,session_id,actor_id,action,reason,before_state,after_state) values(old_row.class_id,p_session,auth.uid(),'EDIT_SESSION',btrim(p_reason),to_jsonb(old_row),to_jsonb(new_row));
 return true;
end $$;
revoke all on function hh_private.edit_lesson_staff(uuid,integer,uuid,uuid,text) from public,anon;
grant execute on function hh_private.edit_lesson_staff(uuid,integer,uuid,uuid,text) to authenticated;
create or replace function public.edit_lesson_staff(p_session uuid,p_expected integer,p_instructor uuid,p_assistant uuid,p_reason text) returns boolean language sql set search_path='' as $$ select hh_private.edit_lesson_staff(p_session,p_expected,p_instructor,p_assistant,p_reason) $$;
revoke all on function public.edit_lesson_staff(uuid,integer,uuid,uuid,text) from public,anon;
grant execute on function public.edit_lesson_staff(uuid,integer,uuid,uuid,text) to authenticated;

CREATE OR REPLACE FUNCTION hh_private.class_assignment_roster()
 RETURNS TABLE(class_id uuid, class_title text, student_id uuid, display_name text, assignment_type text, assigned_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 with allowed as (select c.id,c.title from public.classes c where hh_private.is_active_administrator() or (hh_private.is_active_instructor() and (auth.uid() in (c.instructor_id,c.trainer_assistant_id) or hh_private.has_lesson_assignment(c.id)))),
 assigned as (select a.id,a.title,b.student_id,b.assigned_at,'Cohort placement'::text kind from allowed a join public.breaking_barriers_placements b on b.class_id=a.id
 union all select a.id,a.title,e.student_id,e.created_at,'Enrolled'::text from allowed a join public.enrolments e on e.class_id=a.id where not exists(select 1 from public.breaking_barriers_placements b where b.student_id=e.student_id and b.class_id=e.class_id))
 select a.id,a.title,a.student_id,p.display_name,a.kind,a.assigned_at from assigned a join public.profiles p on p.id=a.student_id
 where hh_private.active_student(a.student_id) order by a.title,p.display_name,a.student_id limit 500
$function$;
grant select (lesson_instructor_id,lesson_assistant_id), insert (lesson_instructor_id,lesson_assistant_id) on public.sessions to authenticated;
