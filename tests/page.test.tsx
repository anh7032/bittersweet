import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Home from "@/app/page";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

describe("trang chủ", () => {
  it("hiển thị logo và slogan Bittersweet, không còn mẫu Next.js", () => {
    const html = renderToStaticMarkup(<Home />);

    expect(html).toContain("/brand/logo.svg");
    expect(html).toContain("/brand/logo-dark.svg");
    expect(html).toContain("Buồn vui gì cũng thành nhạc.");
    expect(html).not.toContain("To get started");
    expect(html).not.toContain("next.svg");
    expect(html).not.toContain("vercel.svg");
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
