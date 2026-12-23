# Thương hiệu và giao diện

## Tên: Xự Xang

"Hò, xự, xang, xê, cống" là tên các bậc âm trong nhạc cổ truyền Việt Nam, như "đô, rê, mi" của phương Tây. Tên ngắn, có hai chữ X dễ thành logo, và nói ngay đây là tiệm nhạc cụ Việt.

- Câu đi kèm: **Nghe đúng cây, mua đúng tiếng.**
- Viết là "Xự Xang", tên kỹ thuật là `xuxang`.
- Điểm yếu: người nghe dễ gõ nhầm "Sự Sang". Nếu mua tên miền, nên giữ thêm bản gõ nhầm.

**Tên dự phòng**

| Tên | Ý nghĩa | Hợp khi |
|---|---|---|
| Phím Tơ | Phím đàn và dây tơ | Muốn nhẹ nhàng, dễ hiểu ngay |
| Dây Buông | Gảy dây không bấm phím | Thiên về guitar |
| Luyến Láy | Cách nhấn nhá nốt trong nhạc Việt | Thiên về nhạc dân tộc |

**Đã kiểm tra ngày 23/12/2026:** tìm web không thấy tiệm nhạc cụ nào tên Xự Xang; `xuxang.com` chưa có trong sổ đăng ký, `xuxang.vn` không có bản ghi DNS. **Chưa kiểm tra:** nhãn hiệu đã đăng ký tại [Cục Sở hữu trí tuệ](https://ipvietnam.gov.vn), tên trên Facebook, TikTok, Shopee. Kiểm tra các nơi này trước khi in ấn hoặc mua tên miền.

## Logo

Hai dây đàn bị kéo lại gần nhau thành chữ X, cũng là dáng eo của thùng guitar. Chấm tròn bên dưới là dấu nặng của chữ "Xự" và là một nốt nhạc.

| File | Dùng ở đâu |
|---|---|
| `brand/logo.svg` | Nền sáng |
| `brand/logo-dark.svg` | Nền cổ vịt hoặc nền tối |
| `brand/logo-mono.svg` | In một màu, khắc lên hộp |
| `brand/mark.svg` | Chỗ hẹp |
| `brand/icon.svg` | Favicon, ảnh đại diện |

Chừa khoảng trống quanh logo ít nhất bằng đường kính chấm tròn. Không xoay, không đổi màu từng phần, không thêm bóng.

## Màu

Đa số trang nhạc cụ dùng đỏ, đen hoặc vàng gỗ. Xự Xang dùng xanh cổ vịt và hồng cánh sen, hai màu quen trong vải lụa Việt.

| Vai trò | Nền sáng | Nền tối |
|---|---|---|
| `--bg` | `#ffffff` | `#062a31` |
| `--surface` | `#edf3f3` | `#0b4650` |
| `--ink` chữ chính | `#10262a` | `#e6f2f2` |
| `--muted` chữ phụ | `#4a6267` | `#a9c4c8` |
| `--brand` cổ vịt | `#0b4650` | `#0b4650` |
| `--action` cánh sen, chỉ cho nút chính và link | `#c92b63` | `#ff7fa8` |
| `--note` nghệ, chỉ cho điểm nhấn nhỏ | `#f2b01e` | `#f2b01e` |

Chữ trắng trên cổ vịt đạt tương phản 10,5:1, trên cánh sen 5,2:1. Trên nút `#ff7fa8` ở nền tối, dùng chữ `#062a31`. Không đặt chữ trắng lên màu nghệ.

## Chữ

- Tiêu đề: **Phudu** 700, lấy cảm hứng từ biển hiệu vẽ tay ở Việt Nam. Chỉ dùng từ 24px trở lên.
- Nội dung: **Be Vietnam Pro** 400, 500, 700. Cỡ 16px, dòng 1.55, tối đa 68 ký tự.
- Giá tiền dùng số đều cột: `font-variant-numeric: tabular-nums`. Viết `2.900.000 ₫`, không để ký hiệu rớt dòng.

Cả hai font có trên Google Fonts và có bộ chữ tiếng Việt. Tải qua `next/font`.

## Quy tắc giao diện

1. Ảnh đàn thật là nhân vật chính. Nền ảnh trơn, cùng hướng sáng, thấy đủ cả cây.
2. Mỗi màn hình có một nút chính màu cánh sen.
3. Nút nghe luôn nằm cạnh ảnh, không giấu trong tab. Âm thanh chỉ phát khi khách bấm.
4. Làm cho điện thoại 375px trước. Vùng bấm tối thiểu 44px.
5. Ô nhập có nhãn nhìn thấy được. Lỗi hiện ngay dưới ô và nói cách sửa.
6. Đủ bốn trạng thái: đang tải, trống, lỗi, có dữ liệu.
7. Hết hàng, giảm giá, phân hạng đàn cũ phải có chữ, không chỉ dùng màu.
8. Tôn trọng `prefers-reduced-motion`. Chỉ chuyển động khi nó báo cho khách điều gì đó, như dây rung khi đang phát.
9. Icon dùng một bộ SVG duy nhất, không dùng emoji.
10. Không dùng: đếm ngược giả, "chỉ còn 1" khi không đúng, popup xin email khi vừa vào, đánh giá bịa.
