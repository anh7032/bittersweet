-- 7 danh mục của tiệm, trùng với liên kết ở chân trang
insert into public.categories (name, slug, sort_order)
values
  ('Guitar & Ukulele', 'guitar-ukulele', 1),
  ('Phím', 'phim', 2),
  ('Trống & Gõ', 'trong-go', 3),
  ('Violin & Dây kéo', 'violin-day-keo', 4),
  ('Kèn & Sáo', 'ken-sao', 5),
  ('Nhạc cụ dân tộc', 'nhac-cu-dan-toc', 6),
  ('Phụ kiện', 'phu-kien', 7)
on conflict (slug) do nothing;
