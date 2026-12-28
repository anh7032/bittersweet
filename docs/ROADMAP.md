# Bittersweet: roadmap

Lập ngày 23/12/2026, mở rộng ngày 28/12/2026. Chạy từ **28/12/2026** đến **08/08/2027**, 32 tuần, 77 task, 241 giờ ước lượng, một người làm.

- **Giai đoạn 1, tới 21/03:** 42 task, 129 giờ. Một tiệm bán được hàng, từ xem tới trả tiền.
- **Giai đoạn 2, 22/03 – 08/08:** 35 task, 112 giờ. Giao diện có chất riêng, công cụ cho người chơi, dịch vụ tại tiệm và quản trị đủ sâu. Nhịp nhẹ hơn, khoảng 5–6 giờ mỗi tuần.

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
| **M8** Sân khấu | 22/03 – 11/04 | 17 | Trang chủ có dây đàn bấm được, trang hàng và trang sản phẩm mới | axe không báo lỗi ở hai nền; LCP mobile dưới 2,5 giây | T80–T84 |
| **M9** Công cụ người chơi | 12/04 – 02/05 | 17 | Lên dây bằng micro, đếm nhịp, thử âm, tính cỡ, hợp âm | Lên dây một cây đàn thật bằng điện thoại, so với máy lên dây | T90–T94 |
| **M10** Chọn dễ hơn | 03/05 – 23/05 | 16 | Lưu, so sánh và mua trọn bộ khởi đầu | Người mới chọn được một bộ dưới 5 phút | T100–T105 |
| **M11** Góc nhạc cụ Việt | 24/05 – 06/06 | 14 | Tám bài nhạc cụ Việt và sáu bài hướng dẫn, có nguồn | Người chơi nhạc cụ đó đọc và góp ý | T110–T113 |
| **M12** Dịch vụ tại tiệm | 07/06 – 04/07 | 17 | Đặt lịch, hàng cũ phân hạng, thu cũ, bảo hành điện tử | Test hai người cùng đặt một khung giờ | T120–T124 |
| **M13** Khách quay lại | 05/07 – 18/07 | 13 | Đánh giá thật, mã giảm giá, gói quà, nhắc bảo dưỡng | Test 20 người cùng dùng lượt giảm giá cuối | T130–T133 |
| **M14** Quản trị nâng cao | 19/07 – 08/08 | 18 | Doanh thu, nhập CSV, nhật ký, nhiều nhân viên, tiếng Anh | Tổng doanh thu khớp cộng tay; Release `v2.0.0` | T140–T145 |

## 3. Lịch

```mermaid
gantt
    dateFormat YYYY-MM-DD
    axisFormat %d/%m
    title Bittersweet, 28/12/2026 – 08/08/2027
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
    section Trải nghiệm
    M8 Sân khấu                  :m8, 2027-03-22, 2027-04-12
    M9 Công cụ người chơi        :m9, 2027-04-12, 2027-05-03
    M10 Chọn dễ hơn              :m10, 2027-05-03, 2027-05-24
    M11 Góc nhạc cụ Việt         :m11, 2027-05-24, 2027-06-07
    section Kinh doanh
    M12 Dịch vụ tại tiệm         :m12, 2027-06-07, 2027-07-05
    M13 Khách quay lại           :m13, 2027-07-05, 2027-07-19
    M14 Quản trị nâng cao        :m14, 2027-07-19, 2027-08-09
    section Điểm kiểm
    G1 Xem hàng                  :milestone, 2027-01-17, 0d
    G2 Thanh toán                :milestone, 2027-02-21, 0d
    G3 Quyết định mở bán         :milestone, 2027-03-14, 0d
    G4 Giao diện và công cụ      :milestone, 2027-05-02, 0d
    G5 Dịch vụ                   :milestone, 2027-07-04, 0d
```

### Đường găng của giai đoạn 1

```mermaid
flowchart LR
  T00 --> T10 --> T11 --> T15 --> T20 --> T23 --> T24 --> T30 --> T31 --> T43 --> T62 --> T63 --> T74
  T10 --> T22 --> T23
```

Trễ một task trên đường này là trễ ngày mở bán. Toàn bộ M5 nằm ngoài đường găng, nên đó là khoảng đệm của dự án.

Giai đoạn 2 không có đường găng chung: mỗi mốc M8–M14 ra bản riêng và dừng được sau bất kỳ mốc nào. Task của giai đoạn 1 còn chờ tài khoản, tên miền hoặc hàng thật không chặn M8–M11.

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

**G4 · 02/05 · Giao diện và công cụ**
- [ ] Ba người lạ nói đúng tiệm bán gì sau 5 giây nhìn trang chủ.
- [ ] Lên dây và đếm nhịp chạy trên một điện thoại Android và một iPhone.
- [ ] Trang chủ vẫn dưới 2,5 giây ở Lighthouse mobile. Không đạt: bớt chuyển động trước, không bớt nội dung.

**G5 · 04/07 · Dịch vụ**
- [ ] Đi hết một lịch hẹn, một lần thu cũ và một lần bảo hành trên link thật.
- [ ] Ảnh khách gửi không có link công khai và tự xóa đúng hạn.
- [ ] Không đạt: dời M13, vì khuyến mãi chỉ có ích khi dịch vụ đã chạy.

## 5. Rủi ro

| Rủi ro | Biết sớm ở | Cách xử lý |
|---|---|---|
| Chưa có ảnh thật của hàng thật | G1, tuần Tết | Bắt đầu chụp từ tháng 1; hàng mẫu luôn ghi rõ là mẫu và không bán được |
| payOS duyệt lâu hoặc không đủ điều kiện | G1 | Nộp hồ sơ từ tháng 1; mở bán bằng COD trước |
| Bán trùng món cuối cùng | T22 | Khóa ở database, có test 20 yêu cầu cùng lúc |
| Tiền tới sau khi đơn hết hạn | T31, T32 | Đánh dấu `can_xu_ly`, nhân viên xử lý, không tự mở lại đơn |
| Gói miễn phí không cho bán hàng hoặc không sao lưu | T72, T73 | Kiểm điều khoản trước G3, tính phí hằng tháng vào giá bán |
| Hiệu ứng làm web chậm hoặc khó dùng | Mỗi PR của M8 | Đo Lighthouse và axe trước khi merge; tắt chuyển động vẫn đủ nội dung |
| Đo cao độ sai ở dây trầm hoặc nơi ồn | T90 | Test bằng tiếng mẫu, thử với đàn thật; sai quá thì chỉ giữ phần nghe nốt mẫu |
| Viết sai về nhạc cụ Việt | T111 | Hai nguồn mỗi bài, nhờ người chơi đọc; chưa chắc thì không viết |
| Giữ ảnh và thông tin khách lâu hơn cần thiết | T104, T123 | Tự xóa theo hạn, có test |
| Vướng lịch học, thi | Cuối mỗi tuần | Trễ quá 3 ngày thì cắt theo mục 6, không dồn giờ |

## 6. Cắt gì khi trễ

Cắt lần lượt: **T53 → T52 → T44 → T51 → T50 → T61**. Task bị cắt chuyển sang mục 7.

Ở giai đoạn 2, cắt lần lượt: **T145 → T144 → T133 → T132 → T113 → T103 → T92**.

Không cắt: T22, T25, T31, T32, T70, T72. Chúng giữ cho tiền, tồn kho và dữ liệu khách an toàn. Đã làm T131 hoặc T143 thì không bớt test của chúng.

## 7. Sau 08/08/2027

Chưa lên lịch, chọn theo câu hỏi khách hỏi nhiều nhất:

- Nhạc cụ nghe trong bài hát nào.
- Xem nhạc cụ 3D hoặc ướm thử bằng AR.
- Đặt cọc cho nhạc cụ đặt làm, trả góp qua đối tác.
- Thuê rồi mua.
- Giới thiệu giáo viên theo khu vực.
