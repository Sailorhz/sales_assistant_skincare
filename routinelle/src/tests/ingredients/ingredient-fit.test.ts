import { describe, expect, it } from "vitest";

import { cosingInciKey } from "@/lib/cosing/inci-key";
import type { CosingIngredient, CosingInciReport } from "@/lib/domain/cosing";
import type { OnboardingAnswers } from "@/lib/domain/skin-profile";
import { emptyOnboardingAnswers } from "@/lib/domain/skin-profile";
import {
  assessProductIngredientFit,
  cautionContextsForProfile,
  findIngredientKnowledge,
  targetConditionsForProfile,
} from "@/lib/ingredients/ingredient-fit";
import { INGREDIENT_KNOWLEDGE } from "@/lib/ingredients/ingredient-knowledge";

const profile = (overrides: Partial<OnboardingAnswers>): OnboardingAnswers => ({
  ...emptyOnboardingAnswers,
  skinType: "balanced",
  sensitivity: "rarelySensitive",
  ...overrides,
});

const cosingIngredient = (overrides: Partial<CosingIngredient>): CosingIngredient => ({
  substanceId: "1",
  inciName: "X",
  inciKey: "X",
  innName: null,
  phEurName: null,
  chemicalName: null,
  description: null,
  casNo: null,
  ecNo: null,
  functions: [],
  restrictionNote: null,
  restrictionRefs: [],
  annexEntryIds: [],
  isPerfuming: false,
  inOfficialJournal: true,
  status: "active",
  sccsOpinionUrls: [],
  syncedAt: "2026-12-01T00:00:00.000Z",
  ...overrides,
});

describe("ingredient knowledge base", () => {
  it("cites a reference for every entry that makes a claim", () => {
    for (const entry of INGREDIENT_KNOWLEDGE) {
      if (entry.supports.length > 0 || entry.cautions.length > 0) {
        expect(entry.references.length, entry.inci).toBeGreaterThan(0);
      }
    }
  });

  it("stores INCI names in CosIng key form, with no duplicate names or aliases", () => {
    const seen = new Set<string>();
    for (const entry of INGREDIENT_KNOWLEDGE) {
      expect(entry.inci).toBe(cosingInciKey(entry.inci));
      for (const name of [entry.inci, ...(entry.aliases ?? [])]) {
        const key = cosingInciKey(name);
        expect(seen.has(key), key).toBe(false);
        seen.add(key);
      }
    }
  });

  it("matches label spellings, including multi-language names", () => {
    expect(findIngredientKnowledge("Niacinamide")?.inci).toBe("NIACINAMIDE");
    expect(findIngredientKnowledge("Parfum/Fragrance")?.inci).toBe("PARFUM");
    expect(findIngredientKnowledge(" butyrospermum  parkii butter ")?.inci).toBe(
      "BUTYROSPERMUM PARKII BUTTER",
    );
    expect(findIngredientKnowledge("Aqua/Water/Eau")).toBeUndefined();
    expect(findIngredientKnowledge("ZINC OXIDE [NANO]")?.inci).toBe("ZINC OXIDE");
    expect(findIngredientKnowledge("Titanium Dioxide (nano)")?.inci).toBe("TITANIUM DIOXIDE");
  });
});

describe("profile mapping", () => {
  it("derives target conditions from concerns, skin type and signals", () => {
    const targets = targetConditionsForProfile(
      profile({
        skinType: "oily",
        concerns: ["darkSpotsUnevenTone"],
        acneOilinessSignals: ["cloggedPores"],
        irritationBarrierSignals: ["tightOrDry"],
      }),
    );
    expect([...targets].sort()).toEqual(
      ["barrier", "blemishes", "darkSpotsUnevenTone", "hydration", "photoprotection", "poresOiliness"].sort(),
    );
  });

  it("separates a compromised barrier from general sensitivity", () => {
    expect(cautionContextsForProfile(profile({ sensitivity: "oftenSensitive" })).has("barrierCompromised")).toBe(
      false,
    );
    const compromised = cautionContextsForProfile(profile({ irritationBarrierSignals: ["stingingOrBurning"] }));
    expect(compromised.has("barrierCompromised")).toBe(true);
    expect(compromised.has("sensitive")).toBe(true);
  });
});

describe("assessProductIngredientFit", () => {
  it("credits supports only for conditions the profile wants, graded by evidence", () => {
    const fit = assessProductIngredientFit(
      ["Aqua", "Glycerin", "Niacinamide", "Panthenol"],
      profile({ skinType: "oily", concerns: ["poresOiliness"] }),
    );
    expect(fit.supports).toEqual([
      { condition: "poresOiliness", evidence: "moderate", ingredients: ["Niacinamide"] },
    ]);
    expect(fit.score).toBe(2);
    expect(fit.shouldAvoid).toBe(false);
  });

  it("keeps the best evidence level when several ingredients support a condition", () => {
    const fit = assessProductIngredientFit(
      ["Aqua", "Squalane", "Glycerin"],
      profile({ skinType: "dry" }),
    );
    expect(fit.supports).toContainEqual({
      condition: "hydration",
      evidence: "strong",
      ingredients: ["Squalane", "Glycerin"],
    });
  });

  it("avoids fragrance on a compromised barrier, cautions on sensitive skin, ignores it otherwise", () => {
    const inci = ["Aqua", "Glycerin", "Parfum", "Limonene", "Linalool"];

    const compromised = assessProductIngredientFit(inci, profile({ sensitivity: "currentlyUncomfortable" }));
    expect(compromised.shouldAvoid).toBe(true);

    const sensitive = assessProductIngredientFit(inci, profile({ sensitivity: "oftenSensitive" }));
    expect(sensitive.shouldAvoid).toBe(false);
    expect(sensitive.cautions.map((c) => c.code)).toEqual(["fragrance", "fragrance-allergen"]);

    const resilient = assessProductIngredientFit(inci, profile({}));
    expect(resilient.cautions).toEqual([]);
  });

  it("only flags drying alcohol when it is a main ingredient", () => {
    const dry = profile({ skinType: "dry" });
    expect(assessProductIngredientFit(["Aqua", "Alcohol Denat.", "Glycerin"], dry).cautions).toHaveLength(1);
    expect(
      assessProductIngredientFit(
        ["Aqua", "Glycerin", "Squalane", "Panthenol", "Urea", "Niacinamide", "Alcohol Denat."],
        dry,
      ).cautions,
    ).toEqual([]);
  });

  it("uses CosIng for EU prohibitions and function-class fallback", () => {
    const cosingReport: CosingInciReport = {
      unmatched: [],
      matches: [
        {
          inputName: "Butylene Glycol",
          matchedBy: "name",
          ingredient: cosingIngredient({ inciName: "BUTYLENE GLYCOL", functions: ["HUMECTANT", "SOLVENT"] }),
          assessment: { status: "no-annex-entry", annexes: [], entries: [], ingredientNotActive: false },
        },
        {
          inputName: "Butylphenyl Methylpropional",
          matchedBy: "name",
          ingredient: cosingIngredient({ inciName: "BUTYLPHENYL METHYLPROPIONAL" }),
          assessment: { status: "prohibited", annexes: ["II"], entries: [], ingredientNotActive: false },
        },
      ],
    };

    const fit = assessProductIngredientFit(
      ["Aqua", "Butylene Glycol", "Butylphenyl Methylpropional"],
      profile({ skinType: "dry" }),
      { cosingReport },
    );

    expect(fit.supports).toContainEqual({
      condition: "hydration",
      evidence: "function-class",
      ingredients: ["Butylene Glycol"],
    });
    expect(fit.cautions).toContainEqual(
      expect.objectContaining({ code: "eu-prohibited", severity: "avoid", position: 3 }),
    );
    expect(fit.shouldAvoid).toBe(true);
  });
});
