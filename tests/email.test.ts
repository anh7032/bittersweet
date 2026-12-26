import { describe, expect, it } from "vitest";
import { confirmationEmail, type ConfirmationOrder } from "@/lib/email";

const order: ConfirmationOrder = {
  id: "00000000-0000-4000-8000-000000000001",
  code: "BS-261226-ABCDEF12",
  payment_method: "cod",
  delivery: "hcm",
  shipping_fee: 25_000,
  total: 525_000,
  order_items: [
    { product_name: 'Sáo <b>"trúc"</b>', variant_name: "Đô & Rê", quantity: 2, line_total: 500_000 },
  ],
};

describe("nội dung email xác nhận đơn", () => {
  it("có mã đơn, món, phí giao, tổng tiền và link đơn ở cả hai bản", () => {
    const { subject, html, text } = confirmationEmail(order);
    expect(subject).toContain(order.code);
    for (const body of [html, text]) {
      for (const part of [order.code, "500.000", "25.000", "525.000", `/don-hang/${order.id}`]) {
        expect(body).toContain(part);
      }
    }
    expect(text).toContain("trả tiền mặt khi nhận hàng");
  });

  it("tên món không chèn được HTML", () => {
    const { html } = confirmationEmail(order);
    expect(html).toContain("Sáo &lt;b&gt;&quot;trúc&quot;&lt;/b&gt;, Đô &amp; Rê");
  });

  it("nói đúng cách trả tiền và cách nhận", () => {
    expect(confirmationEmail({ ...order, payment_method: "chuyen_khoan" }).text).toContain(
      "đã nhận được tiền chuyển khoản",
    );
    const pickup = confirmationEmail({ ...order, delivery: "tai_tiem", shipping_fee: 0 }).text;
    expect(pickup).toContain("khi tới tiệm");
    expect(pickup).toContain("Phí giao: Miễn phí");
  });
});
