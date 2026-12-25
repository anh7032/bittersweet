# Kiến trúc

## Công nghệ

| Phần | Chọn | Vì sao |
|---|---|---|
| Frontend + Backend | Next.js, TypeScript | Một dự án, một ngôn ngữ; trang sản phẩm render sẵn nên tốt cho Google |
| Database, đăng nhập, lưu file | Supabase (PostgreSQL) | Đã dùng ở dự án trước; có sẵn phân quyền từng dòng dữ liệu |
| Thanh toán | payOS (QR chuyển khoản) + COD | Có [SDK Node](https://www.npmjs.com/package/@payos/node) và webhook có chữ ký |
| Email | Resend | Chỉ cần gửi email giao dịch |
| Kiểm tra dữ liệu | Zod | Kiểm mọi dữ liệu từ ngoài vào |
| Test | Vitest, Playwright | Logic tiền và luồng đặt hàng |
| Chạy thật | Vercel + Supabase | Có HTTPS, CDN sẵn |

Dùng phiên bản do `create-next-app` cài ở tuần 1 rồi khóa bằng lockfile. Chưa cần Redis, hàng đợi hay tách microservice.

**Phải tự xác nhận trước khi bán thật:** điều kiện mở tài khoản và phí của payOS; gói miễn phí của Vercel, Supabase có cho mục đích thương mại không.

## Các thành phần của website nằm ở đâu

| Thành phần | Trong dự án |
|---|---|
| Domain, DNS | Tên miền trỏ về Vercel |
| Hosting, SSL, CDN | Vercel |
| Frontend | `app/` (trang), `components/` |
| API | `app/api/**/route.ts` và server action |
| Backend | `lib/` (logic nghiệp vụ, chỉ chạy trên server) |
| Database | Supabase Postgres, file SQL trong `supabase/migrations/` |
| File Storage | Supabase Storage: ảnh, âm thanh |
| Authentication | Supabase Auth |
| Cache | Cache của Next.js cho danh mục và sản phẩm |

## Luồng đặt hàng

```mermaid
sequenceDiagram
  participant K as Khách
  participant W as Next.js
  participant D as Postgres
  participant P as payOS
  K->>W: Bấm đặt hàng (id sản phẩm, số lượng)
  W->>D: create_order(): khóa tồn kho, tính tiền, giữ hàng 15 phút
  D-->>W: Mã đơn, tổng tiền
  W->>P: Tạo link thanh toán
  W-->>K: Hiện mã QR
  K->>P: Chuyển khoản
  P->>W: Webhook có chữ ký
  W->>W: Kiểm chữ ký, số tiền, mã đơn
  W->>D: mark_paid(), chạy lại nhiều lần vẫn đúng
  W-->>K: Email xác nhận
```

Trang "cảm ơn" chỉ đọc trạng thái đơn. Nó không bao giờ tự đánh dấu đã trả tiền.

## Trạng thái đơn

`cho_thanh_toan → da_xac_nhan → dang_dong_goi → dang_giao → hoan_tat`

- COD vào thẳng `da_xac_nhan` sau khi nhân viên gọi xác nhận. `cho_thanh_toan → da_xac_nhan` chỉ do webhook thanh toán T31 (đã kiểm chữ ký) thực hiện; nhân viên không tự xác nhận.
- `cho_thanh_toan` quá 15 phút → `het_han`, trả hàng về kho.
- Nhận tại tiệm: `dang_dong_goi → hoan_tat`, không qua `dang_giao`. Giao hàng (gồm đơn cũ chưa ghi cách nhận): `dang_dong_goi → dang_giao`; khách nhận hàng thì `dang_giao → hoan_tat`.
- Hủy được từ `cho_thanh_toan`, `da_xac_nhan`, `dang_dong_goi` và `can_xu_ly`; `dang_giao → da_huy` chỉ khi khách không nhận và hàng đã về tiệm. Mọi lần hủy bắt buộc ghi lý do.
- Tiền tới sau khi đơn hết hạn: đánh dấu `can_xu_ly`, báo nhân viên, không tự mở lại đơn. Hàng còn giữ thì xác nhận lại `da_xac_nhan` không đổi tồn; hàng đã trả về kho lúc hết hạn thì xác nhận lại phải giữ hàng lại (thiếu tồn thì từ chối), còn hủy thì không cộng tồn lần nữa. Mọi thao tác từ `can_xu_ly` bắt buộc ghi lý do.
- Mọi lần đổi trạng thái đi qua `change_order_status` (chỉ `service_role` gọi, tự kiểm vai trò và cặp hợp lệ, khóa `orders` rồi `variants` theo id, sửa tồn + ghi `stock_moves` + `order_events` cùng giao dịch). `doi_tra` chưa làm.

## Bảng chính

| Bảng | Nội dung |
|---|---|
| `profiles` | Người dùng, vai trò: khách, nhân viên, chủ tiệm |
| `categories`, `brands` | Danh mục, hãng |
| `products` | Tên, slug, mô tả, giá, thông số (jsonb), trạng thái |
| `variants` | Màu, cỡ, SKU, giá riêng, `stock` (còn bán được, đã trừ phần giữ), `reserved` (đang giữ cho đơn) |
| `units` | Từng món có seri: ảnh, cân nặng, phân hạng, phiếu kiểm |
| `media` | Ảnh, âm thanh, thứ tự, mô tả thay thế, nguồn và giấy phép ảnh |
| `orders`, `order_items` | Đơn; giá và tên được chép lại lúc đặt |
| `order_events` | Lịch sử đổi trạng thái: ai, lúc nào, lý do |
| `payments` | Mã giao dịch (duy nhất), số tiền, dữ liệu webhook |
| `stock_moves` | Mọi lần tăng giảm tồn và lý do |
| `reviews` | Gắn với `order_item` đã hoàn tất |
| `bookings` | Lịch chơi thử, sửa nhạc cụ |

Tiền lưu bằng số nguyên đồng. Thời gian lưu UTC, hiển thị giờ Việt Nam.

## API

| Đường dẫn | Việc |
|---|---|
| `GET /api/products?q=&loai=&gia_max=&trang=` | Danh sách, tìm, lọc |
| `POST /api/orders` | Tạo đơn |
| server action ở `/tra-cuu` | Tra đơn bằng mã + số điện thoại, giới hạn số lần thử |
| `POST /api/webhooks/payos` | Nhận thanh toán |
| `/admin/**` | Server action, kiểm vai trò ở từng action |

## Bảo mật

1. Server tự lấy giá từ database. Không tin giá, tổng tiền hay vai trò gửi từ trình duyệt.
2. Bật Row Level Security cho mọi bảng. Khóa `service_role` chỉ nằm ở server.
3. Webhook sai chữ ký thì từ chối. Mã giao dịch là duy nhất nên gửi lại không cộng tiền hai lần.
4. Khóa bí mật nằm trong `.env.local`, không commit. Repo chỉ có `.env.example`.
5. File tải lên: kiểm loại và dung lượng ở server.
6. Giới hạn số lần thử ở đăng nhập, tra đơn, đặt hàng.
7. Chỉ thu tên, số điện thoại, địa chỉ, email. Không ghi các dữ liệu này vào log.

## Pháp lý khi bán thật

[Luật Thương mại điện tử 2025 và Nghị định 248/2026/NĐ-CP](https://thuvienphapluat.vn/phap-luat/chu-de/thuong-mai-dien-tu) có hiệu lực từ 01/07/2026. Trước khi nhận tiền thật, đọc văn bản gốc và hỏi người có chuyên môn về: thông báo website, thông tin người bán phải công khai, chính sách đổi trả, dữ liệu cá nhân, đăng ký kinh doanh và thuế. Tài liệu này không phải tư vấn pháp lý.
