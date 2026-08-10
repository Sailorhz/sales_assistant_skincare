import type {
  ExplanationTraceRef,
  ProductFitBadge,
  RoutineCautionExplanation,
  RoutineExplanationBundle,
  StepExplanation,
} from "@/lib/domain/explanation";
import type { GeneratedRoutine, RoutineProductOption, RoutineStep } from "@/lib/domain/routine";
import type { OnboardingAnswers } from "@/lib/domain/skin-profile";
import { getAnswerLabels } from "@/lib/domain/skin-profile-summary";
import { isDryLeaning, isOilyLeaning } from "@/lib/recommendation/product-matching";
import { isApprovedCosmeticCopy } from "@/lib/safety/claim-guardrails";

const stepPurpose: Record<RoutineStep["role"], string> = {
  cleanser: "Removes daily residue so later steps sit on clean skin.",
  moisturizer: "Supports hydration and comfort in a simple routine.",
  sunscreen: "Helps protect skin from daily UV exposure.",
  support: "Adds focused cosmetic support only when the profile can handle it.",
};

function fitBadges(option: RoutineProductOption, profile: OnboardingAnswers): ProductFitBadge[] {
  const badges: ProductFitBadge[] = [];

  if (option.fitNotes.some((note) => ["hydrating", "barrier-support", "gentle"].includes(note))) {
    badges.push("hydration-support", "barrier-friendly");
  }

  // isBudgetBackfill is false whenever the user has no real budget
  // preference (notSure/flexible/unset), so this already covers those cases
  // correctly without repeating that check here.
  if (!option.isBudgetBackfill) {
    badges.push("budget-fit");
  }

  if (option.availabilityStatus === "available") {
    badges.push("locally-available");
  }

  if (profile.concerns.includes("blemishes") && option.fitNotes.some((note) => ["blemish", "blemish-support", "oiliness"].includes(note))) {
    badges.push("acne-prone-fit");
  }

  return Array.from(new Set(badges));
}

/**
 * Grounded only in signals product-matching.ts actually uses (texture fit,
 * budget fit) -- deliberately does not claim a connection to `concerns`,
 * since concerns currently only affect which steps exist (e.g. whether
 * Support is included), never which specific product fills a step.
 */
function buildSkinFitSentence(option: RoutineProductOption, profile: OnboardingAnswers): string {
  const parts: string[] = [];

  if (option.textureMismatchReason) {
    const skinTypeLabel = getAnswerLabels(profile, "skinType").toLowerCase();
    parts.push(
      `Included as the best available option for this step -- its texture isn't a typical match for ${skinTypeLabel} skin.`,
    );
  } else if (isOilyLeaning(profile.skinType) || isDryLeaning(profile.skinType)) {
    const skinTypeLabel = getAnswerLabels(profile, "skinType").toLowerCase();
    parts.push(`Its texture fits ${skinTypeLabel} skin.`);
  }

  if (option.isBudgetBackfill) {
    parts.push("Shown as a more affordable alternative alongside your selected budget.");
  } else if (profile.budget && profile.budget !== "notSure" && profile.budget !== "flexible") {
    const budgetLabel = getAnswerLabels(profile, "budget").toLowerCase();
    parts.push(`Fits your selected ${budgetLabel} budget.`);
  }

  return parts.length > 0 ? parts.join(" ") : "Matched to this step based on your profile answers.";
}

function cleanCopy(value: string) {
  return isApprovedCosmeticCopy(value)
    ? value
    : "This explanation is unavailable because the copy needs review.";
}

function buildStepExplanation(step: RoutineStep): StepExplanation {
  return {
    stepId: step.id,
    concisePurpose: cleanCopy(stepPurpose[step.role]),
    detail: cleanCopy(
      `${step.title} is included as a ${step.frequency.toLowerCase()} ${step.timeOfUse.toUpperCase()} step so the routine stays simple and structured.`,
    ),
    traceRefs: step.explanationRefs.map((ref) => ({
      type: "approved_copy",
      id: ref.key,
      label: ref.label,
      audience: "internal",
    })),
  };
}

function traceRef(ref: ExplanationTraceRef): ExplanationTraceRef {
  return ref;
}

function cautionExplanations(routine: GeneratedRoutine): RoutineCautionExplanation[] {
  return routine.conflicts.map((conflict) => ({
    id: conflict.code,
    severity:
      conflict.severity === "block"
        ? "block"
        : conflict.severity === "caution"
          ? "strong"
          : "mild",
    message: cleanCopy(conflict.message),
    traceRefs: [
      {
        type: "rule",
        id: conflict.code,
        label: conflict.code,
        audience: "internal",
      },
    ],
  }));
}

export function buildRoutineExplanationBundle(
  routine: GeneratedRoutine,
  profile: OnboardingAnswers,
): RoutineExplanationBundle {
  const steps = routine.sections.flatMap((section) => section.steps);
  const productRationales = steps.flatMap((step) =>
    step.productOptions.map((option) => ({
      productId: option.productId,
      stepId: step.id,
      ingredientFunction: cleanCopy(
        option.fitNotes.length > 0
          ? `Key product notes: ${option.fitNotes.map((note) => note.replace(/-/g, " ")).join(", ")}.`
          : "Product facts support this routine role.",
      ),
      skinFit: cleanCopy(buildSkinFitSentence(option, profile)),
      budgetAvailabilityFit: cleanCopy(
        `${option.priceBand} budget band; availability status: ${option.availabilityStatus}.`,
      ),
      cautionNotes: step.cautions.map(cleanCopy),
      fitBadges: fitBadges(option, profile),
      externalLinkLabel: option.productUrl
        ? "External retailer/product link"
        : null,
      traceRefs: [
        traceRef({
          type: "product",
          id: option.productId,
          label: option.productName,
          audience: "internal",
        }),
        traceRef({
          type: "version",
          id: routine.versionContext.catalogVersionId,
          label: routine.versionContext.catalogVersionKey,
          audience: "internal",
        }),
      ],
    })),
  );

  return {
    stepExplanations: steps.map(buildStepExplanation),
    productRationales,
    cautionExplanations: cautionExplanations(routine),
    gentleStartExplanation:
      routine.variant === "gentle-start"
        ? cleanCopy("This routine starts conservatively because your answers suggest comfort or barrier support should come first.")
        : null,
    safetyExplanation:
      routine.state === "safety-blocked"
        ? cleanCopy("Based on your answers, Routinelle is pausing product guidance and suggesting professional care before product changes.")
        : null,
    neutralityStatement: cleanCopy(
      "Recommendations are based on profile fit, routine role, ingredient facts, budget, and availability. Retailer links are separate from ranking logic.",
    ),
  };
}
