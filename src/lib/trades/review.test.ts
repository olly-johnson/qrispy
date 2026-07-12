import { buildTradeReviewRow, getTradeReview } from "@/lib/trades/review";

describe("buildTradeReviewRow", () => {
  const base = { tradeId: "t1", userId: "u1" };

  it("maps a full trade review to a snake_case row", () => {
    expect(
      buildTradeReviewRow({
        ...base,
        setupType: "parabolic_short",
        grade: "F",
        summary: "Shorted CAR into strength.",
        whatWentWell: "Right stock to watch.",
        whatWentWrong: "Shorted before the dot; held overnight.",
        lessonsLearned: "Only short on a dot day or the day after.",
      }),
    ).toEqual({
      trade_id: "t1",
      group_id: null,
      user_id: "u1",
      setup_type: "parabolic_short",
      grade: "F",
      summary: "Shorted CAR into strength.",
      what_went_well: "Right stock to watch.",
      what_went_wrong: "Shorted before the dot; held overnight.",
      lessons_learned: "Only short on a dot day or the day after.",
    });
  });

  it("attaches to a group when given groupId", () => {
    const row = buildTradeReviewRow({ userId: "u1", groupId: "g1", grade: "F" });
    expect(row.group_id).toBe("g1");
    expect(row.trade_id).toBeNull();
    expect(row.grade).toBe("F");
  });

  it("trims text and turns blanks into null", () => {
    const row = buildTradeReviewRow({ ...base, summary: "  hi  ", whatWentWell: "   " });
    expect(row.summary).toBe("hi");
    expect(row.what_went_well).toBeNull();
  });

  it("defaults missing setup_type and grade to null", () => {
    const row = buildTradeReviewRow(base);
    expect(row.setup_type).toBeNull();
    expect(row.grade).toBeNull();
  });

  it("rejects an invalid grade", () => {
    expect(() => buildTradeReviewRow({ ...base, grade: "Z" })).toThrow(/Invalid grade/);
  });

  it("rejects an invalid setup_type", () => {
    expect(() =>
      buildTradeReviewRow({ ...base, setupType: "swing" }),
    ).toThrow(/Invalid setup_type/);
  });

  it("requires userId", () => {
    expect(() => buildTradeReviewRow({ tradeId: "t1", userId: "" })).toThrow(/userId/);
  });

  it("requires exactly one of tradeId or groupId", () => {
    expect(() => buildTradeReviewRow({ userId: "u1" })).toThrow(/exactly one/);
    expect(() =>
      buildTradeReviewRow({ userId: "u1", tradeId: "t1", groupId: "g1" }),
    ).toThrow(/exactly one/);
  });
});

describe("getTradeReview", () => {
  it.each([
    ["trade", { tradeId: "trade-1" }, "trade_id", "trade-1"],
    ["campaign", { groupId: "group-1" }, "group_id", "group-1"],
  ] as const)("loads an owner-scoped %s review", async (_label, target, column, id) => {
    const maybeSingle = vi.fn().mockResolvedValue({
      data: {
        id: "review-1",
        user_id: "user-1",
        trade_id: target.tradeId ?? null,
        group_id: target.groupId ?? null,
        setup_type: "parabolic_short",
        grade: "F",
        summary: "Waited for the extension.",
        what_went_well: "Correct setup.",
        what_went_wrong: "Entry was early.",
        lessons_learned: "Wait for weakness.",
        created_at: "2026-06-22T12:00:00.000Z",
        updated_at: "2026-06-24T12:00:00.000Z",
      },
      error: null,
    });
    const targetEq = vi.fn(() => ({ maybeSingle }));
    const userEq = vi.fn(() => ({ eq: targetEq }));
    const select = vi.fn(() => ({ eq: userEq }));
    const from = vi.fn(() => ({ select }));

    await expect(
      getTradeReview("user-1", target, { client: { from } }),
    ).resolves.toEqual({
      id: "review-1",
      userId: "user-1",
      tradeId: target.tradeId ?? null,
      groupId: target.groupId ?? null,
      setupType: "parabolic_short",
      grade: "F",
      summary: "Waited for the extension.",
      whatWentWell: "Correct setup.",
      whatWentWrong: "Entry was early.",
      lessonsLearned: "Wait for weakness.",
      createdAt: "2026-06-22T12:00:00.000Z",
      updatedAt: "2026-06-24T12:00:00.000Z",
    });

    expect(from).toHaveBeenCalledWith("trade_reviews");
    expect(userEq).toHaveBeenCalledWith("user_id", "user-1");
    expect(targetEq).toHaveBeenCalledWith(column, id);
  });

  it("returns null when the target has no stored review", async () => {
    const from = vi.fn(() => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          }),
        }),
      }),
    }));

    await expect(
      getTradeReview("user-1", { tradeId: "trade-1" }, { client: { from } }),
    ).resolves.toBeNull();
  });
});
