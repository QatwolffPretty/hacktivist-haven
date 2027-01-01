begin;
create table public.hh_merch_shipping_rates (
 destination text primary key check(destination in ('MY-WEST','MY-SABAH','MY-SARAWAK','MY-LABUAN','SG','BN','CN','HK','ID','PH','TH','VN')),
 fee_sen integer check(fee_sen between 0 and 1000000),
 enabled boolean not null default false,
 check(not enabled or fee_sen is not null)
);
insert into public.hh_merch_shipping_rates(destination) values ('MY-WEST'),('MY-SABAH'),('MY-SARAWAK'),('MY-LABUAN'),('SG'),('BN'),('CN'),('HK'),('ID'),('PH'),('TH'),('VN');
alter table public.hh_merch_shipping_rates enable row level security;
revoke all on table public.hh_merch_shipping_rates from public,anon,authenticated;
grant select,update on table public.hh_merch_shipping_rates to service_role;
alter table public.hh_merch_orders add column shipping_destination text references public.hh_merch_shipping_rates(destination);
create function public.hh_merch_reserve_destination(p_items jsonb,p_destination text,p_expected_fee integer) returns jsonb language plpgsql security invoker set search_path='' as $$
declare setting public.hh_merch_settings; rate public.hh_merch_shipping_rates; variant public.hh_merch_variants; line record; snapshots jsonb:='[]'; subtotal integer:=0; new_order public.hh_merch_orders;
begin
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 10 then raise exception 'Invalid cart'; end if;
 select * into setting from public.hh_merch_settings where id=1 for share;
 if not found or not setting.enabled then raise exception 'Checkout disabled'; end if;
 select * into rate from public.hh_merch_shipping_rates where destination=p_destination for share;
 if not found or not rate.enabled or rate.fee_sen is null or p_expected_fee is distinct from rate.fee_sen then raise exception 'Delivery unavailable or fee has changed'; end if;
 if (select count(distinct sku) from jsonb_to_recordset(p_items) x(sku text,quantity integer))<>jsonb_array_length(p_items) then raise exception 'Duplicate SKU'; end if;
 for line in select * from jsonb_to_recordset(p_items) x(sku text,quantity integer) order by sku loop
  if line.quantity is null or line.quantity not between 1 and 10 then raise exception 'Invalid quantity'; end if;
  select * into variant from public.hh_merch_variants where sku=line.sku for update;
  if not found or not variant.enabled or (variant.stock is not null and variant.stock<line.quantity) then raise exception 'Out of stock'; end if;
  update public.hh_merch_variants set stock=stock-line.quantity where sku=variant.sku and stock is not null;
  subtotal:=subtotal+variant.price_sen*line.quantity;
  snapshots:=snapshots||jsonb_build_array(jsonb_build_object('sku',variant.sku,'name',variant.name,'size',variant.size,'price_sen',variant.price_sen,'quantity',line.quantity));
 end loop;
 insert into public.hh_merch_orders(items,subtotal_sen,shipping_sen,shipping_destination) values(snapshots,subtotal,rate.fee_sen,rate.destination) returning * into new_order;
 return to_jsonb(new_order);
end $$;
revoke all on function public.hh_merch_reserve_destination(jsonb,text,integer) from public,anon,authenticated;
grant execute on function public.hh_merch_reserve_destination(jsonb,text,integer) to service_role;
commit;
