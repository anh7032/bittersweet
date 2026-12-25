# Bittersweet: danh sách task

Mỗi task vừa một buổi, 1–5 giờ. Task kéo quá hai buổi thì tách nhỏ và ghi lý do vào [STATUS.md](STATUS.md). Người phụ trách mọi task: Duy Anh.

Mỗi task ở đây là một GitHub Issue. File này là bản gốc: sửa ở đây rồi chạy `node scripts/backlog.mjs --sync` để cập nhật issue. Tiến độ xem trên GitHub, quy trình ở [CONTRIBUTING.md](../CONTRIBUTING.md).

Ký hiệu: ⏱ ước lượng · 📅 hạn · ⛓ phụ thuộc · 🏷 nhãn · 📁 file · ✅ xong khi · ▶ cách kiểm · 🧠 phần cần tự giải thích được.

**P0** thiếu thì không mở bán được · **P1** cần để dùng tốt · **P2** có thì hay, cắt đầu tiên khi trễ.

## M0 — Nền móng · hạn 2027-01-03

> Web trống nhưng thật: có link HTTPS, đúng thương hiệu, PR lỗi bị chặn.

### T00 — Khung Next.js, TypeScript, lint, Vitest
- ⏱ 3 h · 📅 2026-12-29 · ⛓ không · 🏷 P0 area:infra type:chore
- **Mục tiêu:** một lệnh duy nhất cho biết code có ổn không.
- **Việc cần làm:** tạo dự án bằng `create-next-app`; bật TypeScript strict; thêm Vitest và một test mẫu; gom lint, kiểm kiểu, test, build vào `npm run check`; ghi phiên bản Node vào `.nvmrc`.
- 📁 `package.json`, `app/`, `vitest.config.ts`, `.nvmrc`
- ✅ Clone sang thư mục mới, `npm ci` rồi `npm run check` đều qua. README có cách chạy.
- ▶ `npm run check`
- 🧠 Server component khác client component ở đâu.

### T01 — CI chặn PR lỗi, bảo vệ nhánh main
- ⏱ 2 h · 📅 2026-12-30 · ⛓ T00 · 🏷 P0 area:infra type:chore
- **Mục tiêu:** `main` luôn chạy được.
- **Việc cần làm:** workflow chạy `npm run check` cho mỗi PR; job `identity` chạy `.githooks/commit-msg` trên từng commit của PR; bật branch protection yêu cầu hai job này xanh.
- 📁 `.github/workflows/ci.yml`
- ✅ PR cố tình làm hỏng test bị chặn merge; PR có commit sai quy tắc tên cũng bị chặn.
- ▶ Mở một PR thử có test sai, xem nút merge bị khóa, rồi đóng PR.
- 🧠 Vì sao kiểm trên CI dù đã có hook ở máy.

### T02 — Màu, chữ, logo, khung trang
- ⏱ 4 h · 📅 2027-01-01 · ⛓ T00 · 🏷 P0 area:frontend type:feature
- **Mục tiêu:** mọi trang sau này dùng chung một bộ màu, chữ, đầu trang và chân trang.
- **Việc cần làm:** đưa bảng màu trong `DESIGN.md` thành biến CSS cho nền sáng và tối; tải Playball, Be Vietnam Pro qua `next/font`; làm đầu trang, menu điện thoại, chân trang; đặt favicon.
- 📁 `app/layout.tsx`, `app/globals.css`, `components/site-header.tsx`, `components/site-footer.tsx`
- ✅ Đúng ở 375px và 1280px, sáng và tối; không cuộn ngang; menu mở, đóng được bằng bàn phím.
- ▶ `npm run dev`, xem ở hai cỡ màn hình.
- 🧠 Vì sao đặt tên biến theo vai trò (`--action`) thay vì theo màu.

### T03 — Đưa lên Vercel, mỗi PR một bản xem trước
- ⏱ 2 h · 📅 2027-01-02 · ⛓ T00 · 🏷 P0 area:infra type:chore
- **Mục tiêu:** xem thay đổi trên điện thoại thật trước khi merge.
- **Việc cần làm:** nối repo với Vercel; tạo `.env.example` chỉ có tên biến; chặn Google lập chỉ mục cho tới T74.
- 📁 `.env.example`, `app/robots.ts`
- ✅ Link HTTPS mở được trên điện thoại; PR mới có link xem trước.
- ▶ `curl -I <link>` trả về 200.
- 🧠 Biến môi trường nào được lộ ra trình duyệt, biến nào không.

### T04 — Trang không tìm thấy và trang lỗi
- ⏱ 1 h · 📅 2027-01-03 · ⛓ T02 · 🏷 P1 area:frontend type:feature
- **Mục tiêu:** khách gặp lỗi vẫn biết đi đâu tiếp.
- **Việc cần làm:** làm `not-found` và `error`, có link về trang chủ và nút thử lại.
- 📁 `app/not-found.tsx`, `app/error.tsx`
- ✅ Đường dẫn sai trả mã 404; trang lỗi không lộ chi tiết kỹ thuật.
- ▶ Mở `/khong-co-trang-nay`.
- 🧠 Vì sao trang 404 phải trả đúng mã 404.

## M1 — Xem hàng · hạn 2027-01-17

> Khách tìm, lọc, xem ảnh thật và nghe thử nhạc cụ trên link thật.

### T10 — Bảng sản phẩm, migration, phân quyền
- ⏱ 4 h · 📅 2027-01-05 · ⛓ T00 · 🏷 P0 area:db type:feature
- **Mục tiêu:** dựng lại database từ số 0 bằng một lệnh.
- **Việc cần làm:** cài Supabase CLI chạy ở máy; viết migration cho `categories`, `brands`, `products`, `variants`, `media`; bật RLS cho mọi bảng; sinh kiểu TypeScript từ database.
- 📁 `supabase/migrations/`, `lib/db.ts`
- ✅ Test bằng khóa công khai: đọc được sản phẩm đang bán, không đọc được bản nháp, không sửa được gì.
- ▶ `npx supabase db reset`, rồi `npm test`
- 🧠 RLS chặn ở đâu khi khóa công khai nằm sẵn trong trình duyệt.

### T11 — Hơn 1.000 sản phẩm mẫu với ảnh chụp thật
- ⏱ 4 h · 📅 2027-01-07 · ⛓ T10 · 🏷 P0 area:content type:chore
- **Mục tiêu:** có hàng để làm giao diện, không dùng hình vẽ.
- **Việc cần làm:** chọn đủ 7 nhóm; tìm ảnh có giấy phép dùng thương mại; lưu nguồn, tác giả, giấy phép cho từng ảnh; viết mô tả thay thế; đánh dấu là hàng mẫu.
- 📁 `supabase/hang-mau.sql`, `docs/IMAGE_SOURCES.md`
- ✅ Hơn 1.000 sản phẩm, đủ 7 nhóm; không ảnh nào thiếu nguồn hoặc giấy phép; giao diện ghi rõ "hàng mẫu".
- ▶ Truy vấn đếm ảnh thiếu giấy phép trả về 0.
- 🧠 Ảnh miễn phí khác ảnh được dùng thương mại ở đâu.

### T12 — Trang chủ
- ⏱ 3 h · 📅 2027-01-09 · ⛓ T02, T11 · 🏷 P0 area:frontend type:feature
- **Mục tiêu:** mở ra là biết tiệm bán mọi loại nhạc cụ.
- **Việc cần làm:** ảnh lớn và slogan; lối vào 7 danh mục bằng ảnh; hàng mới; địa chỉ và giờ mở cửa.
- 📁 `app/page.tsx`
- ✅ Thấy ít nhất 3 loại nhạc cụ khác nhau khi chưa cuộn trên máy tính; ảnh không làm trang nhảy khi tải.
- ▶ Lighthouse trên link xem trước: CLS dưới 0,1.
- 🧠 Vì sao phải khai báo sẵn kích thước ảnh.

### T13 — Trang danh mục và danh sách sản phẩm
- ⏱ 3 h · 📅 2027-01-10 · ⛓ T02, T11 · 🏷 P0 area:frontend type:feature
- **Mục tiêu:** mỗi loại nhạc cụ có một địa chỉ riêng.
- **Việc cần làm:** trang `/nhac-cu/[danh-muc]`; thẻ sản phẩm; phân trang; trạng thái đang tải, trống, lỗi, hết hàng.
- 📁 `app/nhac-cu/`, `components/product-card.tsx`
- ✅ Đủ 7 danh mục; danh mục sai trả 404; đủ bốn trạng thái.
- ▶ `npm run check`, mở lần lượt 7 link.
- 🧠 Phân trang ở database khác cắt mảng ở trình duyệt thế nào.

### T14 — Tìm không dấu, lọc, sắp xếp
- ⏱ 4 h · 📅 2027-01-13 · ⛓ T13 · 🏷 P0 area:backend type:feature
- **Mục tiêu:** gõ "dan tranh" ra "Đàn tranh".
- **Việc cần làm:** tìm bằng `unaccent` của Postgres; lọc loại, hãng, giá, còn hàng; giữ bộ lọc trên URL; kiểm tham số bằng Zod.
- 📁 `lib/products.ts`, `app/tim-kiem/`
- ✅ Test có và không dấu, chữ đ, chữ hoa, tham số sai; gửi link cho người khác thấy đúng kết quả.
- ▶ `npm test -- products`
- 🧠 Vì sao để bộ lọc trên URL thay vì trong state.

### T15 — Trang sản phẩm
- ⏱ 4 h · 📅 2027-01-15 · ⛓ T11 · 🏷 P0 area:frontend type:feature
- **Mục tiêu:** đủ thông tin để quyết định mua.
- **Việc cần làm:** bộ ảnh nhiều góc và phóng to; chọn màu, cỡ; thông số; tồn kho; giao hàng, đổi trả; dữ liệu cấu trúc cho Google.
- 📁 `app/san-pham/[slug]/`
- ✅ Vuốt ảnh được trên điện thoại, dùng được bằng bàn phím; đổi biến thể thì giá, tồn, ảnh đổi theo.
- ▶ `npm run check`; kiểm link bằng Rich Results Test.
- 🧠 Dữ liệu cấu trúc giúp gì cho kết quả tìm kiếm.

### T16 — Trình nghe thử
- ⏱ 3 h · 📅 2027-01-17 · ⛓ T15 · 🏷 P1 area:frontend type:feature
- **Mục tiêu:** nghe được tiếng nhạc cụ ngay trên trang.
- **Việc cần làm:** dùng thẻ `audio` có sẵn của trình duyệt; phát, dừng, tua; chỉ tải file khi khách bấm.
- 📁 `components/audio-player.tsx`
- ✅ Bấm bài mới thì bài cũ dừng; dùng được bằng bàn phím; file lỗi thì báo rõ.
- ▶ Mở tab Network: chưa bấm thì chưa tải file âm thanh.
- 🧠 Vì sao trình duyệt chặn tự phát âm thanh.

## M2 — Đặt hàng · hạn 2027-02-07

> Khách đặt đơn COD trọn vẹn, tồn kho không bao giờ âm.

### T20 — Giỏ hàng
- ⏱ 4 h · 📅 2027-01-20 · ⛓ T15 · 🏷 P0 area:frontend type:feature
- **Mục tiêu:** gom hàng trước khi đặt, không cần tài khoản.
- **Việc cần làm:** lưu mã biến thể và số lượng ở máy khách; lấy giá, tồn từ server khi mở giỏ; báo khi giá đổi hoặc hết hàng.
- 📁 `app/gio-hang/`, `lib/cart.ts`
- ✅ Tải lại trang vẫn còn; sửa giá trong trình duyệt không đổi được tổng tiền.
- ▶ `npm test -- cart`
- 🧠 Vì sao không lưu giá trong giỏ.

### T21 — Đăng nhập, quên mật khẩu, vai trò
- ⏱ 4 h · 📅 2027-01-23 · ⛓ T10 · 🏷 P0 area:backend type:feature
- **Mục tiêu:** phân biệt khách, nhân viên, chủ tiệm.
- **Việc cần làm:** dùng Supabase Auth; bảng `profiles` có vai trò; chặn `/admin` ở server; giới hạn số lần thử.
- 📁 `app/tai-khoan/`, `lib/auth.ts`, `supabase/migrations/`
- ✅ Test: khách mở `/admin` bị từ chối; khách không tự đổi được vai trò của mình.
- ▶ `npm test -- auth`
- 🧠 Xác thực khác phân quyền thế nào.

### T22 — Tạo đơn, khóa tồn kho
- ⏱ 5 h · 📅 2027-01-27 · ⛓ T10 · 🏷 P0 area:db type:feature
- **Mục tiêu:** hai người mua món cuối cùng thì chỉ một người được.
- **Việc cần làm:** bảng `orders`, `order_items`, `stock_moves`; hàm `create_order()` khóa dòng tồn, tính tiền từ giá trong database, giữ hàng 15 phút; chép tên và giá vào đơn; mã chống gửi trùng.
- 📁 `supabase/migrations/`, `lib/orders.ts`
- ✅ Test: 20 yêu cầu cùng lúc mua món cuối, đúng 1 đơn thành công; gửi trùng một mã chỉ tạo 1 đơn.
- ▶ `npm test -- orders`
- 🧠 `select ... for update` làm gì khi hai giao dịch chạy cùng lúc.

### T23 — Thông tin nhận hàng và phí giao
- ⏱ 4 h · 📅 2027-01-30 · ⛓ T20, T22 · 🏷 P0 area:frontend type:feature
- **Mục tiêu:** đặt được hàng trên điện thoại mà không cần tài khoản.
- **Việc cần làm:** form tên, số điện thoại, địa chỉ; phí giao theo khu vực và cỡ hàng; chọn nhận tại tiệm; kiểm lại bằng Zod ở server.
- 📁 `app/dat-hang/`, `lib/shipping.ts`
- ✅ Lỗi hiện dưới từng ô; gửi lỗi không mất dữ liệu đã gõ; phí giao do server tính.
- ▶ `npm test -- shipping`
- 🧠 Vì sao kiểm ở trình duyệt rồi vẫn phải kiểm ở server.

### T24 — Đặt COD và trang kết quả đơn
- ⏱ 2 h · 📅 2027-01-31 · ⛓ T23 · 🏷 P0 area:frontend type:feature
- **Mục tiêu:** đơn đầu tiên đi hết đường.
- **Việc cần làm:** nối form với `create_order()`; trang kết quả đọc trạng thái đơn từ database; khóa nút khi đang gửi.
- 📁 `app/don-hang/`
- ✅ Bấm đặt hai lần liên tiếp chỉ ra một đơn; tải lại trang kết quả không tạo đơn mới.
- ▶ Đặt một đơn trên link xem trước, xem dòng mới trong `orders`.
- 🧠 Vì sao trang kết quả không được tự đổi trạng thái đơn.

### T25 — Test tự động từ tìm hàng tới đặt COD
- ⏱ 3 h · 📅 2027-02-02 · ⛓ T24 · 🏷 P0 area:infra type:test
- **Mục tiêu:** sửa chỗ khác mà hỏng luồng mua thì biết ngay.
- **Việc cần làm:** Playwright chạy trên Supabase ở máy; đi từ tìm kiếm, sản phẩm, giỏ, đặt hàng; chạy ở cỡ điện thoại và máy tính.
- 📁 `e2e/dat-cod.spec.ts`, `.github/workflows/ci.yml`
- ✅ Chạy ở mỗi PR và là điều kiện để merge.
- ▶ `npx playwright test`
- 🧠 Test đầu cuối nên phủ gì, không nên phủ gì.

### T26 — Tra cứu đơn
- ⏱ 3 h · 📅 2027-02-04 · ⛓ T24 · 🏷 P1 area:backend type:feature
- **Mục tiêu:** khách không tài khoản vẫn theo dõi được đơn.
- **Việc cần làm:** tra bằng mã đơn và số điện thoại; giới hạn số lần thử; che bớt địa chỉ.
- 📁 `app/tra-cuu/`
- ✅ Sai mã và sai số điện thoại cho cùng một câu trả lời; thử quá giới hạn thì bị chặn.
- ▶ `npm test -- checkout` và `npm run test:db`
- 🧠 Câu báo lỗi có thể làm lộ thông tin thế nào.

### T27 — Hồ sơ và đơn của tôi
- ⏱ 2 h · 📅 2027-02-05 · ⛓ T21, T24 · 🏷 P1 area:frontend type:feature
- **Mục tiêu:** khách có tài khoản xem lại đơn và địa chỉ.
- **Việc cần làm:** sửa tên, số điện thoại, địa chỉ; danh sách và chi tiết đơn.
- 📁 `app/tai-khoan/`
- ✅ Test: người này không mở được đơn của người kia dù biết mã.
- ▶ `npm run test:db -- my-orders`
- 🧠 Lỗi đổi mã trên URL để xem dữ liệu người khác là gì.

## M3 — Thanh toán · hạn 2027-02-21

> Chuyển khoản QR thử nghiệm chạy trọn, tiền và tồn kho luôn khớp.

### T30 — Tạo mã QR payOS và trang chờ
- ⏱ 4 h · 📅 2027-02-16 · ⛓ T24 · 🏷 P0 area:payment type:feature
- **Mục tiêu:** khách quét mã là đúng số tiền, đúng đơn.
- **Việc cần làm:** tạo link thanh toán ở server; trang chờ có mã QR, số tiền, đồng hồ 15 phút; tự cập nhật khi đơn đổi trạng thái.
- 📁 `lib/payos.ts`, `app/thanh-toan/`
- ✅ Tải lại trang dùng lại mã cũ; payOS lỗi thì khách được chọn thử lại hoặc COD.
- ▶ `npm test -- payos`, rồi thử bằng tài khoản thử nghiệm.
- 🧠 Vì sao khóa payOS chỉ nằm ở server.

### T31 — Nhận webhook thanh toán
- ⏱ 4 h · 📅 2027-02-18 · ⛓ T30 · 🏷 P0 area:payment type:feature
- **Mục tiêu:** chỉ có payOS mới đánh dấu được đơn đã trả tiền.
- **Việc cần làm:** kiểm chữ ký; so số tiền và mã đơn; mã giao dịch là duy nhất; ghi thanh toán và đổi trạng thái trong một giao dịch.
- 📁 `app/api/webhooks/payos/route.ts`, `supabase/migrations/`
- ✅ Test: sai chữ ký bị từ chối; gửi lại 3 lần chỉ ghi 1; sai số tiền hoặc tới muộn thì thành `can_xu_ly`.
- ▶ `npm test -- webhook`
- 🧠 Vì sao webhook có thể tới nhiều lần hoặc sai thứ tự.

### T32 — Hết hạn giữ hàng, trả về kho
- ⏱ 3 h · 📅 2027-02-20 · ⛓ T31 · 🏷 P0 area:db type:feature
- **Mục tiêu:** đơn bỏ dở không giữ hàng mãi.
- **Việc cần làm:** hàm `expire_orders()` chạy định kỳ bằng `pg_cron`; trả tồn và ghi `stock_moves`; dùng cùng khóa với webhook.
- 📁 `supabase/migrations/`
- ✅ Test: chạy hai lần chỉ trả tồn một lần; tiền tới đúng lúc hết hạn không làm sai tồn.
- ▶ `npm test -- expire`
- 🧠 Hai việc cùng sửa một đơn thì việc nào thắng, vì sao.

### T33 — Email xác nhận đơn
- ⏱ 2 h · 📅 2027-02-21 · ⛓ T31 · 🏷 P1 area:backend type:feature
- **Mục tiêu:** khách có bằng chứng đã đặt.
- **Việc cần làm:** gửi bằng Resend khi đơn được xác nhận; có mã đơn, món hàng, tổng tiền, link tra cứu.
- 📁 `lib/email.ts`
- ✅ Gửi email lỗi không làm hỏng đơn; một đơn chỉ gửi một lần.
- ▶ `npm test -- email`
- 🧠 Vì sao gửi email phải nằm ngoài giao dịch database.

## M4 — Quản trị · hạn 2027-02-28

> Chủ tiệm thêm hàng và xử lý đơn bằng điện thoại, không cần mở database.

### T40 — Khung trang quản trị
- ⏱ 2 h · 📅 2027-02-22 · ⛓ T21 · 🏷 P0 area:frontend type:feature
- **Mục tiêu:** một chỗ làm việc cho nhân viên.
- **Việc cần làm:** khung `/admin`, menu, trang đầu hiện đơn cần xử lý; kiểm vai trò ở từng server action.
- 📁 `app/admin/`
- ✅ Test: gọi thẳng server action bằng tài khoản khách bị từ chối.
- ▶ `npm test -- admin`
- 🧠 Vì sao ẩn nút chưa phải là bảo mật.

### T41 — Quản lý sản phẩm
- ⏱ 3 h · 📅 2027-02-24 · ⛓ T40 · 🏷 P0 area:frontend type:feature
- **Mục tiêu:** thêm và sửa hàng không cần lập trình viên.
- **Việc cần làm:** thêm, sửa, ẩn sản phẩm và biến thể; lưu nháp; xem trước.
- 📁 `app/admin/san-pham/`
- ✅ Thêm trọn một sản phẩm trên điện thoại; sản phẩm đã có đơn chỉ ẩn, không xóa.
- ▶ Thêm một sản phẩm ở màn hình 375px.
- 🧠 Vì sao đơn cũ phải giữ tên và giá lúc mua.

### T42 — Tải ảnh và âm thanh
- ⏱ 3 h · 📅 2027-02-25 · ⛓ T41 · 🏷 P0 area:backend type:feature
- **Mục tiêu:** đưa ảnh chụp thật của tiệm lên web.
- **Việc cần làm:** tải lên Supabase Storage; kiểm loại và dung lượng ở server; sắp thứ tự; bắt buộc nhập nguồn ảnh và mô tả.
- 📁 `app/admin/san-pham/`, `lib/media.ts`
- ✅ Test: file đổi đuôi hoặc quá cỡ bị từ chối; khách không tải lên được.
- ▶ `npm test -- media`
- 🧠 Vì sao không tin đuôi file.

### T43 — Quản lý đơn
- ⏱ 4 h · 📅 2027-02-27 · ⛓ T31, T40 · 🏷 P0 area:backend type:feature
- **Mục tiêu:** mọi đơn đi đúng thứ tự trạng thái.
- **Việc cần làm:** lọc đơn; đổi trạng thái theo sơ đồ trong `docs/ARCHITECTURE.md`; hủy và trả tồn; xử lý `can_xu_ly`; ghi ai đổi, lúc nào.
- 📁 `app/admin/don-hang/`, `lib/order-status.ts`
- ✅ Test mọi cặp trạng thái: cặp sai bị từ chối; hủy đơn trả đúng tồn.
- ▶ `npm test -- order-status`
- 🧠 Máy trạng thái là gì, vì sao kiểm ở server.

### T44 — Kho và lịch sử tồn
- ⏱ 2 h · 📅 2027-02-28 · ⛓ T22, T40 · 🏷 P1 area:db type:feature
- **Mục tiêu:** biết vì sao số tồn thay đổi.
- **Việc cần làm:** nhập hàng, kiểm kho có lý do; xem lịch sử; cảnh báo sắp hết.
- 📁 `app/admin/kho/`
- ✅ Tổng `stock_moves` luôn bằng tồn hiện tại, có test.
- ▶ `npm test -- stock`
- 🧠 Vì sao ghi từng lần thay đổi thay vì chỉ sửa con số.

## M5 — Điểm khác biệt · hạn 2027-03-07

> Bittersweet có thứ tiệm khác chưa có: so tiếng và xem đúng món sẽ nhận.

### T50 — Nghe so sánh A/B
- ⏱ 4 h · 📅 2027-03-02 · ⛓ T16 · 🏷 P1 area:frontend type:feature
- **Mục tiêu:** đổi qua lại hai nhạc cụ ngay giữa câu nhạc.
- **Việc cần làm:** nạp hai bản thu cùng bài bằng Web Audio; phát đồng thời và đổi âm lượng; chỉ cho so món cùng loại.
- 📁 `app/nghe-so-sanh/`, `lib/ab-audio.ts`
- ✅ Đổi giữa câu không lệch nhịp nghe thấy được; dùng được bằng bàn phím và trên điện thoại.
- ▶ Nghe thử bằng tai nghe trên một điện thoại và một máy tính.
- 🧠 Vì sao phát hai bản cùng lúc thay vì dừng bản này, mở bản kia.

### T51 — Trang riêng cho từng món theo seri
- ⏱ 3 h · 📅 2027-03-04 · ⛓ T42 · 🏷 P1 area:frontend type:feature
- **Mục tiêu:** hàng cũ, hàng thủ công: thấy đúng món mình sẽ nhận.
- **Việc cần làm:** bảng `units`; ảnh, số seri, cân nặng, vết xước của từng món; đặt đúng món đó.
- 📁 `app/san-pham/[slug]/[seri]/`, `supabase/migrations/`
- ✅ Test: một seri chỉ bán được một lần.
- ▶ `npm test -- units`
- 🧠 Quản lý theo số lượng khác theo từng món thế nào.

### T52 — Phiếu kiểm nhạc cụ có mã QR
- ⏱ 3 h · 📅 2027-03-06 · ⛓ T51 · 🏷 P2 area:frontend type:feature
- **Mục tiêu:** khách biết món hàng đã được kiểm gì trước khi giao.
- **Việc cần làm:** mẫu kiểm riêng cho dây, phím, trống, kèn sáo; nhập ở quản trị; trang công khai và mã QR để in.
- 📁 `app/phieu-kiem/[ma]/`, `app/admin/phieu-kiem/`
- ✅ Quét QR bằng điện thoại ra đúng phiếu; phiếu không chứa thông tin người mua; mã không đoán được.
- ▶ Quét mã đã in ra giấy.
- 🧠 Vì sao dùng mã ngẫu nhiên thay cho số thứ tự.

### T53 — Gợi ý nhạc cụ đầu tiên
- ⏱ 3 h · 📅 2027-03-07 · ⛓ T13 · 🏷 P2 area:frontend type:feature
- **Mục tiêu:** người mới biết bắt đầu từ đâu.
- **Việc cần làm:** 5 câu hỏi về sở thích, tuổi, chỗ ở, ngân sách, mục tiêu; chấm điểm bằng luật rõ ràng; đưa 3 gợi ý kèm lý do.
- 📁 `app/nhac-cu-dau-tien/`, `lib/suggest.ts`
- ✅ Gợi ý không vượt ngân sách và còn hàng; người ở căn hộ không bị gợi ý trống cơ đầu tiên.
- ▶ `npm test -- suggest`
- 🧠 Khi nào luật đơn giản tốt hơn AI.

## M6 — Dùng thử · hạn 2027-03-14

> Năm người thật đặt hàng được mà không cần chỉ.

### T60 — Trang giới thiệu, liên hệ, chính sách
- ⏱ 4 h · 📅 2027-03-09 · ⛓ T02 · 🏷 P0 area:content type:docs
- **Mục tiêu:** khách biết mua của ai và được đổi trả thế nào.
- **Việc cần làm:** viết trang giới thiệu, liên hệ, giao hàng, đổi trả, bảo hành, bảo mật dữ liệu; đối chiếu quy định đang có hiệu lực.
- 📁 `app/(thong-tin)/`
- ✅ Chủ tiệm đã đọc và đồng ý từng trang; mọi thông tin người bán là thật.
- ▶ Mở từng link ở chân trang.
- 🧠 Khách có những quyền gì khi mua hàng online.

### T61 — Yêu cầu đổi trả
- ⏱ 3 h · 📅 2027-03-11 · ⛓ T26, T43 · 🏷 P1 area:backend type:feature
- **Mục tiêu:** đổi trả có quy trình, không trôi trong tin nhắn.
- **Việc cần làm:** gửi yêu cầu kèm lý do và ảnh; nhân viên duyệt; điều kiện riêng cho kèn, sáo vì vệ sinh.
- 📁 `app/don-hang/`, `app/admin/doi-tra/`
- ✅ Test: ngoài thời hạn hoặc sai chủ đơn bị từ chối; nhận lại hàng thì trả đúng tồn.
- ▶ `npm test -- returns`
- 🧠 Vì sao nhận lại hàng và hoàn tiền là hai bước khác nhau.

### T62 — Năm người đặt thử trên điện thoại
- ⏱ 3 h · 📅 2027-03-12 · ⛓ T31, T43 · 🏷 P0 area:content type:test
- **Mục tiêu:** tìm chỗ khách mắc mà mình không thấy.
- **Việc cần làm:** giao cùng 3 việc cho 5 người chưa biết web; ngồi xem, không chỉ; ghi chỗ dừng lại; mở issue cho từng lỗi.
- 📁 `docs/qa/`
- ✅ Có biên bản của đủ 5 người, không ghi tên thật; mỗi lỗi có một issue và mức ưu tiên.
- ▶ Đọc lại `docs/qa/`.
- 🧠 Vì sao không được chỉ cách làm khi quan sát.

### T63 — Sửa lỗi nặng từ đợt dùng thử
- ⏱ 3 h · 📅 2027-03-14 · ⛓ T62 · 🏷 P0 area:frontend type:bug
- **Mục tiêu:** không còn lỗi làm khách bỏ giỏ.
- **Việc cần làm:** sửa mọi lỗi P0 và 3 lỗi P1 gặp nhiều nhất; nhờ một người thử lại.
- 📁 tùy lỗi
- ✅ Không còn issue `type:bug` mức P0 đang mở; mỗi lỗi logic có test giữ lại.
- ▶ `gh issue list --label type:bug --label P0`
- 🧠 Vì sao sửa lỗi phải kèm test.

## M7 — Mở bán · hạn 2027-03-21

> Một đơn thật, tiền thật, tên miền thật, có đường lùi khi hỏng.

### T70 — Rà bảo mật
- ⏱ 3 h · 📅 2027-03-16 · ⛓ T31, T43 · 🏷 P0 area:infra type:test
- **Mục tiêu:** từng cam kết bảo mật đều có bằng chứng.
- **Việc cần làm:** đi hết mục Bảo mật trong `docs/ARCHITECTURE.md`; quét khóa bí mật trong lịch sử Git; kiểm thư viện có lỗ hổng.
- 📁 `docs/SECURITY_CHECK.md`
- ✅ Mỗi mục có test hoặc lệnh kèm kết quả; không còn lỗi nghiêm trọng chưa xử lý.
- ▶ `npm audit --omit=dev`
- 🧠 Ba cách tấn công dễ gặp nhất với web bán hàng.

### T71 — Tốc độ, truy cập, SEO
- ⏱ 3 h · 📅 2027-03-17 · ⛓ T12, T15 · 🏷 P1 area:frontend type:test
- **Mục tiêu:** nhanh trên điện thoại tầm trung, ai cũng dùng được.
- **Việc cần làm:** đo trang chủ, danh mục, sản phẩm; sửa ảnh nặng; đi hết luồng mua bằng bàn phím; thêm sitemap.
- 📁 `app/sitemap.ts`, `docs/STATUS.md`
- ✅ LCP dưới 2,5 giây ở Lighthouse mobile; không lỗi tương phản; đặt được hàng chỉ bằng bàn phím.
- ▶ Lighthouse mobile, lấy trung vị 3 lần đo.
- 🧠 LCP đo cái gì.

### T72 — Sao lưu và khôi phục thử
- ⏱ 2 h · 📅 2027-03-18 · ⛓ T22 · 🏷 P0 area:db type:chore
- **Mục tiêu:** mất database vẫn lấy lại được đơn.
- **Việc cần làm:** sao lưu tự động hằng ngày ra nơi riêng, có mã hóa; khôi phục vào một database mới; ghi thời gian mất.
- 📁 `docs/RUNBOOK.md`
- ✅ Số đơn và tổng tồn sau khôi phục khớp bản gốc; bản sao lưu không nằm trong repo.
- ▶ Làm theo `docs/RUNBOOK.md` từ đầu.
- 🧠 Vì sao bản sao lưu chưa khôi phục thử thì chưa tính.

### T73 — Tên miền, tài khoản bán hàng thật
- ⏱ 2 h · 📅 2027-03-19 · ⛓ T60 · 🏷 P0 area:infra type:chore
- **Mục tiêu:** đủ điều kiện nhận tiền thật.
- **Việc cần làm:** trỏ tên miền; chuyển payOS sang tài khoản thật; xác nhận gói Vercel, Supabase cho phép dùng thương mại; hoàn tất thủ tục phải có.
- 📁 `docs/RUNBOOK.md`
- ✅ HTTPS chạy trên tên miền; chủ tiệm xác nhận từng thủ tục đã xong.
- ▶ `curl -I https://<ten-mien>`
- 🧠 DNS dẫn khách tới web thế nào.

### T74 — Một đơn thật và mở bán
- ⏱ 2 h · 📅 2027-03-21 · ⛓ T63, T70, T72, T73 · 🏷 P0 area:payment type:test
- **Mục tiêu:** chứng minh toàn bộ hệ thống chạy với tiền thật.
- **Việc cần làm:** đặt một đơn giá trị nhỏ, đối chiếu ngân hàng, giao, hoàn tất; thử hủy và hoàn tiền; bỏ chặn Google; gắn tag `v1.0.0`.
- 📁 `docs/STATUS.md`, `app/robots.ts`
- ✅ Số tiền khớp ở ngân hàng, payOS và database; không còn hàng mẫu; có Release `v1.0.0`.
- ▶ `gh release view v1.0.0`
- 🧠 Nếu tối nay web hỏng, làm gì trước.
