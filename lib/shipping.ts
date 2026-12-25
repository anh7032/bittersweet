import { FREE_SHIPPING_HCM_FROM, SHIPPING_FEES } from "./shop";

export const SHIP_SIZES = {
  nho: "Nhỏ",
  vua: "Vừa",
  lon: "Lớn",
  cong_kenh: "Cồng kềnh",
} as const;
export type ShipSize = keyof typeof SHIP_SIZES;

/** Cột trong database là text có ràng buộc; giá trị lạ coi như cồng kềnh để không tính thiếu phí. */
export function toShipSize(value: string): ShipSize {
  return value in SHIP_SIZES ? (value as ShipSize) : "cong_kenh";
}

export const DELIVERIES = {
  tai_tiem: "Nhận tại tiệm",
  hcm: "Giao trong TP. Hồ Chí Minh",
  tinh_khac: "Giao tỉnh, thành khác",
} as const;
export type Delivery = keyof typeof DELIVERIES;

const ORDER = Object.keys(SHIP_SIZES);

/** Phí giao của cả đơn tính theo món lớn nhất. null là hàng cồng kềnh, tiệm phải báo phí riêng. */
export function shippingFee(
  sizes: ShipSize[],
  delivery: Delivery,
  subtotal: number,
): number | null {
  if (delivery === "tai_tiem") return 0;

  const largest = sizes.reduce<ShipSize>(
    (max, size) => (ORDER.indexOf(size) > ORDER.indexOf(max) ? size : max),
    "nho",
  );
  const row = SHIPPING_FEES.find((fee) => fee.id === largest);
  if (!row) return null;
  if (delivery === "hcm") {
    return subtotal >= FREE_SHIPPING_HCM_FROM ? 0 : row.hcm;
  }
  return row.other;
}
