import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Home from "@/app/page";

describe("trang chủ", () => {
  it("dựng được nội dung", () => {
    const html = renderToStaticMarkup(<Home />);

    expect(html).toContain("chuoi khong ton tai");
  });
});
