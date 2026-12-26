import { describe, expect, it } from "vitest";
import {
  checkPhotoSelection,
  createReturnRequestResultSchema,
  INITIAL_RETURN_ACTION_STATE,
  INITIAL_RETURN_STATE,
  isReturnOpen,
  isReturnReceived,
  isReturnWindowOpen,
  KEN_SAO_NOTE,
  KEN_SAO_SLUG,
  markRefundedResultSchema,
  readReturnItemSelections,
  receiveReturnFieldErrors,
  receiveReturnFormSchema,
  receiveReturnResultSchema,
  REFUND_METHOD_LABELS,
  REFUND_METHOD_VALUES,
  refundFieldErrors,
  refundFormSchema,
  remainingReturnQuantities,
  RETURN_ACTION_ERROR_MESSAGE,
  RETURN_ADMIN_ACTION_ERROR_MESSAGE,
  RETURN_ALL_RETURNED_MESSAGE,
  RETURN_DESCRIPTION_REQUIRED_MESSAGE,
  RETURN_DESCRIPTION_TOO_LONG_MESSAGE,
  RETURN_EXPIRED_MESSAGE,
  RETURN_ITEM_INVALID_MESSAGE,
  RETURN_ITEMS_REQUIRED_MESSAGE,
  RETURN_MAX_DESCRIPTION_LENGTH,
  RETURN_MAX_NOTE_LENGTH,
  RETURN_MAX_PHOTOS,
  RETURN_MAX_PHOTO_BYTES,
  RETURN_NOTE_TOO_LONG_MESSAGE,
  RETURN_NOT_COMPLETED_MESSAGE,
  RETURN_OPEN_EXISTS_MESSAGE,
  RETURN_OPEN_STATUSES,
  RETURN_PHOTO_COUNT_MESSAGE,
  RETURN_PHOTO_EMPTY_MESSAGE,
  RETURN_PHOTO_TOTAL_MESSAGE,
  RETURN_QUANTITY_EXCEEDED_MESSAGE,
  RETURN_RECEIVED_STATUSES,
  RETURN_RECEIVE_CONFLICT_MESSAGE,
  RETURN_RECEIVE_INVALID_MESSAGE,
  RETURN_RECEIVE_MISSING_MESSAGE,
  RETURN_RECEIVE_QUANTITY_MESSAGE,
  RETURN_REFUND_AMOUNT_INVALID_MESSAGE,
  RETURN_REFUND_METHOD_INVALID_MESSAGE,
  RETURN_REFUND_NOT_READY_MESSAGE,
  RETURN_REFUND_TOO_MUCH_MESSAGE,
  RETURN_REJECT_NOTE_REQUIRED_MESSAGE,
  RETURN_REASON_LABELS,
  RETURN_REASON_VALUES,
  RETURN_REVIEW_CONFLICT_MESSAGE,
  RETURN_STAFF_FORBIDDEN_MESSAGE,
  RETURN_STATUS_LABELS,
  RETURN_STATUS_VALUES,
  RETURN_SUBMITTED_MESSAGE,
  RETURN_VERIFY_FAILED_MESSAGE,
  RETURN_WINDOW_DAYS,
  RETURN_WINDOW_MS,
  returnAdminErrorMessage,
  returnErrorMessage,
  returnFieldErrors,
  returnItemSelectionSchema,
  returnReasonSchema,
  returnRequestSchema,
  returnStatusSchema,
  returnStatusTone,
  reviewReturnFieldErrors,
  reviewReturnResultSchema,
  reviewReturnSchema,
} from "@/lib/returns";
import { SHOP } from "@/lib/shop";

const ITEM_A = "11111111-1111-4111-8111-111111111111";
const ITEM_B = "22222222-2222-4222-8222-222222222222";
const REQUEST_A = "33333333-3333-4333-8333-333333333333";
const ORDER_A = "44444444-4444-4444-8444-444444444444";
const USER_A = "55555555-5555-4555-8555-555555555555";
const NOW = Date.parse("2026-12-26T12:00:00.000Z");

function fd(entries: [string, string][]): FormData {
  const form = new FormData();
  for (const [key, value] of entries) form.append(key, value);
  return form;
}

function messages(error: { issues: { message: string }[] }): string[] {
  return error.issues.map((issue) => issue.message);
}

describe("hằng số và thời hạn đổi trả", () => {
  it("lấy đúng 7 ngày, 3 ảnh, tổng 4 MB và lưu ý ken-sao", () => {
    expect(SHOP.returnDays).toBe(7);
    expect(RETURN_WINDOW_DAYS).toBe(7);
    expect(RETURN_WINDOW_MS).toBe(7 * 24 * 60 * 60 * 1000);
    expect(RETURN_MAX_PHOTOS).toBe(3);
    expect(RETURN_MAX_PHOTO_BYTES).toBe(4 * 1024 * 1024);
    expect(RETURN_MAX_DESCRIPTION_LENGTH).toBe(1000);
    expect(RETURN_MAX_NOTE_LENGTH).toBe(500);
    expect(KEN_SAO_SLUG).toBe("ken-sao");
    expect(KEN_SAO_NOTE).toBe(
      "nhạc cụ đặt lên miệng chỉ nhận lại khi bị lỗi, giao sai hoặc còn nguyên tem niêm phong",
    );
    expect(INITIAL_RETURN_STATE).toEqual({ status: "idle" });
    expect(INITIAL_RETURN_ACTION_STATE).toEqual({ status: "idle" });
  });

  it("còn mở khi chưa tới mốc hoàn tất + 7 ngày, đóng đúng mốc và sau đó", () => {
    const completed = new Date(NOW - RETURN_WINDOW_MS).toISOString();

    expect(isReturnWindowOpen(completed, NOW - 1)).toBe(true);
    expect(isReturnWindowOpen(completed, NOW)).toBe(false);
    expect(isReturnWindowOpen(completed, NOW + 1)).toBe(false);

    expect(
      isReturnWindowOpen(new Date(NOW - RETURN_WINDOW_MS + 1).toISOString(), NOW),
    ).toBe(true);
    expect(
      isReturnWindowOpen(new Date(NOW - RETURN_WINDOW_MS - 1).toISOString(), NOW),
    ).toBe(false);
    expect(
      isReturnWindowOpen(new Date(NOW - 6 * 60 * 60 * 1000).toISOString(), NOW),
    ).toBe(true);
  });

  it("thiếu mốc hoàn tất hoặc mốc lỗi thì coi như đã đóng", () => {
    expect(isReturnWindowOpen(null, NOW)).toBe(false);
    expect(isReturnWindowOpen(undefined, NOW)).toBe(false);
    expect(isReturnWindowOpen("", NOW)).toBe(false);
    expect(isReturnWindowOpen("khong-phai-ngay", NOW)).toBe(false);
  });
});

describe("trạng thái, lý do và nhãn", () => {
  it("đủ trạng thái, lý do, cách hoàn tiền và nhãn tiếng Việt", () => {
    expect([...RETURN_STATUS_VALUES].sort()).toEqual([
      "cho_duyet",
      "da_duyet",
      "da_hoan_tien",
      "da_nhan_hang",
      "tu_choi",
    ]);
    expect([...RETURN_REASON_VALUES]).toEqual([
      "loi_ky_thuat",
      "giao_sai",
      "hu_khi_giao",
      "doi_y",
      "khac",
    ]);
    expect([...REFUND_METHOD_VALUES]).toEqual(["chuyen_khoan", "tien_mat"]);
    expect(Object.keys(RETURN_STATUS_LABELS).sort()).toEqual(
      [...RETURN_STATUS_VALUES].sort(),
    );
    expect(Object.keys(RETURN_REASON_LABELS).sort()).toEqual(
      [...RETURN_REASON_VALUES].sort(),
    );
    expect(Object.keys(REFUND_METHOD_LABELS).sort()).toEqual(
      [...REFUND_METHOD_VALUES].sort(),
    );
    expect(RETURN_REASON_LABELS.doi_y).toBe("Đổi ý");
    expect(RETURN_REASON_LABELS.loi_ky_thuat).toBe("Lỗi kỹ thuật");
    expect(REFUND_METHOD_LABELS).toEqual({
      chuyen_khoan: "Chuyển khoản",
      tien_mat: "Tiền mặt",
    });
    expect(RETURN_SUBMITTED_MESSAGE).toContain("Đã gửi yêu cầu đổi trả");
    expect(RETURN_ALL_RETURNED_MESSAGE).toContain("trả hết");
  });

  it("yêu cầu mở gồm chờ duyệt, đã duyệt, đã nhận hàng; đã nhận gồm nhận hàng và hoàn tiền", () => {
    expect([...RETURN_OPEN_STATUSES]).toEqual([
      "cho_duyet",
      "da_duyet",
      "da_nhan_hang",
    ]);
    expect([...RETURN_RECEIVED_STATUSES]).toEqual([
      "da_nhan_hang",
      "da_hoan_tien",
    ]);
    expect(RETURN_STATUS_VALUES.filter(isReturnOpen)).toEqual([
      "cho_duyet",
      "da_duyet",
      "da_nhan_hang",
    ]);
    expect(RETURN_STATUS_VALUES.filter(isReturnReceived)).toEqual([
      "da_nhan_hang",
      "da_hoan_tien",
    ]);
  });

  it("mỗi trạng thái một tông màu riêng", () => {
    expect(RETURN_STATUS_VALUES.map(returnStatusTone)).toEqual([
      "pending",
      "approved",
      "rejected",
      "received",
      "done",
    ]);
  });
});

describe("remainingReturnQuantities", () => {
  it("trừ số lượng đã nhận/hoàn theo từng món và không âm", () => {
    expect(
      remainingReturnQuantities(
        [
          { id: ITEM_A, quantity: 5 },
          { id: ITEM_B, quantity: 2 },
        ],
        [
          { orderItemId: ITEM_A, quantity: 2 },
          { orderItemId: ITEM_A, quantity: 1 },
        ],
      ),
    ).toEqual({ [ITEM_A]: 2, [ITEM_B]: 2 });
  });

  it("chặn dưới ở 0 khi đã trả đủ hoặc dữ liệu cũ vượt số lượng mua", () => {
    expect(
      remainingReturnQuantities(
        [
          { id: ITEM_A, quantity: 3 },
          { id: ITEM_B, quantity: 1 },
        ],
        [
          { orderItemId: ITEM_A, quantity: 4 },
          { orderItemId: ITEM_B, quantity: 1 },
          { orderItemId: "món-lạ-không-có-trong-đơn", quantity: 9 },
        ],
      ),
    ).toEqual({ [ITEM_A]: 0, [ITEM_B]: 0 });
  });

  it("không có hàng đã trả thì giữ nguyên số lượng mua", () => {
    expect(
      remainingReturnQuantities([{ id: ITEM_A, quantity: 4 }], []),
    ).toEqual({ [ITEM_A]: 4 });
  });
});

describe("checkPhotoSelection", () => {
  it("chưa chọn ảnh thì hợp lệ, tổng 0 byte", () => {
    expect(checkPhotoSelection([])).toEqual({ ok: true, totalBytes: 0 });
  });

  it("bỏ qua ô file rỗng của trình duyệt (tên rỗng, 0 byte)", () => {
    expect(
      checkPhotoSelection([
        { name: "", size: 0 },
        { name: "anh.jpg", size: 1_024 },
      ]),
    ).toEqual({ ok: true, totalBytes: 1_024 });
  });

  it("nhận tối đa 3 ảnh và tổng đúng 4 MB", () => {
    expect(
      checkPhotoSelection([
        { name: "1.jpg", size: 2_000_000 },
        { name: "2.png", size: 1_000_000 },
        { name: "3.webp", size: 1_194_304 },
      ]),
    ).toEqual({ ok: true, totalBytes: RETURN_MAX_PHOTO_BYTES });
  });

  it("từ chối ảnh thứ 4", () => {
    expect(
      checkPhotoSelection([
        { name: "1.jpg", size: 1 },
        { name: "2.jpg", size: 1 },
        { name: "3.jpg", size: 1 },
        { name: "4.jpg", size: 1 },
      ]),
    ).toEqual({ ok: false, error: RETURN_PHOTO_COUNT_MESSAGE });
  });

  it("từ chối tổng vượt 4 MB dù mỗi ảnh nhỏ", () => {
    expect(
      checkPhotoSelection([
        { name: "1.jpg", size: 2_100_000 },
        { name: "2.jpg", size: 2_100_000 },
        { name: "3.jpg", size: 1 },
      ]),
    ).toEqual({ ok: false, error: RETURN_PHOTO_TOTAL_MESSAGE });
  });

  it("từ chối file rỗng có tên", () => {
    expect(checkPhotoSelection([{ name: "rong.jpg", size: 0 }])).toEqual({
      ok: false,
      error: RETURN_PHOTO_EMPTY_MESSAGE,
    });
    expect(checkPhotoSelection([{ name: "am.jpg", size: -1 }])).toEqual({
      ok: false,
      error: RETURN_PHOTO_EMPTY_MESSAGE,
    });
  });
});

describe("readReturnItemSelections", () => {
  it("chỉ lấy món được tích và đọc số lượng sau khi cắt khoảng trắng", () => {
    const form = fd([
      [`chon-${ITEM_A}`, "1"],
      [`sl-${ITEM_A}`, " 3 "],
      [`chon-${ITEM_B}`, ""],
      [`sl-${ITEM_B}`, "2"],
    ]);
    expect(readReturnItemSelections(form)).toEqual({
      items: [{ orderItemId: ITEM_A, quantity: 3 }],
      invalidQuantity: false,
    });
  });

  it("bỏ qua giá trị không phải 1 và không nhân đôi món trùng", () => {
    expect(
      readReturnItemSelections(
        fd([
          [`chon-${ITEM_A}`, "0"],
          [`sl-${ITEM_A}`, "2"],
          [`chon-${ITEM_B}`, "1"],
          [`sl-${ITEM_B}`, "1"],
          [`chon-${ITEM_B}`, "1"],
          [`sl-${ITEM_B}`, "2"],
        ]),
      ),
    ).toEqual({
      items: [{ orderItemId: ITEM_B, quantity: 1 }],
      invalidQuantity: false,
    });
  });

  it.each([
    ["thiếu ô số lượng", []],
    ["số lượng 0", ["0"]],
    ["số lượng âm", ["-2"]],
    ["số lượng lẻ", ["1.5"]],
    ["chữ", ["abc"]],
    ["số 0 đứng đầu", ["01"]],
    ["quá 6 chữ số", ["1000000"]],
    ["khoảng trắng giữa chữ số", ["1 2"]],
  ])("đánh dấu số lượng không hợp lệ: %s", (_label, quantity) => {
    const entries: [string, string][] = [[`chon-${ITEM_A}`, "1"]];
    if (quantity.length > 0) entries.push([`sl-${ITEM_A}`, quantity[0]]);
    expect(readReturnItemSelections(fd(entries))).toEqual({
      items: [],
      invalidQuantity: true,
    });
  });

  it("một món sai số lượng làm cờ bật dù món khác hợp lệ", () => {
    expect(
      readReturnItemSelections(
        fd([
          [`chon-${ITEM_A}`, "1"],
          [`sl-${ITEM_A}`, "2"],
          [`chon-${ITEM_B}`, "1"],
          [`sl-${ITEM_B}`, "0"],
        ]),
      ),
    ).toEqual({
      items: [{ orderItemId: ITEM_A, quantity: 2 }],
      invalidQuantity: true,
    });
  });
});

describe("schema gửi yêu cầu đổi trả", () => {
  it("nhận dữ liệu hợp lệ, cắt khoảng trắng và đủ 5 lý do", () => {
    for (const reason of RETURN_REASON_VALUES) {
      const parsed = returnRequestSchema.parse({
        phone: "  0901234567  ",
        reason,
        description: "  Móp nhẹ ở góc  ",
        items: [{ orderItemId: ITEM_A, quantity: 2 }],
      });
      expect(parsed).toEqual({
        phone: "0901234567",
        reason,
        description: "Móp nhẹ ở góc",
        items: [{ orderItemId: ITEM_A, quantity: 2 }],
      });
    }
  });

  it("cho phép điện thoại rỗng khi xác minh bằng chủ đơn đăng nhập", () => {
    expect(
      returnRequestSchema.safeParse({
        phone: "   ",
        reason: "khac",
        description: "Hỏi lại tiệm",
        items: [{ orderItemId: ITEM_A, quantity: 1 }],
      }).success,
    ).toBe(true);
  });

  it("từ chối lý do lạ và lý do rỗng", () => {
    for (const reason of ["", "hong", "doi_tra"]) {
      expect(
        returnRequestSchema.safeParse({
          phone: "0901234567",
          reason,
          description: "Mô tả",
          items: [{ orderItemId: ITEM_A, quantity: 1 }],
        }).success,
      ).toBe(false);
    }
    expect(returnReasonSchema.safeParse("doi_tra").error?.issues[0].message).toBe(
      "Chọn lý do đổi trả.",
    );
  });

  it("từ chối mô tả rỗng, toàn khoảng trắng hoặc quá 1000 ký tự", () => {
    const base = {
      phone: "0901234567",
      reason: "giao_sai",
      items: [{ orderItemId: ITEM_A, quantity: 1 }],
    };
    expect(
      messages(returnRequestSchema.safeParse({ ...base, description: "   " }).error!),
    ).toContain(RETURN_DESCRIPTION_REQUIRED_MESSAGE);
    expect(
      messages(
        returnRequestSchema.safeParse({
          ...base,
          description: "x".repeat(RETURN_MAX_DESCRIPTION_LENGTH + 1),
        }).error!,
      ),
    ).toContain(RETURN_DESCRIPTION_TOO_LONG_MESSAGE);
  });

  it("từ chối thiếu món, số lượng sai, uuid sai và món trùng", () => {
    const base = {
      phone: "0901234567",
      reason: "loi_ky_thuat",
      description: "Lỗi van",
    };
    expect(
      messages(returnRequestSchema.safeParse({ ...base, items: [] }).error!),
    ).toContain(RETURN_ITEMS_REQUIRED_MESSAGE);

    for (const quantity of [0, -1, 1.5, 1_000_000]) {
      expect(
        returnRequestSchema.safeParse({
          ...base,
          items: [{ orderItemId: ITEM_A, quantity }],
        }).success,
      ).toBe(false);
    }

    expect(
      returnRequestSchema.safeParse({
        ...base,
        items: [{ orderItemId: "khong-phai-uuid", quantity: 1 }],
      }).success,
    ).toBe(false);

    expect(
      messages(
        returnRequestSchema.safeParse({
          ...base,
          items: [
            { orderItemId: ITEM_A, quantity: 1 },
            { orderItemId: ITEM_A, quantity: 2 },
          ],
        }).error!,
      ),
    ).toContain("Mỗi món chỉ chọn một lần.");
  });

  it("từ chối trường lạ do trình duyệt gửi kèm (giá, tổng tiền, trạng thái)", () => {
    for (const extra of [
      { price: 1 },
      { total: 1 },
      { status: "da_hoan_tien" },
      { userId: USER_A },
    ]) {
      expect(
        returnRequestSchema.safeParse({
          phone: "0901234567",
          reason: "khac",
          description: "Mô tả",
          items: [{ orderItemId: ITEM_A, quantity: 1 }],
          ...extra,
        }).success,
      ).toBe(false);
    }
  });

  it("giới hạn số điện thoại tối đa 30 ký tự", () => {
    expect(
      returnRequestSchema.safeParse({
        phone: "0".repeat(31),
        reason: "khac",
        description: "Mô tả",
        items: [{ orderItemId: ITEM_A, quantity: 1 }],
      }).success,
    ).toBe(false);
  });

  it("returnFieldErrors gom lỗi theo trường đầu tiên", () => {
    const parsed = returnRequestSchema.safeParse({
      phone: "0".repeat(31),
      reason: "",
      description: "",
      items: [],
    });
    expect(parsed.success).toBe(false);
    const fields = returnFieldErrors(parsed.error!);
    expect(Object.keys(fields).sort()).toEqual([
      "description",
      "items",
      "phone",
      "reason",
    ]);
    expect(fields.description).toBe(RETURN_DESCRIPTION_REQUIRED_MESSAGE);
    expect(fields.items).toBe(RETURN_ITEMS_REQUIRED_MESSAGE);
    expect(fields.reason).toBe("Chọn lý do đổi trả.");
  });

  it("returnItemSelectionSchema từ chối trường thừa và số lượng ngoài khoảng", () => {
    expect(
      returnItemSelectionSchema.safeParse({
        orderItemId: ITEM_A,
        quantity: 1,
        unitPrice: 1,
      }).success,
    ).toBe(false);
    expect(
      returnItemSelectionSchema.safeParse({
        orderItemId: ITEM_A,
        quantity: 1_000_000,
      }).success,
    ).toBe(false);
    expect(
      returnItemSelectionSchema.safeParse({
        orderItemId: ITEM_A,
        quantity: 999_999,
      }).success,
    ).toBe(true);
  });
});

describe("schema quản trị: duyệt, nhận hàng, hoàn tiền", () => {
  it("duyệt không cần ghi chú, từ chối bắt buộc ghi chú", () => {
    expect(
      reviewReturnSchema.parse({ decision: "da_duyet", note: "  OK  " }),
    ).toEqual({ decision: "da_duyet", note: "OK" });

    const rejected = reviewReturnSchema.safeParse({
      decision: "tu_choi",
      note: "   ",
    });
    expect(rejected.success).toBe(false);
    expect(messages(rejected.error!)).toContain(
      RETURN_REJECT_NOTE_REQUIRED_MESSAGE,
    );
    expect(
      reviewReturnFieldErrors(rejected.error!).note,
    ).toBe(RETURN_REJECT_NOTE_REQUIRED_MESSAGE);

    expect(
      reviewReturnSchema.safeParse({
        decision: "tu_choi",
        note: "Hết hạn",
      }).success,
    ).toBe(true);
  });

  it("duyệt từ chối quyết định lạ, ghi chú quá 500 ký tự và trường thừa", () => {
    for (const decision of ["cho_duyet", "da_nhan_hang", "da_hoan_tien", ""]) {
      expect(reviewReturnSchema.safeParse({ decision, note: "" }).success).toBe(
        false,
      );
    }
    const tooLong = reviewReturnSchema.safeParse({
      decision: "da_duyet",
      note: "x".repeat(RETURN_MAX_NOTE_LENGTH + 1),
    });
    expect(messages(tooLong.error!)).toContain(RETURN_NOTE_TOO_LONG_MESSAGE);
    expect(
      reviewReturnSchema.safeParse({
        decision: "da_duyet",
        note: "",
        staffId: USER_A,
      }).success,
    ).toBe(false);
  });

  it("nhận hàng đọc số lượng dạng chuỗi, kể cả 0", () => {
    const parsed = receiveReturnFormSchema.parse({
      note: "  Hộp móp  ",
      items: [
        { returnItemId: ITEM_A, restockQuantity: "2", damagedQuantity: "0" },
        { returnItemId: ITEM_B, restockQuantity: " 0 ", damagedQuantity: "1" },
      ],
    });
    expect(parsed).toEqual({
      note: "Hộp móp",
      items: [
        { returnItemId: ITEM_A, restockQuantity: 2, damagedQuantity: 0 },
        { returnItemId: ITEM_B, restockQuantity: 0, damagedQuantity: 1 },
      ],
    });
  });

  it("nhận hàng từ chối thiếu món, món trùng, số âm, chữ, quá lớn", () => {
    const item = { returnItemId: ITEM_A, restockQuantity: "1", damagedQuantity: "0" };

    const empty = receiveReturnFormSchema.safeParse({ note: "", items: [] });
    expect(empty.success).toBe(false);
    expect(messages(empty.error!)).toContain(RETURN_RECEIVE_MISSING_MESSAGE);
    expect(receiveReturnFieldErrors(empty.error!).items).toBe(
      RETURN_RECEIVE_MISSING_MESSAGE,
    );

    const duplicate = receiveReturnFormSchema.safeParse({
      note: "",
      items: [item, item],
    });
    expect(duplicate.success).toBe(false);

    for (const bad of ["-1", "1.5", "abc", "", "10000000", "1 0"]) {
      expect(
        receiveReturnFormSchema.safeParse({
          note: "",
          items: [{ ...item, restockQuantity: bad }],
        }).success,
      ).toBe(false);
      expect(
        receiveReturnFormSchema.safeParse({
          note: "",
          items: [{ ...item, damagedQuantity: bad }],
        }).success,
      ).toBe(false);
    }

    const longNote = receiveReturnFormSchema.safeParse({
      note: "x".repeat(RETURN_MAX_NOTE_LENGTH + 1),
      items: [item],
    });
    expect(receiveReturnFieldErrors(longNote.error!)).toEqual({
      note: RETURN_NOTE_TOO_LONG_MESSAGE,
    });
  });

  it("nhận hàng từ chối món không phải uuid và trường thừa", () => {
    expect(
      receiveReturnFormSchema.safeParse({
        note: "",
        items: [{ returnItemId: "abc", restockQuantity: "1", damagedQuantity: "0" }],
      }).success,
    ).toBe(false);
    expect(
      receiveReturnFormSchema.safeParse({
        note: "",
        items: [{ ...{ returnItemId: ITEM_A, restockQuantity: "1", damagedQuantity: "0" }, quantity: 1 }],
      }).success,
    ).toBe(false);
  });

  it("hoàn tiền đọc số tiền không âm và cách hoàn tiền", () => {
    expect(refundFormSchema.parse({ amount: " 125000 ", method: "tien_mat" })).toEqual({
      amount: 125_000,
      method: "tien_mat",
    });
    expect(refundFormSchema.parse({ amount: "0", method: "chuyen_khoan" })).toEqual({
      amount: 0,
      method: "chuyen_khoan",
    });
  });

  it("hoàn tiền từ chối số tiền rỗng, âm, chữ, lẻ, quá lớn và cách lạ", () => {
    for (const amount of ["", "  ", "-1", "1.5", "abc", "12a", "2147483648", "12345678901"]) {
      expect(
        refundFormSchema.safeParse({ amount, method: "chuyen_khoan" }).success,
      ).toBe(false);
    }
    expect(
      refundFormSchema.safeParse({ amount: "1000", method: "bitcoin" }).success,
    ).toBe(false);
    const bad = refundFormSchema.safeParse({ amount: "-5", method: "bitcoin" });
    expect(refundFieldErrors(bad.error!)).toEqual({
      amount: RETURN_REFUND_AMOUNT_INVALID_MESSAGE,
      method: "Chọn cách hoàn tiền.",
    });
    expect(
      refundFormSchema.safeParse({
        amount: "1000",
        method: "tien_mat",
        refundedBy: USER_A,
      }).success,
    ).toBe(false);
  });

  it("returnReasonSchema, returnStatusSchema và refundMethodSchema nhận đúng giá trị", () => {
    expect(returnStatusSchema.safeParse("tu_choi").success).toBe(true);
    expect(returnStatusSchema.safeParse("doi_tra").success).toBe(false);
    expect(returnReasonSchema.safeParse("doi_y").success).toBe(true);
    expect(refundFormSchema.safeParse({ amount: "1", method: "chuyen_khoan" }).success).toBe(true);
    expect(REFUND_METHOD_VALUES.every((m) => REFUND_METHOD_LABELS[m])).toBe(true);
  });
});

describe("ánh xạ lỗi database thành câu hiển thị", () => {
  it("lỗi gửi yêu cầu phía khách giữ đúng các câu đã biết", () => {
    expect(returnErrorMessage("Không tìm thấy đơn hàng khớp thông tin xác minh")).toBe(
      RETURN_VERIFY_FAILED_MESSAGE,
    );
    expect(returnErrorMessage("Chỉ đơn đã hoàn tất mới được yêu cầu đổi trả")).toBe(
      RETURN_NOT_COMPLETED_MESSAGE,
    );
    expect(returnErrorMessage("Không tìm thấy mốc hoàn tất đơn hàng")).toBe(
      RETURN_NOT_COMPLETED_MESSAGE,
    );
    expect(returnErrorMessage("Đã quá thời hạn 7 ngày để yêu cầu đổi trả")).toBe(
      RETURN_EXPIRED_MESSAGE,
    );
    expect(returnErrorMessage("Đơn này đang có yêu cầu đổi trả chưa xử lý xong")).toBe(
      RETURN_OPEN_EXISTS_MESSAGE,
    );
    expect(
      returnErrorMessage("Số lượng đổi trả vượt quá số lượng đã mua hoặc đã trả trước đó"),
    ).toBe(RETURN_QUANTITY_EXCEEDED_MESSAGE);
    for (const raw of [
      "Món không thuộc đơn hàng này",
      "Món đổi trả không hợp lệ",
      "Yêu cầu đổi trả phải có ít nhất một món",
    ]) {
      expect(returnErrorMessage(raw)).toBe(RETURN_ITEM_INVALID_MESSAGE);
    }
    expect(returnErrorMessage("Cần mô tả tình trạng hàng cần đổi trả")).toBe(
      RETURN_DESCRIPTION_REQUIRED_MESSAGE,
    );
    expect(returnErrorMessage("Mô tả tối đa 1000 ký tự")).toBe(
      RETURN_DESCRIPTION_TOO_LONG_MESSAGE,
    );
    expect(returnErrorMessage("Tối đa 3 ảnh cho một yêu cầu đổi trả")).toBe(
      RETURN_PHOTO_COUNT_MESSAGE,
    );
    expect(returnErrorMessage("Đường dẫn ảnh không hợp lệ")).toBe(
      RETURN_PHOTO_EMPTY_MESSAGE,
    );
    expect(returnErrorMessage("Lý do đổi trả không hợp lệ")).toBe(
      "Chọn lý do đổi trả.",
    );
  });

  it("lỗi lạ hoặc rỗng không lộ chi tiết nội bộ", () => {
    expect(returnErrorMessage("duplicate key value violates unique constraint")).toBe(
      RETURN_ACTION_ERROR_MESSAGE,
    );
    expect(returnErrorMessage(null)).toBe(RETURN_ACTION_ERROR_MESSAGE);
    expect(returnErrorMessage(undefined)).toBe(RETURN_ACTION_ERROR_MESSAGE);
  });

  it("lỗi quản trị ánh xạ đúng từng nhánh nghiệp vụ", () => {
    expect(returnAdminErrorMessage("Không tìm thấy yêu cầu đổi trả")).toBe(
      "Không tìm thấy yêu cầu đổi trả.",
    );
    expect(returnAdminErrorMessage("Không tìm thấy đơn hàng")).toBe(
      "Không tìm thấy đơn hàng.",
    );
    expect(returnAdminErrorMessage("Người thực hiện không có quyền quản trị")).toBe(
      RETURN_STAFF_FORBIDDEN_MESSAGE,
    );
    expect(returnAdminErrorMessage("Quyết định duyệt yêu cầu không hợp lệ")).toBe(
      "Quyết định duyệt yêu cầu không hợp lệ.",
    );
    expect(returnAdminErrorMessage("Cần ghi lý do từ chối yêu cầu đổi trả")).toBe(
      RETURN_REJECT_NOTE_REQUIRED_MESSAGE,
    );
    expect(returnAdminErrorMessage("Ghi chú tối đa 500 ký tự")).toBe(
      RETURN_NOTE_TOO_LONG_MESSAGE,
    );
    expect(
      returnAdminErrorMessage("Yêu cầu đổi trả không còn ở trạng thái chờ duyệt"),
    ).toBe(RETURN_REVIEW_CONFLICT_MESSAGE);
    expect(returnAdminErrorMessage("Yêu cầu đổi trả vừa được người khác xử lý")).toBe(
      RETURN_REVIEW_CONFLICT_MESSAGE,
    );
    expect(
      returnAdminErrorMessage("Yêu cầu đổi trả không còn ở trạng thái chờ nhận hàng"),
    ).toBe(RETURN_RECEIVE_CONFLICT_MESSAGE);
    expect(
      returnAdminErrorMessage("Số lượng bán lại cộng hàng hỏng phải bằng số lượng trả"),
    ).toBe(RETURN_RECEIVE_QUANTITY_MESSAGE);
    expect(returnAdminErrorMessage("Phải nhập số lượng cho mọi món trong yêu cầu")).toBe(
      RETURN_RECEIVE_MISSING_MESSAGE,
    );
    for (const raw of [
      "Số lượng nhận lại không hợp lệ",
      "Món nhận lại không hợp lệ",
      "Món trong yêu cầu đổi trả không hợp lệ",
      "Thiếu số lượng nhận lại của các món",
    ]) {
      expect(returnAdminErrorMessage(raw)).toBe(RETURN_RECEIVE_INVALID_MESSAGE);
    }
    expect(returnAdminErrorMessage("Chỉ ghi hoàn tiền sau khi đã nhận lại hàng")).toBe(
      RETURN_REFUND_NOT_READY_MESSAGE,
    );
    expect(
      returnAdminErrorMessage("Số tiền hoàn vượt quá giá trị món đã trả cộng phí giao"),
    ).toBe(RETURN_REFUND_TOO_MUCH_MESSAGE);
    expect(returnAdminErrorMessage("Số tiền hoàn không hợp lệ")).toBe(
      RETURN_REFUND_AMOUNT_INVALID_MESSAGE,
    );
    expect(returnAdminErrorMessage("Số tiền hoàn phải là số nguyên không âm.")).toBe(
      RETURN_REFUND_AMOUNT_INVALID_MESSAGE,
    );
    expect(returnAdminErrorMessage("Cách hoàn tiền không hợp lệ")).toBe(
      RETURN_REFUND_METHOD_INVALID_MESSAGE,
    );
    expect(returnAdminErrorMessage("Đơn hàng không còn ở trạng thái hoàn tất")).toBe(
      "Đơn hàng không còn ở trạng thái hoàn tất. Hãy tải lại trang.",
    );
    expect(returnAdminErrorMessage("Không đủ tồn kho")).toBe(
      "Không đủ tồn kho để nhận lại hàng.",
    );
  });

  it("lỗi quản trị lạ hoặc rỗng trả câu chung", () => {
    expect(returnAdminErrorMessage("permission denied for function")).toBe(
      RETURN_ADMIN_ACTION_ERROR_MESSAGE,
    );
    expect(returnAdminErrorMessage(null)).toBe(RETURN_ADMIN_ACTION_ERROR_MESSAGE);
    expect(returnAdminErrorMessage(undefined)).toBe(RETURN_ADMIN_ACTION_ERROR_MESSAGE);
  });
});

describe("schema kết quả hàm database", () => {
  it("nhận đúng kết quả tạo, duyệt, nhận hàng, hoàn tiền", () => {
    expect(
      createReturnRequestResultSchema.parse({
        id: REQUEST_A,
        order_id: ORDER_A,
        status: "cho_duyet",
        created_at: "2026-12-26T12:00:00+00:00",
      }).status,
    ).toBe("cho_duyet");

    expect(
      reviewReturnResultSchema.parse({
        id: REQUEST_A,
        order_id: ORDER_A,
        status: "tu_choi",
        review_note: "Không đủ điều kiện",
        reviewed_by: USER_A,
        reviewed_at: "2026-12-26T12:00:00+00:00",
      }).review_note,
    ).toBe("Không đủ điều kiện");

    expect(
      receiveReturnResultSchema.parse({
        id: REQUEST_A,
        order_id: ORDER_A,
        status: "da_nhan_hang",
        order_status: "doi_tra",
        restocked: 2,
        damaged: 1,
        received_by: USER_A,
        received_at: "2026-12-26T12:00:00+00:00",
      }).restocked,
    ).toBe(2);

    expect(
      markRefundedResultSchema.parse({
        id: REQUEST_A,
        order_id: ORDER_A,
        status: "da_hoan_tien",
        refund_amount: 500_000,
        refund_method: "chuyen_khoan",
        refunded_by: USER_A,
        refunded_at: "2026-12-26T12:00:00+00:00",
      }).refund_amount,
    ).toBe(500_000);
  });

  it("từ chối kết quả sai trạng thái hoặc sai kiểu", () => {
    expect(
      createReturnRequestResultSchema.safeParse({
        id: REQUEST_A,
        order_id: ORDER_A,
        status: "da_duyet",
        created_at: "2026-12-26T12:00:00+00:00",
      }).success,
    ).toBe(false);

    expect(
      reviewReturnResultSchema.safeParse({
        id: REQUEST_A,
        order_id: ORDER_A,
        status: "da_nhan_hang",
        review_note: null,
        reviewed_by: USER_A,
        reviewed_at: "2026-12-26T12:00:00+00:00",
      }).success,
    ).toBe(false);

    expect(
      receiveReturnResultSchema.safeParse({
        id: REQUEST_A,
        order_id: ORDER_A,
        status: "da_nhan_hang",
        order_status: "doi_tra",
        restocked: -1,
        damaged: 0,
        received_by: USER_A,
        received_at: "2026-12-26T12:00:00+00:00",
      }).success,
    ).toBe(false);

    expect(
      markRefundedResultSchema.safeParse({
        id: REQUEST_A,
        order_id: ORDER_A,
        status: "da_hoan_tien",
        refund_amount: 100,
        refund_method: "tien_mat",
        refunded_by: USER_A,
        refunded_at: "2026-12-26T12:00:00+00:00",
      }).success,
    ).toBe(true);
    expect(
      markRefundedResultSchema.safeParse({
        id: REQUEST_A,
        order_id: ORDER_A,
        status: "da_hoan_tien",
        refund_amount: 100,
        refund_method: "bitcoin",
        refunded_by: USER_A,
        refunded_at: "2026-12-26T12:00:00+00:00",
      }).success,
    ).toBe(false);
  });
});
