/**
 * Read-only check of a real Supabase catalog against the ingredient-fit rules.
 * Skipped in `npm test`. Run with `npm run check:live-catalog`.
 *
 * Uses NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY from
 * .env.local (dev project), or LIVE_SUPABASE_URL / LIVE_SUPABASE_KEY to point
 * at another project (e.g. production). Only the public, published-catalog
 * read policy is used: nothing is written.
 */
import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { emptyOnboardingAnswers, type OnboardingAnswers } from "@/lib/domain/skin-profile";
import { assessProductIngredientFit } from "@/lib/ingredients/ingredient-fit";
import { generateStarterRoutine } from "@/lib/recommendation/routine-generator";
import { listPublishedCatalogProducts } from "@/lib/supabase/catalog-products";
import { getLatestPublishedRoutineVersionContext } from "@/lib/supabase/version-context";

const url = process.env.LIVE_SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.LIVE_SUPABASE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

describe.skipIf(!process.env.LIVE_CATALOG_CHECK)("live catalog ingredient fit", () => {
  it("reports empty steps and excluded products for irritated-skin profiles", async () => {
    expect(url && key, "Supabase URL and key are required").toBeTruthy();
    const supabase = createClient(url!, key!);
    const products = await listPublishedCatalogProducts(supabase);
    const versionContext = await getLatestPublishedRoutineVersionContext(supabase);
    expect(versionContext, "a published catalog version and rule version").toBeTruthy();

    console.log(`\nProject: ${new URL(url!).host}`);
    console.log(`Published products: ${products.length}`);
    console.log(`Rule version: ${versionContext!.ruleVersionKey}  Catalog version: ${versionContext!.catalogVersionKey}\n`);

    const base: OnboardingAnswers = {
      ...emptyOnboardingAnswers,
      skinType: "balanced",
      sensitivity: "rarelySensitive",
      localMarket: "france",
    };
    const profiles: Record<string, Partial<OnboardingAnswers>> = {
      resilient: {},
      oftenSensitive: { sensitivity: "oftenSensitive" },
      currentlyUncomfortable: { sensitivity: "currentlyUncomfortable" },
      stingingOrBurning: { irritationBarrierSignals: ["stingingOrBurning"] },
      redness: { irritationBarrierSignals: ["redness"] },
      recentStrongActives: { irritationBarrierSignals: ["recentStrongActives"] },
    };

    console.log("budget    profile                  state          options per step");
    for (const budget of ["notSure", "low", "moderate", "premium"] as const) {
      for (const [name, overrides] of Object.entries(profiles)) {
        const profile = { ...base, ...overrides, budget };
        const routine = generateStarterRoutine({ profile, products, versionContext: versionContext! });
        const steps = routine.sections
          .flatMap((section) => section.steps.map((step) => `${section.id}.${step.role}:${step.productOptions.length}`))
          .join(" ");
        console.log(`${budget.padEnd(9)} ${name.padEnd(24)} ${routine.state.padEnd(14)} ${steps}`);
      }
    }

    const compromised = { ...base, irritationBarrierSignals: ["stingingOrBurning" as const] };
    const avoided = products.filter((product) => assessProductIngredientFit(product.inciList, compromised).shouldAvoid);
    console.log(`\nExcluded for a compromised barrier by ingredient fit: ${avoided.length} of ${products.length}`);
    for (const product of avoided) {
      const reasons = assessProductIngredientFit(product.inciList, compromised)
        .cautions.filter((caution) => caution.severity === "avoid")
        .map((caution) => `${caution.code} (${caution.ingredient}, #${caution.position})`)
        .join(", ");
      console.log(`  ${product.routineStep.padEnd(8)} ${product.priceBand.padEnd(8)} ${product.brandName} - ${product.productName}: ${reasons}`);
    }
  }, 60_000);
});
