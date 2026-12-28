<img src="brand/logo.svg" alt="Bittersweet" width="320">

**Buồn vui gì cũng thành nhạc.**

Website bán nhạc cụ các loại, từ guitar, piano, trống, violin, kèn, sáo đến nhạc cụ dân tộc: nghe thử, xem ảnh thật của món mình sẽ nhận, đặt hàng và thanh toán thật.

Xem bản đang chạy: [bittersweet-indol.vercel.app](https://bittersweet-indol.vercel.app). Trạng thái: chạy thử, mọi sản phẩm là hàng mẫu, chưa mở bán.

| Đọc gì | Ở đâu |
|---|---|
| Khách hàng, đối thủ, danh sách tính năng | [PRODUCT.md](PRODUCT.md) |
| Tên, logo, màu, chữ, quy tắc giao diện | [DESIGN.md](DESIGN.md) |
| Công nghệ, luồng dữ liệu, bảng, API, bảo mật | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Mốc, lịch, đường găng, rủi ro | [docs/ROADMAP.md](docs/ROADMAP.md) |
| Chi tiết 42 task | [docs/TASKS.md](docs/TASKS.md) |
| Đang làm tới đâu, đã quyết gì | [docs/STATUS.md](docs/STATUS.md) |
| Sao lưu, khôi phục khi có sự cố | [docs/RUNBOOK.md](docs/RUNBOOK.md) |
| Quy trình nhánh, PR, điều kiện xong | [CONTRIBUTING.md](CONTRIBUTING.md) |
| Quy tắc cho AI viết code | [AGENTS.md](AGENTS.md) |

## Sau khi clone

```bash
git config core.hooksPath .githooks
```

Cài Node đúng phiên bản trong `.nvmrc`, rồi:

```bash
npm ci
npm run dev     # mở http://localhost:3000
npm run check   # lint, kiểm kiểu, test, build
```

Phần database cần Docker Desktop đang chạy:

```bash
npx supabase start      # bật database ở máy
npx supabase db reset   # xóa dữ liệu ở máy, dựng lại từ số 0
npm run test:db         # test phân quyền
npm run test:e2e        # test luồng mua trên Chrome, cần Supabase ở máy
```

Lệnh `git config` bật bộ kiểm tra commit: commit nào có dòng ghi công cho AI sẽ bị chặn.
