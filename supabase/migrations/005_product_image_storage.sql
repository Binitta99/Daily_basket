-- Storage setup for product images. Run once in the Supabase SQL editor.
-- Bucket name must match BUCKET in src/pages/AdminProductsPage.tsx ("Daily Basket").

insert into storage.buckets (id, name, public)
values ('Daily Basket', 'Daily Basket', true)
on conflict (id) do update set public = true;   -- public = image URLs open without a key

-- Anyone can view product images
drop policy if exists "public read product images" on storage.objects;
create policy "public read product images" on storage.objects
  for select using (bucket_id = 'Daily Basket');

-- Only admins can upload / replace / delete
drop policy if exists "admin write product images" on storage.objects;
create policy "admin write product images" on storage.objects
  for all to authenticated
  using (bucket_id = 'Daily Basket'
         and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
  with check (bucket_id = 'Daily Basket'
         and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
