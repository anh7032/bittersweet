# Biên bản rà bảo mật

Rà ngày 26/12/2026 (T70), trên code ở `main` và database, web đang chạy thật. Làm lại trước khi mở bán (T74) và mỗi khi thêm bảng, hàm database hoặc đường nhận dữ liệu mới.

## Kết quả

Không còn lỗi nghiêm trọng chưa xử lý. Đợt rà này tìm ra và đã sửa hai chỗ:

| Lỗi | Mức | Đã sửa |
|---|---|---|
| Đặt hàng gặp lỗi lạ thì log chép nguyên tên, số điện thoại, địa chỉ khách, vì PostgreSQL trả cả dòng dữ liệu trong `details` | Vừa | `lib/orders.ts`, `app/tai-khoan/actions.ts` chỉ ghi mã lỗi và câu báo lỗi |
| Web chưa có header chống nhúng khung và chống đoán loại file | Vừa | `next.config.ts` áp header cho mọi đường dẫn |

## Từng cam kết trong `docs/ARCHITECTURE.md`

| # | Cam kết | Bằng chứng | Kết quả |
|---|---|---|---|
| 1 | Server tự lấy giá, không tin giá, tổng, vai trò từ trình duyệt | `tests/orders.test.ts`, `tests/db/orders.test.ts` (tính tiền từ database, tổng khác thì không tạo đơn), `tests/auth.test.ts` (từ chối vai trò gửi kèm) | Đạt |
| 2 | Mọi bảng bật RLS, khóa `service_role` chỉ ở server | Lệnh A trên database thật: 0 bảng thiếu RLS. Khách chỉ có quyền đọc; tài khoản chỉ sửa được `full_name`, `phone`, `address` của mình. Lệnh B: không có khóa trong file JavaScript trang chủ tải về | Đạt |
| 3 | Webhook sai chữ ký bị từ chối, gửi lại không cộng tiền hai lần | `tests/payos-webhook.test.ts`, `tests/db/payments.test.ts` (sai chữ ký 401, gửi 5 lần cùng lúc chỉ ghi một) | Đạt trong test, chưa thử với payOS thật |
| 4 | Khóa bí mật không nằm trong Git | Lệnh C trên toàn bộ lịch sử: không có khóa thật. Chỉ khớp chuỗi giả trong test và tên cấu hình `secure_password_change` | Đạt |
| 5 | File tải lên kiểm loại và dung lượng ở server | `tests/media.test.ts`, `tests/db/media.test.ts` (từ chối SVG, file đổi đuôi, quá 4 MB), `tests/db/returns.test.ts` (ảnh đổi trả chỉ nhân viên mở được) | Đạt |
| 6 | Giới hạn số lần thử ở đăng nhập, tra đơn, đặt hàng | `AUTH_RATE_LIMITS` trong `lib/auth.ts`; `tests/db/auth.test.ts` có test chặn đăng nhập và quên mật khẩu. Tra đơn, đặt hàng dùng chung hàm, mới kiểm bằng đọc code | Đạt |
| 7 | Không ghi dữ liệu khách vào log | `tests/security.test.ts` (test này báo lỗi với code cũ), `tests/payos-webhook.test.ts` | Đạt sau khi sửa |

Kiểm thêm:

- Mọi server action trong `app/admin/` đều kiểm vai trò ở server trước khi đọc hoặc ghi; gọi thẳng khi chưa đăng nhập bị từ chối (`tests/db/admin.test.ts`). Trên web thật, `/admin` và các trang con chuyển về đăng nhập.
- Khách chỉ gọi thẳng được 6 hàm database, đều phục vụ tìm kiếm và chạy bằng quyền của khách. Mọi hàm `security definer` đều khóa `search_path`.
- Chuyển trang sau đăng nhập chỉ nhận đường dẫn nội bộ (`safeNextPath`, có test).
- `.env`, `.env.local`, `.git/config` trên web thật trả 404.
- `npm audit`: 0 lỗ hổng, kể cả thư viện chỉ dùng khi phát triển.

## Ba cách tấn công dễ gặp nhất với web bán hàng

1. **Sửa giá trước khi gửi.** Kẻ xấu mở công cụ trình duyệt, đổi giá đàn thành 1.000 đồng rồi bấm đặt. Web không nhận giá từ trình duyệt; giá và tổng lấy từ database.
2. **Xem đơn của người khác.** Đổi mã đơn trên đường dẫn để lấy tên, địa chỉ. Tra đơn cần đúng cả mã và số điện thoại, bị giới hạn số lần; đơn của tài khoản do RLS chặn.
3. **Giả tin báo đã trả tiền.** Gửi thẳng vào webhook một tin "đã chuyển khoản". Web kiểm chữ ký bằng khóa chỉ payOS và server biết, sai thì trả 401 và không đụng tới đơn.

## Còn lại, chưa nghiêm trọng

- Chưa giới hạn nguồn script trong Content-Security-Policy. Làm khi web nhúng script bên ngoài.
- Form đòi mật khẩu 8 ký tự nhưng `supabase/config.jsonc` để 6. Đặt 8 ở Supabase (Authentication, phần mật khẩu) trước khi mở bán.
- Đăng ký tài khoản chỉ dựa vào giới hạn sẵn có của Supabase, chưa có giới hạn riêng.
- Chưa đo giới hạn theo IP trên Vercel, chưa thử webhook với khóa payOS thật.

## Lệnh đã chạy

A. Trên Supabase, chỉ đọc. Kết quả đúng là không có dòng nào:

```sql
select c.relname
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity;
```

Xem quyền của khách thì dùng `has_table_privilege` và `has_column_privilege`. Đừng dùng `information_schema.role_table_grants`: tài khoản chỉ đọc sẽ thấy bảng rỗng dù quyền vẫn có.

B. Tải các file `/_next/static/*.js` mà trang chủ dùng, tìm `sb_secret_`, `service_role`, `PAYOS_`, `RESEND_API_KEY`: không có kết quả.

C. Quét lịch sử, chỉ in phần đầu của chuỗi khớp:

```bash
git log --all -p --no-color | grep -aE '^\+' \
  | grep -aoE 'sb_secret_[A-Za-z0-9_-]{8}|sbp_[a-f0-9]{8}|re_[A-Za-z0-9]{8}_[A-Za-z0-9]{6}|eyJhbGciOi[A-Za-z0-9_-]{10}|gh[pousr]_[A-Za-z0-9]{10}|-----BEGIN [A-Z ]*PRIVATE KEY|AKIA[0-9A-Z]{12}|postgres(ql)?://[^ ]*:[^ @]{4}' \
  | cut -c1-14 | sort | uniq -c
```

D. `npm audit`, `npm run check`, `npm run test:db`.
