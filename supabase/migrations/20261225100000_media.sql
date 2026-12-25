-- Kho file ảnh và âm thanh sản phẩm.
-- Bucket công khai: ai có link đều xem được file mà không cần policy.
-- Cố ý không tạo policy nào trên storage.objects: khách không tải lên, sửa, xóa được,
-- và không liệt kê được kho để dò ảnh của sản phẩm còn nháp. service_role bỏ qua RLS.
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
