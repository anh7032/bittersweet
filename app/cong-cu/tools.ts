export type Tool = { slug: string; name: string; blurb: string };

/** Chỉ ghi công cụ đã có trang; trang chung, thanh chuyển và sitemap đều đọc từ đây. */
export const TOOLS: readonly Tool[] = [
  {
    slug: "len-day",
    name: "Lên dây",
    blurb: "Gảy một dây, web nghe bằng micro và chỉ căng thêm hay nới ra.",
  },
  {
    slug: "dem-nhip",
    name: "Đếm nhịp",
    blurb: "Từ 30 đến 240 nhịp mỗi phút, gõ tay để lấy đúng tốc độ bài hát.",
  },
  {
    slug: "hop-am",
    name: "Hợp âm",
    blurb: "72 thế bấm cho guitar và ukulele, bấm vào là nghe.",
  },
  {
    slug: "phong-thu-am",
    name: "Phòng thử âm",
    blurb: "Chơi thử phím, trống và đệm đàn ngay trên màn hình, thu lại một đoạn.",
  },
];
