-- QA only: manual proof review, immutable invoice snapshots and private objects.
-- No membership, enrolment, refund, or entitlement is created here.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('hh-qa-payment-qr','hh-qa-payment-qr',false,524288,array['image/png','image/jpeg']),
       ('hh-qa-payment-receipts','hh-qa-payment-receipts',false,5242880,array['image/png','image/jpeg','application/pdf']);

create table public.payment_settings (
 id uuid primary key default gen_random_uuid(),
 payee_label text not null check (char_length(btrim(payee_label)) between 1 and 100),
 qr_path text not null unique,
 mime text not null check (mime in ('image/png','image/jpeg')),
 created_by uuid not null references public.profiles(id) on delete restrict,
 created_at timestamptz not null default now(),
 activated_at timestamptz
);
create table public.invoices (
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references public.learner_admissions(student_id) on delete restrict,
 plan_id uuid not null references public.membership_plans(id) on delete restrict,
 programme_name text not null,
 billing_month date not null check (extract(day from billing_month)=1),
 amount_sen integer not null check(amount_sen>0),
 currency text not null default 'MYR' check(currency='MYR'),
 method text not null default 'DUITNOW_QA' check(method='DUITNOW_QA'),
 settings_id uuid not null references public.payment_settings(id) on delete restrict,
 status text not null default 'AWAITING_PAYMENT' check(status in ('AWAITING_PAYMENT','PENDING_VERIFICATION','PAID','REJECTED','FAILED','REFUNDED','CANCELLED')),
 created_at timestamptz not null default now(),
 created_by uuid not null references public.profiles(id) on delete restrict,
 paid_at timestamptz,
 unique(student_id,plan_id,billing_month),
 check ((status='PAID' and paid_at is not null) or (status<>'PAID' and paid_at is null))
);
create index invoices_status_created_idx on public.invoices(status,created_at desc);
create table public.payment_receipts (
 id uuid primary key default gen_random_uuid(),
 invoice_id uuid not null references public.invoices(id) on delete restrict,
 object_path text not null unique,
 mime text not null check(mime in ('image/png','image/jpeg','application/pdf')),
 status text not null default 'RESERVED' check(status in ('RESERVED','SUBMITTED','APPROVED','REJECTED')),
 created_at timestamptz not null default now(),
 submitted_at timestamptz,
 reviewed_at timestamptz,
 reviewed_by uuid references public.profiles(id) on delete restrict,
 decision_reason text check (char_length(decision_reason)<=500),
 bank_reference text check (char_length(bank_reference)<=100),
 check((status='RESERVED' and submitted_at is null and reviewed_at is null and reviewed_by is null) or
       (status='SUBMITTED' and submitted_at is not null and reviewed_at is null and reviewed_by is null) or
       (status in ('APPROVED','REJECTED') and submitted_at is not null and reviewed_at is not null and reviewed_by is not null and decision_reason is not null)),
 check ((status='APPROVED' and bank_reference is not null) or (status<>'APPROVED' and bank_reference is null))
);
create unique index payment_receipt_open_idx on public.payment_receipts(invoice_id) where status in ('RESERVED','SUBMITTED','APPROVED');
create unique index payment_receipt_bank_ref_idx on public.payment_receipts(bank_reference) where status='APPROVED';
create index payment_receipt_invoice_idx on public.payment_receipts(invoice_id,created_at desc);

alter table public.payment_settings enable row level security;
alter table public.invoices enable row level security;
alter table public.payment_receipts enable row level security;
revoke all on public.payment_settings,public.invoices,public.payment_receipts from public,anon,authenticated;
grant select on public.payment_settings,public.invoices,public.payment_receipts to authenticated;
create policy qa_invoice_read on public.invoices for select to authenticated using (
 (select hh_private.is_active_administrator()) or (student_id=(select auth.uid()) and (select hh_private.is_approved_student())));
create policy qa_settings_read on public.payment_settings for select to authenticated using (
 (select hh_private.is_active_administrator()) or exists(select 1 from public.invoices i where i.settings_id=payment_settings.id and i.student_id=(select auth.uid()) and (select hh_private.is_approved_student())));
create policy qa_receipt_read on public.payment_receipts for select to authenticated using (
 exists(select 1 from public.invoices i where i.id=payment_receipts.invoice_id));

-- Only pre-reserved exact paths. No client overwrite or deletion policy.
create policy qa_payment_qr_insert on storage.objects for insert to authenticated with check (
 bucket_id='hh-qa-payment-qr' and (select hh_private.is_active_super_admin()) and exists(
 select 1 from public.payment_settings s where s.qr_path=name and s.created_by=(select auth.uid()) and s.activated_at is null));
create policy qa_payment_qr_select on storage.objects for select to authenticated using (
 bucket_id='hh-qa-payment-qr' and exists(select 1 from public.payment_settings s where s.qr_path=name));
create policy qa_payment_receipt_insert on storage.objects for insert to authenticated with check (
 bucket_id='hh-qa-payment-receipts' and (select hh_private.is_approved_student()) and exists(
 select 1 from public.payment_receipts r join public.invoices i on i.id=r.invoice_id
 where r.object_path=name and r.status='RESERVED' and i.student_id=(select auth.uid()) and i.status in ('AWAITING_PAYMENT','REJECTED')));
create policy qa_payment_receipt_select on storage.objects for select to authenticated using (
 bucket_id='hh-qa-payment-receipts' and exists(select 1 from public.payment_receipts r where r.object_path=name));

create function hh_private.qa_prepare_qr(p_payee text,p_mime text) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_id uuid:=gen_random_uuid();
begin
 if not hh_private.is_active_super_admin() then raise exception 'Super Admin required' using errcode='42501'; end if;
 if p_payee is null or char_length(btrim(p_payee)) not between 1 and 100 or p_mime is null or p_mime not in ('image/png','image/jpeg') then raise exception 'Invalid QR settings' using errcode='22023'; end if;
 perform 1 from public.profiles where id=auth.uid() for update;
 if (select count(*) from public.payment_settings where created_by=auth.uid() and created_at>now()-interval '1 day')>=10 then raise exception 'QR limit' using errcode='22023'; end if;
 insert into public.payment_settings(id,payee_label,qr_path,mime,created_by)
 values(v_id,btrim(p_payee),auth.uid()::text||'/'||v_id||case p_mime when 'image/png' then '.png' else '.jpg' end,p_mime,auth.uid());
 return v_id;
end; $$;
create function hh_private.qa_activate_qr(p_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare s public.payment_settings%rowtype;
begin
 if not hh_private.is_active_super_admin() then raise exception 'Super Admin required' using errcode='42501'; end if;
 select * into s from public.payment_settings where id=p_id for update;
 if not found or s.created_by<>auth.uid() then return false; end if;
 if s.activated_at is not null then return true; end if;
 if not exists(select 1 from storage.objects o where o.bucket_id='hh-qa-payment-qr' and o.name=s.qr_path
    and o.metadata->>'mimetype'=s.mime and case when o.metadata->>'size' ~ '^[0-9]{1,9}$' then (o.metadata->>'size')::integer between 1 and 524288 else false end) then return false; end if;
 update public.payment_settings set activated_at=now() where id=p_id;
 return true;
end; $$;
create function hh_private.qa_issue_invoice(p_student uuid,p_month date) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_plan uuid; v_price integer; v_name text; v_settings uuid; v_month date:=(date_trunc('month',now() at time zone 'Asia/Kuala_Lumpur'))::date;
begin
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
create function hh_private.qa_reserve_receipt(p_invoice uuid,p_mime text) returns uuid
language plpgsql security definer set search_path='' as $$
declare i public.invoices%rowtype; r public.payment_receipts%rowtype; v_id uuid:=gen_random_uuid();
begin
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
create function hh_private.qa_submit_receipt(p_receipt uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare i public.invoices%rowtype; r public.payment_receipts%rowtype;
begin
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
create function hh_private.qa_review_receipt(p_receipt uuid,p_approve boolean,p_amount_sen integer,p_reference text,p_reason text) returns boolean
language plpgsql security definer set search_path='' as $$
declare i public.invoices%rowtype; r public.payment_receipts%rowtype; v_ref text:=upper(btrim(p_reference));
begin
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
-- Private privileged implementation behind invoker wrappers, only authenticated.
revoke all on function hh_private.qa_prepare_qr(text,text) from public,anon,authenticated;
grant execute on function hh_private.qa_prepare_qr(text,text) to authenticated;
create function public.qa_prepare_qr(p_payee text,p_mime text) returns uuid language sql security invoker set search_path='' as $$ select hh_private.qa_prepare_qr(p_payee,p_mime) $$;
revoke all on function public.qa_prepare_qr(text,text) from public,anon,authenticated;
grant execute on function public.qa_prepare_qr(text,text) to authenticated;
revoke all on function hh_private.qa_activate_qr(uuid) from public,anon,authenticated;
grant execute on function hh_private.qa_activate_qr(uuid) to authenticated;
create function public.qa_activate_qr(p_id uuid) returns boolean language sql security invoker set search_path='' as $$ select hh_private.qa_activate_qr(p_id) $$;
revoke all on function public.qa_activate_qr(uuid) from public,anon,authenticated;
grant execute on function public.qa_activate_qr(uuid) to authenticated;
revoke all on function hh_private.qa_issue_invoice(uuid,date) from public,anon,authenticated;
grant execute on function hh_private.qa_issue_invoice(uuid,date) to authenticated;
create function public.qa_issue_invoice(p_student uuid,p_month date) returns uuid language sql security invoker set search_path='' as $$ select hh_private.qa_issue_invoice(p_student,p_month) $$;
revoke all on function public.qa_issue_invoice(uuid,date) from public,anon,authenticated;
grant execute on function public.qa_issue_invoice(uuid,date) to authenticated;
revoke all on function hh_private.qa_reserve_receipt(uuid,text) from public,anon,authenticated;
grant execute on function hh_private.qa_reserve_receipt(uuid,text) to authenticated;
create function public.qa_reserve_receipt(p_invoice uuid,p_mime text) returns uuid language sql security invoker set search_path='' as $$ select hh_private.qa_reserve_receipt(p_invoice,p_mime) $$;
revoke all on function public.qa_reserve_receipt(uuid,text) from public,anon,authenticated;
grant execute on function public.qa_reserve_receipt(uuid,text) to authenticated;
revoke all on function hh_private.qa_submit_receipt(uuid) from public,anon,authenticated;
grant execute on function hh_private.qa_submit_receipt(uuid) to authenticated;
create function public.qa_submit_receipt(p_receipt uuid) returns boolean language sql security invoker set search_path='' as $$ select hh_private.qa_submit_receipt(p_receipt) $$;
revoke all on function public.qa_submit_receipt(uuid) from public,anon,authenticated;
grant execute on function public.qa_submit_receipt(uuid) to authenticated;
revoke all on function hh_private.qa_review_receipt(uuid,boolean,integer,text,text) from public,anon,authenticated;
grant execute on function hh_private.qa_review_receipt(uuid,boolean,integer,text,text) to authenticated;
create function public.qa_review_receipt(p_receipt uuid,p_approve boolean,p_amount_sen integer,p_reference text,p_reason text) returns boolean language sql security invoker set search_path='' as $$ select hh_private.qa_review_receipt(p_receipt,p_approve,p_amount_sen,p_reference,p_reason) $$;
revoke all on function public.qa_review_receipt(uuid,boolean,integer,text,text) from public,anon,authenticated;
grant execute on function public.qa_review_receipt(uuid,boolean,integer,text,text) to authenticated;
commit;
