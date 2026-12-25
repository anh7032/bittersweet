import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProductCard } from "@/components/product-card";
import { parsePage, toProductCard } from "@/lib/products";

const row = {
  name: "Đàn tranh 16 dây",
  slug: "dan-tranh-16-day",
  price: 3_000_000,
  brands: { name: "Xưởng mẫu" },
  variants: [
    { price: 3_200_000, stock: 0 },
    { price: 2_900_000, stock: 2 },
  ],
  media: [{ url: "https://example.com/a.jpg", alt: "Đàn tranh nhìn từ trên" }],
};

describe("dữ liệu thẻ sản phẩm", () => {
  it("lấy giá thấp nhất và báo khi các biến thể khác giá", () => {
    expect(toProductCard(row)).toMatchObject({
      price: 2_900_000,
      priceVaries: true,
      soldOut: false,
      brand: "Xưởng mẫu",
    });
    expect(
      toProductCard({ ...row, variants: [{ price: 5, stock: 1 }] }),
    ).toMatchObject({ price: 5, priceVaries: false });
  });

  it("hết hàng khi mọi biến thể hết hoặc không có biến thể nào đang bán", () => {
    expect(
      toProductCard({ ...row, variants: [{ price: 5, stock: 0 }] }).soldOut,
    ).toBe(true);
    expect(toProductCard({ ...row, variants: [] })).toMatchObject({
      soldOut: true,
      price: 3_000_000,
    });
  });

  it("đọc số trang, giá trị sai về trang 1", () => {
    expect(parsePage("3")).toBe(3);
    for (const bad of [undefined, "", "0", "-2", "1.5", "abc", "99999", ["1", "2"]]) {
      expect(parsePage(bad)).toBe(1);
    }
  });
});

describe("thẻ sản phẩm", () => {
  it("hiện ảnh, hãng, chữ Từ và giá", () => {
    const html = renderToStaticMarkup(<ProductCard product={toProductCard(row)} />);
    expect(html).toContain('alt="Đàn tranh nhìn từ trên"');
    expect(html).toContain("Xưởng mẫu");
    expect(html).toContain("Từ ");
    expect(html).toContain("2.900.000\u00A0₫");
    expect(html).toContain('href="/san-pham/dan-tranh-16-day"');
    expect(html).not.toContain("Hết hàng");
  });

  it("ghi rõ khi chưa có ảnh và khi hết hàng", () => {
    const html = renderToStaticMarkup(
      <ProductCard product={toProductCard({ ...row, media: [], variants: [] })} />,
    );
    expect(html).toContain("Chưa có ảnh");
    expect(html).toContain("Hết hàng");
    expect(html).not.toContain("<img");
  });
});
