import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import SearchError from "@/app/tim-kiem/error";
import {
  SearchForm,
  SearchLoading,
  SearchResults,
} from "@/app/tim-kiem/search-ui";
import { ProductCard } from "@/components/product-card";
import { ProductView, stockLabel } from "@/app/san-pham/[slug]/product-view";
import {
  parsePage,
  parseSearchParams,
  productJsonLd,
  searchHref,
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
  sounds: [
    { id: "4", url: "https://example.com/a.mp3", alt: "Tiếng tông Đô", variantId: "a", author: "An", license: "CC BY 4.0", sourceUrl: "https://example.com/a" },
    { id: "5", url: "https://example.com/b.mp3", alt: "Tiếng tông Rê", variantId: "b", author: "Dũng", license: "CC BY 4.0", sourceUrl: "https://example.com/b" },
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

  it("chỉ hiện bản thu của phiên bản đang chọn, chưa bấm thì chưa tải", () => {
    const html = renderToStaticMarkup(<ProductView product={detail}>{null}</ProductView>);
    expect(html.match(/<audio/g)).toHaveLength(1);
    expect(html).toContain('src="https://example.com/b.mp3"');
    expect(html).toContain('preload="none"');
    expect(html).not.toMatch(/autoplay/i);
    expect(html).toContain("Dũng</a>, CC BY 4.0");
  });

  it("không có bản thu thì không hiện mục nghe thử", () => {
    const html = renderToStaticMarkup(
      <ProductView product={{ ...detail, sounds: [] }}>{null}</ProductView>,
    );
    expect(html).not.toContain("Nghe thử");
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

describe("tham số tìm kiếm trên URL", () => {
  it("không có tham số thì dùng mặc định", () => {
    expect(parseSearchParams({})).toEqual({
      q: "",
      category: null,
      brand: null,
      priceMin: null,
      priceMax: null,
      inStock: false,
      sort: "moi-nhat",
      page: 1,
    });
  });

  it("đọc đúng từ khóa, danh mục, hãng, giá, còn hàng, sắp xếp và trang", () => {
    expect(
      parseSearchParams({
        q: "  đàn tranh  ",
        "danh-muc": "nhac-cu-dan-toc",
        hang: "dan-viet",
        "gia-tu": "500000",
        "gia-den": "2500000",
        "con-hang": "1",
        "sap-xep": "gia-tang",
        trang: "3",
      }),
    ).toEqual({
      q: "đàn tranh",
      category: "nhac-cu-dan-toc",
      brand: "dan-viet",
      priceMin: 500_000,
      priceMax: 2_500_000,
      inStock: true,
      sort: "gia-tang",
      page: 3,
    });
  });

  it("bỏ qua giá trị sai, giữ mặc định thay vì báo lỗi", () => {
    const defaults = parseSearchParams({});
    const bad = parseSearchParams({
      q: ["a", "b"],
      "danh-muc": "Nhạc Cụ!",
      hang: ["dan-viet"],
      "gia-tu": "abc",
      "gia-den": "-10",
      "con-hang": "0",
      "sap-xep": "khong-co",
      trang: "abc",
    });
    expect(bad).toEqual(defaults);

    expect(parseSearchParams({ q: "a".repeat(101) }).q).toBe("");
    for (const badPrice of ["", "1.5", "2000000001", "1e20"]) {
      const parsed = parseSearchParams({ "gia-tu": badPrice, "gia-den": badPrice });
      expect(parsed.priceMin).toBeNull();
      expect(parsed.priceMax).toBeNull();
    }
    for (const badPage of ["0", "-1", "1.5", "99999", ["1", "2"]]) {
      expect(parseSearchParams({ trang: badPage }).page).toBe(1);
    }
    expect(parseSearchParams({ "con-hang": "true" }).inStock).toBe(false);
    expect(parseSearchParams({ "sap-xep": "gia-tang" }).sort).toBe("gia-tang");
  });

  it("khoảng giá ngược vẫn dùng được, coi như nhập nhầm hai đầu", () => {
    const reversed = parseSearchParams({
      "gia-tu": "5000000",
      "gia-den": "1000000",
    });
    expect(reversed.priceMin).toBe(1_000_000);
    expect(reversed.priceMax).toBe(5_000_000);

    const zero = parseSearchParams({ "gia-tu": "0" });
    expect(zero.priceMin).toBe(0);
    expect(zero.priceMax).toBeNull();
  });

  it("dựng URL giữ đủ bộ lọc, bỏ mặc định và đổi trang được", () => {
    const params = parseSearchParams({
      q: "đàn tranh",
      "danh-muc": "nhac-cu-dan-toc",
      hang: "dan-viet",
      "gia-tu": "500000",
      "gia-den": "2500000",
      "con-hang": "1",
      "sap-xep": "gia-giam",
      trang: "2",
    });
    const href = searchHref(params);
    const url = new URL(href, "https://bittersweet.example");

    expect(url.pathname).toBe("/tim-kiem");
    expect(url.searchParams.get("q")).toBe("đàn tranh");
    expect(url.searchParams.get("danh-muc")).toBe("nhac-cu-dan-toc");
    expect(url.searchParams.get("hang")).toBe("dan-viet");
    expect(url.searchParams.get("gia-tu")).toBe("500000");
    expect(url.searchParams.get("gia-den")).toBe("2500000");
    expect(url.searchParams.get("con-hang")).toBe("1");
    expect(url.searchParams.get("sap-xep")).toBe("gia-giam");
    expect(url.searchParams.get("trang")).toBe("2");

    expect(searchHref(params, { page: 1 })).not.toContain("trang=");
    expect(searchHref(parseSearchParams({}), { q: "20% & _" })).toBe(
      "/tim-kiem?q=20%25+%26+_",
    );
    expect(searchHref(parseSearchParams({}))).toBe("/tim-kiem");
  });
});

describe("trang tìm kiếm", () => {
  it("form GET có đủ ô lọc, nhãn nhìn thấy và giữ giá trị trên URL", () => {
    const params = parseSearchParams({
      q: "đàn tranh",
      "danh-muc": "nhac-cu-dan-toc",
      hang: "dan-viet",
      "gia-tu": "500000",
      "gia-den": "2500000",
      "con-hang": "1",
      "sap-xep": "gia-tang",
    });
    const html = renderToStaticMarkup(
      <SearchForm
        params={params}
        categories={[{ name: "Nhạc cụ dân tộc", slug: "nhac-cu-dan-toc" }]}
        brands={[{ name: "Đàn Việt", slug: "dan-viet" }]}
      />,
    );

    expect(html).toContain('method="get"');
    expect(html).toContain('action="/tim-kiem"');
    for (const name of [
      "q",
      "danh-muc",
      "hang",
      "gia-tu",
      "gia-den",
      "con-hang",
      "sap-xep",
    ]) {
      expect(html).toContain(`name="${name}"`);
    }
    for (const label of [
      "Từ khóa",
      "Danh mục",
      "Hãng",
      "Giá từ (₫)",
      "Giá đến (₫)",
      "Sắp xếp",
      "Chỉ còn hàng",
    ]) {
      expect(html).toContain(label);
    }
    expect(html).toContain('value="đàn tranh"');
    expect(html).toContain("Nhạc cụ dân tộc");
    expect(html).toContain("Đàn Việt");
    expect(html).toContain("Giá tăng dần");
    expect(html).toContain("checked");
    expect(html).toContain('href="/tim-kiem"');
    expect(html).toContain("Xóa bộ lọc");
  });

  it("form trống không hiện link xóa bộ lọc", () => {
    const html = renderToStaticMarkup(
      <SearchForm
        params={parseSearchParams({})}
        categories={[]}
        brands={[]}
      />,
    );
    expect(html).not.toContain('href="/tim-kiem"');
  });

  it("không có kết quả thì nói rõ và có nút xóa bộ lọc", () => {
    const html = renderToStaticMarkup(
      <SearchResults
        params={parseSearchParams({ q: "khong co gi" })}
        result={{ items: [], total: 0, page: 1, totalPages: 1 }}
      />,
    );
    expect(html).toContain("Không tìm thấy sản phẩm");
    expect(html).toContain('href="/tim-kiem"');
    expect(html).toContain("Xóa bộ lọc");
  });

  it("có kết quả thì hiện số lượng, thẻ sản phẩm và phân trang giữ bộ lọc", () => {
    const params = parseSearchParams({
      q: "dan tranh",
      "danh-muc": "nhac-cu-dan-toc",
    });
    const page2 = renderToStaticMarkup(
      <SearchResults
        params={params}
        result={{
          items: [toProductCard(row)],
          total: 30,
          page: 2,
          totalPages: 2,
        }}
      />,
    );
    expect(page2).toContain("30 sản phẩm cho “dan tranh”");
    expect(page2).toContain('href="/san-pham/dan-tranh-16-day"');
    expect(page2).toContain("Trang 2 / 2");
    expect(page2).toContain("Trang trước");
    expect(page2).not.toContain("Trang sau");
    expect(page2).toContain(
      'href="/tim-kiem?q=dan+tranh&amp;danh-muc=nhac-cu-dan-toc"',
    );

    const page1 = renderToStaticMarkup(
      <SearchResults
        params={params}
        result={{
          items: [toProductCard(row)],
          total: 30,
          page: 1,
          totalPages: 2,
        }}
      />,
    );
    expect(page1).toContain("Trang sau");
    expect(page1).not.toContain("Trang trước");
    expect(page1).toContain(
      'href="/tim-kiem?q=dan+tranh&amp;danh-muc=nhac-cu-dan-toc&amp;trang=2"',
    );
  });

  it("trạng thái đang tải có thông báo và khung giữ chỗ", () => {
    const html = renderToStaticMarkup(<SearchLoading />);
    expect(html).toContain('role="status"');
    expect(html).toContain("Đang tải sản phẩm…");
    expect(html).toContain('aria-hidden="true"');
  });

  it("trạng thái lỗi không lộ chi tiết kỹ thuật, có nút thử lại và xóa bộ lọc", () => {
    const retry = vi.fn();
    const error = Object.assign(new Error("DATABASE_URL=postgres://secret"), {
      digest: "NEXT_DIGEST_PRIVATE_1234",
    });
    const html = renderToStaticMarkup(
      <SearchError error={error} retry={retry} />,
    );

    expect(html).toContain('role="alert"');
    expect(html).toContain("Không tải được kết quả tìm kiếm");
    expect(html).toContain("Thử lại");
    expect(html).toContain('href="/tim-kiem"');
    expect(html).toContain("Xóa bộ lọc");
    expect(html).not.toContain("DATABASE_URL");
    expect(html).not.toContain("secret");
    expect(html).not.toContain("NEXT_DIGEST_PRIVATE_1234");

    const element = SearchError({ error, retry });
    const button = findButton(element);
    expect(button).not.toBeNull();
    button?.props.onClick?.();
    expect(retry).toHaveBeenCalledTimes(1);
  });
});

function findButton(
  node: ReactNode,
): ReactElement<{ onClick?: () => void }> | null {
  if (!isValidElement<{ children?: ReactNode; onClick?: () => void }>(node)) {
    return null;
  }
  if (node.type === "button") return node;

  const children = node.props.children;
  if (Array.isArray(children)) {
    for (const child of children) {
      const found = findButton(child);
      if (found) return found;
    }
    return null;
  }
  return findButton(children as ReactNode);
}
