import { describe, expect, it } from "vitest";

import {
  boardLabels,
  emptyColumnMessage,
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

  it("provides side-specific empty states", () => {
    expect(emptyColumnMessage("highs")).toBe(
      "No stocks are up 4% or more in this sector.",
    );
    expect(emptyColumnMessage("lows")).toBe(
      "No stocks are down 4% or more in this sector.",
    );
  });
});
