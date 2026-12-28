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
- Mọi lần đổi trạng thái đi qua `change_order_status` (chỉ `service_role` gọi, tự kiểm vai trò và cặp hợp lệ, khóa `orders` rồi `variants` theo id, sửa tồn + ghi `stock_moves` + `order_events` cùng giao dịch). Riêng `hoan_tat → doi_tra` chỉ do `receive_return` thực hiện khi đã nhận lại đủ mọi món.

## Email xác nhận đơn

- `lib/email.ts` gọi thẳng API Resend bằng `fetch`. Thiếu `RESEND_API_KEY` hoặc `EMAIL_FROM` thì trang đặt hàng không hỏi email và không gửi gì. Địa chỉ gửi phải thuộc tên miền tiệm sở hữu và đã xác minh ở Resend.
- Gửi khi đơn vào `da_xac_nhan`: đặt COD, đổi sang COD, hoặc webhook báo nhận đủ tiền. Chạy bằng `after()`, tức là sau khi giao dịch đã xong và đã trả lời khách, nên email hỏng không làm hỏng đơn.
- Mỗi đơn một thư: phải đổi được `orders.confirmation_sent_at` từ `null` thì mới gửi, kèm `Idempotency-Key` theo mã đơn. Gửi hỏng cả hai lần thì trả lại `null`.
- Thư không ghi tên, số điện thoại hay địa chỉ, phòng khi khách gõ nhầm email.

## Đổi trả

`cho_duyet → da_duyet → da_nhan_hang → da_hoan_tien`, hoặc `cho_duyet → tu_choi`

- Bốn hàm chỉ `service_role` gọi, khóa `orders` trước rồi `variants` theo id: `create_return_request`, `review_return`, `receive_return`, `mark_refunded`. Ba hàm sau tự kiểm vai trò người làm.
- Khách gửi ở `/don-hang/[id]/doi-tra`: đúng số điện thoại đặt hàng hoặc đang đăng nhập đúng chủ đơn, sai thì mọi trường hợp nhận cùng một câu. Đơn phải `hoan_tat` và chưa đủ 7 ngày kể từ mốc trong `order_events`. Mỗi đơn một yêu cầu đang mở (unique index).
- Nhận hàng và hoàn tiền là hai bước. `receive_return` chỉ cộng tồn phần bán lại được, hàng hỏng chỉ ghi số lượng. `mark_refunded` chỉ ghi sổ, không chuyển tiền; mức tối đa là giá trị món đã trả cộng phí giao chưa hoàn ở các yêu cầu trước.
- Ảnh được thu nhỏ trên máy khách (cạnh dài 1600px), server kiểm byte đầu, lưu ở bucket riêng tư `doi-tra`. Nhân viên xem bằng link ký 5 phút.

## Món theo số seri

- Hàng cũ, hàng thủ công: mỗi món là một biến thể chỉ có một cái, kèm một dòng `units`. Giỏ hàng, `create_order`, hết hạn giữ, hủy và đổi trả chạy như biến thể thường, nên một seri chỉ bán được một lần nhờ đúng khóa tồn kho đang có.
- Trigger `variants_guard_unit_stock` chặn `stock + reserved > 1` cho món có seri, kể cả khi nhập kho hay kiểm kho nhầm.
- Chỉ `create_unit` (tạo biến thể, nhập kho 1 cái, ghi `stock_moves`) và `update_unit` ghi được bảng `units`, và chỉ `service_role` gọi. Khách đọc `units` theo quyền đọc `variants`.
- Trang `/san-pham/[slug]/[seri]` chỉ hiện ảnh gắn với món đó; chưa có ảnh riêng thì ghi rõ đang dùng ảnh chung.

## Phiếu kiểm nhạc cụ

- Nhân viên lập phiếu từ từng món của đơn `da_xac_nhan` hoặc `dang_dong_goi`. Mẫu kiểm theo loại nằm ở `lib/inspections.ts`; phiếu chép luôn tên mục kiểm, tên món và số seri nên sửa mẫu sau này không làm đổi phiếu cũ.
- Mã phiếu là uuid ngẫu nhiên, cũng là khóa chính. `anon` và `authenticated` không đọc được bảng `inspections` nên không liệt kê được mã; trang `/phieu-kiem/[ma]` đọc ở server theo đúng một mã và không chọn cột nào dẫn về đơn.
- Phiếu không sửa được, chỉ xóa rồi lập lại. Ảnh nằm ở bucket `san-pham`, thư mục `phieu-kiem/<mã phiếu>/`, xóa phiếu thì xóa ảnh.

## Chuyển khoản payOS và webhook

- `lib/payos.ts` chỉ chạy ở server, dùng `fetch` + `node:crypto` (không thêm thư viện), timeout 10 giây, kiểm câu trả lời bằng Zod. Ba khóa `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY` nằm trong `.env.local`; thiếu khóa thì web vẫn chạy COD, `isPayosConfigured()` trả `false`.
- `getOrCreatePaymentLink(orderId)` chỉ tạo link cho đơn `chuyen_khoan` đang `cho_thanh_toan` và chưa quá hạn. Đơn đã có link trả link cũ; hai yêu cầu cùng lúc chỉ ra một link. `description` là `"BS" + payment_code` (tối đa 9 ký tự), `expiredAt` là giây Unix của `expires_at`; lưu `payment_link_id`, `checkout_url`, `qr_code` trên đơn. Lỗi payOS trả kết quả lỗi rõ ràng, không làm hỏng đơn.
- Chữ ký tạo link: HMAC-SHA256 hex của `amount=..&cancelUrl=..&description=..&orderCode=..&returnUrl=..`. Chữ ký webhook: chỉ ký object `data` gốc, khóa sắp theo alphabet, nối `key=value` bằng `&`, `null`/`undefined` thành chuỗi rỗng, không URL-encode; so bằng `timingSafeEqual`. Kiểm trên `data` gốc trước khi lọc Zod nên chịu được trường mới payOS thêm.
- `POST /api/webhooks/payos` (`runtime = "nodejs"`): thiếu khóa → 503; JSON hỏng → 400; sai chữ ký → 401 không đụng database; chữ ký đúng nhưng `data` sai Zod → 400; `data.code` khác `"00"` hoặc mã đơn không có trong database → 200 bỏ qua; lỗi database → 500 để payOS gửi lại. `transactionDateTime` là giờ Việt Nam, đổi sang UTC trước khi lưu. Không ghi log nội dung webhook, số tài khoản hay khóa.
- `delete_demo_orders` (security definer, `search_path = ''`, chỉ `service_role`) chạy mỗi giờ bằng pg_cron, xóa đơn thử (`orders.is_demo`) quá 7 ngày và trả tồn, khóa cùng thứ tự với `expire_orders`. Đơn đã có `payments` thì không đụng tới; đơn có đổi trả hoặc phiếu kiểm thì giữ lại, chỉ xóa thông tin người nhận.
- `mark_paid` (security definer, `search_path = ''`, chỉ `service_role`) khóa `orders` trước như `expire_orders` rồi ghi `payments`, đổi trạng thái và ghi `order_events` cùng giao dịch. `reference` duy nhất nên gửi lại không ghi thêm. Đúng tiền: `cho_thanh_toan → da_xac_nhan` (kể cả đã quá 15 phút nếu cron chưa chuyển `het_han`). Sai tiền: `can_xu_ly`, vẫn giữ hàng. Tới sau `het_han`/`da_huy`: `can_xu_ly`, không tự giữ hàng. Trạng thái khác hoặc đơn COD: chỉ ghi `payments`.
- Trang `/thanh-toan/[id]`: chỉ mở khi đơn còn `cho_thanh_toan`, tải lại dùng mã cũ; giờ còn lại tính ở server; đơn hết chờ thì tự sang `/don-hang/[id]`. Chưa có khóa payOS thì form đặt hàng không hiện lựa chọn chuyển khoản và server cũng từ chối.
- `switch_order_to_cod(orderId)`: chỉ đơn `chuyen_khoan` `cho_thanh_toan` chưa quá hạn → `cod`/`da_xac_nhan`, xóa `expires_at`, giữ nguyên tồn và `stock_moves`, ghi event hệ thống; chỉ `service_role` gọi.
- Trang quản trị chi tiết đơn chuyển khoản có mục "Thanh toán": từng lần nhận tiền, tổng đã nhận so với tổng đơn, cảnh báo thiếu/thừa/nhận hai lần. Người làm là hệ thống hiện `"Hệ thống"` nhờ `order_events.is_system`.

## Bảng chính

| Bảng | Nội dung |
|---|---|
| `profiles` | Người dùng, vai trò: khách, nhân viên, chủ tiệm |
| `categories`, `brands` | Danh mục, hãng |
| `products` | Tên, slug, mô tả, giá, thông số (jsonb), trạng thái |
| `variants` | Màu, cỡ, SKU, giá riêng, `stock` (còn bán được, đã trừ phần giữ), `reserved` (đang giữ cho đơn) |
| `units` | Món có seri, mỗi dòng gắn đúng một biến thể: số seri (duy nhất), cân nặng (gam), tình trạng; ảnh riêng nằm ở `media.variant_id` |
| `inspections` | Phiếu kiểm trước khi giao: kết quả, ghi chú, ảnh, tên người kiểm; bật RLS, chỉ `service_role` đọc, thêm, xóa |
| `media` | Ảnh, âm thanh, thứ tự, mô tả thay thế, nguồn và giấy phép ảnh |
| `orders`, `order_items` | Đơn; giá và tên được chép lại lúc đặt |
| `order_events` | Lịch sử đổi trạng thái: ai, lúc nào, lý do; `is_system` đánh dấu việc do hệ thống làm |
| `payments` | Sổ nhận tiền chuyển khoản: `order_id`, `reference` duy nhất, `amount`, `paid_at` (UTC), `created_at`; không lưu tên hay số tài khoản người chuyển; bật RLS, chỉ `service_role` đọc/ghi |
| `stock_moves` | Mọi lần tăng giảm tồn và lý do |
| `return_requests`, `return_items` | Yêu cầu đổi trả, món trả, số bán lại được và số hỏng, số tiền đã hoàn; bật RLS, chỉ `service_role` đọc/ghi |
| `reviews` | Gắn với `order_item` đã hoàn tất |
| `bookings` | Lịch chơi thử, sửa nhạc cụ |

Tiền lưu bằng số nguyên đồng. Thời gian lưu UTC, hiển thị giờ Việt Nam.

## API

| Đường dẫn | Việc |
|---|---|
| `GET /api/products?q=&loai=&gia_max=&trang=` | Danh sách, tìm, lọc |
| `POST /api/orders` | Tạo đơn |
| server action ở `/tra-cuu` | Tra đơn bằng mã + số điện thoại, giới hạn số lần thử |
| `POST /api/webhooks/payos` | Nhận thanh toán payOS: kiểm chữ ký, ghi `payments`, đổi trạng thái qua `mark_paid` |
| `/admin/**` | Server action, kiểm vai trò ở từng action |

## Bảo mật

1. Server tự lấy giá từ database. Không tin giá, tổng tiền hay vai trò gửi từ trình duyệt.
2. Bật Row Level Security cho mọi bảng. Khóa `service_role` chỉ nằm ở server.
3. Webhook sai chữ ký thì từ chối. Mã giao dịch là duy nhất nên gửi lại không cộng tiền hai lần. Database chỉ cho `service_role` ghi `payments` và gọi `mark_paid`, `switch_order_to_cod`; `anon`/`authenticated` bị chặn ở cả bảng, hàm lẫn sequence.
4. Khóa bí mật nằm trong `.env.local`, không commit. Repo chỉ có `.env.example`.
5. File tải lên: kiểm loại và dung lượng ở server.
6. Giới hạn số lần thử ở đăng nhập, tra đơn, đặt hàng.
7. Chỉ thu tên, số điện thoại, địa chỉ, email. Không ghi các dữ liệu này vào log.

## Pháp lý khi bán thật

[Luật Thương mại điện tử 2025 và Nghị định 248/2026/NĐ-CP](https://thuvienphapluat.vn/phap-luat/chu-de/thuong-mai-dien-tu) có hiệu lực từ 01/07/2026. Trước khi nhận tiền thật, đọc văn bản gốc và hỏi người có chuyên môn về: thông báo website, thông tin người bán phải công khai, chính sách đổi trả, dữ liệu cá nhân, đăng ký kinh doanh và thuế. Tài liệu này không phải tư vấn pháp lý.
