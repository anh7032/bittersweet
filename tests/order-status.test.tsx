import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AdminNav } from "@/app/admin/admin-nav";
import { OrderStatusControls } from "@/app/admin/don-hang/order-status-controls";
import {
  buildOrderSearchConditions,
  orderListHref,
  parseOrderListQuery,
} from "@/lib/admin-orders";
import {
  allowedOrderTransitions,
  changeOrderStatusResultSchema,
  changeOrderStatusSchema,
  INITIAL_ORDER_ACTION_STATE,
  isTransitionAllowed,
  ORDER_ACTION_ERROR_MESSAGE,
  ORDER_NOTE_MAX_LENGTH,
  ORDER_NOTE_REQUIRED_MESSAGE,
  ORDER_NOTE_TOO_LONG_MESSAGE,
  ORDER_NOT_FOUND_MESSAGE,
  orderStatusErrorMessage,
  orderStatusFieldErrors,
  orderStatusTone,
  orderTransitionActionLabel,
  requiresStatusNote,
  STALE_ORDER_MESSAGE,
  statusNoteRequiredMessage,
  type OrderStatus,
} from "@/lib/order-status";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  usePathname: () => "/admin/don-hang",
}));

const ORDER_ID = "11111111-1111-4111-8111-111111111111";

const STATUSES = [
  "cho_thanh_toan",
  "da_xac_nhan",
  "dang_dong_goi",
  "dang_giao",
  "hoan_tat",
  "het_han",
  "da_huy",
  "doi_tra",
  "can_xu_ly",
] as const satisfies readonly OrderStatus[];

const DELIVERY_CASES = ["tai_tiem", "hcm", "tinh_khac", null] as const;

function expectedAllowed(
  from: OrderStatus,
  to: OrderStatus,
  delivery: string | null,
): boolean {
  if (from === to) return false;
  if (to === "da_huy") {
    return (
      from === "cho_thanh_toan" ||
      from === "da_xac_nhan" ||
      from === "dang_dong_goi" ||
      from === "dang_giao" ||
      from === "can_xu_ly"
    );
  }
  if (from === "da_xac_nhan" && to === "dang_dong_goi") return true;
  if (from === "dang_dong_goi" && delivery === "tai_tiem") {
    return to === "hoan_tat";
  }
  if (from === "dang_dong_goi" && delivery !== "tai_tiem") {
    return to === "dang_giao";
  }
  if (from === "dang_giao" && to === "hoan_tat") return true;
  if (from === "can_xu_ly" && to === "da_xac_nhan") return true;
  return false;
}

describe("máy trạng thái đơn hàng", () => {
  it("kiểm đủ 9x9 cặp với cả bốn cách nhận hàng", () => {
    let checked = 0;

    for (const from of STATUSES) {
      for (const to of STATUSES) {
        for (const delivery of DELIVERY_CASES) {
          const expected = expectedAllowed(from, to, delivery);
          expect(
            isTransitionAllowed(from, to, delivery),
            `${from} -> ${to} (${String(delivery)})`,
          ).toBe(expected);
          checked += 1;
        }
      }
    }

    expect(checked).toBe(9 * 9 * 4);
  });

  it("danh sách trạng thái đích không trùng và khớp đúng từng trạng thái", () => {
    expect(allowedOrderTransitions("cho_thanh_toan", "hcm")).toEqual([
      "da_huy",
    ]);
    expect(allowedOrderTransitions("da_xac_nhan", "hcm")).toEqual([
      "dang_dong_goi",
      "da_huy",
    ]);

    expect(allowedOrderTransitions("dang_dong_goi", "tai_tiem")).toEqual([
      "hoan_tat",
      "da_huy",
    ]);
    for (const delivery of ["hcm", "tinh_khac", null] as const) {
      expect(allowedOrderTransitions("dang_dong_goi", delivery)).toEqual([
        "dang_giao",
        "da_huy",
      ]);
    }

    expect(allowedOrderTransitions("dang_giao", "hcm")).toEqual([
      "hoan_tat",
      "da_huy",
    ]);
    expect(allowedOrderTransitions("can_xu_ly", "hcm")).toEqual([
      "da_xac_nhan",
      "da_huy",
    ]);
    for (const from of [
      "hoan_tat",
      "het_han",
      "da_huy",
      "doi_tra",
    ] as const) {
      expect(allowedOrderTransitions(from, "hcm")).toEqual([]);
    }

    for (const from of STATUSES) {
      for (const delivery of DELIVERY_CASES) {
        const list = allowedOrderTransitions(from, delivery);
        expect(new Set(list).size).toBe(list.length);
        for (const to of list) {
          expect(isTransitionAllowed(from, to, delivery)).toBe(true);
        }
      }
    }
  });

  it("chặn đổi trạng thái ngoài luồng, kể cả tự xác nhận thanh toán và đổi trả", () => {
    expect(
      isTransitionAllowed("cho_thanh_toan", "da_xac_nhan", "hcm"),
    ).toBe(false);
    expect(isTransitionAllowed("hoan_tat", "doi_tra", "hcm")).toBe(false);
    expect(isTransitionAllowed("da_huy", "da_xac_nhan", "hcm")).toBe(false);
    expect(isTransitionAllowed("het_han", "da_xac_nhan", "hcm")).toBe(false);
    expect(isTransitionAllowed("da_xac_nhan", "dang_giao", "hcm")).toBe(false);
    expect(isTransitionAllowed("da_xac_nhan", "hoan_tat", "hcm")).toBe(false);
    expect(isTransitionAllowed("dang_dong_goi", "dang_giao", "tai_tiem")).toBe(
      false,
    );
    expect(
      isTransitionAllowed("dang_dong_goi", "hoan_tat", "hcm"),
    ).toBe(false);
    expect(isTransitionAllowed("dang_dong_goi", "hoan_tat", null)).toBe(false);
    expect(isTransitionAllowed("da_huy", "da_huy", "hcm")).toBe(false);
  });

  it("đặt nhãn nút hành động cho từng cặp và nhãn chung cho cặp lạ", () => {
    expect(orderTransitionActionLabel("da_xac_nhan", "dang_dong_goi")).toBe(
      "Bắt đầu đóng gói",
    );
    expect(orderTransitionActionLabel("dang_dong_goi", "dang_giao")).toBe(
      "Giao hàng",
    );
    expect(orderTransitionActionLabel("dang_dong_goi", "hoan_tat")).toBe(
      "Hoàn tất tại tiệm",
    );
    expect(orderTransitionActionLabel("dang_giao", "hoan_tat")).toBe(
      "Hoàn tất giao hàng",
    );
    expect(orderTransitionActionLabel("can_xu_ly", "da_xac_nhan")).toBe(
      "Xác nhận lại đơn",
    );
    for (const from of [
      "cho_thanh_toan",
      "da_xac_nhan",
      "dang_dong_goi",
      "dang_giao",
      "can_xu_ly",
    ] as const) {
      expect(orderTransitionActionLabel(from, "da_huy")).toBe("Hủy đơn");
    }
    expect(orderTransitionActionLabel("hoan_tat", "doi_tra")).toBe(
      "Đổi trạng thái",
    );
    expect(orderTransitionActionLabel("da_huy", "da_xac_nhan")).toBe(
      "Đổi trạng thái",
    );
  });

  it("bắt buộc ghi lý do khi hủy đơn hoặc xử lý đơn can_xu_ly", () => {
    for (const from of STATUSES) {
      for (const to of STATUSES) {
        expect(requiresStatusNote(from, to)).toBe(
          to === "da_huy" || from === "can_xu_ly",
        );
      }
    }

    expect(statusNoteRequiredMessage("da_xac_nhan", "da_huy")).toBe(
      "Cần ghi lý do hủy đơn.",
    );
    expect(statusNoteRequiredMessage("can_xu_ly", "da_huy")).toBe(
      "Cần ghi lý do hủy đơn.",
    );
    expect(statusNoteRequiredMessage("can_xu_ly", "da_xac_nhan")).toBe(
      "Cần ghi lý do xử lý đơn.",
    );
    expect(statusNoteRequiredMessage("da_xac_nhan", "dang_dong_goi")).toBe(
      `${ORDER_NOTE_REQUIRED_MESSAGE}.`,
    );
  });

  it("gán màu hiển thị cho từng trạng thái", () => {
    expect(orderStatusTone("can_xu_ly")).toBe("urgent");
    expect(orderStatusTone("da_xac_nhan")).toBe("confirmed");
    expect(orderStatusTone("dang_dong_goi")).toBe("packing");
    expect(orderStatusTone("dang_giao")).toBe("delivering");
    expect(orderStatusTone("hoan_tat")).toBe("done");
    for (const status of [
      "cho_thanh_toan",
      "het_han",
      "da_huy",
      "doi_tra",
    ] as const) {
      expect(orderStatusTone(status)).toBe("muted");
    }
  });
});

describe("Zod schema đổi trạng thái đơn", () => {
  it("nhận dữ liệu hợp lệ, cắt khoảng trắng thừa của lý do", () => {
    const parsed = changeOrderStatusSchema.parse({
      orderId: ORDER_ID,
      fromStatus: "da_xac_nhan",
      toStatus: "dang_dong_goi",
      note: "  Đóng gói ca sáng  ",
    });

    expect(parsed).toEqual({
      orderId: ORDER_ID,
      fromStatus: "da_xac_nhan",
      toStatus: "dang_dong_goi",
      note: "Đóng gói ca sáng",
    });
  });

  it("cho phép để trống lý do khi không bắt buộc", () => {
    for (const note of ["", "   "]) {
      const parsed = changeOrderStatusSchema.safeParse({
        orderId: ORDER_ID,
        fromStatus: "da_xac_nhan",
        toStatus: "dang_dong_goi",
        note,
      });
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.note).toBe("");
      }
    }
  });

  it("bắt buộc lý do khi hủy đơn hoặc từ can_xu_ly, kể cả toàn khoảng trắng", () => {
    for (const [fromStatus, toStatus, expectedMessage] of [
      ["cho_thanh_toan", "da_huy", "Cần ghi lý do hủy đơn."],
      ["da_xac_nhan", "da_huy", "Cần ghi lý do hủy đơn."],
      ["can_xu_ly", "da_huy", "Cần ghi lý do hủy đơn."],
      ["can_xu_ly", "da_xac_nhan", "Cần ghi lý do xử lý đơn."],
    ] as const) {
      for (const note of ["", "   "]) {
        const failed = changeOrderStatusSchema.safeParse({
          orderId: ORDER_ID,
          fromStatus,
          toStatus,
          note,
        });
        expect(failed.success).toBe(false);
        if (!failed.success) {
          expect(orderStatusFieldErrors(failed.error)).toEqual({
            note: expectedMessage,
          });
        }
      }
    }
  });

  it("chấp nhận lý do đúng 500 ký tự và từ chối lý do quá dài", () => {
    const exact = "a".repeat(ORDER_NOTE_MAX_LENGTH);
    const ok = changeOrderStatusSchema.safeParse({
      orderId: ORDER_ID,
      fromStatus: "da_xac_nhan",
      toStatus: "da_huy",
      note: exact,
    });
    expect(ok.success).toBe(true);

    const failed = changeOrderStatusSchema.safeParse({
      orderId: ORDER_ID,
      fromStatus: "da_xac_nhan",
      toStatus: "da_huy",
      note: "a".repeat(ORDER_NOTE_MAX_LENGTH + 1),
    });
    expect(failed.success).toBe(false);
    if (!failed.success) {
      expect(orderStatusFieldErrors(failed.error)).toEqual({
        note: ORDER_NOTE_TOO_LONG_MESSAGE,
      });
    }
  });

  it("từ chối mã đơn, trạng thái sai và gom lỗi theo trường", () => {
    const failed = changeOrderStatusSchema.safeParse({
      orderId: "khong-phai-uuid",
      fromStatus: "khong-co",
      toStatus: 123,
      note: "Lý do",
    });
    expect(failed.success).toBe(false);
    if (!failed.success) {
      const errors = orderStatusFieldErrors(failed.error);
      expect(errors.fromStatus).toBeTruthy();
      expect(errors.toStatus).toBeTruthy();
      expect(errors.note).toBeUndefined();
      expect(errors).not.toHaveProperty("orderId");

      const badId = changeOrderStatusSchema.safeParse({
        orderId: "khong-phai-uuid",
        fromStatus: "da_xac_nhan",
        toStatus: "dang_dong_goi",
        note: "",
      });
      expect(badId.success).toBe(false);
      if (!badId.success) {
        expect(badId.error.issues[0]?.message).toBe(ORDER_NOT_FOUND_MESSAGE);
      }
    }
  });

  it("kiểm JSON trả về từ hàm database", () => {
    expect(
      changeOrderStatusResultSchema.safeParse({
        order_id: ORDER_ID,
        from_status: "da_xac_nhan",
        to_status: "dang_dong_goi",
        note: null,
        created_at: "2026-12-25T09:00:00.000Z",
      }).success,
    ).toBe(true);

    for (const bad of [
      {},
      {
        order_id: "khong-phai-uuid",
        from_status: "da_xac_nhan",
        to_status: "dang_dong_goi",
        note: null,
        created_at: "2026-12-25T09:00:00.000Z",
      },
      {
        order_id: ORDER_ID,
        from_status: "da_xac_nhan",
        to_status: "khong-co",
        note: null,
        created_at: "2026-12-25T09:00:00.000Z",
      },
      {
        order_id: ORDER_ID,
        from_status: "da_xac_nhan",
        to_status: "dang_dong_goi",
        note: null,
        created_at: "",
      },
    ]) {
      expect(changeOrderStatusResultSchema.safeParse(bad).success).toBe(false);
    }
  });

  it("có trạng thái ban đầu rỗng cho form", () => {
    expect(INITIAL_ORDER_ACTION_STATE).toEqual({ status: "idle" });
  });
});

describe("thông báo lỗi đổi trạng thái", () => {
  it("ánh xạ lỗi nghiệp vụ đã biết từ database", () => {
    expect(
      orderStatusErrorMessage(
        'Đơn vừa được người khác đổi (chi tiết: 0 rows)',
      ),
    ).toBe(STALE_ORDER_MESSAGE);
    expect(orderStatusErrorMessage("Cần ghi lý do hủy đơn hoặc xử lý đơn")).toBe(
      `${ORDER_NOTE_REQUIRED_MESSAGE}.`,
    );
    expect(orderStatusErrorMessage("Lý do tối đa 500 ký tự")).toBe(
      ORDER_NOTE_TOO_LONG_MESSAGE,
    );
    expect(
      orderStatusErrorMessage("Không đủ tồn kho để giữ hàng lại cho đơn"),
    ).toBe("Không đủ tồn kho để giữ hàng lại cho đơn.");
    expect(orderStatusErrorMessage("Không tìm thấy đơn hàng")).toBe(
      ORDER_NOT_FOUND_MESSAGE,
    );
    expect(
      orderStatusErrorMessage("Người thực hiện không có quyền quản trị"),
    ).toBe("Bạn không có quyền quản trị.");
    expect(
      orderStatusErrorMessage("Không thể chuyển đơn từ da_xac_nhan sang da_huy"),
    ).toBe("Không thể chuyển đơn sang trạng thái này.");
    expect(
      orderStatusErrorMessage("Dữ liệu tồn của đơn không hợp lệ"),
    ).toBe("Dữ liệu tồn của đơn không hợp lệ. Vui lòng kiểm tra lại kho.");
  });

  it("che chi tiết kỹ thuật và xử lý message rỗng", () => {
    for (const raw of [
      'duplicate key value violates unique constraint "orders_pkey"',
      "permission denied for function change_order_status",
      "",
      null,
      undefined,
    ]) {
      expect(orderStatusErrorMessage(raw)).toBe(ORDER_ACTION_ERROR_MESSAGE);
    }
  });
});

describe("truy vấn, lọc, phân trang và tìm kiếm đơn", () => {
  it("đọc tham số URL hợp lệ và quay về mặc định khi sai", () => {
    expect(parseOrderListQuery({})).toEqual({
      q: "",
      status: "all",
      page: 1,
    });
    expect(
      parseOrderListQuery({ q: "  BS-261225  ", status: "da_huy", page: "2" }),
    ).toEqual({
      q: "BS-261225",
      status: "da_huy",
      page: 2,
    });
    expect(parseOrderListQuery({ page: 100000 })).toMatchObject({ page: 100000 });

    for (const page of ["0", "-1", "1.5", "abc", "100001", "", null]) {
      expect(parseOrderListQuery({ page }).page).toBe(1);
    }
    expect(parseOrderListQuery({ status: "khong-co" }).status).toBe("all");
    expect(parseOrderListQuery({ status: ["da_huy", "da_xac_nhan"] }).status).toBe(
      "all",
    );
    expect(parseOrderListQuery({ q: "a".repeat(101) }).q).toBe("");
    expect(parseOrderListQuery({ q: "a".repeat(100) }).q).toBe("a".repeat(100));
    expect(parseOrderListQuery({ q: 123 }).q).toBe("");
  });

  it("dựng URL giữ bộ lọc, bỏ giá trị mặc định", () => {
    expect(orderListHref({ q: "", status: "all", page: 1 })).toBe(
      "/admin/don-hang",
    );
    expect(
      orderListHref(
        { q: "BS-261225", status: "can_xu_ly", page: 3 },
        { page: 2 },
      ),
    ).toBe(
      "/admin/don-hang?q=BS-261225&trang-thai=can_xu_ly&trang=2",
    );
    expect(
      orderListHref(
        { q: "", status: "all", page: 1 },
        { page: 2, status: "dang_giao" },
      ),
    ).toBe("/admin/don-hang?trang-thai=dang_giao&trang=2");
    expect(orderListHref({ q: "BS 01", status: "all", page: 1 })).toBe(
      "/admin/don-hang?q=BS+01",
    );
    expect(
      orderListHref({ q: "a&b=c", status: "all", page: 1 }),
    ).toContain("q=a%26b%3Dc");
    expect(
      orderListHref({ q: "BS-1", status: "da_huy", page: 2 }, { page: 1 }),
    ).toBe("/admin/don-hang?q=BS-1&trang-thai=da_huy");
  });

  it("dựng điều kiện tìm theo mã đơn hoặc số điện thoại, bỏ ký tự đặc biệt", () => {
    for (const raw of ["", "   ", "\\%_(),.\"'", "%", "()"]) {
      expect(buildOrderSearchConditions(raw)).toEqual([]);
    }
    expect(buildOrderSearchConditions("a".repeat(100) + "   ")).toEqual([
      `code.ilike.%${"a".repeat(100)}%`,
    ]);

    expect(buildOrderSearchConditions("BS-261225-ABCD")).toEqual([
      "code.ilike.%BS-261225-ABCD%",
    ]);
    expect(buildOrderSearchConditions("0901234567")).toEqual([
      "code.ilike.%0901234567%",
      "recipient_phone.ilike.%0901234567%",
    ]);
    expect(buildOrderSearchConditions("0901 234 567")).toEqual([
      "code.ilike.%0901 234 567%",
      "recipient_phone.ilike.%0901234567%",
    ]);
    expect(buildOrderSearchConditions("0901.234.567")).toEqual([
      "code.ilike.%0901 234 567%",
      "recipient_phone.ilike.%0901234567%",
    ]);
    expect(buildOrderSearchConditions("0901-234-567")).toEqual([
      "code.ilike.%0901-234-567%",
      "recipient_phone.ilike.%0901234567%",
    ]);
    expect(buildOrderSearchConditions("+84 901 234 567")).toEqual([
      "code.ilike.%+84 901 234 567%",
      "recipient_phone.ilike.%0901234567%",
    ]);
    expect(buildOrderSearchConditions("84901234567")).toEqual([
      "code.ilike.%84901234567%",
      "recipient_phone.ilike.%0901234567%",
    ]);

    // Tên người nhận không phải số điện thoại thì chỉ tìm theo mã đơn.
    expect(buildOrderSearchConditions("Nguyễn Văn A")).toEqual([
      "code.ilike.%Nguyễn Văn A%",
    ]);
    expect(buildOrderSearchConditions("BS%,status.eq.da_huy")).toEqual([
      "code.ilike.%BS status eq da huy%",
    ]);
  });
});

describe("OrderStatusControls và menu quản trị", () => {
  function renderControls(status: OrderStatus, delivery: string | null = "hcm") {
    return renderToStaticMarkup(
      <OrderStatusControls
        orderId={ORDER_ID}
        status={status}
        delivery={delivery}
      />,
    );
  }

  it("đơn chờ thanh toán chỉ hủy được, không có nút xác nhận đã nhận tiền", () => {
    const html = renderControls("cho_thanh_toan");
    expect(html).toContain('name="fromStatus"');
    expect(html).toContain('value="cho_thanh_toan"');
    expect(html).toContain('name="toStatus"');
    expect(html).toContain('value="da_huy"');
    expect(html).toContain("Hủy đơn");
    expect(html).not.toContain('value="da_xac_nhan"');
    expect(html).toContain("Lý do / ghi chú (bắt buộc khi hủy đơn)");
    expect(html).toContain("Hủy đơn bắt buộc ghi lý do.");
  });

  it("đơn đã xác nhận có nút đóng gói và nút hủy", () => {
    const html = renderControls("da_xac_nhan");
    expect(html).toContain('value="dang_dong_goi"');
    expect(html).toContain("Bắt đầu đóng gói");
    expect(html).toContain('value="da_huy"');
    expect(html).toContain("Hủy đơn");
    expect(html).not.toContain('value="dang_giao"');
    expect(html).not.toContain('value="hoan_tat"');
    expect(html).toContain("Lý do / ghi chú (bắt buộc khi hủy đơn)");
  });

  it("đơn đang đóng gói hiện nút theo cách nhận hàng", () => {
    const atStore = renderControls("dang_dong_goi", "tai_tiem");
    expect(atStore).toContain('value="hoan_tat"');
    expect(atStore).toContain("Hoàn tất tại tiệm");
    expect(atStore).toContain('value="da_huy"');
    expect(atStore).not.toContain('value="dang_giao"');

    for (const delivery of ["hcm", "tinh_khac", null]) {
      const shipped = renderControls("dang_dong_goi", delivery);
      expect(shipped).toContain('value="dang_giao"');
      expect(shipped).toContain("Giao hàng");
      expect(shipped).toContain('value="da_huy"');
      expect(shipped).not.toContain('value="hoan_tat"');
    }
  });

  it("đơn đang giao có nút hoàn tất và hủy khi khách không nhận", () => {
    const html = renderControls("dang_giao");
    expect(html).toContain('value="hoan_tat"');
    expect(html).toContain("Hoàn tất giao hàng");
    expect(html).toContain('value="da_huy"');
    expect(html).toContain("Hủy đơn");
    expect(html).toContain("Lý do / ghi chú (bắt buộc khi hủy đơn)");
  });

  it("đơn cần xử lý bắt buộc ghi lý do cho cả xác nhận lại và hủy", () => {
    const html = renderControls("can_xu_ly");
    expect(html).toContain('value="da_xac_nhan"');
    expect(html).toContain("Xác nhận lại đơn");
    expect(html).toContain('value="da_huy"');
    expect(html).toContain("Hủy đơn");
    expect(html).toContain("Lý do xử lý đơn (bắt buộc)");
    expect(html).toContain("Đơn cần xử lý bắt buộc ghi lý do");
    expect(html).toContain("Tối đa 500 ký tự.");
  });

  it("trạng thái cuối không còn form đổi trạng thái", () => {
    for (const [status, label] of [
      ["hoan_tat", "Hoàn tất"],
      ["het_han", "Hết hạn"],
      ["da_huy", "Đã hủy"],
      ["doi_tra", "Đổi trả"],
    ] as const) {
      const html = renderControls(status);
      expect(html).not.toContain("<form");
      expect(html).not.toContain('name="toStatus"');
      expect(html).toContain(
        `Đơn ở trạng thái “${label}” không còn thao tác chuyển trạng thái.`,
      );
    }
  });

  it("menu quản trị có mục Đơn hàng đang được chọn", () => {
    const html = renderToStaticMarkup(<AdminNav />);
    const ordersLink = html.match(
      /<a[^>]*href="\/admin\/don-hang"[^>]*>Đơn hàng<\/a>/,
    )?.[0];
    expect(ordersLink).toBeTruthy();
    expect(ordersLink).toContain('aria-current="page"');

    const pendingLink = html.match(
      /<a[^>]*href="\/admin"[^>]*>Đơn cần xử lý<\/a>/,
    )?.[0];
    expect(pendingLink).toBeTruthy();
    expect(pendingLink).not.toContain("aria-current");
  });
});
