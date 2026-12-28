/** Bảy nhóm nhạc cụ. Ảnh đã tách nền, nguồn và giấy phép ở docs/IMAGE_SOURCES.md. */
export const FAMILIES = [
  { slug: "guitar-ukulele", name: "Guitar & Ukulele", blurb: "Acoustic, classic, điện, bass, ukulele, mandolin", width: 431, height: 1368 },
  { slug: "phim", name: "Phím", blurb: "Piano cơ, piano điện, keyboard, synthesizer, accordion", width: 1212, height: 819 },
  { slug: "trong-go", name: "Trống & Gõ", blurb: "Bộ trống, trống điện tử, cajon, djembe, kalimba", width: 697, height: 709 },
  { slug: "violin-day-keo", name: "Violin & Dây kéo", blurb: "Violin, viola, cello, contrabass, đàn harp", width: 411, height: 1196 },
  { slug: "ken-sao", name: "Kèn & Sáo", blurb: "Saxophone, trumpet, clarinet, flute, harmonica", width: 1263, height: 513 },
  { slug: "nhac-cu-dan-toc", name: "Nhạc cụ dân tộc", blurb: "Đàn tranh, đàn nguyệt, đàn nhị, tỳ bà, sáo trúc, khèn", width: 386, height: 1382 },
  { slug: "phu-kien", name: "Phụ kiện", blurb: "Dây đàn, phím gảy, capo, dùi trống, ampli, pedal", width: 1204, height: 798 },
] as const;

export type Family = (typeof FAMILIES)[number];

export function findFamily(slug: string): Family | undefined {
  return FAMILIES.find((family) => family.slug === slug);
}

export function cutoutSrc(slug: string): string {
  return `/tach-nen/${slug}.webp`;
}
