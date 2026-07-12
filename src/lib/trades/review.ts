import {
  TRADE_GRADES,
  TRADE_SETUP_TYPES,
  type TradeReview,
  type TradeGrade,
  type TradeSetupType,
} from "@/lib/trades/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type TradeReviewInput = {
  userId: string;
  tradeId?: string | null;
  groupId?: string | null;
  setupType?: string | null;
  grade?: string | null;
  summary?: string | null;
  whatWentWell?: string | null;
  whatWentWrong?: string | null;
  lessonsLearned?: string | null;
};

export type TradeReviewRow = {
  trade_id: string | null;
  group_id: string | null;
  user_id: string;
  setup_type: TradeSetupType | null;
  grade: TradeGrade | null;
  summary: string | null;
  what_went_well: string | null;
  what_went_wrong: string | null;
  lessons_learned: string | null;
};

type TradeReviewTarget =
  | { tradeId: string; groupId?: never }
  | { groupId: string; tradeId?: never };

type TradeReviewClient = {
  from(table: "trade_reviews"): {
    select(columns: "*"): {
      eq(column: "user_id", value: string): {
        eq(column: "trade_id" | "group_id", value: string): {
          maybeSingle(): Promise<{
            data: Record<string, unknown> | null;
            error: unknown;
          }>;
        };
      };
    };
  };
};

function cleanText(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function normalizeEnum<T extends string>(
  value: string | null | undefined,
  allowed: readonly T[],
  field: string,
): T | null {
  if (value == null || value === "") return null;
  if (!allowed.includes(value as T)) {
    throw new Error(
      `Invalid ${field} "${value}". Expected one of: ${allowed.join(", ")}.`,
    );
  }
  return value as T;
}

export function buildTradeReviewRow(input: TradeReviewInput): TradeReviewRow {
  if (!input.userId) throw new Error("userId is required.");

  const hasTrade = Boolean(input.tradeId);
  const hasGroup = Boolean(input.groupId);
  if (hasTrade === hasGroup) {
    throw new Error("Provide exactly one of tradeId or groupId.");
  }

  return {
    trade_id: input.tradeId ?? null,
    group_id: input.groupId ?? null,
    user_id: input.userId,
    setup_type: normalizeEnum(input.setupType, TRADE_SETUP_TYPES, "setup_type"),
    grade: normalizeEnum(input.grade, TRADE_GRADES, "grade"),
    summary: cleanText(input.summary),
    what_went_well: cleanText(input.whatWentWell),
    what_went_wrong: cleanText(input.whatWentWrong),
    lessons_learned: cleanText(input.lessonsLearned),
  };
}

export async function getTradeReview(
  userId: string,
  target: TradeReviewTarget,
  options: { client?: unknown } = {},
): Promise<TradeReview | null> {
  const supabase =
    (options.client as TradeReviewClient | undefined) ??
    ((await createSupabaseServerClient()) as TradeReviewClient | null);

  if (!supabase) return null;

  const targetColumn = target.tradeId !== undefined ? "trade_id" : "group_id";
  const targetId = target.tradeId ?? target.groupId;
  if (!targetId) throw new Error("A trade or campaign review target is required.");
  const { data, error } = await supabase
    .from("trade_reviews")
    .select("*")
    .eq("user_id", userId)
    .eq(targetColumn, targetId)
    .maybeSingle();

  if (error) throw error;
  return data ? mapTradeReview(data) : null;
}

function mapTradeReview(row: Record<string, unknown>): TradeReview {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    tradeId: nullableString(row.trade_id),
    groupId: nullableString(row.group_id),
    setupType: row.setup_type as TradeSetupType | null,
    grade: row.grade as TradeGrade | null,
    summary: nullableString(row.summary),
    whatWentWell: nullableString(row.what_went_well),
    whatWentWrong: nullableString(row.what_went_wrong),
    lessonsLearned: nullableString(row.lessons_learned),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function nullableString(value: unknown): string | null {
  return value == null ? null : String(value);
}
