# Quy tắc cho AI viết code

Áp dụng cho mọi công cụ (Antigravity, OpenCode...). Trả lời bằng tiếng Việt, ngắn gọn.

## Đọc trước

- Task nằm trong `docs/roadmap.md`. Chỉ làm task được giao.
- Dữ liệu, tiền, API: `docs/architecture.md`. Giao diện: `DESIGN.md`. Lý do có tính năng: `PRODUCT.md`.
- Khi tài liệu và yêu cầu của chủ dự án khác nhau, làm theo chủ dự án và nói rõ chỗ khác.

## Cách làm

1. Đọc code liên quan trước khi sửa. Dùng lại thứ đã có.
2. Viết ít nhất có thể mà vẫn đủ. Không thêm thư viện, tùy chọn hay lớp trừu tượng khi chưa ai cần.
3. Muốn thêm thư viện, đổi bảng dữ liệu đã chạy thật hoặc xóa dữ liệu: hỏi trước.
4. Logic có rẽ nhánh, tiền, tồn kho, quyền: phải có test.
5. Lối tắt có giới hạn thì ghi `// shortcut: <giới hạn>, <khi nào phải sửa>`.
6. Chạy `npm run check` trước khi báo xong (có từ T01). Test lỗi thì báo lỗi, không xóa hay bỏ qua test.
7. Kết thúc bằng: đã làm gì, đã kiểm gì, còn gì chưa kiểm.

## Không bao giờ

- Commit khóa bí mật, `.env.local`, dữ liệu khách thật.
- Tin giá, tổng tiền hoặc vai trò do trình duyệt gửi lên.
- Đánh dấu đơn đã trả tiền ở ngoài webhook đã kiểm chữ ký.
- Bịa đánh giá, chứng nhận, số liệu bán hàng.
- `git push --force`, `git reset --hard`, sửa lịch sử Git.

## Git

- Mỗi task một nhánh `t13-tao-don`, một pull request.
- Hai công cụ không cùng làm trên một nhánh hoặc sửa cùng file một lúc.
- Tin nhắn commit bằng tiếng Việt, nói thay đổi gì: `T13: khóa tồn kho khi tạo đơn`.
- Tác giả commit là chủ dự án, lấy từ cấu hình Git có sẵn. Không đổi `user.name`, `user.email`.
- Không thêm `Co-Authored-By`, "Generated with", tên công cụ hay tên mô hình AI vào commit, PR, code hoặc tài liệu. Không dùng `--no-verify`.
- Chỉ commit hoặc push khi chủ dự án yêu cầu.
