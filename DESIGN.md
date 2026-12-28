# Thương hiệu và giao diện

## Tên: Bittersweet

Vừa đắng vừa ngọt, như âm nhạc: có bài để vui, có bài để buồn.

- Slogan: **Buồn vui gì cũng thành nhạc.** Slogan nói về âm nhạc nên đúng với mọi nhạc cụ, không riêng đàn.
- Viết liền một chữ, viết hoa chữ B: "Bittersweet". Tên kỹ thuật là `bittersweet`.
- Khi cần nói rõ ngành: "Bittersweet, tiệm nhạc cụ".

**Đã kiểm tra ngày 23/12/2026:** tìm web không thấy tiệm nhạc cụ nào ở Việt Nam tên này. `bittersweet.com` và `bittersweet.vn` đã có chủ. `bittersweetmusic.vn` và `tiembittersweet.com` có vẻ còn trống. **Chưa kiểm tra:** nhãn hiệu tại [Cục Sở hữu trí tuệ](https://ipvietnam.gov.vn), Facebook, TikTok, Shopee. Đây là từ tiếng Anh phổ biến nên khó giữ độc quyền; kiểm tra trước khi in ấn hoặc mua tên miền.

## Logo: Nét bút liền

Chữ viết tay nối nhau, dựng từ font Playball (giấy phép OFL) rồi chuyển thành nét vẽ. Dấu chấm chữ "i" được thay bằng một nốt nhạc nghiêng.

| File | Dùng ở đâu |
|---|---|
| `brand/logo.svg` | Nền sáng |
| `brand/logo-dark.svg` | Nền rượu hoặc nền tối |
| `brand/logo-mono.svg` | In một màu |
| `brand/mark.svg` | Chữ B, dùng ở chỗ hẹp |
| `brand/icon.svg` | Favicon, ảnh đại diện |

Logo chữ rộng ít nhất 120px; hẹp hơn thì dùng chữ B. Không gõ lại logo bằng font, không giãn chữ, không thêm bóng.

## Màu: Rượu anh đào

| Vai trò | Nền sáng | Nền tối |
|---|---|---|
| `--bg` | `#ffffff` | `#1f0610` |
| `--surface` | `#fbeceb` | `#38091a` |
| `--ink` chữ chính | `#38091a` | `#ffe6e3` |
| `--muted` chữ phụ | `#7a4a55` | `#d9a9a9` |
| `--brand` mảng lớn: đầu trang, khối mở đầu, chân trang | `#5a0f28` | `#5a0f28` |
| `--on-brand` chữ trên mảng lớn | `#ffd9d6` | `#ffd9d6` |
| `--action` nút chính, link | `#5a0f28`, chữ trắng | `#ff9c8f`, chữ `#38091a` |
| `--note` nốt nhạc, điểm nhấn nhỏ | `#e4574a` | `#ff9c8f` |

Nút nằm trên mảng rượu luôn dùng `#ff9c8f` với chữ `#38091a`. Mọi cặp chữ và nền ở trên đạt tương phản từ 6:1. Không dùng `#e4574a` cho chữ nhỏ trên nền trắng vì chỉ đạt 3,6:1.

## Chữ

- Câu mở đầu ngắn, tối đa 8 từ, từ 32px: **Playball**.
- Tiêu đề còn lại và nội dung: **Be Vietnam Pro** 400, 500, 700. Nội dung cỡ 16px, dòng 1.55, tối đa 68 ký tự.
- Giá tiền dùng `font-variant-numeric: tabular-nums`. Viết `2.900.000 ₫`, không để ký hiệu rớt dòng.

Cả hai font có trên Google Fonts và có bộ chữ tiếng Việt. Tải qua `next/font`.

## Sân khấu

Trang chủ là một sân khấu nhỏ: nền rượu tối, đèn chiếu vào nhạc cụ, sáu dây đàn chạy ngang.

- **Hai tâm trạng.** Buồn là La thứ, đèn tím `#4b3566` trên `#260a1f`. Vui là La trưởng, đèn đỏ `#a32a3f` trên `#4a0c21`. Hai hợp âm chỉ khác nhau một dây, lệch nửa cung, nên dây đó và chữ trong slogan sáng lên theo.
- **Dây đàn là nét nhận diện.** Dùng lại ở vạch tiến độ cuộn trên đầu trang và đường nối các bước sau khi đặt hàng. Không rải thêm chỗ khác.
- **Nhạc cụ tách nền** nằm ở `public/tach-nen/`, chỉ dùng cho khối mở đầu, trang danh mục và phần giới thiệu. Ảnh trong thẻ hàng và trang sản phẩm vẫn là ảnh chụp nguyên khung.
- **Khối tên trang hàng** (`components/page-band.tsx`): tên lớn bên trái, một nhạc cụ bên phải. Nhạc cụ dài nằm chéo và tràn mép, nhạc cụ ngang nằm trọn.
- **Mảng `#ff9c8f`** chỉ dùng một lần mỗi trang, chữ `#38091a`.

## Ảnh sản phẩm

Web dùng **ảnh chụp thật**. Hình vẽ guitar, piano, trống trong bản xem thử chỉ để giữ chỗ và không được đưa vào web.

**Mỗi sản phẩm cần ít nhất 5 ảnh:** toàn thân mặt trước, mặt sau, cận chi tiết đẹp nhất, ảnh có người cầm hoặc ngồi chơi để thấy kích thước, mọi thứ trong hộp. Hàng cũ thêm ảnh từng vết xước.

**Cách chụp:** nền trơn trắng ngà hoặc hồng nhạt, một nguồn sáng mềm từ bên trái, máy ngang tầm giữa nhạc cụ, thấy trọn món đồ. Mọi món chụp cùng một kiểu để trang danh sách đều nhau.

**File:** cạnh dài từ 2000px, khung vuông 1:1 cho danh sách và 4:5 cho trang chi tiết. `next/image` lo việc nén.

**Nguồn ảnh được dùng:** ảnh tự chụp; ảnh nhà phân phối cho phép bằng văn bản; ảnh có giấy phép dùng thương mại cho hàng mẫu. Không lấy ảnh từ web của tiệm khác. Ghi nguồn và giấy phép cho từng ảnh. Ảnh mẫu không được dùng để bán một món cụ thể.

## Quy tắc giao diện

1. Ảnh chụp thật của nhạc cụ là nhân vật chính. Không dùng hình vẽ hay icon thay cho ảnh sản phẩm.
2. Mỗi màn hình có một nút chính.
3. Nút nghe luôn nằm cạnh ảnh, không giấu trong tab. Âm thanh chỉ phát khi khách bấm.
4. Làm cho điện thoại 375px trước. Vùng bấm tối thiểu 44px.
5. Ô nhập có nhãn nhìn thấy được. Lỗi hiện ngay dưới ô và nói cách sửa.
6. Đủ bốn trạng thái: đang tải, trống, lỗi, có dữ liệu.
7. Hết hàng, giảm giá, phân hạng hàng cũ phải có chữ, không chỉ dùng màu.
8. Tôn trọng `prefers-reduced-motion`: tắt chuyển động thì vẫn đủ nội dung. Mỗi trang tối đa một màn chuyển động lớn; còn lại chỉ chuyển động khi nó báo cho khách điều gì đó, như thanh sóng chạy khi đang phát.
9. Icon dùng một bộ SVG duy nhất, không dùng emoji.
10. Không dùng: đếm ngược giả, "chỉ còn 1" khi không đúng, popup xin email khi vừa vào, đánh giá bịa.
