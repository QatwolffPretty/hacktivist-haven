create function hh_private.available_cohort_choices() returns table(class_id uuid,title text,cohort_code text,preferred_window text,instructor_name text,capacity integer,remaining bigint,selected boolean) language sql stable security definer set search_path='' as $$
 select c.id,c.title,c.cohort_code,c.preferred_window,coalesce(p.display_name,'Instructor'),c.capacity,
 greatest(0,c.capacity-(select count(*) from public.breaking_barriers_placements b where b.class_id=c.id)),
 exists(select 1 from public.breaking_barriers_placements b where b.class_id=c.id and b.student_id=auth.uid())
 from public.classes c join public.profiles p on p.id=c.instructor_id
 where hh_private.is_approved_student() and c.programme_slug='special-breaking-barriers-2027' and c.cohort_code is not null and c.capacity>0 and not c.manual_enrolment_allowed
 and p.account_status='ACTIVE' and exists(select 1 from public.programmes pr where pr.slug=c.programme_slug and pr.active)
 order by c.cohort_code
$$;
create function hh_private.choose_own_cohort(p_class uuid) returns text language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); existing uuid; cap integer;
begin
 if not hh_private.is_approved_student() then return 'not-approved'; end if;
 perform 1 from public.learner_admissions where student_id=actor for update;
 select class_id into existing from public.breaking_barriers_placements where student_id=actor;
 if existing=p_class then return 'selected'; end if;
 if existing is not null then return 'already-assigned'; end if;
 select c.capacity into cap from public.classes c join public.profiles p on p.id=c.instructor_id
 where c.id=p_class and c.programme_slug='special-breaking-barriers-2027' and c.cohort_code is not null and c.capacity>0 and not c.manual_enrolment_allowed and p.account_status='ACTIVE'
 and exists(select 1 from public.programmes pr where pr.slug=c.programme_slug and pr.active) for update of c;
 if not found then return 'unavailable'; end if;
 if (select count(*) from public.breaking_barriers_placements where class_id=p_class)>=cap then return 'full'; end if;
 insert into public.breaking_barriers_placements(student_id,class_id,revision,assigned_by) values(actor,p_class,1,actor);
 insert into public.breaking_barriers_placement_events(student_id,revision,old_class_id,new_class_id,actor_id) values(actor,1,null,p_class,actor);
 return 'selected';
end $$;
create function hh_private.class_assignment_roster() returns table(class_id uuid,class_title text,student_id uuid,display_name text,assignment_type text,assigned_at timestamptz) language sql stable security definer set search_path='' as $$
 with allowed as (select c.id,c.title from public.classes c where hh_private.is_active_administrator() or (hh_private.is_active_instructor() and auth.uid() in (c.instructor_id,c.trainer_assistant_id))),
 assigned as (select a.id,a.title,b.student_id,b.assigned_at,'Cohort placement'::text kind from allowed a join public.breaking_barriers_placements b on b.class_id=a.id
 union all select a.id,a.title,e.student_id,e.created_at,'Enrolled'::text from allowed a join public.enrolments e on e.class_id=a.id where not exists(select 1 from public.breaking_barriers_placements b where b.student_id=e.student_id and b.class_id=e.class_id))
 select a.id,a.title,a.student_id,p.display_name,a.kind,a.assigned_at from assigned a join public.profiles p on p.id=a.student_id
 where hh_private.active_student(a.student_id) order by a.title,p.display_name,a.student_id limit 500
$$;
revoke all on function hh_private.available_cohort_choices(),hh_private.choose_own_cohort(uuid),hh_private.class_assignment_roster() from public,anon,authenticated;
grant execute on function hh_private.available_cohort_choices(),hh_private.choose_own_cohort(uuid),hh_private.class_assignment_roster() to authenticated;
create function public.available_cohort_choices() returns table(class_id uuid,title text,cohort_code text,preferred_window text,instructor_name text,capacity integer,remaining bigint,selected boolean) language sql stable security invoker set search_path='' as $$ select * from hh_private.available_cohort_choices() $$;
create function public.choose_own_cohort(p_class uuid) returns text language sql security invoker set search_path='' as $$ select hh_private.choose_own_cohort(p_class) $$;
create function public.class_assignment_roster() returns table(class_id uuid,class_title text,student_id uuid,display_name text,assignment_type text,assigned_at timestamptz) language sql stable security invoker set search_path='' as $$ select * from hh_private.class_assignment_roster() $$;
revoke all on function public.available_cohort_choices(),public.choose_own_cohort(uuid),public.class_assignment_roster() from public,anon,authenticated;
grant execute on function public.available_cohort_choices(),public.choose_own_cohort(uuid),public.class_assignment_roster() to authenticated;
