import type { MetadataRoute } from "next";
import { TOOLS } from "./cong-cu/tools";
import { getSiteUrl } from "@/lib/auth";
import { loadCategories, loadSitemapProducts } from "@/lib/products";

export const dynamic = "force-dynamic";

const PAGES = [
  "",
  "/nhac-cu",
  "/nhac-cu-dau-tien",
  "/nghe-so-sanh",
  "/cong-cu",
  ...TOOLS.map(({ slug }) => `/cong-cu/${slug}`),
  "/gioi-thieu",
  "/lien-he",
  "/giao-hang",
  "/doi-tra",
  "/bao-hanh",
  "/bao-mat",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const [categories, products] = await Promise.all([
    loadCategories(),
    loadSitemapProducts(),
  ]);

  return [
    ...PAGES.map((path) => ({ url: `${siteUrl}${path}` })),
    ...categories.map(({ slug }) => ({ url: `${siteUrl}/nhac-cu/${slug}` })),
    ...products.map(({ slug, updatedAt }) => ({
      url: `${siteUrl}/san-pham/${slug}`,
      lastModified: updatedAt,
    })),
  ];
}
