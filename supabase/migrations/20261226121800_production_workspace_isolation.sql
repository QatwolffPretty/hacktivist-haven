-- Production activation candidate: deny QA payment access by default.
begin;
create table hh_private.release_mode (
 singleton boolean primary key default true check(singleton),
 mode text not null default 'LOCKED' check(mode in ('LOCKED','QA','PRODUCTION'))
);
insert into hh_private.release_mode default values;
alter table hh_private.release_mode enable row level security;
revoke all on hh_private.release_mode from public,anon,authenticated;
create function hh_private.qa_mode() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select mode='QA' from hh_private.release_mode where singleton),false)
$$;
create function hh_private.workspace_mode() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select mode in ('QA','PRODUCTION') from hh_private.release_mode where singleton),false)
$$;
create function hh_private.production_mode() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select mode='PRODUCTION' from hh_private.release_mode where singleton),false)
$$;
revoke all on function hh_private.qa_mode(),hh_private.workspace_mode(),hh_private.production_mode() from public,anon,authenticated;
grant execute on function hh_private.qa_mode() to authenticated;

-- Even SECURITY DEFINER payment RPCs cannot write test records in production.
create function hh_private.guard_qa_payment_write() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not hh_private.qa_mode() or hh_private.manual_reconciliation_open() then
  raise exception 'QA payment writes disabled' using errcode='42501';
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
revoke all on function hh_private.guard_qa_payment_write() from public,anon,authenticated;
create trigger release_guard_invoices before insert or update or delete on public.invoices for each row execute function hh_private.guard_qa_payment_write();
create policy release_qa_invoices on public.invoices as restrictive for select to authenticated using ((select hh_private.qa_mode()));
create trigger release_guard_payment_settings before insert or update or delete on public.payment_settings for each row execute function hh_private.guard_qa_payment_write();
create policy release_qa_payment_settings on public.payment_settings as restrictive for select to authenticated using ((select hh_private.qa_mode()));
create trigger release_guard_payment_receipts before insert or update or delete on public.payment_receipts for each row execute function hh_private.guard_qa_payment_write();
create policy release_qa_payment_receipts on public.payment_receipts as restrictive for select to authenticated using ((select hh_private.qa_mode()));
create trigger release_guard_qa_memberships before insert or update or delete on public.qa_memberships for each row execute function hh_private.guard_qa_payment_write();
create policy release_qa_qa_memberships on public.qa_memberships as restrictive for select to authenticated using ((select hh_private.qa_mode()));

create policy release_qa_storage on storage.objects as restrictive for all to authenticated
 using (bucket_id not in ('hh-qa-payment-qr','hh-qa-payment-receipts') or (select hh_private.qa_mode()))
 with check (bucket_id not in ('hh-qa-payment-qr','hh-qa-payment-receipts') or (select hh_private.qa_mode()));
create or replace function hh_private.has_qa_class_entitlement(p_class uuid,p_session_start timestamptz)
returns boolean language sql stable security definer set search_path='' as $$
  select hh_private.qa_mode() and hh_private.is_approved_student() and exists(
    select 1 from public.qa_memberships m
      join public.invoices i on i.id=m.invoice_id
      join public.membership_plans mp on mp.id=i.plan_id
      join public.breaking_barriers_placements b on b.student_id=i.student_id
      join public.classes c on c.id=b.class_id
    where i.student_id=auth.uid() and i.status='PAID' and i.method='DUITNOW_QA'
      and c.id=p_class and c.programme_slug='special-breaking-barriers-2027'
      and c.programme_slug=mp.programme_slug and mp.kind='MONTHLY'
      and m.starts_at<=now() and now()<m.ends_at and m.activated_at<=now()
      and (p_session_start is null or (p_session_start>=m.starts_at and p_session_start<m.ends_at))
  )
$$;
create or replace function hh_private.paid_class_at(p_student uuid,p_class uuid,p_time timestamptz) returns boolean language sql stable security definer set search_path='' as $$
 select hh_private.active_student(p_student) and exists(select 1 from public.breaking_barriers_placements b
 join public.classes c on c.id=b.class_id where b.student_id=p_student and c.id=p_class and c.programme_slug='special-breaking-barriers-2027'
 and (case when hh_private.manual_reconciliation_open() then exists(select 1 from public.manual_payment_records m
 join public.membership_plans p on p.id=m.plan_id where m.student_id=b.student_id and m.voided_at is null and p.programme_slug=c.programme_slug and p.kind='MONTHLY'
 and p_time>=m.billing_month::timestamp at time zone 'Asia/Kuala_Lumpur' and p_time<(m.billing_month+interval '1 month') at time zone 'Asia/Kuala_Lumpur')
 else hh_private.qa_mode() and exists(select 1 from public.qa_memberships m join public.invoices i on i.id=m.invoice_id join public.membership_plans p on p.id=i.plan_id
 where i.student_id=b.student_id and i.status='PAID' and i.method='DUITNOW_QA' and p.programme_slug=c.programme_slug and p.kind='MONTHLY'
 and p_time>=m.starts_at and p_time<m.ends_at and m.activated_at<=now()) end))
$$;
create or replace function hh_private.manual_reconciliation_open() returns boolean language sql stable security definer set search_path='' as $$
 select hh_private.workspace_mode() and coalesce((select enabled from hh_private.manual_reconciliation_control where singleton),false)
$$;
create or replace function hh_private.labs_open() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select enabled from hh_private.lab_gate where singleton),false) and auth.uid() is not null and (hh_private.production_mode() or (hh_private.qa_mode() and not hh_private.manual_reconciliation_open()))
$$;
create or replace function hh_private.assessments_open() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and (hh_private.production_mode() or (hh_private.qa_mode() and not hh_private.manual_reconciliation_open())) and coalesce((select enabled from hh_private.assessment_gate where singleton),false)
$$;
create or replace function hh_private.events_open() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and (hh_private.production_mode() or (hh_private.qa_mode() and not hh_private.manual_reconciliation_open())) and coalesce((select enabled from hh_private.event_gate where singleton),false)
$$;
create or replace function hh_private.verify_certificate(p_code uuid) returns text language sql stable security definer set search_path='' as $$
 select case when not coalesce((select enabled and verification_enabled from hh_private.assessment_gate where singleton),false) or not (hh_private.production_mode() or (hh_private.qa_mode() and not hh_private.manual_reconciliation_open())) then 'UNAVAILABLE' else coalesce((select case when revoked_at is null then 'VALID' else 'REVOKED' end from public.certificates where id=p_code),'NOT_FOUND') end
$$;
create or replace function hh_private.inbox_open() returns boolean language sql stable security definer set search_path='' as $$
 select hh_private.workspace_mode() and coalesce((select enabled from hh_private.reporting_gate where singleton),false) and exists(
 select 1 from public.profiles p join auth.users u on u.id=p.id where p.id=auth.uid() and p.account_status='ACTIVE' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false))
$$;
create or replace function hh_private.report_rows(p_start date,p_end date,p_programme text,p_class uuid,p_instructor uuid,p_group text)
returns table(section text,label text,period text,value numeric,denominator numeric)
language plpgsql stable security definer set search_path='' as $$
begin
 if not hh_private.inbox_open() or not hh_private.is_active_administrator() then raise exception 'Access denied';end if;
 if p_start is null or p_end is null or not isfinite(p_start) or not isfinite(p_end) or p_end<=p_start or p_end-p_start>366 or p_start<date '2000-01-01' or p_end>date '2100-01-01' or p_group is null or p_group not in ('day','week','month') or char_length(coalesce(p_programme,''))>100 then raise exception 'Invalid filters';end if;
 return query
 with bounds as (
 select 'current'::text per,p_start a,p_end b union all select 'previous',p_start-(p_end-p_start),p_start
 ), periods as (
 select per,a,b,a::timestamp at time zone 'Asia/Kuala_Lumpur' lo,b::timestamp at time zone 'Asia/Kuala_Lumpur' hi from bounds
 ), cls as (
 select c.id,c.title,c.instructor_id,c.programme_slug from public.classes c where (p_programme is null or c.programme_slug=p_programme) and (p_class is null or c.id=p_class) and (p_instructor is null or c.instructor_id=p_instructor)
 ), marks as (
 select a.status,s.id,s.title,s.starts_at,c.title class_title,c.instructor_id from public.attendance a join public.sessions s on s.id=a.session_id join cls c on c.id=s.class_id where s.cancelled_at is null and s.ends_at<=now()
 ), money as (
 select m.received_on dt,m.programme_name product,m.amount_sen::numeric amount from public.manual_payment_records m join public.membership_plans mp on mp.id=m.plan_id where m.voided_at is null and (p_programme is null or mp.programme_slug=p_programme) and p_class is null and p_instructor is null
 ), qa_money as (
 select (i.paid_at at time zone 'Asia/Kuala_Lumpur')::date dt,i.amount_sen::numeric amount from public.invoices i join public.membership_plans mp on mp.id=i.plan_id where hh_private.qa_mode() and i.status='PAID' and (p_programme is null or mp.programme_slug=p_programme) and p_class is null and p_instructor is null
 ), assessments as (
 select s.submitted_at,s.student_id,r.score,r.passed,c.instructor_id from public.assessment_submissions s join cls c on c.id=s.class_id left join public.assessment_results r on r.submission_id=s.id
 )
 select 'overview'::text,'New enrolled learners'::text,b.per,count(distinct e.student_id)::numeric,null::numeric from periods b left join (public.enrolments e join cls c on c.id=e.class_id) on e.created_at>=b.lo and e.created_at<b.hi group by b.per
 union all select 'overview','Upcoming sessions',b.per,count(s.id)::numeric,null from periods b left join (public.sessions s join cls c on c.id=s.class_id) on s.starts_at>=b.lo and s.starts_at<b.hi and s.starts_at>=now() and s.cancelled_at is null group by b.per
 union all select 'overview','Attendance rate (recorded marks)',b.per,count(*) filter(where m.status in ('PRESENT','LATE'))::numeric,count(m.status)::numeric from periods b left join marks m on m.starts_at>=b.lo and m.starts_at<b.hi group by b.per
 union all select 'overview','Assessment submissions',b.per,count(a.submitted_at)::numeric,null from periods b left join assessments a on a.submitted_at>=b.lo and a.submitted_at<b.hi group by b.per
 union all select 'overview','Assessment review required',b.per,count(*) filter(where a.submitted_at is not null and a.score is null)::numeric,null from periods b left join assessments a on a.submitted_at>=b.lo and a.submitted_at<b.hi group by b.per
 union all select 'overview','Assessment passes',b.per,count(*) filter(where a.passed)::numeric,null from periods b left join assessments a on a.submitted_at>=b.lo and a.submitted_at<b.hi group by b.per
 union all select 'overview','Assessment failures',b.per,count(*) filter(where a.passed=false)::numeric,null from periods b left join assessments a on a.submitted_at>=b.lo and a.submitted_at<b.hi group by b.per
 union all select 'overview','Average assessment score',b.per,sum(a.score)::numeric,count(a.score)::numeric from periods b left join assessments a on a.submitted_at>=b.lo and a.submitted_at<b.hi group by b.per
 union all select 'overview','Lab participants',b.per,count(distinct l.student_id)::numeric,null from periods b left join (public.lab_attempts l join cls c on c.id=l.class_id) on l.created_at>=b.lo and l.created_at<b.hi group by b.per
 union all select 'overview','Completed lab attempts',b.per,count(r.attempt_id)::numeric,null from periods b left join (public.lab_results r join public.lab_attempts l on l.id=r.attempt_id join cls c on c.id=l.class_id) on r.reviewed_at>=b.lo and r.reviewed_at<b.hi and r.outcome='COMPLETED' group by b.per
 union all select 'overview','CTF participants',b.per,count(distinct r.student_id)::numeric,null from periods b left join (public.event_registrations r join public.events e on e.id=r.event_id join cls c on c.id=e.class_id) on r.registered_at>=b.lo and r.registered_at<b.hi and e.kind='CTF' and e.status='PUBLISHED' group by b.per
 union all select 'overview','Certificates issued (not revoked)',b.per,count(k.id)::numeric,null from periods b left join (public.certificates k join cls c on c.id=k.class_id) on k.issued_at>=b.lo and k.issued_at<b.hi and k.revoked_at is null group by b.per
 union all select 'revenue','Verified manual receipts (sen)',b.per,case when p_class is not null or p_instructor is not null then null else coalesce(sum(m.amount),0) end,null from periods b left join money m on m.dt>=b.a and m.dt<b.b group by b.per
 union all select 'revenue','QA receipts only (sen)',b.per,case when p_class is not null or p_instructor is not null then null else coalesce(sum(m.amount),0) end,null from periods b left join qa_money m on m.dt>=b.a and m.dt<b.b group by b.per
 union all select 'revenue_by_date',date_trunc(p_group,m.dt::timestamp)::date::text,b.per,sum(m.amount),null from periods b join money m on m.dt>=b.a and m.dt<b.b group by b.per,date_trunc(p_group,m.dt::timestamp)
 union all select 'revenue_by_product',m.product,b.per,sum(m.amount),null from periods b join money m on m.dt>=b.a and m.dt<b.b group by b.per,m.product
 union all select 'attendance',m.class_title||' / '||m.title||' / '||(m.starts_at at time zone 'Asia/Kuala_Lumpur')::date,b.per,count(*) filter(where m.status in ('PRESENT','LATE'))::numeric,count(*)::numeric from periods b join marks m on m.starts_at>=b.lo and m.starts_at<b.hi group by b.per,m.id,m.title,m.class_title,m.starts_at
 union all select 'progress',case when p.progress_percent=100 then '100%' when p.progress_percent>=75 then '75–99%' when p.progress_percent>=50 then '50–74%' when p.progress_percent>=25 then '25–49%' else '0–24%' end,'current',count(*)::numeric,null from public.latest_learning_progress p join cls c on c.id=p.class_id where p.recorded_at >= p_start::timestamp at time zone 'Asia/Kuala_Lumpur' and p.recorded_at < p_end::timestamp at time zone 'Asia/Kuala_Lumpur' group by 2
 union all select 'workload',coalesce(p.display_name,'Assigned tutor'),b.per,count(*)::numeric,null from periods b join assessments a on a.submitted_at>=b.lo and a.submitted_at<b.hi and a.score is null left join public.profiles p on p.id=a.instructor_id group by b.per,a.instructor_id,p.display_name
 union all select 'payment_status',i.status,b.per,count(*)::numeric,null from periods b join public.invoices i on i.created_at>=b.lo and i.created_at<b.hi join public.membership_plans mp on mp.id=i.plan_id where hh_private.qa_mode() and (p_programme is null or mp.programme_slug=p_programme) and p_class is null and p_instructor is null group by b.per,i.status
 union all select 'memberships','Active recorded members','current',case when p_class is not null or p_instructor is not null then null else count(distinct m.student_id)::numeric end,null from public.manual_payment_records m join public.membership_plans mp on mp.id=m.plan_id where m.voided_at is null and m.billing_month<= (now() at time zone 'Asia/Kuala_Lumpur')::date and (m.billing_month+interval '1 month')::date>(now() at time zone 'Asia/Kuala_Lumpur')::date and (p_programme is null or mp.programme_slug=p_programme)
 union all select 'memberships','Renewals due within seven days','current',case when p_class is not null or p_instructor is not null then null else count(distinct m.student_id)::numeric end,null from public.manual_payment_records m join public.membership_plans mp on mp.id=m.plan_id where m.voided_at is null and (m.billing_month+interval '1 month')::date>(now() at time zone 'Asia/Kuala_Lumpur')::date and (m.billing_month+interval '1 month')::date<=(now() at time zone 'Asia/Kuala_Lumpur')::date+7 and (p_programme is null or mp.programme_slug=p_programme) and not exists(select 1 from public.manual_payment_records n where n.student_id=m.student_id and n.plan_id=m.plan_id and n.voided_at is null and n.billing_month=(m.billing_month+interval '1 month')::date)
 order by 1,2,3 limit 5001;
end $$;

create or replace function hh_private.qa_prepare_qr(p_payee text,p_mime text) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_id uuid:=gen_random_uuid();
begin
 if not hh_private.qa_mode() or hh_private.manual_reconciliation_open() then raise exception 'QA billing disabled' using errcode='42501'; end if;
 if not hh_private.is_active_super_admin() then raise exception 'Super Admin required' using errcode='42501'; end if;
 if p_payee is null or char_length(btrim(p_payee)) not between 1 and 100 or p_mime is null or p_mime not in ('image/png','image/jpeg') then raise exception 'Invalid QR settings' using errcode='22023'; end if;
 perform 1 from public.profiles where id=auth.uid() for update;
 if (select count(*) from public.payment_settings where created_by=auth.uid() and created_at>now()-interval '1 day')>=10 then raise exception 'QR limit' using errcode='22023'; end if;
 insert into public.payment_settings(id,payee_label,qr_path,mime,created_by)
 values(v_id,btrim(p_payee),auth.uid()::text||'/'||v_id||case p_mime when 'image/png' then '.png' else '.jpg' end,p_mime,auth.uid());
 return v_id;
end; $$;

create or replace function hh_private.qa_activate_qr(p_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare s public.payment_settings%rowtype;
begin
 if not hh_private.qa_mode() or hh_private.manual_reconciliation_open() then raise exception 'QA billing disabled' using errcode='42501'; end if;
 if not hh_private.is_active_super_admin() then raise exception 'Super Admin required' using errcode='42501'; end if;
 select * into s from public.payment_settings where id=p_id for update;
 if not found or s.created_by<>auth.uid() then return false; end if;
 if s.activated_at is not null then return true; end if;
 if not exists(select 1 from storage.objects o where o.bucket_id='hh-qa-payment-qr' and o.name=s.qr_path
    and o.metadata->>'mimetype'=s.mime and case when o.metadata->>'size' ~ '^[0-9]{1,9}$' then (o.metadata->>'size')::integer between 1 and 524288 else false end) then return false; end if;
 update public.payment_settings set activated_at=now() where id=p_id;
 return true;
end; $$;

create or replace function hh_private.qa_issue_invoice(p_student uuid,p_month date) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_plan uuid; v_price integer; v_name text; v_settings uuid; v_month date:=(date_trunc('month',now() at time zone 'Asia/Kuala_Lumpur'))::date;
begin
 if not hh_private.qa_mode() or hh_private.manual_reconciliation_open() then raise exception 'QA billing disabled' using errcode='42501'; end if;
 if not hh_private.is_active_super_admin() then raise exception 'Super Admin required' using errcode='42501'; end if;
 if p_month is null or not isfinite(p_month) or extract(day from p_month)<>1 or p_month<v_month or p_month>v_month+interval '12 months' then raise exception 'Invalid billing month' using errcode='22023'; end if;
 perform 1 from public.learner_admissions a join public.breaking_barriers_placements b on b.student_id=a.student_id
 join public.classes c on c.id=b.class_id join public.profiles p on p.id=a.student_id
 join auth.users u on u.id=p.id join public.user_roles r on r.user_id=p.id and r.role='STUDENT'
 where p.id=p_student and p.account_status='ACTIVE' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
 and c.programme_slug='special-breaking-barriers-2027' for update of a;
 if not found then raise exception 'Eligible placed learner required' using errcode='23514'; end if;
 select m.id,m.price_sen,p.name into v_plan,v_price,v_name from public.membership_plans m join public.programmes p on p.slug=m.programme_slug
 where p.slug='special-breaking-barriers-2027' and m.kind='MONTHLY' and p.audience='adult' for share of m;
 if v_plan is null or v_price<=0 then raise exception 'Plan unavailable' using errcode='23514'; end if;
 select id into v_id from public.invoices where student_id=p_student and plan_id=v_plan and billing_month=p_month;
 if found then return v_id; end if;
 select id into v_settings from public.payment_settings where activated_at is not null order by activated_at desc,id desc limit 1;
 if v_settings is null then raise exception 'QR not configured' using errcode='23514'; end if;
 insert into public.invoices(student_id,plan_id,programme_name,billing_month,amount_sen,settings_id,created_by)
 values(p_student,v_plan,v_name,p_month,v_price,v_settings,auth.uid()) returning id into v_id;
 return v_id;
end; $$;

create or replace function hh_private.qa_reserve_receipt(p_invoice uuid,p_mime text) returns uuid
language plpgsql security definer set search_path='' as $$
declare i public.invoices%rowtype; r public.payment_receipts%rowtype; v_id uuid:=gen_random_uuid();
begin
 if not hh_private.qa_mode() or hh_private.manual_reconciliation_open() then raise exception 'QA billing disabled' using errcode='42501'; end if;
 if not hh_private.is_approved_student() then raise exception 'Student required' using errcode='42501'; end if;
 if p_mime is null or p_mime not in ('image/png','image/jpeg','application/pdf') then raise exception 'Invalid file type' using errcode='22023'; end if;
 select * into i from public.invoices where id=p_invoice and student_id=auth.uid() for update;
 if not found or i.status not in ('AWAITING_PAYMENT','REJECTED') then raise exception 'Invoice unavailable' using errcode='42501'; end if;
 select * into r from public.payment_receipts where invoice_id=i.id and status='RESERVED';
 if found then
   if r.mime<>p_mime then raise exception 'Existing reservation uses different file type' using errcode='22023'; end if;
   return r.id;
 end if;
 if (select count(*) from public.payment_receipts where invoice_id=i.id)>=3 then raise exception 'Receipt attempt limit' using errcode='22023'; end if;
 insert into public.payment_receipts(id,invoice_id,object_path,mime) values(v_id,i.id,auth.uid()::text||'/'||i.id||'/'||v_id||case p_mime when 'image/png' then '.png' when 'image/jpeg' then '.jpg' else '.pdf' end,p_mime);
 return v_id;
end; $$;

create or replace function hh_private.qa_submit_receipt(p_receipt uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare i public.invoices%rowtype; r public.payment_receipts%rowtype;
begin
 if not hh_private.qa_mode() or hh_private.manual_reconciliation_open() then raise exception 'QA billing disabled' using errcode='42501'; end if;
 if not hh_private.is_approved_student() then raise exception 'Student required' using errcode='42501'; end if;
 select i0.* into i from public.invoices i0 join public.payment_receipts r0 on r0.invoice_id=i0.id where r0.id=p_receipt and i0.student_id=auth.uid() for update of i0;
 if not found then raise exception 'Receipt unavailable' using errcode='42501'; end if;
 select * into r from public.payment_receipts where id=p_receipt for update;
 if r.status='SUBMITTED' and i.status='PENDING_VERIFICATION' then return true; end if;
 if r.status<>'RESERVED' or i.status not in ('AWAITING_PAYMENT','REJECTED') then return false; end if;
 if not exists(select 1 from storage.objects o where o.bucket_id='hh-qa-payment-receipts' and o.name=r.object_path and o.metadata->>'mimetype'=r.mime
  and case when o.metadata->>'size' ~ '^[0-9]{1,9}$' then (o.metadata->>'size')::integer between 1 and 5242880 else false end) then return false; end if;
 update public.payment_receipts set status='SUBMITTED',submitted_at=now() where id=r.id;
 update public.invoices set status='PENDING_VERIFICATION' where id=i.id;
 return true;
end; $$;

create or replace function hh_private.qa_review_receipt(p_receipt uuid,p_approve boolean,p_amount_sen integer,p_reference text,p_reason text) returns boolean
language plpgsql security definer set search_path='' as $$
declare i public.invoices%rowtype; r public.payment_receipts%rowtype; v_ref text:=upper(btrim(p_reference));
begin
 if not hh_private.qa_mode() or hh_private.manual_reconciliation_open() then raise exception 'QA billing disabled' using errcode='42501'; end if;
 if not hh_private.is_active_administrator() then raise exception 'Administrator required' using errcode='42501'; end if;
 if p_approve is null or p_reason is null or char_length(btrim(p_reason)) not between 1 and 500 then raise exception 'Reason required' using errcode='22023'; end if;
 select i0.* into i from public.invoices i0 join public.payment_receipts r0 on r0.invoice_id=i0.id where r0.id=p_receipt for update of i0;
 if not found or i.student_id=auth.uid() then raise exception 'Not authorised to review' using errcode='42501'; end if;
 select * into r from public.payment_receipts where id=p_receipt for update;
 if r.status in ('APPROVED','REJECTED') then return r.reviewed_by=auth.uid() and r.status=case when p_approve then 'APPROVED' else 'REJECTED' end and r.decision_reason=btrim(p_reason) and (not p_approve or (r.bank_reference=v_ref and p_amount_sen=i.amount_sen)); end if;
 if i.status<>'PENDING_VERIFICATION' or r.status<>'SUBMITTED' then return false; end if;
 if p_approve and (p_amount_sen is distinct from i.amount_sen or v_ref is null or char_length(v_ref) not between 4 and 100) then raise exception 'Exact amount and reference required' using errcode='22023'; end if;
 if p_approve and not exists(select 1 from storage.objects o where o.bucket_id='hh-qa-payment-receipts' and o.name=r.object_path) then return false; end if;
 update public.payment_receipts set status=case when p_approve then 'APPROVED' else 'REJECTED' end,
 reviewed_by=auth.uid(),reviewed_at=now(),decision_reason=btrim(p_reason),bank_reference=case when p_approve then v_ref else null end where id=r.id;
 update public.invoices set status=case when p_approve then 'PAID' else 'REJECTED' end,paid_at=case when p_approve then now() else null end where id=i.id;
 return true;
end; $$;

-- Signed-in server route can distinguish a deliberately locked release from an accepted database.
create function public.production_workspace_open() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and hh_private.production_mode() and exists(
 select 1 from public.profiles p join auth.users u on u.id=p.id
 where p.id=auth.uid() and p.account_status='ACTIVE' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false))
$$;
revoke all on function public.production_workspace_open() from public,anon,authenticated;
grant execute on function public.production_workspace_open() to authenticated;
commit;
