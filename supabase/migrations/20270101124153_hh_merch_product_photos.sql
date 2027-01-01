create table public.hh_merch_photos (
 id uuid primary key default gen_random_uuid(),
 product_id text not null check (product_id in ('lanyard','hoodie','stickers','gift')),
 position integer not null check (position between 1 and 12),
 path text not null unique,
 alt text not null check (length(alt) between 1 and 160),
 uploaded boolean not null default true,
 unique(product_id,position)
);
alter table public.hh_merch_photos enable row level security;
revoke all on public.hh_merch_photos from public, anon, authenticated;
grant select,insert,delete on public.hh_merch_photos to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('hh-merch-product-photos','hh-merch-product-photos',true,3145728,array['image/jpeg','image/png','image/webp']);
insert into public.hh_merch_photos(product_id,position,path,alt,uploaded) values
('lanyard',1,'/brand/merchandise/lanyard-pedestal.webp','HH lanyard product display',false),
('lanyard',2,'/brand/merchandise/lanyard-flat.webp','Full lanyard flat lay',false),
('lanyard',3,'/brand/merchandise/lanyard-detail.webp','Close-up of lanyard clasp and printed branding',false),
('hoodie',1,'/brand/merchandise/hoodie-product.webp','HH hoodie front and back product view',false),
('hoodie',2,'/brand/merchandise/hoodie-model.webp','Model wearing HH hoodie, front and back',false);
