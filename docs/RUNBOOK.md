# Sổ tay vận hành

Dành cho người trông web. Các lệnh chạy trong Git Bash, ở thư mục repo, sau khi `npm ci` và mở Docker Desktop.

## Sao lưu

Một bản sao lưu là một file `.tar.gz.gpg` đã mã hóa AES-256, gồm mọi bảng dữ liệu, tài khoản khách (mật khẩu ở dạng băm), ảnh và âm thanh. Cấu trúc bảng không nằm trong đó vì đã có ở `supabase/migrations/`.

Không có mật khẩu mã hóa thì **không ai mở được file**, kể cả chủ tiệm. Lưu mật khẩu trong trình quản lý mật khẩu, không để cạnh file sao lưu.

### Làm bằng tay

```bash
npx supabase login                         # chỉ cần lần đầu
read -rsp "Mật khẩu mã hóa: " BACKUP_PASSWORD && export BACKUP_PASSWORD
bash scripts/sao-luu.sh ~/sao-luu-bittersweet <mã-project>
```

Mã project là phần đầu trong địa chỉ Supabase: `https://<mã-project>.supabase.co`. Script từ chối lưu vào bên trong một repo Git.

### Tự động mỗi ngày

Bật khi bắt đầu có đơn thật. Dùng một repo **riêng tư**, vì file tải lên ở repo công khai thì ai có tài khoản GitHub cũng tải được.

1. Tạo repo riêng tư, ví dụ `bittersweet-backup`.
2. Vào Settings, Secrets and variables, Actions, thêm hai secret:
   - `SUPABASE_ACCESS_TOKEN`: tạo ở trang Access Tokens của tài khoản Supabase. Khóa này mở được mọi project của tài khoản, nên chỉ đặt ở đây.
   - `BACKUP_PASSWORD`: mật khẩu mã hóa, dài ít nhất 20 ký tự.
3. Tạo file `.github/workflows/sao-luu.yml`, sửa mã project và địa chỉ repo:

```yaml
name: Sao lưu hằng ngày
on:
  schedule:
    - cron: "17 19 * * *" # 02:17 sáng giờ Việt Nam
  workflow_dispatch:
permissions:
  contents: read
jobs:
  sao-luu:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v4
        with:
          repository: anh7032/bittersweet
      - uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc
      - run: npm ci
      - run: bash scripts/sao-luu.sh "$RUNNER_TEMP/sao-luu" <mã-project>
        env:
          SUPABASE_ACCESS_TOKEN: ${{ secrets.SUPABASE_ACCESS_TOKEN }}
          BACKUP_PASSWORD: ${{ secrets.BACKUP_PASSWORD }}
      - uses: actions/upload-artifact@v4
        with:
          name: sao-luu
          path: ${{ runner.temp }}/sao-luu
          if-no-files-found: error
          retention-days: 14
```

4. Bấm Run workflow một lần, tải file về và khôi phục thử theo mục dưới.

## Khôi phục

Luôn khôi phục vào một project Supabase **mới**. Script dừng nếu database đích đã có đơn hoặc tài khoản, nên không ghi đè nhầm web đang chạy.

1. Tạo project Supabase mới cùng vùng Mumbai, giữ lại mật khẩu database.
2. Dựng bảng:

```bash
npx supabase db push --remote=<mã-project-mới>
```

3. Nạp dữ liệu. Lấy chuỗi kết nối ở nút Connect của Supabase, chọn Session pooler:

```bash
read -rsp "Mật khẩu mã hóa: " BACKUP_PASSWORD && export BACKUP_PASSWORD
read -rsp "Chuỗi kết nối: " RESTORE_DB_URL && export RESTORE_DB_URL
bash scripts/khoi-phuc.sh <file.tar.gz.gpg> https://<mã-project-mới>.supabase.co
```

4. So bảng số cuối cùng (số đơn, tổng tiền, tồn kho, tài khoản, số file) với lần cuối còn thấy ở trang quản trị.
5. Trên Vercel, đổi `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` sang project mới rồi Redeploy.
6. Trong Supabase mới, phần Authentication, đặt lại Site URL, địa chỉ chuyển hướng và SMTP. Các mục này không nằm trong bản sao lưu.
7. Mở web: xem một sản phẩm có ảnh, đăng nhập, tra một đơn cũ, đặt một đơn thử rồi hủy. Khách sẽ phải đăng nhập lại, mật khẩu cũ vẫn dùng được.

Tiền chuyển khoản tới trong lúc web hỏng không có trong bản sao lưu: đối chiếu payOS với danh sách đơn.

## Mất nhiều nhất bao nhiêu

- **Dữ liệu:** sao lưu mỗi ngày một lần thì mất tối đa đơn của 24 giờ gần nhất.
- **Thời gian:** bảng dưới, cộng thời gian tạo project và đổi biến trên Vercel.

## Các lần khôi phục thử

Bản sao lưu chưa khôi phục thử thì chưa tính là có: file có thể rỗng, thiếu bảng hoặc sai mật khẩu mà không ai biết. Thử lại sau mỗi lần thêm bảng, ít nhất ba tháng một lần.

| Ngày | Nguồn | Sao lưu | Khôi phục | Kết quả |
|---|---|---|---|---|
| 28/12/2026 | Web thật: 1.064 sản phẩm, 6.078 tồn, 1 tài khoản, 1.064 file, chưa có đơn | 95 giây, 27 MB | 19 giây, vào database mới ở máy | Khớp mọi con số, link ảnh trỏ đúng máy mới, ảnh mở được |
| 28/12/2026 | Database tạm với 12 đơn giả, tổng 21.870.000 đồng, 18 món đang giữ | 17 giây | 17 giây | Mọi bảng khớp từng dòng, đặt được đơn mới sau khôi phục |

Đã thử thêm: sai mật khẩu, đích đã có tài khoản và lưu vào trong repo đều bị từ chối. Chưa thử: khôi phục lên một project Supabase trên mạng, chạy tự động trên GitHub Actions.
