alter table public.breaking_barriers_placement_events alter column new_class_id drop not null;
alter table public.breaking_barriers_placement_events drop constraint breaking_barriers_placement_events_check;
alter table public.breaking_barriers_placement_events add constraint breaking_barriers_placement_events_check check (old_class_id is distinct from new_class_id and (revision>1 or old_class_id is null));
CREATE OR REPLACE FUNCTION hh_private.choose_own_cohort(p_class uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); existing uuid; cap integer; next_revision integer;
begin
 if not hh_private.is_approved_student() then return 'not-approved'; end if;
 perform 1 from public.learner_admissions where student_id=actor for update;
 select class_id into existing from public.breaking_barriers_placements where student_id=actor;
 if existing=p_class then return 'selected'; end if;
 if existing is not null then return 'already-assigned'; end if;
 select c.capacity into cap from public.classes c join public.profiles p on p.id=c.instructor_id
 where c.id=p_class and c.programme_slug='special-breaking-barriers-2027' and c.cohort_code is not null and c.capacity>0 and not c.manual_enrolment_allowed and p.account_status='ACTIVE'
 for update of c;
 if not found then return 'unavailable'; end if;
 if (select count(*) from public.breaking_barriers_placements where class_id=p_class)>=cap then return 'full'; end if;
 select coalesce(max(revision),0)+1 into next_revision from public.breaking_barriers_placement_events where student_id=actor;
 insert into public.breaking_barriers_placements(student_id,class_id,revision,assigned_by) values(actor,p_class,next_revision,actor);
 insert into public.breaking_barriers_placement_events(student_id,revision,old_class_id,new_class_id,actor_id) values(actor,next_revision,null,p_class,actor);
 return 'selected';
end $function$;
CREATE OR REPLACE FUNCTION hh_private.assign_breaking_barriers_placement(p_student uuid, p_class uuid, p_expected_revision integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare old_row public.breaking_barriers_placements%rowtype;
 actor uuid := auth.uid();
 new_revision integer;
begin
 if not hh_private.is_active_super_admin() then raise exception 'Super Admin required' using errcode='42501'; end if;
 if p_student is null or p_class is null or p_expected_revision is null or p_expected_revision<0 then
   raise exception 'Invalid placement' using errcode='22023';
 end if;
 -- One placement per eligible learner, serialized even on first assignment.
 perform 1 from public.learner_admissions a join public.profiles p on p.id=a.student_id
  join auth.users u on u.id=p.id join public.user_roles r on r.user_id=p.id
  where a.student_id=p_student and p.account_status='ACTIVE' and r.role='STUDENT'
    and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
  for update of a;
 if not found then raise exception 'Approved active learner required' using errcode='23514'; end if;
 if not exists(select 1 from public.classes c where c.id=p_class
  and c.programme_slug='special-breaking-barriers-2027' and c.cohort_code is not null
  and not c.manual_enrolment_allowed) then raise exception 'Breaking Barriers cohort required' using errcode='23514'; end if;
 select * into old_row from public.breaking_barriers_placements where student_id=p_student;
 if coalesce(old_row.revision,0)<>p_expected_revision then return false; end if;
 if old_row.class_id=p_class then return true; end if;
 select greatest(coalesce(max(revision),0),coalesce(old_row.revision,0))+1 into new_revision from public.breaking_barriers_placement_events where student_id=p_student;
 insert into public.breaking_barriers_placements(student_id,class_id,revision,assigned_by)
 values(p_student,p_class,new_revision,actor)
 on conflict(student_id) do update set class_id=excluded.class_id,revision=excluded.revision,assigned_by=actor,assigned_at=now();
 insert into public.breaking_barriers_placement_events(student_id,revision,old_class_id,new_class_id,actor_id)
 values(p_student,new_revision,old_row.class_id,p_class,actor);
 return true;
end; $function$;
create function hh_private.undo_own_cohort(p_class uuid) returns text language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); current_row public.breaking_barriers_placements%rowtype; next_revision integer;
begin
 if actor is null or not hh_private.is_approved_student() then return 'not-approved'; end if;
 perform 1 from public.learner_admissions where student_id=actor for update;
 select * into current_row from public.breaking_barriers_placements where student_id=actor for update;
 if not found then return 'undone'; end if;
 if p_class is null or current_row.class_id<>p_class then return 'stale'; end if;
 if current_row.assigned_by<>actor or exists(select 1 from public.enrolments where student_id=actor and class_id=current_row.class_id) then return 'locked'; end if;
 perform 1 from public.classes where id=current_row.class_id for update;
 if exists(select 1 from public.enrolments where student_id=actor and class_id=current_row.class_id) then return 'locked'; end if;
 select greatest(coalesce(max(revision),0),current_row.revision)+1 into next_revision from public.breaking_barriers_placement_events where student_id=actor;
 delete from public.breaking_barriers_placements where student_id=actor;
 insert into public.breaking_barriers_placement_events(student_id,revision,old_class_id,new_class_id,actor_id) values(actor,next_revision,current_row.class_id,null,actor);
 return 'undone';
end $$;
revoke all on function hh_private.undo_own_cohort(uuid) from public,anon,authenticated;
grant execute on function hh_private.undo_own_cohort(uuid) to authenticated;
create function public.undo_own_cohort(p_class uuid) returns text language sql security invoker set search_path='' as $$ select hh_private.undo_own_cohort(p_class) $$;
revoke all on function public.undo_own_cohort(uuid) from public,anon,authenticated;
grant execute on function public.undo_own_cohort(uuid) to authenticated;
