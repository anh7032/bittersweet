/** Thông tin riêng của một món có số seri; mỗi món là một biến thể chỉ có một cái. */
export type Unit = {
  serial: string;
  weightGrams: number | null;
  condition: string;
};

type UnitRow = {
  serial: string;
  weight_grams: number | null;
  condition: string;
};

export function toUnit(row: UnitRow | null): Unit | null {
  return row
    ? {
        serial: row.serial,
        weightGrams: row.weight_grams,
        condition: row.condition,
      }
    : null;
}

export function unitHref(slug: string, serial: string): string {
  return `/san-pham/${slug}/${serial}`;
}

export function formatWeight(grams: number): string {
  return grams < 1000
    ? `${grams} g`
    : `${(grams / 1000).toLocaleString("vi-VN", { maximumFractionDigits: 3 })} kg`;
}
