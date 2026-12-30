create or replace function hh_private.available_cohort_choices() returns table(class_id uuid,title text,cohort_code text,preferred_window text,instructor_name text,capacity integer,remaining bigint,selected boolean) language sql stable security definer set search_path='' as $$
 select c.id,c.title,c.cohort_code,c.preferred_window,coalesce(p.display_name,'Instructor'),c.capacity,
 greatest(0,c.capacity-(select count(*) from public.breaking_barriers_placements b where b.class_id=c.id)),
 exists(select 1 from public.breaking_barriers_placements b where b.class_id=c.id and b.student_id=auth.uid())
 from public.classes c join public.profiles p on p.id=c.instructor_id
 where hh_private.is_approved_student() and c.programme_slug='special-breaking-barriers-2027' and c.cohort_code is not null and c.capacity>0 and not c.manual_enrolment_allowed
 and p.account_status='ACTIVE'
 order by c.cohort_code
$$;
create or replace function hh_private.choose_own_cohort(p_class uuid) returns text language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); existing uuid; cap integer;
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
 insert into public.breaking_barriers_placements(student_id,class_id,revision,assigned_by) values(actor,p_class,1,actor);
 insert into public.breaking_barriers_placement_events(student_id,revision,old_class_id,new_class_id,actor_id) values(actor,1,null,p_class,actor);
 return 'selected';
end $$;
