import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import BaoHanhPage from "@/app/(thong-tin)/bao-hanh/page";
import BaoMatPage from "@/app/(thong-tin)/bao-mat/page";
import DoiTraPage from "@/app/(thong-tin)/doi-tra/page";
import GiaoHangPage from "@/app/(thong-tin)/giao-hang/page";
import GioiThieuPage from "@/app/(thong-tin)/gioi-thieu/page";
import InfoLayout from "@/app/(thong-tin)/layout";
import LienHePage from "@/app/(thong-tin)/lien-he/page";
import { SiteFooter } from "@/components/site-footer";
import { SHOP } from "@/lib/shop";

const PAGES = [
  { name: "giới thiệu", Component: GioiThieuPage, heading: "Giới thiệu Bittersweet" },
  { name: "liên hệ", Component: LienHePage, heading: "Liên hệ" },
  { name: "giao hàng", Component: GiaoHangPage, heading: "Chính sách giao hàng" },
  { name: "đổi trả", Component: DoiTraPage, heading: "Chính sách đổi trả", complete: true },
  { name: "bảo hành", Component: BaoHanhPage, heading: "Chính sách bảo hành" },
  { name: "bảo mật", Component: BaoMatPage, heading: "Chính sách bảo mật dữ liệu cá nhân" },
];

describe("các trang thông tin và chính sách", () => {
  it.each(PAGES)(
    "trang $name có tiêu đề riêng, ghi rõ mục còn chờ và chỉ dùng email của tiệm",
    ({ Component, heading, complete }) => {
      const html = renderToStaticMarkup(<Component />);

      expect(html).toContain(heading);
      expect(html.includes("Đang cập nhật")).toBe(!complete);
      const emails = html.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) ?? [];
      expect(emails.every((email) => email === SHOP.email)).toBe(true);
    },
  );

  it("ghi đúng điều chủ tiệm đã chốt về đổi trả, bảo hành và giao hàng", () => {
    const returns = renderToStaticMarkup(<DoiTraPage />);
    expect(returns).toContain("7 ngày kể từ ngày nhận hàng");
    expect(returns).toContain("Hàng lỗi, giao sai hoặc hư lúc giao: tiệm chịu phí.");
    expect(returns).toContain("còn nguyên tem");
    const warranty = renderToStaticMarkup(<BaoHanhPage />);
    expect(warranty).toContain("12 tháng");
    expect(warranty).toContain("3 tháng");
    const delivery = renderToStaticMarkup(<GiaoHangPage />);
    expect(delivery).toContain("1–2 ngày");
    expect(delivery).toContain("3–5 ngày");
    expect(delivery).toContain("48 giờ");
  });

  it("khung bài viết chung ghi rõ web đang chạy thử và có link về trang chủ", () => {
    const html = renderToStaticMarkup(
      <InfoLayout>
        <p>Nội dung thử</p>
      </InfoLayout>,
    );

    expect(html).toContain("Trang đang chạy thử");
    expect(html).toContain("chưa bán hàng thật");
    expect(html).toContain('href="/"');
    expect(html).toContain("Nội dung thử");
  });

  it("chân trang có đủ 6 đường dẫn thông tin", () => {
    const html = renderToStaticMarkup(<SiteFooter />);

    for (const href of [
      "/gioi-thieu",
      "/lien-he",
      "/giao-hang",
      "/doi-tra",
      "/bao-hanh",
      "/bao-mat",
    ]) {
      expect(html).toContain(`href="${href}"`);
    }
  });
});
