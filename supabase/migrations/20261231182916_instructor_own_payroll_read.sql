create or replace function hh_private.payroll_month(p_month date)
returns table(session_id uuid,duty text,staff_id uuid,staff_name text,class_title text,lesson_title text,starts_at timestamptz,ends_at timestamptz,amount_sen integer,status text,paid_at timestamptz,payment_reference text)
language plpgsql stable security definer set search_path='' as $$
declare
 is_admin boolean := hh_private.is_active_super_admin();
 own_id uuid := auth.uid();
begin
 if own_id is null or not (is_admin or hh_private.is_active_instructor()) then raise exception 'Not authorized' using errcode='42501'; end if;
 if p_month is null or extract(day from p_month)<>1 then raise exception 'Invalid month'; end if;
 return query
 select p.session_id,p.duty,p.staff_id,p.staff_name,p.class_title,p.lesson_title,p.starts_at,p.ends_at,p.amount_sen,'PAID'::text,p.paid_at,p.payment_reference
 from hh_private.instructor_payroll_payments p
 where (is_admin or p.staff_id=own_id)
 and p.starts_at >= (p_month::timestamp at time zone 'Asia/Kuala_Lumpur') and p.starts_at < ((p_month+interval '1 month') at time zone 'Asia/Kuala_Lumpur')
 union all
 select a.session_id,a.duty,a.staff_id,a.staff_name,a.class_title,a.lesson_title,a.starts_at,a.ends_at,a.amount_sen,
 case when a.ends_at>now() then 'SCHEDULED' else 'PENDING' end,null::timestamptz,null::text
 from hh_private.payroll_assignments a
 where (is_admin or a.staff_id=own_id)
 and a.starts_at >= (p_month::timestamp at time zone 'Asia/Kuala_Lumpur') and a.starts_at < ((p_month+interval '1 month') at time zone 'Asia/Kuala_Lumpur')
 and not exists (select 1 from hh_private.instructor_payroll_payments p where p.session_id=a.session_id and p.duty=a.duty)
 order by starts_at,duty;
end $$;
revoke all on function hh_private.payroll_month(date),public.payroll_month(date) from public,anon,authenticated;
grant execute on function hh_private.payroll_month(date),public.payroll_month(date) to authenticated;
