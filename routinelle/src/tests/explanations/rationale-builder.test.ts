import { describe, expect, it } from "vitest";

import { buildRoutineExplanationBundle } from "@/lib/explanations/rationale-builder";
import type { GeneratedRoutine, RoutineProductOption, RoutineStep } from "@/lib/domain/routine";
import { emptyOnboardingAnswers } from "@/lib/domain/skin-profile";
import type { OnboardingAnswers } from "@/lib/domain/skin-profile";

const versionContext = {
  catalogVersionId: "11111111-1111-4111-8111-111111111111",
  catalogVersionKey: "catalog-test",
  ruleVersionId: "22222222-2222-4222-8222-222222222222",
  ruleVersionKey: "rules-test",
};

const baseOption: RoutineProductOption = {
  productId: "p1",
  brandName: "Brand",
  productName: "Product",
  routineStep: "cleanse",
  priceBand: "low",
  retailerName: null,
  productUrl: null,
  availabilityStatus: "available",
  fitNotes: [],
  sourceProductUpdatedAt: "2026-05-19T00:00:00.000Z",
  isBudgetBackfill: false,
  textureMismatchReason: null,
};

function buildStep(productOptions: RoutineProductOption[]): RoutineStep {
  return {
    id: "cleanse-am",
    role: "cleanser",
    routineStep: "cleanse",
    title: "Cleanse",
    timeOfUse: "am",
    frequency: "daily",
    state: "recommended",
    productOptions,
    noSafeMatchReason: null,
    cautions: [],
    explanationRefs: [],
    conflictRefs: [],
  };
}

function buildRoutine(productOptions: RoutineProductOption[]): GeneratedRoutine {
  return {
    id: "routine-1",
    profileHash: "hash",
    variant: "standard",
    state: "ready",
    sections: [{ id: "am", title: "Morning", steps: [buildStep(productOptions)] }],
    versionContext,
    conflicts: [],
    safetyMessages: [],
    generatedAt: "2026-05-19T00:00:00.000Z",
  };
}

describe("buildRoutineExplanationBundle: budget-fit badge", () => {
  it("does not tag a low-band backfill product as budget-fit when the user asked for premium", () => {
    const profile: OnboardingAnswers = { ...emptyOnboardingAnswers, budget: "premium" };
    const routine = buildRoutine([{ ...baseOption, priceBand: "low", isBudgetBackfill: true }]);

    const bundle = buildRoutineExplanationBundle(routine, profile);

    expect(bundle.productRationales[0].fitBadges).not.toContain("budget-fit");
  });

  it("still tags a genuinely matching product as budget-fit", () => {
    const profile: OnboardingAnswers = { ...emptyOnboardingAnswers, budget: "premium" };
    const routine = buildRoutine([
      { ...baseOption, priceBand: "premium", isBudgetBackfill: false },
    ]);

    const bundle = buildRoutineExplanationBundle(routine, profile);

    expect(bundle.productRationales[0].fitBadges).toContain("budget-fit");
  });

  it("tags a low-band product as budget-fit when the user's own budget is low", () => {
    const profile: OnboardingAnswers = { ...emptyOnboardingAnswers, budget: "low" };
    const routine = buildRoutine([{ ...baseOption, priceBand: "low", isBudgetBackfill: false }]);

    const bundle = buildRoutineExplanationBundle(routine, profile);

    expect(bundle.productRationales[0].fitBadges).toContain("budget-fit");
  });

  it("tags every product as budget-fit when the user has no explicit budget preference", () => {
    const profile: OnboardingAnswers = { ...emptyOnboardingAnswers, budget: "flexible" };
    const routine = buildRoutine([{ ...baseOption, priceBand: "low", isBudgetBackfill: false }]);

    const bundle = buildRoutineExplanationBundle(routine, profile);

    expect(bundle.productRationales[0].fitBadges).toContain("budget-fit");
  });
});

describe("buildRoutineExplanationBundle: skinFit copy", () => {
  it("explains a texture mismatch instead of claiming a generic fit", () => {
    const profile: OnboardingAnswers = { ...emptyOnboardingAnswers, skinType: "oily" };
    const routine = buildRoutine([
      { ...baseOption, textureMismatchReason: "richer-than-typical-for-oily-skin" },
    ]);

    const skinFit = buildRoutineExplanationBundle(routine, profile).productRationales[0].skinFit;

    expect(skinFit).toContain("isn't a typical match");
    expect(skinFit).toContain("oily");
  });

  it("says the texture fits when there's no mismatch and skin type is oily/dry-leaning", () => {
    const profile: OnboardingAnswers = { ...emptyOnboardingAnswers, skinType: "dry" };
    const routine = buildRoutine([{ ...baseOption, textureMismatchReason: null }]);

    const skinFit = buildRoutineExplanationBundle(routine, profile).productRationales[0].skinFit;

    expect(skinFit).toContain("Its texture fits");
    expect(skinFit).toContain("dry");
  });

  it("explains a budget backfill instead of implying it matches the chosen budget", () => {
    const profile: OnboardingAnswers = { ...emptyOnboardingAnswers, budget: "premium" };
    const routine = buildRoutine([{ ...baseOption, isBudgetBackfill: true }]);

    const skinFit = buildRoutineExplanationBundle(routine, profile).productRationales[0].skinFit;

    expect(skinFit).toContain("more affordable alternative");
  });

  it("names the actual selected budget when the product genuinely matches it", () => {
    const profile: OnboardingAnswers = { ...emptyOnboardingAnswers, budget: "moderate" };
    const routine = buildRoutine([{ ...baseOption, isBudgetBackfill: false, priceBand: "moderate" }]);

    const skinFit = buildRoutineExplanationBundle(routine, profile).productRationales[0].skinFit;

    expect(skinFit).toContain("Fits your selected moderate budget");
  });

  it("never references concerns -- product selection doesn't actually use them", () => {
    const profile: OnboardingAnswers = {
      ...emptyOnboardingAnswers,
      concerns: ["blemishes", "poresOiliness"],
    };
    const routine = buildRoutine([baseOption]);

    const skinFit = buildRoutineExplanationBundle(routine, profile).productRationales[0].skinFit;

    expect(skinFit.toLowerCase()).not.toContain("blemish");
    expect(skinFit.toLowerCase()).not.toContain("pore");
    expect(skinFit.toLowerCase()).not.toContain("concern");
  });

  it("falls back to a generic sentence when no specific signal applies", () => {
    const profile: OnboardingAnswers = { ...emptyOnboardingAnswers, skinType: "balanced", budget: "notSure" };
    const routine = buildRoutine([baseOption]);

    const skinFit = buildRoutineExplanationBundle(routine, profile).productRationales[0].skinFit;

    expect(skinFit).toBe("Matched to this step based on your profile answers.");
  });
});

describe("buildRoutineExplanationBundle: ingredientFunction copy", () => {
  it("formats hyphenated function tags as readable words", () => {
    const routine = buildRoutine([{ ...baseOption, fitNotes: ["barrier-support", "rich-texture"] }]);

    const ingredientFunction = buildRoutineExplanationBundle(routine, emptyOnboardingAnswers)
      .productRationales[0].ingredientFunction;

    expect(ingredientFunction).toBe("Key product notes: barrier support, rich texture.");
  });
});
