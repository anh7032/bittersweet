// Thông tin công khai của tiệm, chủ tiệm cung cấp từ 24 tới 26/12/2026.
export const SHOP = {
  address: "488/7 Phan Văn Trị, phường An Nhơn, TP. Hồ Chí Minh",
  email: "bittersweet@gmail.com",
  phone: "0908 299 929",
  phoneHref: "tel:+84908299929",
  hours: "8:00 – 12:30 và 14:00 – 21:00",
  returnDays: 7,
  refundDays: 7,
  damageReportHours: 48,
  warrantyMonths: { new: 12, used: 3 },
  deliveryDays: { hcm: "1–2", other: "3–5" },
} as const;

/**
 * Dùng thử: khách lạ đặt được hàng mẫu, đơn được ghi rõ là đơn thử và tự xóa sau 7 ngày.
 * Bán thật thì đổi thành false. Số ngày nằm trong hàm delete_demo_orders ở database.
 */
export const DEMO_ORDERS: boolean = true;

// Phí giao dự kiến (đồng), chủ tiệm duyệt ngày 24/12/2026. Hàng cồng kềnh báo giá riêng.
export const SHIPPING_FEES = [
  { id: "nho", size: "Nhỏ", examples: "Phụ kiện, sáo, harmonica", hcm: 25_000, other: 35_000 },
  { id: "vua", size: "Vừa", examples: "Ukulele, violin, trumpet", hcm: 40_000, other: 60_000 },
  { id: "lon", size: "Lớn", examples: "Guitar, keyboard, cajon", hcm: 80_000, other: 150_000 },
] as const;
export const FREE_SHIPPING_HCM_FROM = 2_000_000;
