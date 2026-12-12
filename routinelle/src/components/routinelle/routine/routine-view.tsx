"use client";

import type {
  GeneratedRoutine,
  RoutineNoSafeMatchReason,
  RoutineRecommendationState,
  RoutineTextureMismatchReason,
} from "@/lib/domain/routine";
import type { RoutineExplanationBundle } from "@/lib/domain/explanation";

const textureMismatchLabel: Record<RoutineTextureMismatchReason, string> = {
  "richer-than-typical-for-oily-skin": "richer texture than typically suited to oily skin",
  "lighter-than-typical-for-dry-skin": "lighter texture than typically suited to dry skin",
};

// Internal state codes are never shown to users as-is.
export const stepStateLabel: Record<RoutineRecommendationState, string> = {
  recommended: "Recommended",
  caution: "Use with care",
  "no-safe-match": "No match yet",
  "safety-blocked": "Paused",
};

export const noSafeMatchLabel: Record<RoutineNoSafeMatchReason, string> = {
  "no-eligible-product":
    "We don't have a product that fits this step for your profile yet.",
  "budget-market-gap":
    "We don't have a product for this step in your budget and market yet.",
  "safety-filtered":
    "Products for this step are held back because of your answers.",
};

function trackProductClick(routineId: string, productId: string) {
  void fetch("/api/product-actions/click", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    // keepalive lets the request finish if the page is backgrounded as the
    // retailer tab opens (iOS Safari).
    keepalive: true,
    body: JSON.stringify({ routineId, productId, linkStatus: "available" }),
  });
}

export function RoutineView({
  routine,
  explanations,
}: {
  routine: GeneratedRoutine;
  explanations?: RoutineExplanationBundle;
}) {
  return (
    <section className="space-y-5" aria-labelledby="routine-title">
      <div className="space-y-2">
        <h1 id="routine-title" className="text-2xl font-semibold">
          Your starter routine
        </h1>
        <p className="text-sm leading-6 text-[#53685d]">
          {routine.state === "safety-blocked"
            ? "Based on your answers, we're pausing product suggestions for now."
            : "Based on your answers, here is a simple AM and PM routine. Open \"Why this step\" to see why each product fits."}
        </p>
      </div>

      {routine.safetyMessages.length > 0 ? (
        <div className="rounded-lg border border-[#d6c48d] bg-[#fff8e6] p-4 text-sm">
          {routine.safetyMessages.map((message) => (
            <p key={message}>{message}</p>
          ))}
        </div>
      ) : null}

      {routine.state !== "safety-blocked" && explanations?.gentleStartExplanation ? (
        <div className="rounded-lg border border-[#c8d2c7] bg-[#eef4ed] p-4 text-sm text-[#31463a]">
          {explanations.gentleStartExplanation}
        </div>
      ) : null}

      {routine.state !== "safety-blocked" && explanations?.neutralityStatement ? (
        <p className="rounded-lg border border-[#d8d0c3] bg-white p-4 text-sm leading-6 text-[#53685d]">
          {explanations.neutralityStatement}
        </p>
      ) : null}

      {routine.state === "safety-blocked" ? null : (
      <div className="grid gap-4 md:grid-cols-2">
        {routine.sections.map((section) => (
          <div
            key={section.id}
            className="rounded-lg border border-[#d8d0c3] bg-white p-4"
          >
            <h2 className="text-lg font-semibold">{section.title}</h2>
            <div className="mt-4 grid gap-3">
              {section.steps.map((step) => (
                <div
                  key={step.id}
                  className="rounded-lg border border-[#e4ddd2] bg-[#fbfaf7] p-3"
                >
                  <p className="font-semibold">{step.title}</p>
                  <p className="mt-1 text-sm text-[#53685d]">
                    {step.frequency} · {stepStateLabel[step.state] ?? step.state}
                  </p>
                  {explanations?.stepExplanations.find(
                    (item) => item.stepId === step.id,
                  ) ? (
                    <details className="mt-2 text-sm text-[#53685d]">
                      <summary className="cursor-pointer font-semibold text-[#31463a]">
                        Why this step
                      </summary>
                      <p className="mt-2">
                        {
                          explanations.stepExplanations.find(
                            (item) => item.stepId === step.id,
                          )?.detail
                        }
                      </p>
                      <ul className="mt-3 space-y-3">
                        {explanations.productRationales
                          .filter((rationale) => rationale.stepId === step.id)
                          .map((rationale) => {
                            const option = step.productOptions.find(
                              (item) => item.productId === rationale.productId,
                            );
                            return (
                              <li key={rationale.productId}>
                                <p className="font-semibold text-[#1f2a24]">
                                  {option?.brandName} {option?.productName}
                                </p>
                                <p className="mt-1">{rationale.ingredientFunction}</p>
                                <p className="mt-1">{rationale.skinFit}</p>
                              </li>
                            );
                          })}
                      </ul>
                    </details>
                  ) : null}
                  {step.noSafeMatchReason ? (
                    <p className="mt-2 text-sm text-[#7a6846]">
                      {noSafeMatchLabel[step.noSafeMatchReason] ??
                        "We don't have a product for this step yet."}
                    </p>
                  ) : null}
                  <ul className="mt-2 space-y-1 text-sm text-[#53685d]">
                    {step.productOptions.map((option) => (
                      <li key={option.productId}>
                        {option.productUrl ? (
                          <a
                            href={option.productUrl}
                            target="_blank"
                            rel="noreferrer"
                            onClick={() => trackProductClick(routine.id, option.productId)}
                            className="font-semibold text-[#31463a] underline underline-offset-4"
                          >
                            {option.brandName} {option.productName}
                          </a>
                        ) : (
                          <span>
                            {option.brandName} {option.productName}
                          </span>
                        )}
                        {option.isBudgetBackfill ? (
                          <span className="ml-2 text-xs text-[#7a6846]">
                            (a more affordable option, shown alongside your selected budget)
                          </span>
                        ) : null}
                        {option.textureMismatchReason ? (
                          <span className="ml-2 text-xs text-[#7a6846]">
                            ({textureMismatchLabel[option.textureMismatchReason]})
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                  {step.cautions.length > 0 ? (
                    <div className="mt-2 rounded-md border border-[#d6c48d] bg-[#fff8e6] p-2 text-sm text-[#53685d]">
                      {step.cautions.map((caution) => (
                        <p key={caution}>{caution}</p>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      )}
    </section>
  );
}
