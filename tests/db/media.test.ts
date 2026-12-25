import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  deleteMediaAction,
  deleteProductAction,
  moveMediaAction,
  uploadMediaAction,
} from "@/app/admin/san-pham/actions";
import { AdminAccessError } from "@/lib/admin";
import { createAdminProduct } from "@/lib/admin-products";
import type { Database } from "@/lib/database.types";
import {
  deleteAdminMedia,
  listAdminProductMedia,
  MAX_MEDIA_BYTES,
  MEDIA_ALLOWED_MIME_TYPES,
  MEDIA_BUCKET,
  MEDIA_NOT_FOUND_MESSAGE,
  MEDIA_PRODUCT_NOT_FOUND_MESSAGE,
  MEDIA_TOO_LARGE_MESSAGE,
  MEDIA_UNSUPPORTED_MESSAGE,
  mediaPathFromPublicUrl,
  SELF_SHOT_AUTHOR,
  SELF_SHOT_LICENSE,
  SELF_SHOT_SOURCE,
  type MediaFormState,
} from "@/lib/media";

let activeServerClient: SupabaseClient<Database> | null = null;
let serviceClient: SupabaseClient<Database> | null = null;
const serviceFactoryCalls = vi.hoisted(() => ({ count: 0 }));
const redirectMock = vi.hoisted(() =>
  vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
);

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: async () => activeServerClient,
  createServiceSupabaseClient: () => {
    serviceFactoryCalls.count += 1;
    if (!serviceClient) {
      throw new Error("Thiếu service client");
    }
    return serviceClient;
  },
}));

function readStatusEnv(): Record<string, string> {
  const output = execSync("npx supabase status -o env", { encoding: "utf8" });
  const values: Record<string, string> = {};
  for (const line of output.split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line);
    if (match) {
      values[match[1]] = match[2].replace(/^"|"$/g, "");
    }
  }
  return values;
}

function localEnv() {
  const status =
    process.env.API_URL && process.env.ANON_KEY && process.env.SERVICE_ROLE_KEY
      ? {}
      : readStatusEnv();
  const get = (key: "API_URL" | "ANON_KEY" | "SERVICE_ROLE_KEY") =>
    (process.env[key] ?? (status as Record<string, string>)[key] ?? "").replace(
      /^"|"$/g,
      "",
    );
  const apiUrl = get("API_URL");
  const anonKey = get("ANON_KEY");
  const serviceRoleKey = get("SERVICE_ROLE_KEY");
  if (!apiUrl || !anonKey || !serviceRoleKey) {
    throw new Error("Thiếu env Supabase local");
  }
  return { apiUrl, anonKey, serviceRoleKey };
}

const TEST_PASSWORD = "matkhau123";

function makeAuthClient(): SupabaseClient<Database> {
  const values = new Map<string, string>();
  return createClient<Database>(apiUrl, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storage: {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => {
          values.set(key, value);
        },
        removeItem: (key) => {
          values.delete(key);
        },
      },
    },
  });
}

const JPEG_BYTES = Uint8Array.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);
const PNG_BYTES = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const MP3_BYTES = Uint8Array.from([
  0x49, 0x44, 0x33, 0x04, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xff, 0xfb,
]);
const SVG_BYTES = new TextEncoder().encode(
  '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
);

let apiUrl = "";
let anonKey = "";
let suffix = "";
let categoryId = "";
let owner: { userId: string; client: SupabaseClient<Database> };
let customer: { userId: string; client: SupabaseClient<Database> };
const createdUserIds: string[] = [];
const createdProductIds: string[] = [];

function idleMediaState(): MediaFormState {
  return { status: "idle", resetKey: 0 };
}

function makeUploadForm(options: {
  file?: File;
  alt?: string;
  sourceUrl?: string;
  author?: string;
  license?: string;
}): FormData {
  const fd = new FormData();
  if (options.file) fd.set("file", options.file);
  fd.set("alt", options.alt ?? "");
  fd.set("sourceUrl", options.sourceUrl ?? "");
  fd.set("author", options.author ?? "");
  fd.set("license", options.license ?? "");
  return fd;
}

function validMetadata() {
  return {
    alt: "Mặt trước đàn guitar",
    sourceUrl: `https://vidu.test/anh-${suffix}`,
    author: "Tác giả thử",
    license: "Ảnh nhà phân phối cho phép dùng",
  };
}

function validUploadForm(): FormData {
  return makeUploadForm({
    file: new File([JPEG_BYTES], "anh.jpg", { type: "image/jpeg" }),
    ...validMetadata(),
  });
}

async function createUser(role: "khach" | "nhan_vien" | "chu_tiem") {
  const email = `t42-${role}-${randomUUID().slice(0, 8)}@vidu.test`;
  const client = makeAuthClient();
  const { data, error } = await client.auth.signUp({
    email,
    password: TEST_PASSWORD,
  });
  expect(error).toBeNull();
  const userId = data.user!.id;
  createdUserIds.push(userId);
  if (role !== "khach") {
    const { error: roleError } = await serviceClient!
      .from("profiles")
      .update({ role })
      .eq("id", userId);
    expect(roleError).toBeNull();
  }
  return { userId, client };
}

async function createTestProduct(
  client: SupabaseClient<Database>,
  name: string,
): Promise<string> {
  const res = await createAdminProduct(client, () => serviceClient!, {
    name: `${name} ${suffix}`,
    slug: `t42-${randomUUID().slice(0, 8)}`,
    categoryId,
    price: 1_200_000,
    status: "draft",
  });
  expect(res.ok).toBe(true);
  if (!res.ok || !res.id) {
    throw new Error("Không tạo được sản phẩm thử");
  }
  createdProductIds.push(res.id);
  return res.id;
}

async function storageFileNames(productId: string): Promise<string[]> {
  const { data, error } = await serviceClient!.storage
    .from(MEDIA_BUCKET)
    .list(productId);
  if (error) {
    throw new Error(error.message);
  }
  return (data ?? []).map((entry) => entry.name).sort();
}

beforeAll(async () => {
  const env = localEnv();
  apiUrl = env.apiUrl;
  anonKey = env.anonKey;
  suffix = randomUUID().slice(0, 8);
  serviceClient = createClient<Database>(apiUrl, env.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: cat, error: catError } = await serviceClient
    .from("categories")
    .insert({ name: `Danh mục T42 ${suffix}`, slug: `dm-t42-${suffix}` })
    .select("id")
    .single();
  expect(catError).toBeNull();
  categoryId = cat!.id;

  owner = await createUser("chu_tiem");
  customer = await createUser("khach");
});

afterAll(async () => {
  if (serviceClient) {
    const storage = serviceClient.storage.from(MEDIA_BUCKET);
    for (const productId of createdProductIds) {
      const { data: rows } = await serviceClient
        .from("media")
        .select("url")
        .eq("product_id", productId);
      const paths = (rows ?? [])
        .map((row) => mediaPathFromPublicUrl(row.url))
        .filter((path): path is string => path !== null);
      const names = await storageFileNames(productId).catch(() => []);
      for (const name of names) paths.push(`${productId}/${name}`);
      if (paths.length > 0) {
        await storage.remove([...new Set(paths)]);
      }
      await serviceClient.from("products").delete().eq("id", productId);
    }
    if (categoryId) {
      await serviceClient.from("categories").delete().eq("id", categoryId);
    }
    for (const id of createdUserIds) {
      await serviceClient.auth.admin.deleteUser(id);
    }
  }
});

describe("bucket san-pham", () => {
  it("công khai đọc, giới hạn 4 MB và chỉ cho 4 loại file", async () => {
    const { data: bucket, error } = await serviceClient!.storage.getBucket(
      MEDIA_BUCKET,
    );
    expect(error).toBeNull();
    expect(bucket).toMatchObject({
      id: MEDIA_BUCKET,
      name: MEDIA_BUCKET,
      public: true,
      file_size_limit: MAX_MEDIA_BYTES,
    });
    expect([...(bucket?.allowed_mime_types ?? [])].sort()).toEqual(
      [...MEDIA_ALLOWED_MIME_TYPES].sort(),
    );
  });

  it("bucket từ chối SVG và file quá 4 MB ngay ở Storage", async () => {
    const storage = serviceClient!.storage.from(MEDIA_BUCKET);
    const prefix = `bucket-${suffix}`;

    const svgUpload = await storage.upload(
      `${prefix}/anh.svg`,
      SVG_BYTES,
      { contentType: "image/svg+xml" },
    );
    expect(svgUpload.error).not.toBeNull();

    const big = new Uint8Array(MAX_MEDIA_BYTES + 1);
    big.set(JPEG_BYTES);
    const bigUpload = await storage.upload(
      `${prefix}/qua-co.jpg`,
      big,
      { contentType: "image/jpeg" },
    );
    expect(bigUpload.error).not.toBeNull();

    const { data: names } = await storage.list(prefix);
    expect(names ?? []).toEqual([]);
    await storage.remove([`${prefix}/anh.svg`, `${prefix}/qua-co.jpg`]);
  });
});

describe("phân quyền media", () => {
  it("khách và người chưa đăng nhập gọi thẳng server action đều bị từ chối", async () => {
    const fakeProduct = randomUUID();
    const fakeMedia = randomUUID();
    const unauthenticated = makeAuthClient();

    for (const [client, reason] of [
      [unauthenticated, "unauthenticated"],
      [customer.client, "forbidden"],
    ] as const) {
      activeServerClient = client;
      serviceFactoryCalls.count = 0;

      const actions = [
        () =>
          uploadMediaAction(
            fakeProduct,
            idleMediaState(),
            validUploadForm(),
          ),
        () => deleteMediaAction(fakeProduct, fakeMedia),
        () => moveMediaAction(fakeProduct, fakeMedia, "up"),
      ];

      for (const run of actions) {
        await expect(run()).rejects.toSatisfy(
          (err) => err instanceof AdminAccessError && err.reason === reason,
        );
      }
      expect(serviceFactoryCalls.count).toBe(0);
    }
  });

  it("khách và người chưa đăng nhập không tải lên, xóa hay liệt kê được khi gọi thẳng Storage", async () => {
    activeServerClient = owner.client;
    const productId = await createTestProduct(owner.client, "Sản phẩm phân quyền");
    const uploaded = await uploadMediaAction(
      productId,
      idleMediaState(),
      validUploadForm(),
    );
    expect(uploaded.status).toBe("success");

    const { data: row, error: rowError } = await serviceClient!
      .from("media")
      .select("id, url")
      .eq("product_id", productId)
      .single();
    expect(rowError).toBeNull();
    const path = mediaPathFromPublicUrl(row!.url);
    expect(path).not.toBeNull();
    const fileName = path!.split("/")[1];

    const unauthenticated = makeAuthClient();
    for (const [client, label] of [
      [unauthenticated, "chưa đăng nhập"],
      [customer.client, "khách"],
    ] as const) {
      const storage = client.storage.from(MEDIA_BUCKET);

      const uploadAttempt = await storage.upload(
        `${productId}/${randomUUID()}.jpg`,
        JPEG_BYTES,
        { contentType: "image/jpeg" },
      );
      expect(uploadAttempt.error, `${label} tải lên`).not.toBeNull();

      const removeAttempt = await storage.remove([path!]);
      // Storage API có thể trả lỗi hoặc trả danh sách rỗng; điều quan trọng là file còn nguyên.
      expect(
        removeAttempt.error !== null ||
          (removeAttempt.data ?? []).length === 0,
        `${label} xóa file`,
      ).toBe(true);

      const listAttempt = await storage.list(productId);
      expect(listAttempt.data ?? [], `${label} liệt kê kho`).toEqual([]);

      const stillPublic = await fetch(row!.url);
      expect(stillPublic.status, `${label} xem file`).toBe(200);

      const { data: rows } = await serviceClient!
        .from("media")
        .select("id")
        .eq("product_id", productId);
      expect(rows?.length).toBe(1);
    }

    expect(await storageFileNames(productId)).toEqual([fileName]);
  });
});

describe("tải lên, xem công khai, đổi thứ tự và xóa media", () => {
  it("từ chối file đổi đuôi, file quá cỡ và thiếu thông tin bắt buộc", async () => {
    activeServerClient = owner.client;
    const productId = await createTestProduct(owner.client, "Kiểm file");

    const fakeImage = new File([SVG_BYTES], "anh.jpg", {
      type: "image/jpeg",
    });
    const fakeRes = await uploadMediaAction(
      productId,
      { status: "idle", resetKey: 3 },
      makeUploadForm({
        file: fakeImage,
        alt: "Ảnh giả",
        sourceUrl: "https://vidu.test/nguon",
        author: "Tác giả",
        license: "Giấy phép",
      }),
    );
    expect(fakeRes.status).toBe("error");
    expect(fakeRes.fieldErrors?.file).toBe(MEDIA_UNSUPPORTED_MESSAGE);
    expect(fakeRes.resetKey).toBe(3);
    expect(fakeRes.values).toEqual({
      alt: "Ảnh giả",
      sourceUrl: "https://vidu.test/nguon",
      author: "Tác giả",
      license: "Giấy phép",
    });

    const bigBytes = new Uint8Array(MAX_MEDIA_BYTES + 1);
    bigBytes.set(JPEG_BYTES);
    const bigRes = await uploadMediaAction(
      productId,
      idleMediaState(),
      makeUploadForm({
        file: new File([bigBytes], "to.jpg", { type: "image/jpeg" }),
        ...validMetadata(),
      }),
    );
    expect(bigRes.status).toBe("error");
    expect(bigRes.fieldErrors?.file).toBe(MEDIA_TOO_LARGE_MESSAGE);

    const missingRes = await uploadMediaAction(
      productId,
      idleMediaState(),
      makeUploadForm({
        file: new File([JPEG_BYTES], "anh.jpg", { type: "image/jpeg" }),
        alt: "",
        sourceUrl: "",
        author: "",
        license: "",
      }),
    );
    expect(missingRes.status).toBe("error");
    expect(missingRes.fieldErrors?.alt).toBeDefined();
    expect(missingRes.fieldErrors?.sourceUrl).toBeDefined();
    expect(missingRes.fieldErrors?.author).toBeDefined();
    expect(missingRes.fieldErrors?.license).toBeDefined();

    const { data: rows } = await serviceClient!
      .from("media")
      .select("id")
      .eq("product_id", productId);
    expect(rows ?? []).toEqual([]);
    expect(await storageFileNames(productId)).toEqual([]);
  });

  it("lưu theo nội dung file, xem công khai, đổi thứ tự, xóa file và dọn khi xóa sản phẩm", async () => {
    activeServerClient = owner.client;
    const productId = await createTestProduct(owner.client, "Media đầy đủ");

    const firstRes = await uploadMediaAction(
      productId,
      idleMediaState(),
      makeUploadForm({
        file: new File([PNG_BYTES], "am-thanh.mp3", {
          type: "audio/mpeg",
        }),
        alt: "  Mặt trước  ",
        sourceUrl: "https://vidu.test/anh-mat-truoc",
        author: "Tác giả A",
        license: "CC BY 4.0",
      }),
    );
    expect(firstRes).toEqual({
      status: "success",
      message: "Đã tải lên.",
      resetKey: 1,
    });

    const secondRes = await uploadMediaAction(
      productId,
      { status: "idle", resetKey: 1 },
      makeUploadForm({
        file: new File([MP3_BYTES], "anh.png", { type: "image/png" }),
        alt: "Tiếng đàn thử",
        sourceUrl: SELF_SHOT_SOURCE,
        author: SELF_SHOT_AUTHOR,
        license: SELF_SHOT_LICENSE,
      }),
    );
    expect(secondRes.status).toBe("success");
    expect(secondRes.resetKey).toBe(2);

    const thirdRes = await uploadMediaAction(
      productId,
      { status: "idle", resetKey: 2 },
      makeUploadForm({
        file: new File([JPEG_BYTES], "anh.png", { type: "image/png" }),
        alt: "Ảnh thứ ba",
        sourceUrl: "https://vidu.test/anh-thu-ba",
        author: "Tác giả B",
        license: "Ảnh nhà phân phối cho phép",
      }),
    );
    expect(thirdRes.status).toBe("success");

    const list = await listAdminProductMedia(
      owner.client,
      () => serviceClient!,
      productId,
    );
    expect(list.ok).toBe(true);
    if (!list.ok) return;
    expect(list.items).toHaveLength(3);

    const [first, second, third] = list.items;
    expect(first).toMatchObject({
      kind: "image",
      alt: "Mặt trước",
      sourceUrl: "https://vidu.test/anh-mat-truoc",
      author: "Tác giả A",
      license: "CC BY 4.0",
      sortOrder: 0,
    });
    expect(second).toMatchObject({
      kind: "audio",
      alt: "Tiếng đàn thử",
      sourceUrl: SELF_SHOT_SOURCE,
      author: SELF_SHOT_AUTHOR,
      license: SELF_SHOT_LICENSE,
      sortOrder: 1,
    });
    expect(third).toMatchObject({
      kind: "image",
      alt: "Ảnh thứ ba",
      sortOrder: 2,
    });

    const firstPath = mediaPathFromPublicUrl(first.url);
    const secondPath = mediaPathFromPublicUrl(second.url);
    const thirdPath = mediaPathFromPublicUrl(third.url);
    expect(firstPath).toMatch(new RegExp(`^${productId}/[0-9a-f-]{36}\\.png$`));
    expect(secondPath).toMatch(new RegExp(`^${productId}/[0-9a-f-]{36}\\.mp3$`));
    expect(thirdPath).toMatch(new RegExp(`^${productId}/[0-9a-f-]{36}\\.jpg$`));

    const publicRes = await fetch(first.url);
    expect(publicRes.status).toBe(200);
    expect(new Uint8Array(await publicRes.arrayBuffer())).toEqual(PNG_BYTES);

    // Đổi thứ tự: [1, 2, 3] -> [1, 3, 2] -> [3, 1, 2].
    const upRes = await moveMediaAction(productId, third.id, "up");
    expect(upRes).toEqual({ ok: true, id: third.id });
    const downRes = await moveMediaAction(productId, first.id, "down");
    expect(downRes).toEqual({ ok: true, id: first.id });

    const reordered = await listAdminProductMedia(
      owner.client,
      () => serviceClient!,
      productId,
    );
    expect(reordered.ok).toBe(true);
    if (reordered.ok) {
      expect(reordered.items.map((item) => item.id)).toEqual([
        third.id,
        first.id,
        second.id,
      ]);
      expect(reordered.items.map((item) => item.sortOrder)).toEqual([0, 1, 2]);
    }

    // Ở đầu/cuối thì giữ nguyên; hướng sai hoặc id lạ bị từ chối.
    expect(await moveMediaAction(productId, third.id, "up")).toEqual({
      ok: true,
      id: third.id,
    });
    expect(await moveMediaAction(productId, second.id, "down")).toEqual({
      ok: true,
      id: second.id,
    });
    expect(
      await moveMediaAction(productId, second.id, "left" as never),
    ).toMatchObject({ ok: false });
    expect(
      await moveMediaAction(productId, randomUUID(), "up"),
    ).toEqual({ ok: false, error: MEDIA_NOT_FOUND_MESSAGE });

    // Xóa media: mất cả dòng lẫn file, không xóa nhầm qua sản phẩm khác.
    expect(
      await deleteAdminMedia(
        owner.client,
        () => serviceClient!,
        randomUUID(),
        first.id,
      ),
    ).toEqual({ ok: false, error: MEDIA_NOT_FOUND_MESSAGE });
    expect((await fetch(first.url)).status).toBe(200);

    const deleteRes = await deleteMediaAction(productId, first.id);
    expect(deleteRes).toEqual({ ok: true, id: first.id });
    const { data: deletedRows } = await serviceClient!
      .from("media")
      .select("id")
      .eq("id", first.id);
    expect(deletedRows ?? []).toEqual([]);
    expect((await fetch(first.url)).status).not.toBe(200);
    expect(await deleteMediaAction(productId, first.id)).toEqual({
      ok: false,
      error: MEDIA_NOT_FOUND_MESSAGE,
    });

    // Xóa sản phẩm: dọn nốt các file còn lại trên Storage.
    const filesBeforeDelete = await storageFileNames(productId);
    expect(filesBeforeDelete).toHaveLength(2);

    await expect(deleteProductAction(productId)).rejects.toThrow(
      "REDIRECT:/admin/san-pham?da-xoa=1",
    );

    const { data: remainingProduct } = await serviceClient!
      .from("products")
      .select("id")
      .eq("id", productId);
    expect(remainingProduct ?? []).toEqual([]);
    const { data: remainingMedia } = await serviceClient!
      .from("media")
      .select("id")
      .eq("product_id", productId);
    expect(remainingMedia ?? []).toEqual([]);
    expect(await storageFileNames(productId)).toEqual([]);
    expect((await fetch(second.url)).status).not.toBe(200);
    expect((await fetch(third.url)).status).not.toBe(200);
  });
});

describe("dọn file vừa tải khi ghi bảng media lỗi", () => {
  it("sản phẩm không tồn tại làm insert lỗi và file vừa tải bị xóa khỏi kho", async () => {
    activeServerClient = owner.client;
    const missingProductId = randomUUID();

    const state = await uploadMediaAction(
      missingProductId,
      idleMediaState(),
      validUploadForm(),
    );
    expect(state.status).toBe("error");
    expect(state.message).toBe(MEDIA_PRODUCT_NOT_FOUND_MESSAGE);
    // Dữ liệu người dùng đã gõ vẫn còn để thử lại.
    expect(state.values).toEqual(validMetadata());

    expect(await storageFileNames(missingProductId)).toEqual([]);
    const { data: rows } = await serviceClient!
      .from("media")
      .select("id")
      .eq("product_id", missingProductId);
    expect(rows ?? []).toEqual([]);
  });
});
