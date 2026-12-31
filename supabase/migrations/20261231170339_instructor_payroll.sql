create table hh_private.instructor_payroll_payments (
 session_id uuid not null references public.sessions(id),
 duty text not null check (duty in ('INSTRUCTOR','TRAINER_ASSISTANT')),
 staff_id uuid not null references public.profiles(id),
 staff_name text not null, class_title text not null, lesson_title text not null,
 starts_at timestamptz not null, ends_at timestamptz not null,
 amount_sen integer not null check ((duty='INSTRUCTOR' and amount_sen=4000) or (duty='TRAINER_ASSISTANT' and amount_sen=2500)),
 paid_at timestamptz not null default now(),
 payment_reference text not null check (length(btrim(payment_reference)) between 1 and 250),
 recorded_by uuid not null references public.profiles(id),
 primary key (session_id,duty)
);
alter table hh_private.instructor_payroll_payments enable row level security;
revoke all on hh_private.instructor_payroll_payments from public,anon,authenticated;
create view hh_private.payroll_assignments as
select s.id as session_id, a.duty, a.staff_id, coalesce(nullif(btrim(p.display_name),''),'Name unavailable') as staff_name,
 c.title as class_title, s.title as lesson_title, s.starts_at,s.ends_at,a.amount_sen
from public.sessions s join public.classes c on c.id=s.class_id
cross join lateral (values
 ('INSTRUCTOR',coalesce(s.lesson_instructor_id,c.instructor_id),4000),
 ('TRAINER_ASSISTANT',case when s.lesson_instructor_id is not null then s.lesson_assistant_id else c.trainer_assistant_id end,2500)
) a(duty,staff_id,amount_sen)
join public.profiles p on p.id=a.staff_id
where s.cancelled_at is null and (a.duty='INSTRUCTOR' or a.staff_id is distinct from coalesce(s.lesson_instructor_id,c.instructor_id));
revoke all on hh_private.payroll_assignments from public,anon,authenticated;
create function hh_private.payroll_month(p_month date)
returns table(session_id uuid,duty text,staff_id uuid,staff_name text,class_title text,lesson_title text,starts_at timestamptz,ends_at timestamptz,amount_sen integer,status text,paid_at timestamptz,payment_reference text)
language plpgsql stable security definer set search_path='' as $$
begin
 if not hh_private.is_active_super_admin() then raise exception 'Not authorized' using errcode='42501'; end if;
 if p_month is null or extract(day from p_month)<>1 then raise exception 'Invalid month'; end if;
 return query
 select p.session_id,p.duty,p.staff_id,p.staff_name,p.class_title,p.lesson_title,p.starts_at,p.ends_at,p.amount_sen,'PAID'::text,p.paid_at,p.payment_reference
 from hh_private.instructor_payroll_payments p
 where p.starts_at >= (p_month::timestamp at time zone 'Asia/Kuala_Lumpur') and p.starts_at < ((p_month+interval '1 month') at time zone 'Asia/Kuala_Lumpur')
 union all
 select a.session_id,a.duty,a.staff_id,a.staff_name,a.class_title,a.lesson_title,a.starts_at,a.ends_at,a.amount_sen,
 case when a.ends_at>now() then 'SCHEDULED' else 'PENDING' end,null::timestamptz,null::text
 from hh_private.payroll_assignments a
 where a.starts_at >= (p_month::timestamp at time zone 'Asia/Kuala_Lumpur') and a.starts_at < ((p_month+interval '1 month') at time zone 'Asia/Kuala_Lumpur')
 and not exists (select 1 from hh_private.instructor_payroll_payments p where p.session_id=a.session_id and p.duty=a.duty)
 order by starts_at,duty;
end $$;
create function hh_private.record_payroll_payment(p_session uuid,p_duty text,p_staff uuid,p_reference text)
returns boolean language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if not hh_private.is_active_super_admin() then raise exception 'Not authorized' using errcode='42501'; end if;
 if p_reference is null or length(btrim(p_reference)) not between 1 and 250 then raise exception 'Payment reference required'; end if;
 perform 1 from public.sessions s where s.id=p_session for update;
 insert into hh_private.instructor_payroll_payments(session_id,duty,staff_id,staff_name,class_title,lesson_title,starts_at,ends_at,amount_sen,payment_reference,recorded_by)
 select a.session_id,a.duty,a.staff_id,a.staff_name,a.class_title,a.lesson_title,a.starts_at,a.ends_at,a.amount_sen,btrim(p_reference),auth.uid()
 from hh_private.payroll_assignments a where a.session_id=p_session and a.duty=p_duty and a.staff_id=p_staff and a.ends_at<=now()
 on conflict do nothing;
 get diagnostics n=row_count;
 return n=1;
end $$;
create function public.payroll_month(p_month date)
returns table(session_id uuid,duty text,staff_id uuid,staff_name text,class_title text,lesson_title text,starts_at timestamptz,ends_at timestamptz,amount_sen integer,status text,paid_at timestamptz,payment_reference text)
language sql stable security invoker set search_path='' as $$select * from hh_private.payroll_month(p_month)$$;
create function public.record_payroll_payment(p_session uuid,p_duty text,p_staff uuid,p_reference text)
returns boolean language sql security invoker set search_path='' as $$select hh_private.record_payroll_payment(p_session,p_duty,p_staff,p_reference)$$;
revoke all on function hh_private.payroll_month(date),hh_private.record_payroll_payment(uuid,text,uuid,text),public.payroll_month(date),public.record_payroll_payment(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function hh_private.payroll_month(date),hh_private.record_payroll_payment(uuid,text,uuid,text),public.payroll_month(date),public.record_payroll_payment(uuid,text,uuid,text) to authenticated;
