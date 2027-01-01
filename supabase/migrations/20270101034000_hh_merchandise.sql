begin;
create table public.hh_merch_settings (
 id integer primary key check (id=1), enabled boolean not null default false,
 shipping_sen integer check (shipping_sen between 0 and 100000)
);
insert into public.hh_merch_settings(id) values (1);
create table public.hh_merch_variants (
 sku text primary key, name text not null, size text not null,
 price_sen integer not null check(price_sen>0), stock integer check(stock>=0),
 enabled boolean not null default false, check(stock is not null or sku='gift-Standard')
);
insert into public.hh_merch_variants(sku,name,size,price_sen,stock)
values ('lanyard-Standard','HH Lanyard','Standard',1300,0),('stickers-Standard','Sticker Collection','Standard',600,0),('gift-Standard','Corporate Gift','Standard',5000,null);
insert into public.hh_merch_variants(sku,name,size,price_sen,stock)
select 'hoodie-'||size,'HH Hoodie',size,9000,0 from unnest(array['XS','S','M','L','XL','2XL','3XL']) size;
create table public.hh_merch_orders (
 id uuid primary key default gen_random_uuid(),
 items jsonb not null, subtotal_sen integer not null check(subtotal_sen>0), shipping_sen integer not null check(shipping_sen>=0),
 total_sen integer generated always as (subtotal_sen+shipping_sen) stored,
 payment_status text not null default 'PENDING' check(payment_status in ('PENDING','PAID','FAILED','EXPIRED','REVIEW')),
 fulfillment_status text not null default 'UNFULFILLED' check(fulfillment_status in ('UNFULFILLED','PROCESSING','SHIPPED','DELIVERED')),
 session_id text unique, payment_intent text unique, customer_email text, customer_phone text, shipping_address jsonb, receipt_url text, tracking text,
 created_at timestamptz not null default now(), paid_at timestamptz
);
alter table public.hh_merch_settings enable row level security;
alter table public.hh_merch_variants enable row level security;
alter table public.hh_merch_orders enable row level security;
revoke all on public.hh_merch_settings,public.hh_merch_variants,public.hh_merch_orders from anon,authenticated,public;
grant select,insert,update on public.hh_merch_settings,public.hh_merch_variants,public.hh_merch_orders to service_role;
create function public.hh_merch_reserve(p_items jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare setting public.hh_merch_settings; variant public.hh_merch_variants; line record; snapshots jsonb:='[]'; subtotal integer:=0; new_order public.hh_merch_orders;
begin
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 10 then raise exception 'Invalid cart'; end if;
 select * into setting from public.hh_merch_settings where id=1 for share;
 if not setting.enabled or setting.shipping_sen is null then raise exception 'Checkout disabled'; end if;
 if (select count(distinct sku) from jsonb_to_recordset(p_items) x(sku text,quantity integer))<>jsonb_array_length(p_items) then raise exception 'Duplicate SKU'; end if;
 for line in select * from jsonb_to_recordset(p_items) x(sku text,quantity integer) order by sku loop
  if line.quantity is null or line.quantity not between 1 and 10 then raise exception 'Invalid quantity'; end if;
  select * into variant from public.hh_merch_variants where sku=line.sku for update;
  if not found or not variant.enabled or (variant.stock is not null and variant.stock<line.quantity) then raise exception 'Out of stock'; end if;
  update public.hh_merch_variants set stock=stock-line.quantity where sku=variant.sku and stock is not null;
  subtotal:=subtotal+variant.price_sen*line.quantity;
  snapshots:=snapshots||jsonb_build_array(jsonb_build_object('sku',variant.sku,'name',variant.name,'size',variant.size,'price_sen',variant.price_sen,'quantity',line.quantity));
 end loop;
 insert into public.hh_merch_orders(items,subtotal_sen,shipping_sen) values(snapshots,subtotal,setting.shipping_sen) returning * into new_order;
 return to_jsonb(new_order);
end $$;
create function public.hh_merch_release(p_order uuid,p_status text) returns boolean language plpgsql security invoker set search_path='' as $$
declare orders public.hh_merch_orders; line record;
begin
 if p_status not in ('FAILED','EXPIRED') then raise exception 'Invalid status'; end if;
 select * into orders from public.hh_merch_orders where id=p_order for update;
 if not found or orders.payment_status<>'PENDING' then return false; end if;
 for line in select * from jsonb_to_recordset(orders.items) x(sku text,quantity integer) order by sku loop
  update public.hh_merch_variants set stock=stock+line.quantity where sku=line.sku and stock is not null;
 end loop;
 update public.hh_merch_orders set payment_status=p_status where id=p_order;
 return true;
end $$;
revoke all on function public.hh_merch_reserve(jsonb),public.hh_merch_release(uuid,text) from public,anon,authenticated;
grant execute on function public.hh_merch_reserve(jsonb),public.hh_merch_release(uuid,text) to service_role;
commit;
