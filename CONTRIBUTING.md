# Quy trình làm việc

## 1. Mỗi thay đổi

1. **Chọn issue** trong mốc hiện tại, ưu tiên P0. Chưa có issue thì tạo trước.
2. **Tạo nhánh** từ `main` mới nhất: `t22-tao-don`. Việc ngoài backlog: `fix/<số issue>-<tên-ngắn>`.
3. **Commit nhỏ**, nói thay đổi gì: `T22: khóa tồn kho khi tạo đơn`.
4. **Chạy `npm run check`** trước khi đẩy lên (có từ T00).
5. **Mở PR** theo mẫu, có `Closes #<số issue>`. Một PR cho một issue, nên dưới 300 dòng.
6. **Tự đọc lại toàn bộ diff** trên GitHub. Dòng nào không giải thích được thì chưa merge.
7. **Squash and merge** khi CI xanh, rồi mở link thật xem lại.
8. **Cập nhật** `docs/STATUS.md` ở cuối buổi.

## 2. Xong nghĩa là

- [ ] Đủ mục ✅ của task, có bằng chứng trong PR
- [ ] Đã merge vào `main`, CI xanh
- [ ] Có test cho hành vi mới, hoặc một câu nói vì sao không cần
- [ ] Đã xem trường hợp lỗi: khách thấy gì khi hỏng?
- [ ] Giao diện đúng ở 375px và 1280px, dùng được bằng bàn phím
- [ ] Không có khóa bí mật hoặc dữ liệu khách trong diff
- [ ] Trả lời được mục 🧠

## 3. Nhãn

| Nhãn | Nghĩa |
|---|---|
| `P0` `P1` `P2` | Thiếu thì không mở bán được · cần để dùng tốt · có thì hay |
| `area:frontend` `area:backend` `area:db` `area:payment` `area:infra` `area:content` | Phần của hệ thống |
| `type:feature` `type:bug` `type:chore` `type:test` `type:docs` | Loại việc |
| `task` | Nằm trong backlog |

## 4. Sửa backlog

Sửa `docs/TASKS.md`, xem trước rồi mới cập nhật issue:

```bash
node scripts/backlog.mjs          # chỉ xem, không đổi gì
node scripts/backlog.mjs --sync   # tạo hoặc cập nhật nhãn, milestone, issue
```

Script không đóng, mở lại hoặc xóa issue. Ghi chú riêng viết ở phần bình luận, vì phần mô tả sẽ bị ghi đè.
