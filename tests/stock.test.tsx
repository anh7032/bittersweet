import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { WarehouseView } from "@/app/admin/kho/warehouse-view";
import {
  ACTOR_SYSTEM_LABEL,
  LOW_STOCK_THRESHOLD,
  parsePageNumber,
  parseWarehouseFilters,
  restockSchema,
  sanitizeSearchQuery,
  STOCK_ACTION_ERROR_MESSAGE,
  stockErrorMessage,
  stockFieldErrors,
  STOCK_MOVE_REASON_LABELS,
  stocktakeSchema,
  WAREHOUSE_ERROR_MESSAGE,
  warehouseHref,
  type WarehouseFilters,
  type WarehouseResult,
} from "@/lib/stock";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

const VARIANT_A = "11111111-1111-4111-8111-111111111111";
const VARIANT_B = "22222222-2222-4222-8222-222222222222";
const VARIANT_C = "33333333-3333-4333-8333-333333333333";

describe("Zod schema nhập hàng và kiểm kho", () => {
  it("nhận dữ liệu nhập hàng hợp lệ, bỏ khoảng trắng thừa", () => {
    const parsed = restockSchema.parse({
      variantId: VARIANT_A,
      quantity: " 12 ",
      note: "  Nhập lô mới  ",
    });

    expect(parsed).toEqual({
      variantId: VARIANT_A,
      quantity: 12,
      note: "Nhập lô mới",
    });
    expect(
      restockSchema.parse({ variantId: VARIANT_A, quantity: "1", note: "   " })
        .note,
    ).toBe("");
  });

  it("từ chối số lượng nhập sai và ghi chú quá dài", () => {
    for (const quantity of ["", "0", "-2", "1.5", "abc", "1000001"]) {
      expect(
        restockSchema.safeParse({
          variantId: VARIANT_A,
          quantity,
          note: "",
        }).success,
      ).toBe(false);
    }

    expect(
      restockSchema.safeParse({
        variantId: VARIANT_A,
        quantity: "5",
        note: "a".repeat(501),
      }).success,
    ).toBe(false);
    expect(
      restockSchema.safeParse({
        variantId: "khong-phai-uuid",
        quantity: "5",
        note: "",
      }).success,
    ).toBe(false);

    const failed = restockSchema.safeParse({
      variantId: "khong-phai-uuid",
      quantity: "0",
      note: "a".repeat(501),
    });
    expect(failed.success).toBe(false);
    if (!failed.success) {
      expect(stockFieldErrors(failed.error)).toEqual({
        variantId: "Biến thể không hợp lệ.",
        quantity: "Số lượng nhập phải từ 1 trở lên.",
        note: "Ghi chú tối đa 500 ký tự.",
      });
    }
  });

  it("nhận số đếm kiểm kho từ 0 trở lên và bắt buộc lý do", () => {
    expect(
      stocktakeSchema.parse({
        variantId: VARIANT_A,
        counted: "0",
        note: "  Kiểm cuối ngày  ",
      }),
    ).toEqual({
      variantId: VARIANT_A,
      counted: 0,
      note: "Kiểm cuối ngày",
    });

    for (const counted of ["", "-1", "1.5", "abc", "2147483648"]) {
      expect(
        stocktakeSchema.safeParse({
          variantId: VARIANT_A,
          counted,
          note: "Kiểm kho",
        }).success,
      ).toBe(false);
    }

    for (const note of ["", "   ", "a".repeat(501)]) {
      expect(
        stocktakeSchema.safeParse({
          variantId: VARIANT_A,
          counted: "5",
          note,
        }).success,
      ).toBe(false);
    }

    const failed = stocktakeSchema.safeParse({
      variantId: VARIANT_A,
      counted: "-1",
      note: "   ",
    });
    expect(failed.success).toBe(false);
    if (!failed.success) {
      expect(stockFieldErrors(failed.error)).toEqual({
        counted: "Số đếm phải là số nguyên không âm.",
        note: "Cần ghi lý do kiểm kho.",
      });
    }
  });
});

describe("lỗi database và nhãn lý do", () => {
  it("giữ lỗi nghiệp vụ đã biết, che lỗi kỹ thuật", () => {
    const businessMessage =
      "Số đếm trên kệ (1) nhỏ hơn số đang giữ cho đơn (2). Kiểm tra lại hàng đang giữ trước khi kiểm kho.";
    expect(stockErrorMessage(businessMessage)).toBe(businessMessage);
    expect(stockErrorMessage("Không tìm thấy biến thể")).toBe(
      "Không tìm thấy biến thể",
    );
    expect(
      stockErrorMessage("permission denied for function restock_variant"),
    ).toBe(STOCK_ACTION_ERROR_MESSAGE);
    expect(stockErrorMessage(undefined)).toBe(STOCK_ACTION_ERROR_MESSAGE);
  });

  it("có nhãn tiếng Việt cho mọi lý do đổi tồn", () => {
    expect(Object.keys(STOCK_MOVE_REASON_LABELS).sort()).toEqual(
      ["dat_hang", "doi_tra", "het_han", "huy_don", "kiem_kho", "nhap_hang"].sort(),
    );
    expect(STOCK_MOVE_REASON_LABELS.nhap_hang).toBe("Nhập hàng");
    expect(STOCK_MOVE_REASON_LABELS.kiem_kho).toBe("Kiểm kho");
    expect(STOCK_MOVE_REASON_LABELS.doi_tra).toBe("Nhận lại hàng đổi trả");
    expect(ACTOR_SYSTEM_LABEL).toBe("Hệ thống");
  });
});

describe("tham số tìm kiếm và phân trang trên URL", () => {
  it("bỏ ký tự đặc biệt của bộ lọc PostgREST và cắt ngắn từ khóa", () => {
    expect(sanitizeSearchQuery('  Đàn %_*,()\\"  guitar  ')).toBe(
      "Đàn guitar",
    );
    expect(sanitizeSearchQuery("a".repeat(100))).toHaveLength(80);
    expect(sanitizeSearchQuery("   ")).toBe("");
  });

  it("đọc số trang hợp lệ, số sai quay về trang 1", () => {
    expect(parsePageNumber("3")).toBe(3);
    expect(parsePageNumber(["4", "9"])).toBe(4);
    for (const value of [undefined, "", "0", "-1", "1.5", "abc", "10000"]) {
      expect(parsePageNumber(value)).toBe(1);
    }
  });

  it("đọc bộ lọc kho từ searchParams", () => {
    expect(
      parseWarehouseFilters({
        q: ["  Đàn  guitar "],
        trang: "2",
        "bien-the": VARIANT_A,
        "trang-lich-su": "3",
      }),
    ).toEqual({
      q: "Đàn guitar",
      page: 2,
      variantId: VARIANT_A,
      historyPage: 3,
    });

    expect(
      parseWarehouseFilters({
        q: "%%__",
        trang: "sai",
        "bien-the": "khong-phai-uuid",
        "trang-lich-su": "0",
      }),
    ).toEqual({
      q: "",
      page: 1,
      variantId: null,
      historyPage: 1,
    });
  });

  it("dựng link giữ từ khóa và biến thể đang chọn", () => {
    const filters: WarehouseFilters = {
      q: "đàn guitar",
      page: 2,
      variantId: VARIANT_A,
      historyPage: 3,
    };

    const href = warehouseHref(filters, { page: 3 });
    const url = new URL(href, "http://localhost");
    expect(url.pathname).toBe("/admin/kho");
    expect(url.searchParams.get("q")).toBe("đàn guitar");
    expect(url.searchParams.get("trang")).toBe("3");
    expect(url.searchParams.get("bien-the")).toBe(VARIANT_A);
    expect(url.searchParams.get("trang-lich-su")).toBe("3");

    const resetHref = warehouseHref(
      { q: "", page: 1, variantId: VARIANT_A, historyPage: 1 },
      { variantId: null },
    );
    expect(resetHref).toBe("/admin/kho");

    const firstPage = warehouseHref(filters, { page: 1, historyPage: 1 });
    expect(firstPage).not.toContain("trang=");
    expect(firstPage).not.toContain("trang-lich-su=");
  });
});

const baseFilters: WarehouseFilters = {
  q: "",
  page: 1,
  variantId: null,
  historyPage: 1,
};

function okResult(
  overrides: Partial<Extract<WarehouseResult, { ok: true }>> = {},
): Extract<WarehouseResult, { ok: true }> {
  return {
    ok: true,
    variants: [],
    total: 0,
    totalPages: 1,
    lowStock: [],
    lowStockTotal: 0,
    selectedVariant: null,
    history: [],
    historyTotal: 0,
    historyTotalPages: 1,
    ...overrides,
  };
}

describe("WarehouseView", () => {
  it("hiển thị cảnh báo sắp hết, hết hàng, đang ẩn và số tồn", () => {
    const lowVariants = [
      {
        id: VARIANT_A,
        name: "Biến thể A",
        sku: "SKU-A",
        productName: "Đàn A",
        stock: 0,
        reserved: 0,
        isActive: true,
      },
      {
        id: VARIANT_B,
        name: "Biến thể B",
        sku: "SKU-B",
        productName: "Đàn B",
        stock: 3,
        reserved: 1,
        isActive: true,
      },
    ];
    const inactive = {
      id: VARIANT_C,
      name: "Biến thể C",
      sku: "SKU-C",
      productName: "Đàn C",
      stock: 10,
      reserved: 2,
      isActive: false,
    };

    const html = renderToStaticMarkup(
      <WarehouseView
        result={okResult({
          variants: [...lowVariants, inactive],
          total: 3,
          lowStock: lowVariants,
          lowStockTotal: 2,
        })}
        filters={baseFilters}
      />,
    );

    expect(html).toContain("Cảnh báo sắp hết");
    expect(html).toContain(`≤ ${LOW_STOCK_THRESHOLD}`);
    expect(html).toContain("Hết hàng");
    expect(html).toContain("Sắp hết");
    expect(html).toContain("Đang ẩn");
    expect(html).toContain("SKU-A");
    expect(html).toContain("SKU-C");
    expect(html).toContain(`bien-the=${VARIANT_A}`);
    expect(html).toContain("3 biến thể");
  });

  it("hiển thị đủ trạng thái trống, không tìm thấy và lỗi", () => {
    const emptyHtml = renderToStaticMarkup(
      <WarehouseView result={okResult()} filters={baseFilters} />,
    );
    expect(emptyHtml).toContain("Không có biến thể nào sắp hết.");
    expect(emptyHtml).toContain("Kho chưa có biến thể");

    const noResultHtml = renderToStaticMarkup(
      <WarehouseView
        result={okResult()}
        filters={{ ...baseFilters, q: "khong-co" }}
      />,
    );
    expect(noResultHtml).toContain("Không tìm thấy biến thể");
    expect(noResultHtml).toContain("Xóa tìm kiếm");

    const outOfRangeHtml = renderToStaticMarkup(
      <WarehouseView
        result={okResult({ total: 25, totalPages: 3 })}
        filters={{ ...baseFilters, page: 4 }}
      />,
    );
    expect(outOfRangeHtml).toContain("Trang này không có biến thể");
    expect(outOfRangeHtml).toContain("Về trang đầu");

    const errorHtml = renderToStaticMarkup(
      <WarehouseView
        result={{ ok: false, error: WAREHOUSE_ERROR_MESSAGE }}
        filters={baseFilters}
      />,
    );
    expect(errorHtml).toContain('role="alert"');
    expect(errorHtml).toContain(WAREHOUSE_ERROR_MESSAGE);
  });

  it("hiển thị form nhập hàng, kiểm kho và lịch sử tồn có người làm", () => {
    const selected = {
      id: VARIANT_B,
      name: "Biến thể B",
      sku: "SKU-B",
      productName: "Đàn B",
      stock: 3,
      reserved: 1,
      isActive: true,
    };
    const html = renderToStaticMarkup(
      <WarehouseView
        result={okResult({
          variants: [selected],
          total: 1,
          lowStock: [selected],
          lowStockTotal: 1,
          selectedVariant: selected,
          history: [
            {
              id: 2,
              orderId: null,
              quantity: 5,
              reason: "nhap_hang",
              note: "Nhập lô mới",
              actorName: "Nguyễn Văn A",
              createdAt: "2026-12-24T01:30:00.000Z",
            },
            {
              id: 1,
              orderId: null,
              quantity: -2,
              reason: "dat_hang",
              note: null,
              actorName: ACTOR_SYSTEM_LABEL,
              createdAt: "2026-12-23T01:30:00.000Z",
            },
          ],
          historyTotal: 2,
        })}
        filters={{ ...baseFilters, variantId: VARIANT_B }}
      />,
    );

    expect(html).toContain("Nhập hàng");
    expect(html).toContain("Kiểm kho");
    expect(html).toContain("Số đếm thực tế trên kệ");
    expect(html).toContain("Lý do kiểm kho");
    expect(html).toContain('name="quantity"');
    expect(html).toContain('name="counted"');
    expect(html).toContain(`value="${VARIANT_B}"`);
    expect(html).toContain("+5");
    expect(html).toContain("-2");
    expect(html).toContain("Giữ hàng cho đơn");
    expect(html).toContain("Nhập lô mới");
    expect(html).toContain("Không có ghi chú");
    expect(html).toContain("Người làm: Nguyễn Văn A");
    expect(html).toContain(`Người làm: ${ACTOR_SYSTEM_LABEL}`);
  });

  it("phân trang biến thể và lịch sử bằng link giữ bộ lọc", () => {
    const selected = {
      id: VARIANT_A,
      name: "Biến thể A",
      sku: "SKU-A",
      productName: "Đàn A",
      stock: 8,
      reserved: 0,
      isActive: true,
    };
    const html = renderToStaticMarkup(
      <WarehouseView
        result={okResult({
          variants: [selected],
          total: 25,
          totalPages: 3,
          selectedVariant: selected,
          history: [
            {
              id: 1,
              orderId: null,
              quantity: 8,
              reason: "kiem_kho",
              note: "Ghi nhận tồn ban đầu",
              actorName: ACTOR_SYSTEM_LABEL,
              createdAt: "2026-12-23T01:30:00.000Z",
            },
          ],
          historyTotal: 12,
          historyTotalPages: 2,
        })}
        filters={{
          q: "đàn",
          page: 2,
          variantId: VARIANT_A,
          historyPage: 2,
        }}
      />,
    );

    expect(html).toContain("Trang 2 / 3");
    expect(html).toContain("Trang 2 / 2");
    expect(html).toContain('rel="prev"');
    expect(html).toContain('rel="next"');
    expect(html).toContain("trang=3");
    expect(html).toContain("trang-lich-su=2");
    expect(html).toContain("bien-the=");
  });

  it("báo rõ khi biến thể đã chọn không còn tồn tại", () => {
    const html = renderToStaticMarkup(
      <WarehouseView
        result={okResult()}
        filters={{ ...baseFilters, variantId: VARIANT_C }}
      />,
    );
    expect(html).toContain("Không tìm thấy biến thể đã chọn");
    expect(html).not.toContain("Nhập hàng");
  });
});
