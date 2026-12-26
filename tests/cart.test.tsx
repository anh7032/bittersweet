import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CartContents } from "@/app/gio-hang/cart-view";
import { ProductView } from "@/app/san-pham/[slug]/product-view";
import {
  MAX_CART_LINES,
  parseCart,
  priceCart,
  setQuantity,
  type CartVariant,
} from "@/lib/cart";

vi.mock("@/app/gio-hang/actions", () => ({ loadCartVariantsAction: vi.fn() }));

const flute: CartVariant = {
  id: "a",
  name: "Tông Đô",
  price: 250_000,
  stock: 3,
  productName: "Sáo trúc",
  productSlug: "sao-truc",
  image: null,
  shipSize: "vua",
  isSample: false,
};
const item = { variantId: "a", quantity: 2, seenPrice: 250_000 };

describe("giỏ lưu ở máy khách", () => {
  it("bỏ dữ liệu hỏng, trùng, số lượng sai và cắt bớt khi quá dài", () => {
    for (const bad of [null, "", "{", "5", "{}", '[null, 1, {"variantId":"a"}]']) {
      expect(parseCart(bad)).toEqual([]);
    }
    for (const quantity of [0, -1, 1.5, "2", null]) {
      expect(parseCart(JSON.stringify([{ ...item, quantity }]))).toEqual([]);
    }
    expect(parseCart(JSON.stringify([item, { ...item, quantity: 9 }]))).toEqual([item]);
    const long = Array.from({ length: 80 }, (_, i) => ({ ...item, variantId: `v${i}` }));
    expect(parseCart(JSON.stringify(long))).toHaveLength(MAX_CART_LINES);
  });

  it("số lượng luôn từ 1 đến số còn lại, không sửa dòng khác", () => {
    const other = { variantId: "b", quantity: 1, seenPrice: 5 };
    expect(setQuantity([other], flute, 1)).toEqual([other, { ...item, quantity: 1 }]);
    expect(setQuantity([item, other], flute, 99)[0].quantity).toBe(3);
    expect(setQuantity([item, other], flute, 0)[0].quantity).toBe(1);
    expect(setQuantity([item, other], flute, 3)[1]).toBe(other);
  });
});

describe("tính tiền giỏ", () => {
  it("sửa giá trong trình duyệt không đổi được tổng tiền, chỉ báo giá đã đổi", () => {
    const { total, lines } = priceCart([{ ...item, seenPrice: 1 }], [flute]);
    expect(total).toBe(500_000);
    expect(lines[0].priceChanged).toBe(true);
    expect(priceCart([item], [flute]).lines[0].priceChanged).toBe(false);
  });

  it("món hết, thiếu hoặc ngừng bán không cộng vào tổng", () => {
    const { total, lines } = priceCart(
      [
        item,
        { ...item, variantId: "b" },
        { ...item, variantId: "c", quantity: 5 },
        { ...item, variantId: "d" },
      ],
      [flute, { ...flute, id: "b", stock: 0 }, { ...flute, id: "c" }],
    );
    expect(lines.map((line) => line.problem)).toEqual([
      null,
      "sold_out",
      "too_many",
      "unavailable",
    ]);
    expect(total).toBe(500_000);
  });

  it("trang giỏ nói rõ giá đổi, thiếu hàng và ngừng bán", () => {
    const html = renderToStaticMarkup(
      <CartContents
        items={[
          { ...item, seenPrice: 200_000 },
          { ...item, variantId: "c", quantity: 5 },
          { ...item, variantId: "d" },
        ]}
        variants={[flute, { ...flute, id: "c" }]}
      />,
    );
    expect(html).toContain("Giá đã đổi từ 200.000\u00A0₫ thành 250.000\u00A0₫");
    expect(html).toContain("Chỉ còn 3");
    expect(html).toContain("không còn bán");
    expect(html).toContain("chưa cộng vào tạm tính");
  });
});

describe("nút thêm vào giỏ", () => {
  const product = (stock: number) => ({
    name: "Sáo trúc",
    slug: "sao-truc",
    description: null,
    price: 250_000,
    brand: null,
    category: { name: "Kèn & Sáo", slug: "ken-sao" },
    specs: [],
    images: [],
    sounds: [],
    isSample: false,
    variants: [
      { id: "a", name: "Tông Đô", sku: "A", color: null, size: null, price: 250_000, stock },
    ],
  });

  it("hết hàng thì khóa nút", () => {
    const render = (stock: number) =>
      renderToStaticMarkup(<ProductView product={product(stock)}>{null}</ProductView>);
    expect(render(2)).toContain("Thêm vào giỏ");
    expect(render(0)).not.toContain("Thêm vào giỏ");
    expect(render(0)).toMatch(/<button[^>]*disabled=""[^>]*>Hết hàng/);
  });
});
