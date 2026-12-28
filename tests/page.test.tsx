import { existsSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NewestProducts } from "@/app/newest-products";
import Home from "@/app/page";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { SHOP } from "@/lib/shop";

describe("trang chủ", () => {
  it("có slogan, ảnh và lối vào đủ 7 danh mục, địa chỉ tiệm", () => {
    const html = renderToStaticMarkup(<Home />);

    expect(html.replace(/<[^>]+>/g, "")).toContain("Buồn vui gì cũng thành nhạc.");
    for (const slug of [
      "guitar-ukulele",
      "phim",
      "trong-go",
      "violin-day-keo",
      "ken-sao",
      "nhac-cu-dan-toc",
      "phu-kien",
    ]) {
      expect(html).toContain(`href="/nhac-cu/${slug}"`);
      expect(existsSync(`public/tach-nen/${slug}.webp`)).toBe(true);
    }
    expect(html).toContain(SHOP.address);
    expect(html).toContain(SHOP.hours);
  });

  it("hàng mới: có dữ liệu, trống và lỗi đều nói rõ", () => {
    const product = {
      name: "Sáo trúc",
      slug: "sao-truc",
      brand: null,
      image: null,
      price: 250_000,
      priceVaries: false,
      soldOut: false,
      isSample: false,
    };
    expect(
      renderToStaticMarkup(<NewestProducts products={[product]} />),
    ).toContain('href="/san-pham/sao-truc"');
    expect(renderToStaticMarkup(<NewestProducts products={[]} />)).toContain(
      "lên hàng",
    );
    expect(renderToStaticMarkup(<NewestProducts products={null} />)).toContain(
      'role="alert"',
    );
  });
});

describe("khung trang", () => {
  it("đầu trang có logo nền tối và nút mở menu có nhãn", () => {
    const html = renderToStaticMarkup(<SiteHeader />);

    expect(html).toContain("/brand/logo-dark.svg");
    expect(html).toContain('aria-label="Mở menu"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("Điều hướng chính");
    expect(html).toContain("Menu di động");
  });

  it("chân trang có logo, slogan và đủ nhóm liên kết chính", () => {
    const html = renderToStaticMarkup(<SiteFooter />);

    expect(html).toContain("/brand/logo-dark.svg");
    expect(html).toContain("Buồn vui gì cũng thành nhạc.");
    expect(html).toContain("Bittersweet, tiệm nhạc cụ.");
    expect(html).toContain("Nhạc cụ dân tộc");
    expect(html).toContain("Tra cứu đơn");
    expect(html).toContain("Bảo mật dữ liệu");
  });
});
