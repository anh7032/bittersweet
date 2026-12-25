-- Kho file ảnh và âm thanh sản phẩm.
-- Ai cũng xem được qua bucket công khai; chỉ service_role được tải lên, sửa và xóa file.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'san-pham',
  'san-pham',
  true,
  4194304,
  array['image/jpeg', 'image/png', 'image/webp', 'audio/mpeg']
)
on conflict (id) do update
set
  name = excluded.name,
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "san-pham được xem công khai"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'san-pham');

create policy "san-pham chỉ service_role tải lên"
  on storage.objects for insert
  to service_role
  with check (bucket_id = 'san-pham');

create policy "san-pham chỉ service_role cập nhật"
  on storage.objects for update
  to service_role
  using (bucket_id = 'san-pham')
  with check (bucket_id = 'san-pham');

create policy "san-pham chỉ service_role xóa"
  on storage.objects for delete
  to service_role
  using (bucket_id = 'san-pham');
