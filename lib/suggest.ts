import { z } from "zod";
import { createPublicClient } from "./db";
import { CARD_COLUMNS, toProductCard, type ProductCardData } from "./products";

/** Năm câu hỏi: khóa là tên trên URL, nhãn là chữ khách đọc. */
export const QUESTIONS = {
  thich: {
    label: "Bạn thích chơi kiểu nào?",
    options: {
      "dem-hat": "Vừa đàn vừa hát",
      "giai-dieu": "Chơi giai điệu của bài mình thích",
      nhip: "Gõ nhịp, đánh trống",
      "dan-toc": "Nhạc dân tộc Việt Nam",
    },
  },
  tuoi: {
    label: "Người chơi bao nhiêu tuổi?",
    options: {
      "duoi-8": "Dưới 8 tuổi",
      "8-12": "8 đến 12 tuổi",
      "tu-13": "Từ 13 tuổi",
    },
  },
  o: {
    label: "Tập ở đâu?",
    options: {
      "can-ho": "Căn hộ, phòng trọ, sát hàng xóm",
      "nha-rieng": "Nhà riêng, ồn một chút không sao",
    },
  },
  tien: {
    label: "Bạn định chi tối đa bao nhiêu?",
    options: {
      "1": "1 triệu",
      "3": "3 triệu",
      "6": "6 triệu",
      "15": "15 triệu",
      khong: "Chưa đặt giới hạn",
    },
  },
  "muc-tieu": {
    label: "Bạn muốn gì nhất?",
    options: {
      nhanh: "Chơi được vài bài thật sớm",
      "bai-ban": "Học bài bản, theo lâu dài",
      nhom: "Chơi cùng bạn bè, ban nhạc",
    },
  },
} as const;

const keys = <T extends object>(options: T) =>
  z.enum(Object.keys(options) as [keyof T & string, ...(keyof T & string)[]]);

const answersSchema = z.object({
  thich: keys(QUESTIONS.thich.options),
  tuoi: keys(QUESTIONS.tuoi.options),
  o: keys(QUESTIONS.o.options),
  tien: keys(QUESTIONS.tien.options),
  "muc-tieu": keys(QUESTIONS["muc-tieu"].options),
});

export type Answers = z.infer<typeof answersSchema>;

/** Thiếu hoặc sai câu nào thì trả null: trang chỉ hiện câu hỏi. */
export function parseAnswers(params: Record<string, unknown>): Answers | null {
  return answersSchema.safeParse(params).data ?? null;
}

type Kind = {
  name: string;
  category: string;
  /** Khớp đầu tên sản phẩm, để không lẫn hộp đàn, dây đàn cùng danh mục. */
  pattern: string;
  /** nho: không làm phiền hàng xóm, vua: nên tránh giờ nghỉ, lon: không hợp căn hộ. */
  noise: "nho" | "vua" | "lon";
  minAge: number;
  /** Điểm 0–3 cho từng câu trả lời, không ghi là 0. */
  likes: Partial<Record<Answers["thich"], number>>;
  goals: Partial<Record<Answers["muc-tieu"], number>>;
  why: string;
  /** Vì sao tập trong căn hộ được. */
  quiet?: string;
  /** Điều nên biết trước khi mua. */
  note?: string;
};

const HEADPHONES = "Cắm tai nghe thì chỉ mình bạn nghe.";

/** Điểm do người viết đặt theo hiểu biết chung về nhạc cụ. Muốn đổi gợi ý thì sửa bảng này. */
export const KINDS: Kind[] = [
  {
    name: "Ukulele",
    category: "guitar-ukulele",
    pattern: "^(đàn )?ukulele",
    noise: "nho",
    minAge: 5,
    likes: { "dem-hat": 3, "giai-dieu": 1 },
    goals: { nhanh: 3, "bai-ban": 1, nhom: 2 },
    why: "Chỉ bốn dây, bấm nhẹ tay, vài hợp âm là đệm được nhiều bài.",
    quiet: "Tiếng nhỏ, tập trong phòng được.",
  },
  {
    name: "Guitar acoustic",
    category: "guitar-ukulele",
    pattern: "^(đàn )?guitar acoustic",
    noise: "vua",
    minAge: 10,
    likes: { "dem-hat": 3, "giai-dieu": 2 },
    goals: { nhanh: 2, "bai-ban": 2, nhom: 3 },
    why: "Hợp đệm hát nhất, dễ tìm bài và người chơi cùng.",
    note: "Dây thép nên đầu ngón tay sẽ đau trong vài tuần đầu.",
  },
  {
    name: "Guitar classic",
    category: "guitar-ukulele",
    pattern: "^(đàn )?guitar classic",
    noise: "nho",
    minAge: 8,
    likes: { "dem-hat": 2, "giai-dieu": 3 },
    goals: { nhanh: 1, "bai-ban": 3, nhom: 1 },
    why: "Dây ni lông êm tay, hợp chơi giai điệu và học từ căn bản.",
    quiet: "Tiếng êm, tập trong phòng được.",
  },
  {
    name: "Guitar điện",
    category: "guitar-ukulele",
    pattern: "^(đàn )?guitar điện",
    noise: "nho",
    minAge: 10,
    likes: { "dem-hat": 1, "giai-dieu": 3 },
    goals: { nhanh: 1, "bai-ban": 2, nhom: 3 },
    why: "Hợp chơi rock, blues và chơi trong ban nhạc.",
    quiet: "Không cắm loa thì tiếng rất nhỏ.",
    note: "Cần thêm ampli hoặc thiết bị nghe, nhớ chừa tiền cho món này.",
  },
  {
    name: "Keyboard",
    category: "phim",
    pattern: "^(đàn )?keyboard",
    noise: "nho",
    minAge: 5,
    likes: { "dem-hat": 2, "giai-dieu": 3 },
    goals: { nhanh: 2, "bai-ban": 2, nhom: 2 },
    why: "Bấm phím là ra đúng nốt, dễ thấy mình tiến bộ.",
    quiet: HEADPHONES,
  },
  {
    name: "Piano điện",
    category: "phim",
    pattern: "^(đàn )?piano điện(?! cơ)",
    noise: "nho",
    minAge: 5,
    likes: { "dem-hat": 2, "giai-dieu": 3 },
    goals: { nhanh: 1, "bai-ban": 3, nhom: 1 },
    why: "Phím gần với piano cơ hơn keyboard, hợp học piano lâu dài.",
    quiet: HEADPHONES,
  },
  {
    name: "Violin",
    category: "violin-day-keo",
    pattern: "^(đàn )?violin(?! điện)",
    noise: "vua",
    minAge: 5,
    likes: { "giai-dieu": 2 },
    goals: { "bai-ban": 3, nhom: 1 },
    why: "Học bài bản từ nhỏ rất tốt, có cỡ đàn riêng cho trẻ em.",
    note: "Khó tự học, nên có người dạy ngay từ đầu.",
  },
  {
    name: "Kalimba",
    category: "trong-go",
    pattern: "^(đàn )?kalimba",
    noise: "nho",
    minAge: 5,
    likes: { "giai-dieu": 2 },
    goals: { nhanh: 3 },
    why: "Gảy bằng hai ngón cái, chơi được giai điệu ngay ngày đầu.",
    quiet: "Tiếng nhỏ, tập trong phòng được.",
  },
  {
    name: "Harmonica",
    category: "ken-sao",
    pattern: "^(kèn )?harmonica",
    noise: "vua",
    minAge: 8,
    likes: { "giai-dieu": 2, "dem-hat": 1 },
    goals: { nhanh: 2, nhom: 2 },
    why: "Nhỏ gọn bỏ túi, giá mềm để thử xem mình có hợp không.",
  },
  {
    name: "Sáo recorder",
    category: "ken-sao",
    pattern: "^sáo recorder",
    noise: "vua",
    minAge: 5,
    likes: { "giai-dieu": 2 },
    goals: { nhanh: 2, "bai-ban": 1 },
    why: "Rẻ, thổi là ra tiếng, hợp để làm quen với nốt nhạc.",
  },
  {
    name: "Saxophone alto",
    category: "ken-sao",
    pattern: "^(kèn )?saxophone alto",
    noise: "lon",
    minAge: 12,
    likes: { "giai-dieu": 3 },
    goals: { "bai-ban": 2, nhom: 2 },
    why: "Cỡ saxophone thường được chọn để bắt đầu.",
    note: "Tiếng to, nên có chỗ tập riêng.",
  },
  {
    name: "Cajon",
    category: "trong-go",
    pattern: "^(trống )?cajon",
    noise: "vua",
    minAge: 5,
    likes: { nhip: 3, "dem-hat": 1 },
    goals: { nhanh: 3, nhom: 3 },
    why: "Ngồi lên và gõ bằng tay, đánh cùng guitar rất hợp.",
  },
  {
    name: "Pad tập trống",
    category: "trong-go",
    pattern: "^pad tập trống",
    noise: "nho",
    minAge: 5,
    likes: { nhip: 2 },
    goals: { nhanh: 1, "bai-ban": 3 },
    why: "Tập tay và giữ nhịp trước khi mua cả bộ trống.",
    quiet: "Mặt cao su nên gõ rất êm.",
  },
  {
    name: "Trống điện tử",
    category: "trong-go",
    pattern: "^(bộ )?trống điện tử",
    noise: "nho",
    minAge: 8,
    likes: { nhip: 3 },
    goals: { nhanh: 1, "bai-ban": 3, nhom: 2 },
    why: "Đủ trống và cymbal để học như bộ trống thật.",
    quiet: `${HEADPHONES} Bàn đạp vẫn rung sàn, nên lót thảm.`,
  },
  {
    name: "Bộ trống",
    category: "trong-go",
    pattern: "^(bộ|dàn) trống(?! điện)",
    noise: "lon",
    minAge: 8,
    likes: { nhip: 3 },
    goals: { "bai-ban": 3, nhom: 3 },
    why: "Cảm giác đánh thật nhất, hợp chơi trong ban nhạc.",
    note: "Tiếng rất to và chiếm chỗ.",
  },
  {
    name: "Sáo trúc",
    category: "nhac-cu-dan-toc",
    pattern: "^sáo trúc",
    noise: "vua",
    minAge: 8,
    likes: { "dan-toc": 3, "giai-dieu": 2 },
    goals: { nhanh: 2, "bai-ban": 2, nhom: 1 },
    why: "Giá mềm nhất để bắt đầu với nhạc dân tộc.",
    note: "Vài ngày đầu thổi chưa ra tiếng là bình thường.",
  },
  {
    name: "Đàn tranh",
    category: "nhac-cu-dan-toc",
    pattern: "^đàn (cổ )?tranh",
    noise: "vua",
    minAge: 8,
    likes: { "dan-toc": 3, "giai-dieu": 1 },
    goals: { nhanh: 2, "bai-ban": 3, nhom: 1 },
    why: "Gảy là ra tiếng đẹp, hợp cả bài dân ca lẫn bài mới.",
  },
  {
    name: "Đàn nguyệt",
    category: "nhac-cu-dan-toc",
    pattern: "^đàn nguyệt",
    noise: "vua",
    minAge: 10,
    likes: { "dan-toc": 3 },
    goals: { nhanh: 1, "bai-ban": 2, nhom: 2 },
    why: "Hai dây, chơi được cả chầu văn, cải lương và dân ca.",
  },
  {
    name: "Đàn nhị",
    category: "nhac-cu-dan-toc",
    pattern: "^đàn nhị",
    noise: "vua",
    minAge: 10,
    likes: { "dan-toc": 2 },
    goals: { "bai-ban": 3, nhom: 1 },
    why: "Tiếng gần giọng người, hợp ai muốn theo nhạc dân tộc lâu dài.",
    note: "Khó tự học, nên có người dạy ngay từ đầu.",
  },
];

/** Tuổi nhỏ nhất trong nhóm, để gợi ý hợp với mọi bé trong nhóm. */
const YOUNGEST: Record<Answers["tuoi"], number> = {
  "duoi-8": 5,
  "8-12": 8,
  "tu-13": 13,
};

/** Loại hẳn món quá ồn hoặc quá tuổi, rồi xếp theo điểm; bằng điểm thì giữ thứ tự trong bảng. */
export function rankKinds(answers: Answers): Kind[] {
  const flat = answers.o === "can-ho";
  const score = (kind: Kind) =>
    3 * (kind.likes[answers.thich] ?? 0) +
    2 * (kind.goals[answers["muc-tieu"]] ?? 0) -
    (flat && kind.noise === "vua" ? 2 : 0);

  return KINDS.filter(
    (kind) =>
      kind.minAge <= YOUNGEST[answers.tuoi] && !(flat && kind.noise === "lon"),
  ).sort((a, b) => score(b) - score(a));
}

export function reasonsFor(kind: Kind, answers: Answers): string[] {
  const flat = answers.o === "can-ho";
  return [
    kind.likes[answers.thich]
      ? null
      : "Không đúng hẳn kiểu bạn thích, nhưng vừa tiền và hợp chỗ tập.",
    kind.why,
    flat && kind.noise === "nho" ? kind.quiet : null,
    flat && kind.noise === "vua" ? "Tiếng vừa, nên tránh tập giờ nghỉ." : null,
    kind.note,
  ].filter((reason) => reason != null);
}

export type Suggestion = {
  kind: string;
  reasons: string[];
  product: ProductCardData;
};

/** Món rẻ nhất còn hàng, không vượt ngân sách; có hàng thật thì chọn trước hàng mẫu. */
async function loadCheapest(
  kind: Kind,
  budget: number | null,
): Promise<ProductCardData | null> {
  let query = createPublicClient()
    .from("products")
    .select(
      `${CARD_COLUMNS.replace("variants(", "variants!inner(") as typeof CARD_COLUMNS}, categories!inner(slug)`,
    )
    .eq("categories.slug", kind.category)
    .eq("status", "published")
    .eq("media.kind", "image")
    .filter("name", "imatch", kind.pattern)
    .gt("variants.stock", 0);
  if (budget !== null) query = query.lte("variants.price", budget);

  const { data, error } = await query
    .order("is_sample")
    .order("price")
    .order("id")
    .order("sort_order", { referencedTable: "media" })
    .limit(1, { referencedTable: "media" })
    .limit(1);

  if (error) throw new Error("Không tải được gợi ý", { cause: error });
  return data[0] ? toProductCard(data[0]) : null;
}

export async function loadSuggestions(
  answers: Answers,
  limit = 3,
): Promise<Suggestion[]> {
  const budget =
    answers.tien === "khong" ? null : Number(answers.tien) * 1_000_000;
  const found = await Promise.all(
    rankKinds(answers).map(async (kind) => ({
      kind: kind.name,
      reasons: reasonsFor(kind, answers),
      product: await loadCheapest(kind, budget),
    })),
  );
  return found
    .filter((item): item is Suggestion => item.product !== null)
    .slice(0, limit);
}
