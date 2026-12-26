import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildPaymentLinkSignaturePayload,
  buildWebhookSignaturePayload,
  cancelPayosPaymentLink,
  createPayosPaymentLink,
  getPayosPaymentLink,
  isPayosConfigured,
  PAYOS_API_BASE_URL,
  PAYOS_CONNECTION_ERROR_MESSAGE,
  PAYOS_DESCRIPTION_MAX_LENGTH,
  PAYOS_DESCRIPTION_PREFIX,
  PAYOS_INVALID_RESPONSE_MESSAGE,
  PAYOS_NOT_CONFIGURED_MESSAGE,
  PAYOS_RESPONSE_ERROR_MESSAGE,
  PAYOS_TIMEOUT_MESSAGE,
  PAYOS_TIMEOUT_MS,
  signPayosWebhookData,
  signPaymentLinkInput,
  verifyPayosWebhookSignature,
  vietnamDateTimeToUtcIso,
  type CreatePayosPaymentLinkInput,
} from "@/lib/payos";

vi.mock("@/lib/supabase/server", () => ({
  createServiceSupabaseClient: vi.fn(),
}));

const SAMPLE_CHECKSUM_KEY =
  "1a54716c8f0efb2744fb28b6e38b25da7f67a925d98bc1c18bd8faaecadd7675";
const SAMPLE_SIGNATURE =
  "412e915d2871504ed31be63c8f62a149a4410d34c4c42affc9006ef9917eaa03";

const PAYOS_ENV_KEYS = [
  "PAYOS_CLIENT_ID",
  "PAYOS_API_KEY",
  "PAYOS_CHECKSUM_KEY",
] as const;

function sampleWebhookData(): Record<string, unknown> {
  return {
    orderCode: 123,
    amount: 3000,
    description: "VQRIO123",
    accountNumber: "12345678",
    reference: "TF230204212323",
    transactionDateTime: "2023-02-04 18:25:00",
    currency: "VND",
    paymentLinkId: "124c33293c43417ab7879e14c8d9eb18",
    code: "00",
    desc: "Thành công",
    counterAccountBankId: "",
    counterAccountBankName: "",
    counterAccountName: "",
    counterAccountNumber: "",
    virtualAccountName: "",
    virtualAccountNumber: "",
  };
}

function linkInput(
  overrides: Partial<CreatePayosPaymentLinkInput> = {},
): CreatePayosPaymentLinkInput {
  return {
    orderCode: 100123,
    amount: 400_000,
    description: "BS100123",
    cancelUrl: "https://bittersweet.test/thanh-toan/BS100123?huy=1",
    returnUrl: "https://bittersweet.test/thanh-toan/BS100123",
    expiredAt: 1_797_000_000,
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function mockLinkResponse(overrides: Record<string, unknown> = {}) {
  return jsonResponse({
    code: "00",
    desc: "success",
    success: true,
    data: {
      paymentLinkId: "pl-100123",
      checkoutUrl: "https://pay.payos.vn/web/pl-100123",
      qrCode: "qr-data-100123",
      status: "PENDING",
      extra: "ignored",
      ...overrides,
    },
  });
}

let savedEnv: Record<string, string | undefined> = {};

beforeEach(() => {
  savedEnv = {};
  for (const key of PAYOS_ENV_KEYS) {
    savedEnv[key] = process.env[key];
  }
  process.env.PAYOS_CLIENT_ID = "client-test";
  process.env.PAYOS_API_KEY = "api-test";
  process.env.PAYOS_CHECKSUM_KEY = SAMPLE_CHECKSUM_KEY;
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.reject(new Error("Không được gọi mạng trong unit test"))),
  );
});

afterEach(() => {
  for (const key of PAYOS_ENV_KEYS) {
    if (savedEnv[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = savedEnv[key];
    }
  }
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("chữ ký payOS", () => {
  it("chữ ký webhook mẫu của tài liệu payOS ra đúng hash", () => {
    const data = sampleWebhookData();
    expect(PAYOS_API_BASE_URL).toBe("https://api-merchant.payos.vn");
    expect(signPayosWebhookData(data, SAMPLE_CHECKSUM_KEY)).toBe(
      SAMPLE_SIGNATURE,
    );
    expect(verifyPayosWebhookSignature(data, SAMPLE_SIGNATURE)).toBe(true);
    expect(
      verifyPayosWebhookSignature(data, SAMPLE_SIGNATURE, SAMPLE_CHECKSUM_KEY),
    ).toBe(true);
  });

  it("sai chữ ký hoặc sửa một số trong data thì bị từ chối", () => {
    const data = sampleWebhookData();
    const wrongSignature = `${SAMPLE_SIGNATURE.slice(0, -1)}0`;
    expect(wrongSignature).not.toBe(SAMPLE_SIGNATURE);
    expect(verifyPayosWebhookSignature(data, wrongSignature)).toBe(false);
    expect(verifyPayosWebhookSignature(data, "")).toBe(false);
    expect(verifyPayosWebhookSignature(data, SAMPLE_SIGNATURE.slice(1))).toBe(
      false,
    );

    const changedAmount = { ...data, amount: 3001 };
    expect(verifyPayosWebhookSignature(changedAmount, SAMPLE_SIGNATURE)).toBe(
      false,
    );

    const changedCode = { ...data, code: "00 " };
    expect(verifyPayosWebhookSignature(changedCode, SAMPLE_SIGNATURE)).toBe(
      false,
    );

    const valid = signPayosWebhookData(changedAmount, SAMPLE_CHECKSUM_KEY);
    expect(verifyPayosWebhookSignature(changedAmount, valid)).toBe(true);
  });

  it("chỉ ký data, khóa sắp alphabet, null/undefined thành rỗng, không URL-encode", () => {
    const payload = buildWebhookSignaturePayload({
      z: null,
      a: "x y&z=1",
      m: undefined,
      b: 0,
      c: false,
    });
    expect(payload).toBe("a=x y&z=1&b=0&c=false&m=&z=");

    const data = { orderCode: 5, extraNewField: "trường mới", note: null };
    const signature = signPayosWebhookData(data, SAMPLE_CHECKSUM_KEY);
    const expected = createHmac("sha256", SAMPLE_CHECKSUM_KEY)
      .update("extraNewField=trường mới&note=&orderCode=5")
      .digest("hex");
    expect(signature).toBe(expected);
    expect(verifyPayosWebhookSignature(data, signature)).toBe(true);
    expect(
      verifyPayosWebhookSignature(
        { ...data, extraNewField: "khác" },
        signature,
      ),
    ).toBe(false);
  });

  it("chữ ký tạo link ký đúng 5 trường theo thứ tự alphabet", () => {
    const input = linkInput();
    const payload = buildPaymentLinkSignaturePayload(input);
    expect(payload).toBe(
      "amount=400000&cancelUrl=https://bittersweet.test/thanh-toan/BS100123?huy=1&description=BS100123&orderCode=100123&returnUrl=https://bittersweet.test/thanh-toan/BS100123",
    );
    expect(signPaymentLinkInput(input, SAMPLE_CHECKSUM_KEY)).toBe(
      createHmac("sha256", SAMPLE_CHECKSUM_KEY).update(payload).digest("hex"),
    );
    expect(PAYOS_DESCRIPTION_PREFIX).toBe("BS");
    expect(PAYOS_DESCRIPTION_MAX_LENGTH).toBe(9);
  });

  it("thiếu khóa payOS thì báo chưa cấu hình và không kiểm được chữ ký", () => {
    expect(isPayosConfigured()).toBe(true);

    for (const key of PAYOS_ENV_KEYS) {
      const saved = process.env[key];
      process.env[key] = "";
      expect(isPayosConfigured()).toBe(false);
      process.env[key] = "   ";
      expect(isPayosConfigured()).toBe(false);
      process.env[key] = saved;
    }

    const data = sampleWebhookData();
    expect(verifyPayosWebhookSignature(data, SAMPLE_SIGNATURE, undefined)).toBe(
      true,
    );
    delete process.env.PAYOS_CHECKSUM_KEY;
    expect(verifyPayosWebhookSignature(data, SAMPLE_SIGNATURE)).toBe(false);
    expect(
      verifyPayosWebhookSignature(data, SAMPLE_SIGNATURE, SAMPLE_CHECKSUM_KEY),
    ).toBe(true);
  });

  it("transactionDateTime giờ Việt Nam đổi sang UTC", () => {
    expect(vietnamDateTimeToUtcIso("2023-02-04 18:25:00")).toBe(
      "2023-02-04T11:25:00.000Z",
    );
    expect(vietnamDateTimeToUtcIso("2026-12-26 01:30:15")).toBe(
      "2026-12-25T18:30:15.000Z",
    );
    expect(vietnamDateTimeToUtcIso("2023-02-04T18:25:00")).toBe(
      "2023-02-04T11:25:00.000Z",
    );
    expect(vietnamDateTimeToUtcIso("2023-02-30 10:00:00")).toBeNull();
    expect(vietnamDateTimeToUtcIso("2023-13-01 10:00:00")).toBeNull();
    expect(vietnamDateTimeToUtcIso("2023-02-04 25:00:00")).toBeNull();
    expect(vietnamDateTimeToUtcIso("2023-02-04")).toBeNull();
  });
});

describe("gọi API payOS bằng fetch có timeout 10 giây", () => {
  it("tạo link gửi POST đúng dữ liệu, ký và đọc câu trả lời bằng Zod", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(mockLinkResponse());
    vi.stubGlobal("fetch", fetchMock);

    const input = linkInput();
    const result = await createPayosPaymentLink(input);
    expect(result).toEqual({
      ok: true,
      data: {
        paymentLinkId: "pl-100123",
        checkoutUrl: "https://pay.payos.vn/web/pl-100123",
        qrCode: "qr-data-100123",
      },
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${PAYOS_API_BASE_URL}/v2/payment-requests`);
    expect(init.method).toBe("POST");
    expect(init.cache).toBe("no-store");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.headers).toMatchObject({
      "content-type": "application/json",
      "x-client-id": "client-test",
      "x-api-key": "api-test",
    });
    const body = JSON.parse(String(init.body));
    expect(body).toEqual({
      ...input,
      signature: signPaymentLinkInput(input, SAMPLE_CHECKSUM_KEY),
    });
  });

  it("đọc link bằng GET và hủy link bằng POST /cancel", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockLinkResponse())
      .mockResolvedValueOnce(
        jsonResponse({
          code: "00",
          desc: "success",
          success: true,
          data: { id: "pl-100123", status: "CANCELLED" },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const got = await getPayosPaymentLink("pl/100123");
    expect(got.ok).toBe(true);
    const [getUrl, getInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(getUrl).toBe(
      `${PAYOS_API_BASE_URL}/v2/payment-requests/pl%2F100123`,
    );
    expect(getInit.method).toBe("GET");
    expect(getInit.body).toBeUndefined();

    const canceled = await cancelPayosPaymentLink("pl-100123", "Khách hủy");
    expect(canceled).toEqual({ ok: true, data: { status: "CANCELLED" } });
    const [cancelUrl, cancelInit] = fetchMock.mock.calls[1] as [
      string,
      RequestInit,
    ];
    expect(cancelUrl).toBe(
      `${PAYOS_API_BASE_URL}/v2/payment-requests/pl-100123/cancel`,
    );
    expect(cancelInit.method).toBe("POST");
    expect(JSON.parse(String(cancelInit.body))).toEqual({
      cancellationReason: "Khách hủy",
    });
  });

  it("payOS lỗi, phản hồi sai hoặc mất kết nối trả kết quả lỗi rõ ràng", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ code: "01", desc: "Sai số tiền", success: false, data: null }),
    );
    expect(await createPayosPaymentLink(linkInput())).toEqual({
      ok: false,
      code: "payos_error",
      error: PAYOS_RESPONSE_ERROR_MESSAGE,
    });

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ code: "00", desc: "success", success: true, data: null }, 500),
    );
    expect(await createPayosPaymentLink(linkInput())).toEqual({
      ok: false,
      code: "http",
      error: PAYOS_RESPONSE_ERROR_MESSAGE,
    });

    fetchMock.mockResolvedValueOnce(
      new Response("<html>lỗi</html>", { status: 200 }),
    );
    expect(await createPayosPaymentLink(linkInput())).toEqual({
      ok: false,
      code: "invalid_response",
      error: PAYOS_INVALID_RESPONSE_MESSAGE,
    });

    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        code: "00",
        desc: "success",
        success: true,
        data: { paymentLinkId: "pl-1", qrCode: "qr" },
      }),
    );
    expect(await createPayosPaymentLink(linkInput())).toEqual({
      ok: false,
      code: "invalid_response",
      error: PAYOS_INVALID_RESPONSE_MESSAGE,
    });

    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect(await createPayosPaymentLink(linkInput())).toEqual({
      ok: false,
      code: "network",
      error: PAYOS_CONNECTION_ERROR_MESSAGE,
    });

    fetchMock.mockRejectedValueOnce(
      new DOMException("The operation was aborted due to timeout", "TimeoutError"),
    );
    expect(await createPayosPaymentLink(linkInput())).toEqual({
      ok: false,
      code: "timeout",
      error: PAYOS_TIMEOUT_MESSAGE,
    });

    delete process.env.PAYOS_API_KEY;
    const beforeMissing = fetchMock.mock.calls.length;
    expect(await createPayosPaymentLink(linkInput())).toEqual({
      ok: false,
      code: "not_configured",
      error: PAYOS_NOT_CONFIGURED_MESSAGE,
    });
    expect(fetchMock).toHaveBeenCalledTimes(beforeMissing);
  });

  it("quá 10 giây thì hủy yêu cầu payOS và trả lỗi timeout", async () => {
    vi.useFakeTimers();
    expect(PAYOS_TIMEOUT_MS).toBe(10_000);

    let abortedSignal: AbortSignal | undefined;
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      abortedSignal = init?.signal ?? undefined;
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const pending = createPayosPaymentLink(linkInput());
    await vi.advanceTimersByTimeAsync(PAYOS_TIMEOUT_MS - 1);
    expect(abortedSignal?.aborted).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toEqual({
      ok: false,
      code: "timeout",
      error: PAYOS_TIMEOUT_MESSAGE,
    });
    expect(abortedSignal?.aborted).toBe(true);
  });
});
