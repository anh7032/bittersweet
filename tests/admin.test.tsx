import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AdminOrdersView } from "@/app/admin/orders-view";
import {
  AdminAccessError,
  formatVietnamDateTime,
  getAdminDisplayName,
  loadPendingOrders,
  PENDING_ORDERS_ERROR_MESSAGE,
  requireAdminAccess,
  type PendingOrder,
} from "@/lib/admin";
import { formatVnd } from "@/lib/money";
import type { AuthClient } from "@/lib/supabase/server";

function mockAuthClient(options: {
  user?: { id: string; email?: string } | null;
  role?: "khach" | "nhan_vien" | "chu_tiem" | null;
}): AuthClient {
  return {
    auth: {
      getUser: async () => ({
        data: { user: options.user ?? null },
        error: options.user ? null : new Error("No session"),
      }),
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({
            data: options.role ? { role: options.role } : null,
            error: options.role ? null : new Error("Not found"),
          }),
        }),
      }),
    }),
  } as unknown as AuthClient;
}

describe("formatVnd và formatVietnamDateTime", () => {
  it("định dạng tiền đồng có dấu chấm và khoảng trắng không ngắt dòng", () => {
    expect(formatVnd(2_900_000)).toBe("2.900.000\u00A0₫");
    expect(formatVnd(0)).toBe("0\u00A0₫");
  });

  it("chuyển giờ UTC sang giờ Việt Nam (UTC+7)", () => {
    const formatted = formatVietnamDateTime("2026-12-24T01:30:00.000Z");
    expect(formatted).toContain("08:30");
    expect(formatted).toContain("24/12/2026");
  });
});

describe("getAdminDisplayName", () => {
  it("ưu tiên full_name, sau đó email, cuối cùng nhãn mặc định", () => {
    expect(
      getAdminDisplayName({
        email: "nhanvien@vidu.test",
        user_metadata: { full_name: " Nguyễn Minh " },
      }),
    ).toBe("Nguyễn Minh");
    expect(getAdminDisplayName({ email: "nhanvien@vidu.test" })).toBe(
      "nhanvien@vidu.test",
    );
    expect(getAdminDisplayName({})).toBe("Tài khoản quản trị");
  });
});

describe("kiểm vai trò quản trị", () => {
  it("từ chối người chưa đăng nhập và không gọi service client", async () => {
    const getService = vi.fn();
    const guest = mockAuthClient({ user: null });

    await expect(requireAdminAccess(guest)).rejects.toMatchObject({
      name: "AdminAccessError",
      reason: "unauthenticated",
    });
    await expect(loadPendingOrders(guest, getService)).rejects.toBeInstanceOf(
      AdminAccessError,
    );
    expect(getService).not.toHaveBeenCalled();
  });

  it("từ chối tài khoản khách và không gọi service client", async () => {
    const getService = vi.fn();
    const customer = mockAuthClient({
      user: { id: "u-khach", email: "khach@vidu.test" },
      role: "khach",
    });

    await expect(requireAdminAccess(customer)).rejects.toMatchObject({
      name: "AdminAccessError",
      reason: "forbidden",
    });
    await expect(
      loadPendingOrders(customer, getService),
    ).rejects.toMatchObject({ reason: "forbidden" });
    expect(getService).not.toHaveBeenCalled();
  });

  it("cho nhân viên và chủ tiệm đọc đơn cần xử lý, ưu tiên can_xu_ly lên đầu", async () => {
    const sampleRows: PendingOrder[] = [
      {
        id: "11111111-1111-4111-8111-111111111111",
        code: "BS-261224-NEWCOD01",
        created_at: "2026-12-24T10:00:00.000Z",
        payment_method: "cod",
        is_demo: false,
        status: "da_xac_nhan",
        total: 2_900_000,
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        code: "BS-261224-URGENT02",
        created_at: "2026-12-24T08:00:00.000Z",
        payment_method: "chuyen_khoan",
        is_demo: false,
        status: "can_xu_ly",
        total: 1_500_000,
      },
    ];

    // Thứ tự thật do database xếp, kiểm ở tests/db/admin.test.ts.
    const query = {
      order: vi.fn(() => query),
      limit: async () => ({ data: sampleRows, error: null }),
    };
    const serviceClient = {
      from: () => ({ select: () => ({ in: () => query }) }),
    } as unknown as AuthClient;

    const getService = vi.fn(() => serviceClient);
    const staff = mockAuthClient({
      user: { id: "u-nv", email: "nv@vidu.test" },
      role: "nhan_vien",
    });

    const result = await loadPendingOrders(staff, getService);
    expect(getService).toHaveBeenCalledTimes(1);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.orders).toEqual(sampleRows);
    }
    expect(query.order).toHaveBeenNthCalledWith(1, "status", {
      ascending: false,
    });
  });
});

describe("AdminOrdersView", () => {
  it("hiển thị trạng thái trống và trạng thái lỗi", () => {
    const emptyHtml = renderToStaticMarkup(
      <AdminOrdersView initialResult={{ ok: true, orders: [] }} />,
    );
    expect(emptyHtml).toContain("Chưa có đơn nào cần xử lý");

    const errorHtml = renderToStaticMarkup(
      <AdminOrdersView
        initialResult={{ ok: false, error: PENDING_ORDERS_ERROR_MESSAGE }}
      />,
    );
    expect(errorHtml).toContain('role="alert"');
    expect(errorHtml).toContain(PENDING_ORDERS_ERROR_MESSAGE);
  });

  it("hiển thị đầy đủ mã đơn, giờ đặt, thanh toán, trạng thái và tổng tiền", () => {
    const html = renderToStaticMarkup(
      <AdminOrdersView
        initialResult={{
          ok: true,
          orders: [
            {
              id: "11111111-1111-4111-8111-111111111111",
              code: "BS-261224-ABCD1234",
              created_at: "2026-12-24T01:30:00.000Z",
              payment_method: "chuyen_khoan",
              is_demo: false,
              status: "can_xu_ly",
              total: 2_900_000,
            },
          ],
        }}
      />,
    );

    expect(html).toContain("BS-261224-ABCD1234");
    expect(html).toContain("08:30");
    expect(html).toContain("Chuyển khoản");
    expect(html).toContain("Cần xử lý");
    expect(html).toContain("2.900.000\u00A0₫");

    // Mã đơn trong thẻ và trong bảng đều mở trang chi tiết.
    const orderId = "11111111-1111-4111-8111-111111111111";
    const codeLinks = html.match(
      new RegExp(
        `<a[^>]*href="/admin/don-hang/${orderId}"[^>]*>BS-261224-ABCD1234</a>`,
        "g",
      ),
    );
    expect(codeLinks).toHaveLength(2);
  });
});
