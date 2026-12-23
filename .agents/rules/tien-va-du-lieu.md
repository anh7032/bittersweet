---
trigger: glob
globs: "app/api/**/*.ts, lib/**/*.ts, supabase/**/*.sql"
description: "Quy tắc khi sửa API, tiền, tồn kho, database"
---
# Tiền và dữ liệu

- Tiền là số nguyên đồng. Không dùng số thập phân.
- Kiểm mọi dữ liệu từ ngoài bằng Zod ngay ở cửa vào.
- Đổi tồn kho chỉ qua hàm SQL có khóa dòng và phải ghi `stock_moves`.
- Webhook: kiểm chữ ký trước, rồi mã đơn, rồi số tiền. Gửi lại không được đổi kết quả.
- Mỗi bảng mới phải bật RLS và có test: khách không đọc được dữ liệu của người khác.
- Đổi cấu trúc bảng bằng file migration mới. Không sửa file migration đã chạy.
- Kiểm vai trò trong từng action quản trị, không chỉ ở layout.
- Không ghi tên, số điện thoại, địa chỉ, email hay khóa bí mật vào log.
