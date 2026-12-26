import { describe, expect, it, vi } from "vitest";
import { summarizeOrderPayments } from "@/lib/admin-orders";

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  usePathname: () => "/admin/don-hang",
}));

describe("summarizeOrderPayments: tổng đã nhận so với tổng đơn", () => {
  it("chưa nhận đồng nào: thiếu đúng tổng đơn, chưa cảnh báo nhận nhiều lần", () => {
    expect(summarizeOrderPayments([], 250_000)).toEqual({
      received: 0,
      total: 250_000,
      shortfall: 250_000,
      overpaid: 0,
      count: 0,
      warnings: ["short"],
    });
    expect(summarizeOrderPayments([], 0).warnings).toEqual([]);
  });

  it("nhận đúng một lần đủ tổng đơn: không cảnh báo", () => {
    expect(summarizeOrderPayments([{ amount: 250_000 }], 250_000)).toEqual({
      received: 250_000,
      total: 250_000,
      shortfall: 0,
      overpaid: 0,
      count: 1,
      warnings: [],
    });
  });

  it("nhận thiếu hoặc nhận thừa: báo đúng số thiếu/thừa", () => {
    expect(summarizeOrderPayments([{ amount: 200_000 }], 250_000)).toEqual({
      received: 200_000,
      total: 250_000,
      shortfall: 50_000,
      overpaid: 0,
      count: 1,
      warnings: ["short"],
    });
    expect(summarizeOrderPayments([{ amount: 300_000 }], 250_000)).toEqual({
      received: 300_000,
      total: 250_000,
      shortfall: 0,
      overpaid: 50_000,
      count: 1,
      warnings: ["over"],
    });
    expect(summarizeOrderPayments([{ amount: 1 }], 0).warnings).toEqual([
      "over",
    ]);
  });

  it("nhận hai lần trở lên: luôn cảnh báo multiple, kèm thiếu/thừa nếu có", () => {
    expect(
      summarizeOrderPayments(
        [{ amount: 100_000 }, { amount: 150_000 }],
        250_000,
      ),
    ).toEqual({
      received: 250_000,
      total: 250_000,
      shortfall: 0,
      overpaid: 0,
      count: 2,
      warnings: ["multiple"],
    });
    expect(
      summarizeOrderPayments(
        [{ amount: 100_000 }, { amount: 100_000 }, { amount: 10_000 }],
        250_000,
      ).warnings,
    ).toEqual(["short", "multiple"]);
    expect(
      summarizeOrderPayments([{ amount: 200_000 }, { amount: 100_000 }], 250_000),
    ).toMatchObject({
      received: 300_000,
      overpaid: 50_000,
      count: 2,
      warnings: ["over", "multiple"],
    });
  });
});
