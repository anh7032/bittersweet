# Tình trạng

Cập nhật: 28/12/2026. Đọc file này đầu mỗi buổi làm, ghi đè ở cuối buổi, giữ dưới 60 dòng.

## Hiện tại

- **Đã có:** tên, logo, màu, tài liệu sản phẩm, kiến trúc, roadmap, 77 issue, khung Next.js, CI và khóa `main`, màu, chữ, khung trang, trang lỗi, link thật https://bittersweet-indol.vercel.app (T00–T04, xong M0), bảng sản phẩm và phân quyền chạy ở máy (T10), hàm tạo đơn khóa tồn kho (T22), project Supabase trên mạng đã có bảng, 6 trang thông tin bản chạy thử (T60, còn vài mục chờ chủ tiệm), đăng ký, đăng nhập, vai trò và chặn `/admin` (T21), khu quản trị với đơn cần xử lý (T40), sản phẩm (T41), tải ảnh và âm thanh (T42), quản lý đơn và đổi trạng thái (T43), kho (T44), trang chủ (T12), trang danh mục (T13), trang sản phẩm (T15), nghe thử bản thu trên trang sản phẩm (T16), giao diện Sân khấu: trang chủ có dây đàn bấm được (T80), đầu trang, thẻ hàng và trang danh mục mới (T81), gợi ý nhạc cụ đầu tiên bằng 5 câu hỏi, luật nằm ở `lib/suggest.ts` (T53), nghe so sánh hai món ở `/nghe-so-sanh` (T50, chờ có bản thu để nghe thử trên điện thoại), nhận webhook payOS (T31), chọn chuyển khoản và trang quét mã QR (T30, ẩn tới khi có khóa payOS), giỏ hàng (T20), hơn 1.000 hàng mẫu có ảnh thật (T11), tìm kiếm không dấu, lọc, sắp xếp (T14), đặt hàng COD với phí giao và trang kết quả đơn (T23, T24), tra cứu đơn và giới hạn số lần đặt (T26), hết hạn giữ hàng trả kho chạy mỗi phút bằng pg_cron (T32), hồ sơ và đơn của tôi (T27), yêu cầu đổi trả từ gửi, duyệt, nhận hàng tới ghi hoàn tiền (T61), trang riêng cho từng món theo số seri (T51), phiếu kiểm nhạc cụ có mã QR (T52), email xác nhận đơn (T33, ẩn tới khi có khóa Resend và tên miền riêng), test tự động từ tìm hàng tới đặt COD ở mỗi PR (T25), server payOS và webhook thanh toán (T31: `lib/payos.ts` tạo/dùng lại link, `POST /api/webhooks/payos`, `payments`, `mark_paid`, `switch_order_to_cod`, mục "Thanh toán" ở chi tiết đơn quản trị). Đã rà bảo mật, biên bản ở `docs/SECURITY_CHECK.md` (T70). Tốc độ trên điện thoại, trung vị 3 lần đo Lighthouse: trang chủ 2,09 giây, danh mục 2,35, sản phẩm 1,80; có sitemap và test đặt hàng bằng bàn phím (T71). Đã sao lưu và khôi phục thử thành công, cách làm ở `docs/RUNBOOK.md`; chưa bật tự động hằng ngày (T72). Đăng nhập trên web thật đã chạy, đã có tài khoản chủ tiệm.
- **Chưa có:** hàng thật, bản thu âm nào; mọi sản phẩm trên web đang là hàng mẫu (`products.is_sample`); khóa payOS trên Vercel nên chuyển khoản đang ẩn và chưa thử bằng tiền thật.
- **Việc tiếp theo:** trang sản phẩm mới (T82), rồi bộ công cụ người chơi (M9). Phần còn chờ người khác: các mục còn chờ của trang thông tin (T60); T62 cần 5 người thật đặt thử, rồi T63. Khi chủ tiệm có tài khoản MB liên kết payOS: đặt 3 khóa trên Vercel, đăng ký webhook, thử một đơn vài nghìn đồng rồi đóng T30.
- **Đang vướng:** trên web thật, email đăng ký chỉ gửi được cho thành viên project Supabase và link quên mật khẩu chưa chạy, vì gói miễn phí không cho sửa mẫu email khi chưa nối SMTP riêng. Cần tên miền riêng, vì Resend không gửi cho khách từ địa chỉ dùng chung: mua tên miền, xác minh ở Resend, đặt `RESEND_API_KEY` và `EMAIL_FROM` trên Vercel, nối SMTP Resend vào Supabase, rồi đưa `supabase/templates/recovery.html` lên. Ở máy thì chạy đủ.

## Quyết định

| Mã | Ngày | Quyết định | Vì sao |
|---|---|---|---|
| D1 | 23/12/2026 | Tên Bittersweet, chữ Nét bút liền, màu Rượu anh đào | Chủ dự án chọn |
| D2 | 23/12/2026 | Bán mọi loại nhạc cụ, không riêng đàn | Chủ dự án chọn |
| D3 | 23/12/2026 | Chỉ dùng ảnh chụp thật cho sản phẩm | Khách cần thấy đúng món sẽ nhận |
| D4 | 23/12/2026 | Next.js + Supabase, một dự án duy nhất | Một người làm, ít thứ phải vận hành |
| D5 | 23/12/2026 | COD trước, QR sau | Có đường mua hàng trọn vẹn sớm hơn |
| D6 | 23/12/2026 | `stock` là số còn bán được, `reserved` là số đang giữ; tạo đơn thì trừ `stock`, cộng `reserved` | Trang bán hàng đọc thẳng `stock`, không phải tự trừ |
| D7 | 24/12/2026 | Supabase và Vercel cùng chạy ở Mumbai (`ap-south-1`, `bom1`) | Đặt web cạnh database để mỗi lần đọc dữ liệu nhanh |
| D8 | 25/12/2026 | Ảnh và âm thanh sản phẩm lưu ở Supabase Storage bucket `san-pham`; chỉ service_role ghi/xóa, kiểm loại bằng byte đầu file | Tránh tin đuôi file và chặn file lạ ngay ở kho |
| D9 | 25/12/2026 | Hàng mẫu đánh dấu bằng cột `is_sample`, nạp bằng `supabase/hang-mau.sql` chứ không phải `seed.sql` | Web ghi rõ nhãn, xóa hết được một lần, và test không chạy lẫn với hàng mẫu |
| D10 | 25/12/2026 | Tìm kiếm dùng cột `search_text` đã bỏ dấu (tên, hãng, danh mục) có index GIN trigram và hàm `search_products` security invoker; bộ lọc nằm trên URL | Tìm nhanh, không lộ bản nháp, link chia sẻ và nút back giữ đúng kết quả |
| D11 | 25/12/2026 | Hàng mẫu chỉ người của tiệm đặt thử được, database chặn ở `place_order` (từ 28/12 mở cho mọi người, xem D26) | Khách lạ không đặt nhầm món không có thật |
| D12 | 25/12/2026 | Phí giao tính một lần theo món lớn nhất; hàng cồng kềnh chỉ nhận tại tiệm hoặc gọi báo giá | Khách luôn thấy đúng tổng tiền trước khi bấm đặt |
| D13 | 25/12/2026 | Tra cứu đơn: 5 lần/mã và 20 lần/IP trong 15 phút; đặt hàng: 5 đơn/số điện thoại và 20 đơn/IP trong một giờ | Không dò được mã đơn, không đặt ảo để giữ hết hàng |
| D14 | 25/12/2026 | Hết hạn giữ hàng bằng hàm `expire_orders` chạy mỗi phút, khóa `orders` trước rồi khóa `variants` theo id, tối đa 100 đơn mỗi lần; webhook phải khóa cùng thứ tự | Không treo khi đơn đang xử lý, không deadlock và không trả tồn hai lần |
| D15 | 25/12/2026 | Đơn của khách đăng nhập gắn `user_id`, đọc bằng phiên của khách và RLS; đơn đặt lúc chưa đăng nhập không tự nhập vào tài khoản theo số điện thoại | Số điện thoại chưa xác minh, nhập tự động sẽ lộ đơn của người khác |
| D16 | 25/12/2026 | Đổi trạng thái đơn chỉ qua hàm `change_order_status`: chỉ `service_role` gọi, tự kiểm vai trò người làm và cặp trạng thái hợp lệ, khóa `orders` rồi `variants` theo id, sửa tồn + ghi `stock_moves` + `order_events` cùng giao dịch; hủy đơn và xử lý `can_xu_ly` bắt buộc lý do; `cho_thanh_toan → da_xac_nhan` chỉ webhook T31 | Không tin trình duyệt, không trả tồn hai lần, giữ lịch sử đơn |
| D17 | 26/12/2026 | payOS gọi bằng `fetch` + `node:crypto` trong `lib/payos.ts` (chỉ server, timeout 10 giây, Zod kiểm phản hồi); chữ ký webhook kiểm trên `data` gốc trước khi lọc Zod; `POST /api/webhooks/payos` chỉ ghi khi `data.code = "00"`, qua `mark_paid` khóa `orders` trước như `expire_orders`; `switch_order_to_cod` chỉ cho đơn chuyển khoản đang chờ còn hạn; `payments` không lưu tên/số tài khoản người chuyển, chỉ `service_role` đọc/ghi; `order_events.is_system` hiện "Hệ thống" | Chỉ payOS mới đánh dấu đã trả tiền; webhook gửi lại hay tới muộn không ghi trùng, không làm sai tồn kho |
| D18 | 26/12/2026 | Khách quét mã QR ngay trên web (vẽ bằng `uqr`), không sang trang payOS; trang chờ hỏi server mỗi 4 giây; payOS lỗi hoặc đổi ý thì chuyển sang COD; nhận tiền qua tài khoản MB, không dùng Timo | Khách ít bước hơn; bấm hủy ở trang payOS sẽ làm mã trên web hỏng; payOS không hỗ trợ Timo |
| D19 | 26/12/2026 | Đổi trả tách nhận hàng và hoàn tiền; chỉ hàng bán lại được mới cộng tồn; phí giao hoàn tối đa một lần cho cả đơn; kèn sáo chỉ hiện lưu ý, nhân viên quyết định | Hàng về chưa chắc còn bán được, và tiền có thể trả sau; chủ tiệm chưa chốt điều kiện riêng cho kèn sáo |
| D20 | 26/12/2026 | Nghe so sánh ghép các bản thu cùng danh mục có cùng tên bài (phần mô tả của bản thu, không phân biệt hoa thường); hai bản phát cùng lúc bằng Web Audio, chỉ đổi âm lượng, bản to được hạ xuống bằng bản nhỏ | Không cần thêm cột hay màn quản trị mới; đổi giữa câu không lệch nhịp; tiếng to hơn hay bị tưởng là hay hơn |
| D21 | 26/12/2026 | Email đặt hàng không bắt buộc; thư xác nhận gửi một lần sau khi đơn được xác nhận, không ghi tên, số điện thoại, địa chỉ; Resend hỏng thì đơn vẫn giữ nguyên | Khách Việt Nam quen dùng số điện thoại; gõ nhầm email cũng không lộ thông tin |
| D22 | 26/12/2026 | Món có số seri là một biến thể chỉ có một cái, thông tin riêng nằm ở bảng `units`; số seri không trùng trong cả tiệm, database chặn tồn quá 1 | Dùng lại nguyên đường đặt hàng, giữ hàng và đổi trả; không thể bán một món hai lần |
| D23 | 26/12/2026 | Phiếu kiểm dùng mã uuid ngẫu nhiên, lập theo từng món trong đơn, không sửa được, chỉ xóa và lập lại; tên người kiểm do nhân viên tự ghi | Không dò được phiếu của người khác; phiếu khách đang giữ không tự đổi nội dung |
| D24 | 26/12/2026 | Đổi trả 7 ngày: hàng lỗi, giao sai, hư lúc giao tiệm chịu phí, đổi ý khách chịu; kèn sáo chỉ nhận khi lỗi, giao sai hoặc còn tem; hoàn tiền trong 7 ngày. Bảo hành hàng mới 12 tháng, hàng cũ 3 tháng. Giao TP.HCM 1–2 ngày, tỉnh 3–5 ngày, được mở hộp xem trước khi trả tiền | Chủ dự án chọn |
| D25 | 28/12/2026 | Web làm để bán lại, nên chưa mua tên miền, chưa đăng ký kinh doanh, chưa bật sao lưu hằng ngày | Chủ dự án cho biết mục đích; phần để người mua tự làm là đề xuất, chưa chốt |
| D26 | 28/12/2026 | Ai cũng đặt thử được hàng mẫu: đơn mang `is_demo`, chỉ COD, không chung giỏ với hàng thật, tự xóa hẳn sau 7 ngày và trả hàng về kho. Tắt bằng `DEMO_ORDERS` trong `lib/shop.ts` | Người muốn mua web tự bấm trọn luồng được; chủ dự án chọn |
| D27 | 28/12/2026 | Làm lại giao diện theo hướng Sân khấu, kéo dài lộ trình tới 08/08/2027 với 7 mốc mới (M8–M14). Tiếng đàn tạo ngay trên máy khách bằng Karplus–Strong, không tải file âm thanh, không thêm thư viện | Chủ dự án thấy giao diện cũ hơi chán và muốn thêm tính năng |
| D28 | 28/12/2026 | "Hàng mới về" ở trang chủ lấy lần lượt mỗi danh mục một món | Lấy theo ngày thì có lúc toàn guitar, khách tưởng tiệm chỉ bán đàn |

## Giờ thực tế

| Mốc | Ước lượng | Thực tế | Ghi chú |
|---|---|---|---|
| M0 | 12 | | |
