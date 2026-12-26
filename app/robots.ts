import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/auth";

// Chưa mở bán nên chặn mọi công cụ tìm kiếm. Bỏ chặn ở T74.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", disallow: "/" },
    sitemap: `${getSiteUrl()}/sitemap.xml`,
  };
}
