-- Đánh dấu hàng mẫu để web ghi rõ và xóa được hết trước khi mở bán.
alter table public.products
  add column is_sample boolean not null default false;
