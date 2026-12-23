---
trigger: glob
globs: "app/**/*.tsx, components/**/*.tsx, **/*.css"
description: "Quy tắc khi sửa giao diện"
---
# Giao diện

- Theo `DESIGN.md`. Dùng biến màu, không viết mã màu trực tiếp trong component.
- Mặc định là Server Component. Chỉ thêm `"use client"` ở phần nhỏ nhất cần tương tác.
- Dùng phần tử HTML có sẵn (`button`, `dialog`, `details`, `select`) trước khi tự làm.
- Kiểm ở 375px và 1280px, nền sáng và tối, chỉ dùng bàn phím.
- Đủ bốn trạng thái: đang tải, trống, lỗi, có dữ liệu.
- Sản phẩm phải dùng ảnh chụp thật có nguồn và giấy phép, theo mục "Ảnh sản phẩm" trong `DESIGN.md`. Không vẽ SVG thay ảnh. Thiếu ảnh thì báo, không tự lấy từ web khác.
- Nội dung chung viết "nhạc cụ", không viết "đàn".
- Ảnh có kích thước cố định và mô tả thay thế. Ảnh ngoài màn hình đầu thì tải chậm.
- Âm thanh chỉ phát khi khách bấm, mỗi lúc một bài.
