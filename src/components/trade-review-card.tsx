import type { TradeReview } from "@/lib/trades/types";

export function TradeReviewCard({ review }: { review: TradeReview }) {
  const sections = [
    ["Summary", review.summary],
    ["What went well", review.whatWentWell],
    ["What went wrong", review.whatWentWrong],
    ["Lessons learned", review.lessonsLearned],
  ].filter((section): section is [string, string] => Boolean(section[1]));

  return (
    <section className="mt-8 rounded-md border border-cyan-300/20 bg-cyan-300/[0.045] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-cyan-300">
            Trade review
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {review.setupType ? <ReviewBadge>{setupLabel(review.setupType)}</ReviewBadge> : null}
            {review.grade ? <ReviewBadge>Grade {review.grade}</ReviewBadge> : null}
          </div>
        </div>
        <p className="font-mono text-xs text-zinc-500">
          Reviewed {formatReviewDate(review.updatedAt)}
        </p>
      </div>

      {sections.length ? (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          {sections.map(([label, value]) => (
            <div key={label}>
              <h3 className="text-sm font-semibold text-zinc-200">{label}</h3>
              <p className="mt-1.5 whitespace-pre-wrap text-sm leading-6 text-zinc-400">
                {value}
              </p>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function ReviewBadge({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full border border-white/10 bg-black/20 px-2.5 py-1 text-xs text-zinc-200">
      {children}
    </span>
  );
}

function setupLabel(value: string) {
  const label = value.replaceAll("_", " ");
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function formatReviewDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}
