import { describe, expect, it } from "vitest";
import { loudness, matchLevels } from "@/lib/ab-audio";
import { pickPair, type Comparison, type Recording } from "@/lib/recordings";

const recording = (id: string): Recording => ({
  id, url: `https://example.com/${id}.mp3`, name: id, slug: id, price: 1, image: null, isSample: false, credit: "",
});
const groups: Comparison[] = [
  { piece: "Bài một", category: "Phím", recordings: ["a", "b", "c"].map(recording) },
  { piece: "Bài hai", category: "Phím", recordings: ["d", "e"].map(recording) },
];
const ids = (a?: unknown, b?: unknown) =>
  pickPair(groups, a, b)?.pair.map((item) => item.id);

describe("chọn hai món để so", () => {
  it("đúng hai món trên URL, không bao giờ so một món với chính nó hay với bài khác", () => {
    expect(ids("a", "c")).toEqual(["a", "c"]);
    expect(ids("b")).toEqual(["b", "a"]);
    expect(ids("b", "b")).toEqual(["b", "a"]);
    expect(ids("d", "a")).toEqual(["d", "e"]);
    expect(ids("la", ["b"])).toEqual(["a", "b"]);
    expect(pickPair([], "a", "b")).toBeNull();
  });
});

describe("cân độ to", () => {
  it("chỉ hạ bản to, không kéo bản nhỏ lên", () => {
    expect(loudness(new Float32Array([0.5, -0.5]))).toBeCloseTo(0.5);
    expect(matchLevels(0.4, 0.1)).toEqual([0.25, 1]);
    expect(matchLevels(0.2, 0.2)).toEqual([1, 1]);
    expect(matchLevels(0, 0.3)).toEqual([1, 1]);
  });
});
