import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import ErrorPage from "@/app/error";
import NotFound from "@/app/not-found";

function findButton(node: ReactNode): ReactElement<{ onClick?: () => void }> | null {
  if (!isValidElement<{ children?: ReactNode; onClick?: () => void }>(node)) {
    return null;
  }

  if (node.type === "button") {
    return node;
  }

  const children = node.props.children;
  if (Array.isArray(children)) {
    for (const child of children) {
      const found = findButton(child);
      if (found) return found;
    }
    return null;
  }

  return findButton(children);
}

describe("trang không tìm thấy (404)", () => {
  it("hiển thị thông báo tiếng Việt và link về trang chủ", () => {
    const html = renderToStaticMarkup(<NotFound />);

    expect(html).toContain("404");
    expect(html).toContain("Không tìm thấy trang này");
    expect(html).toContain('href="/"');
    expect(html).toContain("Về trang chủ");
  });
});

describe("trang lỗi", () => {
  it("không lộ thông tin kỹ thuật của lỗi và có nút thử lại, link về trang chủ", () => {
    const error = Object.assign(
      new Error("DATABASE_URL=postgres://secret-password@internal:5432/db"),
      {
        stack: "Error: secret\n    at queryDb (lib/db.ts:42:9)",
        digest: "NEXT_DIGEST_PRIVATE_9876",
      },
    );
    const html = renderToStaticMarkup(<ErrorPage error={error} retry={vi.fn()} />);

    expect(html).toContain("Chưa tải được trang này");
    expect(html).toContain("Thử lại");
    expect(html).toContain('href="/"');
    expect(html).toContain("Về trang chủ");
    expect(html).not.toContain("DATABASE_URL");
    expect(html).not.toContain("secret-password");
    expect(html).not.toContain("lib/db.ts");
    expect(html).not.toContain("NEXT_DIGEST_PRIVATE_9876");
  });

  it("bấm nút thử lại gọi đúng hàm retry để tải lại dữ liệu", () => {
    const retry = vi.fn();
    const element = ErrorPage({ error: new Error("lỗi nội bộ"), retry });
    const button = findButton(element);

    expect(button).not.toBeNull();
    button?.props.onClick?.();
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
