export type Tool = { slug: string; name: string; blurb: string };

/** Chỉ ghi công cụ đã có trang; trang chung, thanh chuyển và sitemap đều đọc từ đây. */
export const TOOLS: readonly Tool[] = [
  {
    slug: "len-day",
    name: "Lên dây",
    blurb: "Gảy một dây, web nghe bằng micro và chỉ căng thêm hay nới ra.",
  },
];
