import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CheckoutForm } from "@/app/dat-hang/checkout-view";
import type { CartVariant } from "@/lib/cart";
import { checkoutSchema, lookupSchema, normalizePhone } from "@/lib/checkout";
import { shippingFee, toShipSize } from "@/lib/shipping";

vi.mock("@/app/gio-hang/actions", () => ({ loadCartVariantsAction: vi.fn() }));
vi.mock("@/app/dat-hang/actions", () => ({ placeOrderAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));

describe("phí giao", () => {
  it("tính theo món lớn nhất và nơi nhận", () => {
    expect(shippingFee(["nho"], "hcm", 100_000)).toBe(25_000);
    expect(shippingFee(["nho", "vua"], "tinh_khac", 100_000)).toBe(60_000);
    expect(shippingFee(["lon", "nho"], "hcm", 1_999_999)).toBe(80_000);
  });

  it("miễn phí trong TP.HCM từ 2 triệu, tỉnh khác vẫn tính", () => {
    expect(shippingFee(["lon"], "hcm", 2_000_000)).toBe(0);
    expect(shippingFee(["lon"], "tinh_khac", 2_000_000)).toBe(150_000);
  });

  it("cồng kềnh phải báo giá riêng, trừ khi nhận tại tiệm", () => {
    expect(shippingFee(["nho", "cong_kenh"], "hcm", 9_000_000)).toBeNull();
    expect(shippingFee(["cong_kenh"], "tai_tiem", 9_000_000)).toBe(0);
    expect(toShipSize("la")).toBe("cong_kenh");
  });
});

const valid = {
  name: "An",
  phone: "0901 234 567",
  email: "",
  delivery: "hcm",
  address: "12 Lê Lợi, Bến Nghé",
  note: "",
  paymentMethod: "cod",
  idempotencyKey: "00000000-0000-4000-8000-000000000001",
  expectedTotal: "290000",
  items: [{ variantId: "00000000-0000-4000-8000-000000000002", quantity: 1 }],
};

describe("thông tin nhận hàng", () => {
  it("nhận các cách viết số điện thoại quen thuộc", () => {
    for (const phone of ["0901234567", "+84 901 234 567", "84901234567", "0901.234.567"]) {
      expect(normalizePhone(phone)).toBe("0901234567");
      expect(checkoutSchema.parse({ ...valid, phone }).phone).toBe("0901234567");
    }
    for (const phone of ["", "123", "0101234567", "09012345678", "090123456a"]) {
      expect(checkoutSchema.safeParse({ ...valid, phone }).success).toBe(false);
    }
  });

  it("email để trống được, nhưng đã ghi thì phải đúng", () => {
    expect(checkoutSchema.parse({ ...valid, email: " an@vidu.test " }).email).toBe(
      "an@vidu.test",
    );
    for (const email of ["an", "an@", "a@b.test, c@d.test", "a@b.test\nBcc: c@d.test"]) {
      expect(checkoutSchema.safeParse({ ...valid, email }).success).toBe(false);
    }
  });

  it("chỉ bắt buộc địa chỉ khi giao tận nơi", () => {
    expect(checkoutSchema.safeParse({ ...valid, address: "" }).success).toBe(false);
    expect(
      checkoutSchema.safeParse({ ...valid, address: "", delivery: "tai_tiem" }).success,
    ).toBe(true);
  });

  it("từ chối giá do trình duyệt gửi kèm và giỏ trống", () => {
    expect(checkoutSchema.safeParse({ ...valid, items: [] }).success).toBe(false);
    expect(
      checkoutSchema.safeParse({ ...valid, items: [{ ...valid.items[0], price: 1 }] }).success,
    ).toBe(false);
    expect(checkoutSchema.safeParse({ ...valid, shippingFee: 0 }).success).toBe(false);
  });
});

describe("tra cứu đơn", () => {
  it("nhận mã gõ thường hoặc dính dấu cách, từ chối mã sai dạng", () => {
    expect(
      lookupSchema.parse({ code: " bs-261225-1e95eab2 ", phone: "+84901234567" }),
    ).toEqual({ code: "BS-261225-1E95EAB2", phone: "0901234567" });
    for (const code of ["", "261225", "BS-261225-1E95EAB", "BS-261225-1E95EAB2%"]) {
      expect(lookupSchema.safeParse({ code, phone: "0901234567" }).success).toBe(false);
    }
  });
});

describe("form đặt hàng", () => {
  const variant: CartVariant = {
    id: "a",
    name: "Tông Đô",
    price: 250_000,
    stock: 3,
    productName: "Sáo trúc",
    productSlug: "sao-truc",
    image: null,
    shipSize: "nho",
    isSample: false,
  };
  const render = (
    patch: Partial<CartVariant>,
    canOrderSamples = false,
    canTransfer = false,
    canEmail = false,
    isStaff = false,
  ) =>
    renderToStaticMarkup(
      <CheckoutForm
        items={[{ variantId: "a", quantity: 2, seenPrice: 250_000 }]}
        variants={[{ ...variant, ...patch }]}
        isStaff={isStaff}
        canOrderSamples={canOrderSamples}
        canTransfer={canTransfer}
        canEmail={canEmail}
        state={{ status: "error", message: "Sửa nhé", fieldErrors: { phone: "Sai số" } }}
        pending={false}
        onSubmit={() => {}}
      />,
    );
  const disabled = (html: string) => /<button[^>]*disabled/.test(html);

  it("hiện tổng gồm phí giao và lỗi dưới đúng ô", () => {
    const html = render({});
    expect(html).toContain("525.000\u00A0₫");
    expect(html).toContain('id="loi-phone"');
    expect(html).toContain('aria-describedby="loi-phone"');
    expect(disabled(html)).toBe(false);
  });

  it("chưa có khóa payOS thì không cho chọn chuyển khoản", () => {
    expect(render({})).not.toContain("Chuyển khoản bằng mã QR");
    const html = render({}, false, true);
    expect(html).toContain("Chuyển khoản bằng mã QR");
    expect(html).toMatch(/checked=""[^>]*value="cod"|value="cod"[^>]*checked=""/);
  });

  it("chưa gửi được email thì không hỏi email", () => {
    expect(render({})).not.toContain('name="email"');
    expect(render({}, false, false, true)).toContain('name="email"');
  });

  it("khóa nút khi hết hàng, cồng kềnh hoặc hàng mẫu", () => {
    expect(disabled(render({ stock: 1 }))).toBe(true);
    expect(disabled(render({ shipSize: "cong_kenh" }))).toBe(true);
    expect(disabled(render({ isSample: true }))).toBe(true);
    expect(disabled(render({ isSample: true }, true))).toBe(false);
  });

  it("khách đặt thử thấy rõ là đơn thử, không có chuyển khoản hay email", () => {
    const html = render({ isSample: true }, true, true, true);
    expect(html).toContain("Đây là đơn thử.");
    expect(html).toContain("Đặt thử");
    expect(html).not.toContain("Trả tiền mặt");
    expect(html).not.toContain("Chuyển khoản bằng mã QR");
    expect(html).not.toContain('name="email"');
    expect(render({}, true)).not.toContain("đơn thử");
  });

  it("người của tiệm vẫn thử được chuyển khoản với hàng mẫu", () => {
    expect(render({ isSample: true }, true, true, false, true)).toContain(
      "Chuyển khoản bằng mã QR",
    );
  });
});
