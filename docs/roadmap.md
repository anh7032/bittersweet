# Lộ trình 12 tuần

Từ 28/12/2026 đến 21/03/2027, tính theo một người làm 12–15 giờ mỗi tuần. Tết rơi vào tuần 6 và 7 nên hai tuần đó để nhẹ.

**Mốc**
- **17/01:** xem được sản phẩm trên web thật.
- **21/02:** đặt hàng và thanh toán thử chạy trọn vẹn.
- **21/03:** mở bán bản 1.

Cột "Hợp với" chỉ là gợi ý: Antigravity cho việc cần nhìn giao diện, OpenCode cho việc trong terminal, SQL và test. Công cụ nào cũng đọc cùng một bộ quy tắc.

## Giai đoạn 1: Xem hàng (tuần 1–3)

### Tuần 1 · 28/12 – 03/01 · Nền móng
| Task | Việc | Xong khi | Hợp với |
|---|---|---|---|
| T01 | Tạo dự án Next.js, TypeScript, lint, Vitest | `npm run check` chạy lint, kiểm kiểu, test và đều qua | OpenCode |
| T02 | GitHub Actions chạy `npm run check` cho mỗi pull request | PR lỗi thì báo đỏ | OpenCode |
| T03 | Màu, chữ, logo, khung trang theo DESIGN.md | Đúng ở 375px và 1280px, sáng và tối | Antigravity |
| T04 | Đưa lên Vercel | Mở được bằng link HTTPS trên điện thoại | OpenCode |

### Tuần 2 · 04/01 – 10/01 · Dữ liệu
| Task | Việc | Xong khi | Hợp với |
|---|---|---|---|
| T05 | Bảng danh mục, hãng, sản phẩm, biến thể, media và RLS | Tạo lại database từ đầu bằng một lệnh; khách không sửa được dữ liệu | OpenCode |
| T06 | 24 sản phẩm mẫu có ảnh chụp thật, ghi rõ là mẫu | Đủ 7 nhóm; mỗi ảnh ghi nguồn và giấy phép; không có hình vẽ thay ảnh | OpenCode |
| T07 | Trang chủ, trang danh mục, trang danh sách | Đủ trạng thái tải, trống, lỗi | Antigravity |

### Tuần 3 · 11/01 – 17/01 · Tìm và nghe
| Task | Việc | Xong khi | Hợp với |
|---|---|---|---|
| T08 | Tìm không dấu, lọc, sắp xếp trên URL | "dan tranh" ra "Đàn tranh"; gửi link giữ nguyên bộ lọc | OpenCode |
| T09 | Trang sản phẩm: ảnh nhiều góc, phóng to, thông số, tồn kho | Vuốt ảnh được trên điện thoại; có dữ liệu cấu trúc cho Google | Antigravity |
| T10 | Trình nghe thử | Dùng được bằng bàn phím; bấm bài mới thì bài cũ dừng | Antigravity |

## Giai đoạn 2: Mua hàng (tuần 4–8)

### Tuần 4 · 18/01 – 24/01 · Giỏ hàng
| Task | Việc | Xong khi | Hợp với |
|---|---|---|---|
| T11 | Giỏ hàng | Tải lại trang vẫn còn; giá luôn lấy từ server | Antigravity |
| T12 | Đăng nhập, tài khoản, vai trò | Khách mở `/admin` bị từ chối | OpenCode |

### Tuần 5 · 25/01 – 31/01 · Tạo đơn
| Task | Việc | Xong khi | Hợp với |
|---|---|---|---|
| T13 | `create_order()`: khóa tồn, tính tiền, giữ hàng | Test: 20 yêu cầu cùng lúc mua cây cuối, đúng 1 đơn thành công | OpenCode |
| T14 | Form đặt hàng, phí giao, nhận tại tiệm | Lỗi hiện dưới từng ô; đặt được không cần tài khoản | Antigravity |

### Tuần 6 · 01/02 – 07/02 · Nhẹ, giáp Tết
| Task | Việc | Xong khi | Hợp với |
|---|---|---|---|
| T15 | Trang tra cứu đơn | Sai số điện thoại thì không lộ thông tin gì | Antigravity |

### Tuần 7 · 08/02 – 14/02 · Nghỉ Tết
Không có task code. Nếu rảnh: chụp ảnh và thu âm nhạc cụ theo hướng dẫn trong DESIGN.md.

### Tuần 8 · 15/02 – 21/02 · Thanh toán
| Task | Việc | Xong khi | Hợp với |
|---|---|---|---|
| T16 | payOS: tạo QR, nhận webhook | Test: sai chữ ký bị từ chối; gửi lại 3 lần chỉ ghi 1; sai số tiền thì `can_xu_ly` | OpenCode |
| T17 | Hết hạn 15 phút, trả hàng về kho, email xác nhận | Đơn quá hạn tự trả tồn | OpenCode |
| T18 | Playwright: từ tìm nhạc cụ tới đặt COD | Chạy tự động ở mỗi PR | OpenCode |

## Giai đoạn 3: Vận hành (tuần 9–10)

### Tuần 9 · 22/02 – 28/02 · Quản trị
| Task | Việc | Xong khi | Hợp với |
|---|---|---|---|
| T19 | Quản lý sản phẩm, tải ảnh và âm thanh | Thêm được sản phẩm mới bằng điện thoại | Antigravity |
| T20 | Quản lý đơn và kho, có lịch sử | Không chuyển được trạng thái sai thứ tự | OpenCode |

### Tuần 10 · 01/03 – 07/03 · Điểm khác biệt
| Task | Việc | Xong khi | Hợp với |
|---|---|---|---|
| T21 | Nghe A/B | Đổi nhạc cụ giữa câu nhạc không bị lệch nhịp | Antigravity |
| T22 | Trang từng món và phiếu kiểm nhạc cụ có QR | Quét QR ra đúng phiếu | Antigravity |

## Giai đoạn 4: Mở bán (tuần 11–12)

### Tuần 11 · 08/03 – 14/03 · Người thật dùng thử
| Task | Việc | Xong khi | Hợp với |
|---|---|---|---|
| T23 | "Nhạc cụ đầu tiên" 5 câu hỏi | Mỗi gợi ý có lý do | Antigravity |
| T24 | Cho 5 người đặt thử trên điện thoại | Ghi lại chỗ họ mắc và sửa 3 lỗi nặng nhất | Bạn |
| T25 | Trang giới thiệu, liên hệ, chính sách, yêu cầu đổi trả | Bạn đã đọc và đồng ý từng dòng | Bạn |

### Tuần 12 · 15/03 – 21/03 · Lên sóng
| Task | Việc | Xong khi | Hợp với |
|---|---|---|---|
| T26 | Rà bảo mật theo docs/architecture.md | Từng mục có bằng chứng | OpenCode |
| T27 | Tốc độ, truy cập bằng bàn phím, SEO | LCP dưới 2,5 giây; không lỗi tương phản | Antigravity |
| T28 | Tên miền, sao lưu, khôi phục thử, một đơn thật giá trị nhỏ | Khôi phục được dữ liệu từ bản sao lưu | Bạn |

## Nếu bị trễ

Bỏ theo thứ tự: T23, T22, T21. Không bỏ T13, T16, T18, T26 vì chúng giữ cho tiền và tồn kho đúng.

## Sau tuần 12

So sánh sản phẩm, đánh giá, đặt lịch sửa nhạc cụ, hàng cũ phân hạng, lên dây trên web, bộ khởi đầu. Chọn dựa trên câu hỏi khách hỏi nhiều nhất.
