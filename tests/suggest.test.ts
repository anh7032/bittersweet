import { describe, expect, it } from "vitest";
import {
  KINDS,
  parseAnswers,
  QUESTIONS,
  rankKinds,
  reasonsFor,
  type Answers,
} from "@/lib/suggest";

const every = Object.entries(QUESTIONS).reduce<Record<string, string>[]>(
  (all, [name, { options }]) =>
    all.flatMap((item) =>
      Object.keys(options).map((value) => ({ ...item, [name]: value })),
    ),
  [{}],
) as Answers[];

const answers = (patch: Partial<Answers> = {}): Answers => ({
  thich: "dem-hat",
  tuoi: "tu-13",
  o: "nha-rieng",
  tien: "6",
  "muc-tieu": "nhom",
  ...patch,
});
const names = (patch?: Partial<Answers>) =>
  rankKinds(answers(patch)).map((kind) => kind.name);

describe("luật gợi ý nhạc cụ đầu tiên", () => {
  it("mọi cách trả lời ở căn hộ đều không ra món quá ồn, không ra món quá tuổi", () => {
    expect(every).toHaveLength(360);
    for (const item of every) {
      const ranked = rankKinds(item);
      expect(ranked.length).toBeGreaterThanOrEqual(3);
      if (item.o === "can-ho") {
        expect(ranked.map((kind) => kind.name)).not.toContain("Bộ trống");
        expect(ranked.some((kind) => kind.noise === "lon")).toBe(false);
      }
      if (item.tuoi === "duoi-8") {
        expect(ranked.every((kind) => kind.minAge <= 5)).toBe(true);
      }
      expect(ranked.every((kind) => reasonsFor(kind, item).length > 0)).toBe(true);
    }
  });

  it("món đứng đầu đúng kiểu khách thích", () => {
    for (const item of every) {
      const possible = KINDS.some(
        (kind) => rankKinds(item).includes(kind) && kind.likes[item.thich],
      );
      if (possible) expect(rankKinds(item)[0].likes[item.thich]).toBeTruthy();
    }
    expect(names()[0]).toBe("Guitar acoustic");
    expect(names({ thich: "nhip" })[0]).toMatch(/Cajon|Bộ trống/);
    expect(names({ thich: "nhip", o: "can-ho", "muc-tieu": "bai-ban" })[0]).toBe("Trống điện tử");
    expect(names({ thich: "dan-toc", "muc-tieu": "bai-ban" })[0]).toBe("Đàn tranh");
  });

  it("căn hộ thì nhắc chuyện tiếng ồn, món trái ý thì nói thật", () => {
    const cajon = KINDS.find((kind) => kind.name === "Cajon")!;
    expect(reasonsFor(cajon, answers({ o: "can-ho" })).join()).toContain("tránh tập giờ nghỉ");
    expect(reasonsFor(cajon, answers({ thich: "dan-toc" }))[0]).toContain("Không đúng hẳn");
  });

  it("thiếu câu hoặc giá trị lạ trên URL thì chỉ hiện câu hỏi", () => {
    expect(parseAnswers(answers())).toEqual(answers());
    expect(parseAnswers({ ...answers(), tien: "999" })).toBeNull();
    expect(parseAnswers({ ...answers(), o: ["can-ho", "nha-rieng"] })).toBeNull();
    expect(parseAnswers({})).toBeNull();
  });
});
