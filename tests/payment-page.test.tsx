import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  formatClock,
  PaymentError,
  PaymentView,
} from "@/app/thanh-toan/[id]/payment-view";

vi.mock("@/app/thanh-toan/actions", () => ({
  isWaitingAction: vi.fn(),
  switchToCodAction: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));

const render = (secondsLeft: number) =>
  renderToStaticMarkup(
    <PaymentView
      orderId="a"
      amount={525_000}
      content="BS100123"
      qrCode="00020101021238570010A000000727"
      secondsLeft={secondsLeft}
    />,
  );

describe("trang quét mã QR", () => {
  it("hiện mã, số tiền, nội dung, giờ còn lại và đường lui sang COD", () => {
    const html = render(899);
    expect(html).toContain('aria-label="Mã QR chuyển khoản cho đơn này"');
    expect(html).toContain("525.000\u00A0₫");
    expect(html).toContain("BS100123");
    expect(html).toContain("14:59");
    expect(html).toContain("Đổi sang trả tiền khi nhận hàng");
  });

  it("hết giờ thì cất mã QR và dặn đừng chuyển tiền", () => {
    const html = render(0);
    expect(html).not.toContain("<svg");
    expect(html).toContain("đừng chuyển tiền");
  });

  it("payOS lỗi thì cho thử lại hoặc đổi sang COD", () => {
    const html = renderToStaticMarkup(<PaymentError orderId="a" expired={false} />);
    expect(html).toContain("Thử lại");
    expect(html).toContain("Đổi sang trả tiền khi nhận hàng");
  });

  it("viết giờ dạng phút:giây", () => {
    expect([900, 61, 5].map(formatClock)).toEqual(["15:00", "1:01", "0:05"]);
  });
});
