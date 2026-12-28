# Nguồn ảnh

Mỗi ảnh trên web phải có dòng ở đây hoặc trong bảng `media` (tác giả, giấy phép, link gốc). Chỉ dùng ảnh tự chụp hoặc ảnh có giấy phép cho dùng thương mại và chỉnh sửa. Ảnh mẫu không được dùng để bán một món cụ thể.

## Ảnh cố định của trang chủ

Đã tách nền, cắt khung và nén sang WebP. Ngày lấy: 25/12/2026.

| File | Tên gốc | Tác giả | Giấy phép | Trang gốc |
|---|---|---|---|---|
| `public/tach-nen/guitar-ukulele.webp` | Guitar | The Metropolitan Museum of Art | CC0 | https://www.metmuseum.org/art/collection/search/503429 |
| `public/tach-nen/phim.webp` | Grand Piano | The Metropolitan Museum of Art | CC0 | https://www.metmuseum.org/art/collection/search/503056 |
| `public/tach-nen/trong-go.webp` | Pearl senｓitone classic 2 brass 002.jpg | Ocdp | CC0 | https://commons.wikimedia.org/wiki/File:Pearl_sen%EF%BD%93itone_classic_2_brass_002.jpg |
| `public/tach-nen/violin-day-keo.webp` | Violin | The Metropolitan Museum of Art | CC0 | https://www.metmuseum.org/art/collection/search/503443 |
| `public/tach-nen/ken-sao.webp` | Trumpet in G | The Metropolitan Museum of Art | CC0 | https://www.metmuseum.org/art/collection/search/501676 |
| `public/tach-nen/phu-kien.webp` | Custom guitar picks made from polystyrene.jpg | Diablanco | CC0 | https://commons.wikimedia.org/wiki/File:Custom_guitar_picks_made_from_polystyrene.jpg |
| `public/tach-nen/nhac-cu-dan-toc.webp` | Pipa (琵琶 ) | The Metropolitan Museum of Art | CC0 | https://www.metmuseum.org/art/collection/search/500625 |

## Ảnh hàng mẫu

1.064 ảnh từ Wikimedia Commons, The Met và Flickr. Tác giả, giấy phép và trang gốc của từng ảnh nằm trong `supabase/hang-mau.sql` và bảng `media`, hiện dưới ảnh ở trang sản phẩm. Ảnh đã nới nền cho vuông và thu nhỏ còn 800 px. Ngày lấy: 23–25/12/2026.

Nạp hàng mẫu: chạy hết migration, tải ảnh lên `san-pham/mau/`, rồi chạy `supabase/hang-mau.sql`. Chạy lại không tạo trùng.

Kiểm ảnh thiếu nguồn hoặc giấy phép, kết quả phải là 0:

```sql
select count(*) from public.media where '' in (trim(source_url), trim(author), trim(license));
```

Xóa hàng mẫu trước khi mở bán. Hàng mẫu đã nằm trong đơn thử thì phải xóa đơn thử trước:

```sql
begin;
delete from public.stock_moves where variant_id in (
  select v.id from public.variants v join public.products p on p.id = v.product_id where p.is_sample
);
delete from public.products where is_sample;
commit;
```

Sau đó xóa thư mục `mau` trong bucket `san-pham`.
