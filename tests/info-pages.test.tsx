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
  { name: "đổi trả", Component: DoiTraPage, heading: "Chính sách đổi trả" },
  { name: "bảo hành", Component: BaoHanhPage, heading: "Chính sách bảo hành" },
  { name: "bảo mật", Component: BaoMatPage, heading: "Chính sách bảo mật dữ liệu cá nhân" },
];

describe("các trang thông tin và chính sách", () => {
  it.each(PAGES)(
    "trang $name có tiêu đề riêng, ghi rõ Đang cập nhật và chỉ dùng email của tiệm",
    ({ Component, heading }) => {
      const html = renderToStaticMarkup(<Component />);

      expect(html).toContain(heading);
      expect(html).toContain("Đang cập nhật");
      const emails = html.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) ?? [];
      expect(emails.every((email) => email === SHOP.email)).toBe(true);
    },
  );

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
