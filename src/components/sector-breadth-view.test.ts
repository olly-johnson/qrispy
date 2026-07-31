import { describe, expect, it } from "vitest";

import {
  boardLabels,
  emptyColumnMessage,
  formatHitCount,
  formatMoverValue,
} from "./sector-breadth-view";

describe("sector high/low board presentation", () => {
  it("uses the labels from the reference board", () => {
    expect(boardLabels()).toEqual(["Highs / Lows", "New Highs", "New Lows"]);
  });

  it("formats ticker-chip moves consistently", () => {
    expect(formatMoverValue(8.236)).toBe("+8.24%");
    expect(formatMoverValue(-8)).toBe("-8.00%");
  });

  it("labels industry totals as hits", () => {
    expect(formatHitCount(1)).toBe("1 hit");
    expect(formatHitCount(24)).toBe("24 hits");
  });

  it("provides side-specific empty states", () => {
    expect(emptyColumnMessage("highs")).toBe(
      "No stocks are up 4% or more in this sector.",
    );
    expect(emptyColumnMessage("lows")).toBe(
      "No stocks are down 4% or more in this sector.",
    );
  });
});
