import { renderToStaticMarkup } from "react-dom/server";

import { TradeReviewCard } from "@/components/trade-review-card";
import type { TradeReview } from "@/lib/trades/types";

describe("TradeReviewCard", () => {
  it("renders every populated field from a stored review", () => {
    const html = renderToStaticMarkup(<TradeReviewCard review={review} />);

    expect(html).toContain("Trade review");
    expect(html).toContain("Parabolic short");
    expect(html).toContain("Grade F");
    expect(html).toContain("Waited for the extension.");
    expect(html).toContain("Correct setup.");
    expect(html).toContain("Entry was early.");
    expect(html).toContain("Wait for weakness.");
  });

  it("does not render empty review sections", () => {
    const html = renderToStaticMarkup(
      <TradeReviewCard
        review={{
          ...review,
          whatWentWell: null,
          whatWentWrong: null,
          lessonsLearned: null,
        }}
      />,
    );

    expect(html).not.toContain("What went well");
    expect(html).not.toContain("What went wrong");
    expect(html).not.toContain("Lessons learned");
  });
});

const review: TradeReview = {
  id: "review-1",
  userId: "user-1",
  tradeId: "trade-1",
  groupId: null,
  setupType: "parabolic_short",
  grade: "F",
  summary: "Waited for the extension.",
  whatWentWell: "Correct setup.",
  whatWentWrong: "Entry was early.",
  lessonsLearned: "Wait for weakness.",
  createdAt: "2026-06-22T12:00:00.000Z",
  updatedAt: "2026-06-24T12:00:00.000Z",
};
