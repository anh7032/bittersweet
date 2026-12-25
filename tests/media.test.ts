import { describe, expect, it, vi } from "vitest";
import { AdminAccessError } from "@/lib/admin";
import {
  checkMediaFile,
  deleteAdminMedia,
  detectMediaType,
  listAdminProductMedia,
  MAX_MEDIA_BYTES,
  MEDIA_EMPTY_MESSAGE,
  MEDIA_TOO_LARGE_MESSAGE,
  MEDIA_UNSUPPORTED_MESSAGE,
  mediaMetadataSchema,
  mediaPathFromPublicUrl,
  mediaStoragePath,
  moveAdminMedia,
  SELF_SHOT_AUTHOR,
  SELF_SHOT_LICENSE,
  SELF_SHOT_SOURCE,
  uploadAdminMedia,
} from "@/lib/media";
import type { AuthClient } from "@/lib/supabase/server";

const SAMPLE_PROD = "11111111-1111-4111-8111-111111111111";
const SAMPLE_MEDIA = "22222222-2222-4222-8222-222222222222";

function concatBytes(...parts: (readonly number[] | Uint8Array)[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

const JPEG_BYTES = concatBytes([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10], [0x4a, 0x46]);
const PNG_BYTES = concatBytes(
  [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  [0x00, 0x00, 0x00, 0x0d],
);
const WEBP_BYTES = concatBytes(
  [0x52, 0x49, 0x46, 0x46],
  [0x24, 0x00, 0x00, 0x00],
  [0x57, 0x45, 0x42, 0x50],
  [0x56, 0x50, 0x38, 0x20],
);
const MP3_ID3_BYTES = concatBytes(
  [0x49, 0x44, 0x33],
  [0x04, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
);
const MP3_FRAME_BYTES = concatBytes([0xff, 0xfb, 0x90, 0x64], [0x00, 0x00]);

function mockAuth(
  user: { id: string; email: string } | null,
  role?: "khach" | "nhan_vien" | "chu_tiem",
): AuthClient {
  return {
    auth: {
      getUser: async () => ({
        data: { user },
        error: user ? null : new Error("No session"),
      }),
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({
            data: role ? { role } : null,
            error: role ? null : new Error("No profile"),
          }),
        }),
      }),
    }),
  } as unknown as AuthClient;
}

describe("nhận dạng file bằng byte đầu", () => {
  it("nhận đúng JPEG, PNG, WebP và MP3", () => {
    expect(detectMediaType(JPEG_BYTES)).toEqual({
      kind: "image",
      mime: "image/jpeg",
      extension: "jpg",
    });
    expect(detectMediaType(PNG_BYTES)).toEqual({
      kind: "image",
      mime: "image/png",
      extension: "png",
    });
    expect(detectMediaType(WEBP_BYTES)).toEqual({
      kind: "image",
      mime: "image/webp",
      extension: "webp",
    });
    expect(detectMediaType(MP3_ID3_BYTES)).toEqual({
      kind: "audio",
      mime: "audio/mpeg",
      extension: "mp3",
    });
    expect(detectMediaType(MP3_FRAME_BYTES)).toEqual({
      kind: "audio",
      mime: "audio/mpeg",
      extension: "mp3",
    });
  });

  it("từ chối file đổi đuôi, SVG, HTML, PDF và file cắt cụt", () => {
    const encoder = new TextEncoder();
    const unsupported = [
      encoder.encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
      encoder.encode("<?xml version=\"1.0\"?><svg/>"),
      encoder.encode("<html><body>ảnh giả mạo</body></html>"),
      encoder.encode("%PDF-1.7\n"),
      encoder.encode("chỉ là chữ thường"),
      new Uint8Array([0xff, 0xd8]),
      new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
      concatBytes([0x52, 0x49, 0x46, 0x46], [0, 0, 0, 0], [0x57, 0x41, 0x56, 0x45]),
      new Uint8Array([0xff, 0xfb]),
      concatBytes([0x49, 0x44], [0x33]),
      new Uint8Array([0xff, 0xf9, 0x00, 0x00]),
    ];

    for (const bytes of unsupported) {
      expect(detectMediaType(bytes)).toBeNull();
    }
  });

  it("file hợp lệ vẫn nhận theo nội dung dù tên gửi lên là đuôi khác", () => {
    // Hàm nhận dạng chỉ nhận byte, không có tham số tên file hay Content-Type.
    expect(checkMediaFile(PNG_BYTES)).toEqual({
      ok: true,
      detected: {
        kind: "image",
        mime: "image/png",
        extension: "png",
      },
    });
    expect(checkMediaFile(JPEG_BYTES)).toMatchObject({
      ok: true,
      detected: { mime: "image/jpeg", extension: "jpg" },
    });
  });
});

describe("giới hạn dung lượng file", () => {
  it("từ chối file rỗng", () => {
    expect(checkMediaFile(new Uint8Array())).toEqual({
      ok: false,
      code: "empty",
      error: MEDIA_EMPTY_MESSAGE,
    });
  });

  it("nhận đúng 4 MB và từ chối file quá 4 MB", () => {
    const atLimit = new Uint8Array(MAX_MEDIA_BYTES);
    atLimit.set(JPEG_BYTES);
    expect(checkMediaFile(atLimit)).toMatchObject({ ok: true });

    const tooLarge = new Uint8Array(MAX_MEDIA_BYTES + 1);
    tooLarge.set(JPEG_BYTES);
    expect(checkMediaFile(tooLarge)).toEqual({
      ok: false,
      code: "too_large",
      error: MEDIA_TOO_LARGE_MESSAGE,
    });
  });

  it("SVG đổi đuôi thành ảnh bị từ chối vì nội dung không phải ảnh", () => {
    const svg = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    );
    expect(checkMediaFile(svg)).toEqual({
      ok: false,
      code: "unsupported",
      error: MEDIA_UNSUPPORTED_MESSAGE,
    });
  });
});

describe("bắt buộc mô tả, nguồn, tác giả và giấy phép", () => {
  const valid = {
    alt: "Mặt trước đàn guitar",
    sourceUrl: "https://vidu.test/anh-guitar",
    author: "Nguyễn Văn A",
    license: "Ảnh nhà phân phối cho phép dùng",
  };

  it("nhận link http/https hoặc ảnh do tiệm tự chụp và tự cắt khoảng trắng", () => {
    const parsed = mediaMetadataSchema.parse({
      alt: `  ${valid.alt}  `,
      sourceUrl: `  ${valid.sourceUrl}  `,
      author: ` ${valid.author} `,
      license: ` ${valid.license} `,
    });
    expect(parsed).toEqual(valid);

    expect(
      mediaMetadataSchema.safeParse({
        ...valid,
        sourceUrl: SELF_SHOT_SOURCE,
        author: SELF_SHOT_AUTHOR,
        license: SELF_SHOT_LICENSE,
      }).success,
    ).toBe(true);
  });

  it("từ chối khi thiếu bất kỳ trường bắt buộc nào", () => {
    for (const field of ["alt", "sourceUrl", "author", "license"] as const) {
      const res = mediaMetadataSchema.safeParse({ ...valid, [field]: "   " });
      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.error.issues.some((issue) => issue.path[0] === field)).toBe(
          true,
        );
      }
    }
  });

  it("từ chối link nguồn không phải http/https", () => {
    for (const bad of [
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "ftp://vidu.test/anh.jpg",
      "anh-tu-lay-tren-mang",
    ]) {
      expect(
        mediaMetadataSchema.safeParse({ ...valid, sourceUrl: bad }).success,
      ).toBe(false);
    }
  });
});

describe("tên file và đường dẫn trên Storage", () => {
  it("server tự sinh tên ngẫu nhiên theo loại đã nhận dạng", () => {
    const first = mediaStoragePath(SAMPLE_PROD, "png");
    const second = mediaStoragePath(SAMPLE_PROD, "png");
    expect(first).toMatch(
      new RegExp(`^${SAMPLE_PROD}/[0-9a-f-]{36}\\.png$`),
    );
    expect(second).toMatch(
      new RegExp(`^${SAMPLE_PROD}/[0-9a-f-]{36}\\.png$`),
    );
    expect(first).not.toBe(second);
    expect(first).not.toContain("..");
    expect(first).not.toContain(" ");
  });

  it("lấy lại đường dẫn object từ URL công khai", () => {
    const path = `${SAMPLE_PROD}/22222222-2222-4222-8222-222222222222.webp`;
    const url = `http://127.0.0.1:54321/storage/v1/object/public/san-pham/${path}`;
    expect(mediaPathFromPublicUrl(url)).toBe(path);
    expect(
      mediaPathFromPublicUrl(
        `https://vidu.supabase.co/storage/v1/object/public/san-pham/${path}?t=1`,
      ),
    ).toBe(path);
    expect(mediaPathFromPublicUrl("https://vidu.test/anh.webp")).toBeNull();
  });
});

describe("chặn người không có quyền trước khi chạm service role", () => {
  const input = {
    bytes: JPEG_BYTES,
    metadata: {
      alt: "Mô tả",
      sourceUrl: SELF_SHOT_SOURCE,
      author: SELF_SHOT_AUTHOR,
      license: SELF_SHOT_LICENSE,
    },
  };

  it.each([
    ["chưa đăng nhập", mockAuth(null), "unauthenticated"],
    [
      "khách",
      mockAuth({ id: "u1", email: "khach@vidu.test" }, "khach"),
      "forbidden",
    ],
  ] as const)(
    "từ chối %s trên toàn bộ hàm media",
    async (_label, client, reason) => {
      const getService = vi.fn();

      const calls = [
        () => uploadAdminMedia(client, getService, SAMPLE_PROD, input),
        () => listAdminProductMedia(client, getService, SAMPLE_PROD),
        () => deleteAdminMedia(client, getService, SAMPLE_PROD, SAMPLE_MEDIA),
        () =>
          moveAdminMedia(
            client,
            getService,
            SAMPLE_PROD,
            SAMPLE_MEDIA,
            "up",
          ),
      ];

      for (const run of calls) {
        await expect(run()).rejects.toSatisfy(
          (err) => err instanceof AdminAccessError && err.reason === reason,
        );
      }
      expect(getService).not.toHaveBeenCalled();
    },
  );

  it("kiểm file và dữ liệu bắt buộc trước khi tạo service client", async () => {
    const admin = mockAuth(
      { id: "u2", email: "chu@vidu.test" },
      "chu_tiem",
    );
    const getService = vi.fn();

    const badFile = await uploadAdminMedia(admin, getService, SAMPLE_PROD, {
      bytes: new TextEncoder().encode("<svg/>"),
      metadata: input.metadata,
    });
    expect(badFile).toMatchObject({
      ok: false,
      fieldErrors: { file: MEDIA_UNSUPPORTED_MESSAGE },
    });

    const missingMeta = await uploadAdminMedia(admin, getService, SAMPLE_PROD, {
      bytes: JPEG_BYTES,
      metadata: { alt: "", sourceUrl: "", author: "", license: "" },
    });
    expect(missingMeta.ok).toBe(false);
    if (!missingMeta.ok) {
      expect(missingMeta.fieldErrors?.alt).toBeDefined();
      expect(missingMeta.fieldErrors?.sourceUrl).toBeDefined();
      expect(missingMeta.fieldErrors?.author).toBeDefined();
      expect(missingMeta.fieldErrors?.license).toBeDefined();
    }

    expect(getService).not.toHaveBeenCalled();
  });
});
