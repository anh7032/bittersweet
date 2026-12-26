import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/webhooks/payos/route";
import { signPayosWebhookData } from "@/lib/payos";

const CHECKSUM_KEY =
  "1a54716c8f0efb2744fb28b6e38b25da7f67a925d98bc1c18bd8faaecadd7675";
const ORDER_ID = "11111111-1111-4111-8111-111111111111";

const PAYOS_ENV_KEYS = [
  "PAYOS_CLIENT_ID",
  "PAYOS_API_KEY",
  "PAYOS_CHECKSUM_KEY",
] as const;

type QueryResult = { data: unknown; error: { message: string } | null };
type MockService = ReturnType<typeof makeService>;

const state = vi.hoisted(() => ({
  service: null as unknown,
  factoryCalls: 0,
}));

vi.mock("@/lib/supabase/server", () => ({
  createServiceSupabaseClient: () => {
    state.factoryCalls += 1;
    if (!state.service) {
      throw new Error("Thiếu service client trong test");
    }
    return state.service;
  },
}));

const queueOrderConfirmation = vi.hoisted(() => vi.fn());
vi.mock("@/lib/email", () => ({ queueOrderConfirmation }));

function makeService(
  options: { order?: QueryResult; rpc?: QueryResult } = {},
) {
  const maybeSingle = vi.fn(
    async () => options.order ?? { data: null, error: null },
  );
  const eq = vi.fn(() => ({ maybeSingle }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  const rpc = vi.fn(async () => options.rpc ?? { data: null, error: null });
  return {
    client: { from, rpc },
    from,
    select,
    eq,
    maybeSingle,
    rpc,
  };
}

function useService(service: MockService) {
  state.service = service.client;
  return service;
}

function sampleData(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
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
    ...overrides,
  };
}

function signedPayload(
  data: Record<string, unknown> = sampleData(),
  key = CHECKSUM_KEY,
) {
  return {
    code: "00",
    desc: "success",
    success: true,
    data,
    signature: signPayosWebhookData(data, key),
  };
}

function webhookRequest(body: unknown, raw = false): Request {
  return new Request("http://127.0.0.1:3000/api/webhooks/payos", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: raw ? String(body) : JSON.stringify(body),
  });
}

const PAID_RESULT = {
  duplicate: false,
  order_id: ORDER_ID,
  from_status: "cho_thanh_toan",
  to_status: "da_xac_nhan",
  amount: 3000,
  paid_at: "2023-02-04T11:25:00.000Z",
};

let savedEnv: Record<string, string | undefined> = {};

beforeEach(() => {
  savedEnv = {};
  for (const key of PAYOS_ENV_KEYS) {
    savedEnv[key] = process.env[key];
  }
  process.env.PAYOS_CLIENT_ID = "client-test";
  process.env.PAYOS_API_KEY = "api-test";
  process.env.PAYOS_CHECKSUM_KEY = CHECKSUM_KEY;
  state.service = null;
  state.factoryCalls = 0;
  vi.clearAllMocks();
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
  vi.restoreAllMocks();
});

describe("POST /api/webhooks/payos: chặn trước khi đụng database", () => {
  it("chưa cấu hình khóa payOS: 503 và không tạo service client", async () => {
    for (const missingKey of PAYOS_ENV_KEYS) {
      delete process.env[missingKey];

      const response = await POST(webhookRequest(signedPayload()));
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({
        ok: false,
        error: "not_configured",
      });
    }

    expect(state.factoryCalls).toBe(0);
  });

  it("JSON hỏng hoặc không phải object: 400, không gọi database", async () => {
    for (const [body, error] of [
      ["{", "invalid_json"],
      ["", "invalid_json"],
      ["[]", "invalid_payload"],
      ["null", "invalid_payload"],
      ['"chuỗi"', "invalid_payload"],
      ["123", "invalid_payload"],
    ] as const) {
      const response = await POST(webhookRequest(body, true));
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        ok: false,
        error,
      });
    }
    expect(state.factoryCalls).toBe(0);
  });

  it("thiếu chữ ký, sai chữ ký hoặc sửa dữ liệu sau khi ký: 401, không đụng database", async () => {
    const valid = signedPayload();

    const noSignature: Record<string, unknown> = { ...valid };
    delete noSignature.signature;
    const wrongKey = signedPayload(sampleData(), "khóa-sai");
    const wrongHex = {
      ...valid,
      signature: `${String(valid.signature).slice(0, -1)}0`,
    };
    const tamperedAmount = {
      ...valid,
      data: { ...sampleData(), amount: 3001 },
    };
    const tamperedOrderCode = {
      ...valid,
      data: { ...sampleData(), orderCode: 124 },
    };
    const tamperedAccount = {
      ...valid,
      data: { ...sampleData(), accountNumber: "87654321" },
    };

    for (const payload of [
      noSignature,
      wrongKey,
      wrongHex,
      tamperedAmount,
      tamperedOrderCode,
      tamperedAccount,
      { ...valid, signature: 123 },
    ]) {
      const response = await POST(webhookRequest(payload));
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({
        ok: false,
        error: "invalid_signature",
      });
    }

    expect(state.factoryCalls).toBe(0);
  });

  it("chữ ký đúng nhưng dữ liệu sau khi lọc Zod sai: 400, không đụng database", async () => {
    const missingReference = sampleData();
    delete missingReference.reference;
    const missingAmount = sampleData();
    delete missingAmount.amount;

    for (const data of [
      sampleData({ reference: "" }),
      sampleData({ amount: -1 }),
      sampleData({ orderCode: 0 }),
      missingReference,
      missingAmount,
    ]) {
      const response = await POST(webhookRequest(signedPayload(data)));
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        ok: false,
        error: "invalid_payload",
      });
    }

    expect(state.factoryCalls).toBe(0);
  });

  it("data.code khác 00: 200 bỏ qua, không đụng database", async () => {
    for (const code of ["01", "02", "MA_KHAC"]) {
      const response = await POST(
        webhookRequest(signedPayload(sampleData({ code }))),
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ ok: true, ignored: true });
    }
    expect(state.factoryCalls).toBe(0);
  });

});

describe("POST /api/webhooks/payos: ghi nhận thanh toán", () => {
  it("chữ ký kiểm trên data gốc nên chịu được trường mới payOS thêm", async () => {
    const data = sampleData({
      newPayosField: "trường mới",
      nested: { a: 1 },
    });
    const service = useService(
      makeService({
        order: { data: { id: ORDER_ID }, error: null },
        rpc: { data: PAID_RESULT, error: null },
      }),
    );

    const response = await POST(webhookRequest(signedPayload(data)));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, duplicate: false });
    expect(service.eq).toHaveBeenCalledWith("payment_code", 123);
    expect(service.rpc).toHaveBeenCalledWith("mark_paid", {
      p_order_id: ORDER_ID,
      p_reference: "TF230204212323",
      p_amount: 3000,
      p_paid_at: "2023-02-04T11:25:00.000Z",
    });
  });

  it("transactionDateTime lạ: vẫn ghi nhận, lấy giờ lúc nhận webhook", async () => {
    const service = useService(
      makeService({
        order: { data: { id: ORDER_ID }, error: null },
        rpc: { data: PAID_RESULT, error: null },
      }),
    );
    const before = Date.now();

    const response = await POST(
      webhookRequest(
        signedPayload(sampleData({ transactionDateTime: "2023-02-30 10:00:00" })),
      ),
    );
    expect(response.status).toBe(200);
    const [, args] = service.rpc.mock.calls[0] as unknown as [
      string,
      { p_paid_at: string },
    ];
    expect(Date.parse(args.p_paid_at)).toBeGreaterThanOrEqual(before);
    expect(Date.parse(args.p_paid_at)).toBeLessThanOrEqual(Date.now());
  });

  it("chữ ký đúng nhưng mã đơn không có trong database: 200 bỏ qua", async () => {
    const service = useService(
      makeService({ order: { data: null, error: null } }),
    );

    const response = await POST(webhookRequest(signedPayload()));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, ignored: true });
    expect(service.eq).toHaveBeenCalledWith("payment_code", 123);
    expect(service.rpc).not.toHaveBeenCalled();
  });

  it("lỗi database khi tìm đơn hoặc khi mark_paid: 500 để payOS gửi lại", async () => {
    useService(
      makeService({
        order: { data: null, error: { message: "mất kết nối" } },
      }),
    );
    const findError = await POST(webhookRequest(signedPayload()));
    expect(findError.status).toBe(500);
    expect(await findError.json()).toEqual({
      ok: false,
      error: "server_error",
    });

    const rpcErrorService = useService(
      makeService({
        order: { data: { id: ORDER_ID }, error: null },
        rpc: { data: null, error: { message: "hết khóa" } },
      }),
    );
    const rpcError = await POST(webhookRequest(signedPayload()));
    expect(rpcError.status).toBe(500);
    expect(await rpcError.json()).toEqual({
      ok: false,
      error: "server_error",
    });
    expect(rpcErrorService.rpc).toHaveBeenCalledTimes(1);
    expect(queueOrderConfirmation).not.toHaveBeenCalled();
  });

  it("mark_paid trả kết quả sai cấu trúc: 500", async () => {
    useService(
      makeService({
        order: { data: { id: ORDER_ID }, error: null },
        rpc: { data: { duplicate: "không" }, error: null },
      }),
    );
    const response = await POST(webhookRequest(signedPayload()));
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      ok: false,
      error: "server_error",
    });
  });

  it("thành công trả duplicate theo mark_paid: gửi lại cho duplicate true", async () => {
    useService(
      makeService({
        order: { data: { id: ORDER_ID }, error: null },
        rpc: { data: PAID_RESULT, error: null },
      }),
    );
    const first = await POST(webhookRequest(signedPayload()));
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ ok: true, duplicate: false });
    expect(queueOrderConfirmation).toHaveBeenCalledWith(ORDER_ID);

    useService(
      makeService({
        order: { data: { id: ORDER_ID }, error: null },
        rpc: { data: { ...PAID_RESULT, duplicate: true }, error: null },
      }),
    );
    const replay = await POST(webhookRequest(signedPayload()));
    expect(replay.status).toBe(200);
    expect(await replay.json()).toEqual({ ok: true, duplicate: true });
  });

  it("không ghi log nội dung webhook, số tài khoản hay khóa", async () => {
    const logSpies = (["log", "info", "warn", "error", "debug"] as const).map(
      (method) => vi.spyOn(console, method),
    );
    useService(
      makeService({
        order: { data: { id: ORDER_ID }, error: null },
        rpc: { data: PAID_RESULT, error: null },
      }),
    );

    const ok = await POST(webhookRequest(signedPayload()));
    expect(ok.status).toBe(200);
    const rejected = await POST(
      webhookRequest({ ...signedPayload(), signature: "sai" }),
    );
    expect(rejected.status).toBe(401);

    for (const spy of logSpies) {
      expect(spy).not.toHaveBeenCalled();
    }
  });
});
