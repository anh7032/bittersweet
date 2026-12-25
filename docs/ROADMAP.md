# Bittersweet: roadmap

Lập ngày 23/12/2026. Chạy từ **28/12/2026** đến **21/03/2027**: 12 tuần, 42 task, 129 giờ ước lượng, một người làm 12–14 giờ mỗi tuần.

File này là kế hoạch. Chi tiết từng việc ở [TASKS.md](TASKS.md), tình trạng hiện tại ở [STATUS.md](STATUS.md), tiến độ thật ở [Issues](https://github.com/anh7032/bittersweet/issues) và [Milestones](https://github.com/anh7032/bittersweet/milestones).

## 1. Nguyên tắc

- Mỗi mốc kết thúc bằng **một kết quả chạy được** và một cách chứng minh.
- Làm một đường mua hàng trọn vẹn trước, rồi mới làm đẹp và thêm tính năng.
- Tiền, tồn kho và phân quyền luôn có test. Trễ thì cắt tính năng, không cắt test của ba phần này.
- Mỗi task là một issue, một nhánh, một PR. Quy trình ở [CONTRIBUTING.md](../CONTRIBUTING.md).

## 2. Các mốc

| Mốc | Thời gian | Giờ | Kết quả chạy được | Cách chứng minh | Task |
|---|---|---|---|---|---|
| **M0** Nền móng | 28/12 – 03/01 | 12 | Web trống có link HTTPS, đúng thương hiệu, PR lỗi bị chặn | `npm run check`; một PR thử có test sai bị khóa merge | T00–T04 |
| **M1** Xem hàng | 04/01 – 17/01 | 25 | Tìm, lọc, xem ảnh thật và nghe thử hơn 1.000 sản phẩm mẫu | Gõ "dan tranh" trên link thật ra "Đàn tranh" | T10–T16 |
| **M2** Đặt hàng | 18/01 – 07/02 | 27 | Đặt đơn COD trọn vẹn, tra cứu được đơn | `npx playwright test`; test 20 người cùng mua món cuối | T20–T27 |
| **Tết** | 08/02 – 14/02 | 0 | Nghỉ. Rảnh thì chụp ảnh, thu âm nhạc cụ | | |
| **M3** Thanh toán | 15/02 – 21/02 | 13 | Chuyển khoản QR thử nghiệm chạy trọn | Test webhook: sai chữ ký, gửi lại, sai tiền, tới muộn | T30–T33 |
| **M4** Quản trị | 22/02 – 28/02 | 14 | Thêm hàng và xử lý đơn bằng điện thoại | Thêm một sản phẩm và giao xong một đơn ở màn hình 375px | T40–T44 |
| **M5** Điểm khác biệt | 01/03 – 07/03 | 13 | Nghe so sánh A/B, xem đúng món theo seri, phiếu kiểm QR | Quét mã QR đã in ra đúng phiếu | T50–T53 |
| **M6** Dùng thử | 08/03 – 14/03 | 13 | 5 người thật tự đặt được hàng | Biên bản trong `docs/qa/`; không còn lỗi P0 | T60–T63 |
| **M7** Mở bán | 15/03 – 21/03 | 12 | Một đơn thật, tiền thật, tên miền thật | Số tiền khớp ở ngân hàng, payOS, database; Release `v1.0.0` | T70–T74 |

## 3. Lịch

```mermaid
gantt
    dateFormat YYYY-MM-DD
    axisFormat %d/%m
    title Bittersweet, 28/12/2026 – 21/03/2027
    section Nền
    M0 Nền móng                  :crit, m0, 2026-12-28, 2027-01-04
    section Bán hàng
    M1 Xem hàng                  :crit, m1, 2027-01-04, 2027-01-18
    M2 Đặt hàng                  :crit, m2, 2027-01-18, 2027-02-08
    M3 Thanh toán                :crit, m3, 2027-02-15, 2027-02-22
    section Nghỉ
    Tết                          :done, tet, 2027-02-08, 2027-02-15
    section Vận hành
    M4 Quản trị                  :crit, m4, 2027-02-22, 2027-03-01
    M5 Điểm khác biệt            :m5, 2027-03-01, 2027-03-08
    section Ra mắt
    M6 Dùng thử                  :crit, m6, 2027-03-08, 2027-03-15
    M7 Mở bán                    :crit, m7, 2027-03-15, 2027-03-22
    section Điểm kiểm
    G1 Xem hàng                  :milestone, 2027-01-17, 0d
    G2 Thanh toán                :milestone, 2027-02-21, 0d
    G3 Quyết định mở bán         :milestone, 2027-03-14, 0d
```

### Đường găng

```mermaid
flowchart LR
  T00 --> T10 --> T11 --> T15 --> T20 --> T23 --> T24 --> T30 --> T31 --> T43 --> T62 --> T63 --> T74
  T10 --> T22 --> T23
```

Trễ một task trên đường này là trễ ngày mở bán. Toàn bộ M5 nằm ngoài đường găng, nên đó là khoảng đệm của dự án.

## 4. Điểm kiểm

Ở mỗi điểm kiểm, trả lời từng dòng bằng bằng chứng, rồi ghi quyết định vào [STATUS.md](STATUS.md).

**G1 · 17/01 · Xem hàng**
- [ ] Người lạ mở link trên điện thoại, tìm được một nhạc cụ trong 1 phút.
- [ ] Mọi ảnh đều là ảnh chụp thật, có nguồn và giấy phép.
- [ ] Đã xem điều kiện và phí mở tài khoản payOS.

**G2 · 21/02 · Thanh toán**
- [ ] Test khóa tồn kho và test webhook đều xanh.
- [ ] Đơn COD và đơn QR thử nghiệm đi hết đường trên link xem trước.
- [ ] Không đạt: bỏ M5, dùng tuần đó hoàn thành M3.

**G3 · 14/03 · Có mở bán không**
- [ ] Không còn lỗi P0 đang mở.
- [ ] Có ảnh thật của hàng thật, có giá và tồn thật.
- [ ] Thủ tục bán hàng và tài khoản nhận tiền đã xong hoặc có ngày xong.
- [ ] Không đạt: vẫn ra `v1.0.0` ở chế độ trưng bày, tắt thanh toán và dời T74.

## 5. Rủi ro

| Rủi ro | Biết sớm ở | Cách xử lý |
|---|---|---|
| Chưa có ảnh thật của hàng thật | G1, tuần Tết | Bắt đầu chụp từ tháng 1; hàng mẫu luôn ghi rõ là mẫu và không bán được |
| payOS duyệt lâu hoặc không đủ điều kiện | G1 | Nộp hồ sơ từ tháng 1; mở bán bằng COD trước |
| Bán trùng món cuối cùng | T22 | Khóa ở database, có test 20 yêu cầu cùng lúc |
| Tiền tới sau khi đơn hết hạn | T31, T32 | Đánh dấu `can_xu_ly`, nhân viên xử lý, không tự mở lại đơn |
| Gói miễn phí không cho bán hàng hoặc không sao lưu | T72, T73 | Kiểm điều khoản trước G3, tính phí hằng tháng vào giá bán |
| Vướng lịch học, thi | Cuối mỗi tuần | Trễ quá 3 ngày thì cắt theo mục 6, không dồn giờ |

## 6. Cắt gì khi trễ

Cắt lần lượt: **T53 → T52 → T44 → T51 → T50 → T61**. Task bị cắt chuyển sang mục 7.

Không cắt: T22, T25, T31, T32, T70, T72. Chúng giữ cho tiền, tồn kho và dữ liệu khách an toàn.

## 7. Sau khi mở bán

Chọn theo câu hỏi khách hỏi nhiều nhất, không theo thứ tự này:

- Bộ khởi đầu theo từng nhạc cụ, yêu thích, so sánh thông số, đánh giá đã mua hàng.
- Đặt lịch chơi thử và bảo dưỡng; nhắc bảo dưỡng.
- Hàng cũ phân hạng, thu cũ đổi mới.
- Góc nhạc cụ Việt, bài hướng dẫn, lên dây và đếm nhịp trên web.
- Doanh thu tổng quan, phân quyền nhiều nhân viên.
