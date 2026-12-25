import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProductCard } from "@/components/product-card";
import { ProductView, stockLabel } from "@/app/san-pham/[slug]/product-view";
import {
  parsePage,
  productJsonLd,
  toProductCard,
  type ProductDetail,
} from "@/lib/products";

const row = {
  name: "Đàn tranh 16 dây",
  slug: "dan-tranh-16-day",
  price: 3_000_000,
  is_sample: false,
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

  it("chỉ hàng mẫu mới có nhãn Hàng mẫu", () => {
    const card = (is_sample: boolean) =>
      renderToStaticMarkup(
        <ProductCard product={toProductCard({ ...row, is_sample })} />,
      );
    expect(card(true)).toContain("Hàng mẫu");
    expect(card(false)).not.toContain("Hàng mẫu");
  });
});

const detail: ProductDetail = {
  name: "Sáo trúc",
  slug: "sao-truc",
  description: "Sáo tông Đô",
  price: 300_000,
  brand: null,
  category: { name: "Kèn & Sáo", slug: "ken-sao" },
  isSample: false,
  specs: [["Tông", "Đô"]],
  variants: [
    { id: "a", name: "Tông Đô", sku: "S-A", color: null, size: null, price: 250_000, stock: 0 },
    { id: "b", name: "Tông Rê", sku: "S-B", color: "Nâu", size: "45 cm", price: 300_000, stock: 3 },
  ],
  images: [
    { id: "1", url: "https://example.com/a.jpg", alt: "Ảnh tông Đô", variantId: "a", author: "An", license: "CC BY 4.0", sourceUrl: "https://example.com/a" },
    { id: "2", url: "https://example.com/b.jpg", alt: "Ảnh tông Rê", variantId: "b", author: "Bình", license: "CC BY 4.0", sourceUrl: "https://example.com/b" },
    { id: "3", url: "https://example.com/c.jpg", alt: "Ảnh chung", variantId: null, author: "Chi", license: "CC0", sourceUrl: "https://example.com/c" },
  ],
};

describe("trang sản phẩm", () => {
  it("chọn sẵn bản còn hàng, hiện giá, tồn, ảnh và ghi công ảnh của bản đó", () => {
    const html = renderToStaticMarkup(<ProductView product={detail}>{null}</ProductView>);
    expect(html).toContain("300.000\u00A0₫");
    expect(html).toContain("Còn 3 sản phẩm");
    expect(html).toContain("Ảnh tông Rê");
    expect(html).toContain("Ảnh chung");
    expect(html).not.toContain("Ảnh tông Đô");
    expect(html).toContain("Bình</a>, CC BY 4.0");
    expect(html).toContain("(hết hàng)");
    expect(html).toContain("Màu: Nâu. Cỡ: 45 cm");
  });

  it("nói rõ hàng mẫu chưa bán", () => {
    const page = (isSample: boolean) =>
      renderToStaticMarkup(
        <ProductView product={{ ...detail, isSample }}>{null}</ProductView>,
      );
    expect(page(true)).toContain("tiệm chưa bán món này");
    expect(page(false)).not.toContain("Hàng mẫu");
  });

  it("không có biến thể hay ảnh vẫn hiện được", () => {
    const html = renderToStaticMarkup(
      <ProductView product={{ ...detail, variants: [], images: [] }}>{null}</ProductView>,
    );
    expect(html).toContain("Hết hàng");
    expect(html).toContain("Chưa có ảnh");
    expect(html).not.toContain("Chọn phiên bản");
  });

  it("ghi số tồn thật khi còn ít", () => {
    expect([0, 1, 5, 6].map(stockLabel)).toEqual([
      "Hết hàng",
      "Còn 1 sản phẩm",
      "Còn 5 sản phẩm",
      "Còn hàng",
    ]);
  });

  it("dữ liệu cấu trúc có giá và tình trạng từng biến thể", () => {
    const data = productJsonLd(detail, "https://bittersweet.example");
    expect(data.offers).toMatchObject([
      { price: 250_000, priceCurrency: "VND", availability: "https://schema.org/OutOfStock" },
      { price: 300_000, availability: "https://schema.org/InStock", url: "https://bittersweet.example/san-pham/sao-truc" },
    ]);
  });

  it("ảnh tiệm tự chụp ghi tên tác giả, không tạo link hỏng", () => {
    const html = renderToStaticMarkup(
      <ProductView
        product={{
          ...detail,
          images: [
            {
              ...detail.images[1],
              author: "Bittersweet",
              sourceUrl: "Ảnh do tiệm tự chụp",
            },
          ],
        }}
      >
        {null}
      </ProductView>,
    );
    expect(html).toContain("Bittersweet");
    expect(html).not.toContain('href="Ảnh do tiệm tự chụp"');
  });
});
