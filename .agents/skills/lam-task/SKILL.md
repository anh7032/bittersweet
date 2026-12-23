---
name: lam-task
description: Làm một task trong docs/TASKS.md của dự án Bittersweet. Dùng khi người dùng nói "làm T05", "làm task tiếp theo" hoặc nêu mã task.
---
# Làm một task

1. Đọc `AGENTS.md`, rồi tìm đúng mã task trong `docs/TASKS.md`. Không có mã thì hỏi.
2. Kiểm các task đứng trước mà nó cần đã xong chưa. Chưa xong thì báo, không làm vòng qua.
3. Nêu kế hoạch tối đa 5 dòng: file sẽ sửa, cách kiểm. Nếu phải thêm thư viện hoặc đổi dữ liệu có sẵn, dừng lại hỏi.
4. Tạo nhánh `t<số>-<tên-ngắn>` từ `main` mới nhất nếu đang ở `main`.
5. Làm đủ mục ✅ của task, không làm hơn.
6. Chạy `npm run check`. Task giao diện thì mở trang thật và xem ở 375px, 1280px.
7. Báo cáo: đã làm gì, từng điều kiện ✅ được kiểm thế nào, trả lời mục 🧠, còn gì chưa kiểm. Chờ chủ dự án xem rồi mới commit.
