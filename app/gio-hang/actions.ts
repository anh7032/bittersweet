"use server";

import { z } from "zod";
import { MAX_CART_LINES, type CartVariant } from "@/lib/cart";
import { createPublicClient } from "@/lib/db";
import { toShipSize } from "@/lib/shipping";

const idsSchema = z.array(z.uuid()).max(MAX_CART_LINES);

/** Đọc bằng khóa công khai nên bản nháp và phiên bản đã ẩn không bao giờ trả về. */
export async function loadCartVariantsAction(
  rawIds: unknown,
): Promise<CartVariant[] | null> {
  const ids = idsSchema.safeParse(rawIds);
  if (!ids.success) return null;
  if (ids.data.length === 0) return [];

  const { data, error } = await createPublicClient()
    .from("variants")
    .select("id, name, price, stock, products!inner(name, slug, ship_size, is_sample, media(url, alt, variant_id))")
    .in("id", ids.data)
    .eq("products.media.kind", "image")
    .order("sort_order", { referencedTable: "products.media" });

  if (error) {
    console.error("Không đọc được giỏ hàng", error);
    return null;
  }

  return data.map(({ products: product, ...variant }) => {
    const image =
      product.media.find((item) => item.variant_id === variant.id) ??
      product.media.find((item) => item.variant_id === null);
    return {
      ...variant,
      productName: product.name,
      productSlug: product.slug,
      image: image ? { url: image.url, alt: image.alt } : null,
      shipSize: toShipSize(product.ship_size),
      isSample: product.is_sample,
    };
  });
}
