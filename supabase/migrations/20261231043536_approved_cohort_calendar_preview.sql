create function hh_private.cohort_calendar_preview(p_start timestamptz,p_end timestamptz)
returns table(id uuid,class_id uuid,title text,starts_at timestamptz,ends_at timestamptz,class_title text,cohort_code text,programme_slug text)
language sql stable security definer set search_path='' as $$
 select s.id,c.id,s.title,s.starts_at,s.ends_at,c.title,c.cohort_code,c.programme_slug
 from hh_private.available_cohort_choices() choice
 join public.classes c on c.id=choice.class_id
 join public.sessions s on s.class_id=c.id
 where hh_private.is_approved_student()
 and (choice.selected or not exists(select 1 from public.breaking_barriers_placements b where b.student_id=auth.uid()))
 and p_end>p_start and p_end-p_start<=interval '45 days'
 and s.cancelled_at is null and s.starts_at<p_end and s.ends_at>p_start
 order by s.starts_at,s.id limit 251
$$;
revoke all on function hh_private.cohort_calendar_preview(timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function hh_private.cohort_calendar_preview(timestamptz,timestamptz) to authenticated;
create function public.cohort_calendar_preview(p_start timestamptz,p_end timestamptz)
returns table(id uuid,class_id uuid,title text,starts_at timestamptz,ends_at timestamptz,class_title text,cohort_code text,programme_slug text)
language sql stable security invoker set search_path='' as $$ select * from hh_private.cohort_calendar_preview(p_start,p_end) $$;
revoke all on function public.cohort_calendar_preview(timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.cohort_calendar_preview(timestamptz,timestamptz) to authenticated;
