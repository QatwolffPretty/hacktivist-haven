create table public.manual_transfer_evidence (
 id uuid primary key, student_email text not null check (student_email = lower(btrim(student_email)) and length(student_email) between 3 and 254 and position('@' in student_email)>1),
 student_name text not null check (length(student_name) between 1 and 150),
 programme text not null check (length(programme) between 1 and 150),
 billing_month date not null check (extract(day from billing_month)=1),
 amount_sen integer not null check (amount_sen between 1 and 100000000),
 received_on date not null,
 bank_reference text not null unique check (bank_reference=upper(btrim(bank_reference)) and length(bank_reference) between 1 and 120),
 receipt_path text not null unique check (receipt_path in (id::text||'.pdf',id::text||'.png',id::text||'.jpg')),
 recorded_by uuid not null default auth.uid() references auth.users(id),
 created_at timestamptz not null default now()
);
alter table public.manual_transfer_evidence enable row level security;
revoke all on public.manual_transfer_evidence from public, anon, authenticated;
grant select,insert on public.manual_transfer_evidence to authenticated;
create policy manual_transfer_admin_read on public.manual_transfer_evidence for select to authenticated using ((select hh_private.is_active_super_admin()));
create policy manual_transfer_admin_insert on public.manual_transfer_evidence for insert to authenticated with check ((select hh_private.is_active_super_admin()) and recorded_by=(select auth.uid()) and exists(select 1 from storage.objects o where o.bucket_id='hh-manual-transfer-receipts' and o.name=receipt_path));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('hh-manual-transfer-receipts','hh-manual-transfer-receipts',false,3145728,array['application/pdf','image/jpeg','image/png']);
create policy manual_transfer_receipt_read on storage.objects for select to authenticated using (bucket_id='hh-manual-transfer-receipts' and (select hh_private.is_active_super_admin()));
create policy manual_transfer_receipt_upload on storage.objects for insert to authenticated with check (bucket_id='hh-manual-transfer-receipts' and (select hh_private.is_active_super_admin()) and name ~ '^[0-9a-f-]{36}[.](pdf|png|jpg)$');
create policy manual_transfer_receipt_cleanup on storage.objects for delete to authenticated using (bucket_id='hh-manual-transfer-receipts' and (select hh_private.is_active_super_admin()) and owner_id=(select auth.uid())::text and not exists(select 1 from public.manual_transfer_evidence e where e.receipt_path=name));
