import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProductView } from "@/app/san-pham/[slug]/product-view";
import { parseWeight } from "@/lib/admin-units";
import type { ProductDetail, ProductDetailMedia } from "@/lib/products";
import { formatWeight, unitHref } from "@/lib/units";

const photo = (id: string, variantId: string | null): ProductDetailMedia => ({
  id,
  url: `https://example.com/${id}.jpg`,
  alt: `Ảnh ${id}`,
  variantId,
  author: "Bittersweet",
  license: "Của tiệm",
  sourceUrl: "Ảnh do tiệm tự chụp",
});

const guitar: ProductDetail = {
  name: "Guitar cũ",
  slug: "guitar-cu",
  description: null,
  price: 5_000_000,
  brand: null,
  category: { name: "Đàn dây", slug: "dan-day" },
  isSample: false,
  specs: [],
  variants: [
    {
      id: "a", name: "Seri AB-1", sku: "AB-1", color: null, size: null, price: 5_000_000, stock: 1,
      unit: { serial: "AB-1", weightGrams: 3650, condition: "Xước 2 cm ở lưng.\nĐã thay dây." },
    },
    {
      id: "b", name: "Seri AB-2", sku: "AB-2", color: null, size: null, price: 4_500_000, stock: 0,
      unit: { serial: "AB-2", weightGrams: null, condition: "Không có vết xước." },
    },
  ],
  images: [photo("rieng-a", "a"), photo("chung", null)],
  sounds: [],
};

const render = (product: ProductDetail) =>
  renderToStaticMarkup(<ProductView product={product}>{null}</ProductView>);

describe("món theo số seri", () => {
  it("hiện seri, cân nặng, vết xước và chỉ ảnh của đúng món đó", () => {
    const html = render(guitar);
    expect(html).toContain("AB-1");
    expect(html).toContain("3,65 kg");
    expect(html).toContain("Xước 2 cm ở lưng.");
    expect(html).toContain("Chỉ có đúng một món này");
    expect(html).toContain("Ảnh rieng-a");
    expect(html).not.toContain("Ảnh chung");
    expect(html).toContain('href="/san-pham/guitar-cu/AB-1"');
  });

  it("chưa chụp riêng thì nói rõ là ảnh chung", () => {
    const html = render({ ...guitar, images: [photo("chung", null)] });
    expect(html).toContain("tiệm chưa chụp riêng món này");
  });

  it("món đã có người đặt thì khóa nút mua, không ghi cân nặng khi chưa cân", () => {
    const html = render({ ...guitar, variants: [guitar.variants[1]] });
    expect(html).toContain("Món này đã có người đặt");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Hết hàng/);
    expect(html).not.toContain("Cân nặng");
    expect(html).not.toContain("Mở trang riêng");
  });

  it("đọc cân nặng gõ bằng dấu phẩy hoặc dấu chấm", () => {
    expect(["3,6", " 3.65 ", "0,12", ""].map(parseWeight)).toEqual([3600, 3650, 120, null]);
    expect(["ba ký", "0", "3,6555", "-1", "1001"].map(parseWeight)).toEqual(
      Array(5).fill(undefined),
    );
    expect([120, 3600, 12_345].map(formatWeight)).toEqual(["120 g", "3,6 kg", "12,345 kg"]);
    expect(unitHref("sao", "X.1")).toBe("/san-pham/sao/X.1");
  });
});
