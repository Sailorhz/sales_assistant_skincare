import { cosingInciKey, cosingInciKeyParts } from "@/lib/cosing/inci-key";
import type {
  CosingAnnex,
  CosingAnnexEntry,
  CosingIngredient,
  CosingIngredientAssessment,
  CosingInciMatch,
  CosingInciReport,
  CosingRegulatoryStatus,
} from "@/lib/domain/cosing";

const ANNEX_ORDER: CosingAnnex[] = ["II", "III", "IV", "V", "VI"];

/** "III/98" for an entry; CosIng writes some ref numbers with a space ("12 a"). */
export function cosingAnnexRef(entry: CosingAnnexEntry) {
  return `${entry.annex}/${(entry.refNo ?? "").replace(/\s/g, "")}`;
}

/**
 * Annex entries that apply to an ingredient. CosIng records the link three
 * ways -- on the entry, on the ingredient, and as "III/98" text on the
 * ingredient -- and none is complete on its own (titanium dioxide is linked
 * only by the text), so any of them counts. Keep in step with the SQL
 * function cosing_lookup_annex_entries. Entries CosIng marks as no longer
 * active are left out.
 */
export function annexEntriesForIngredient(
  ingredient: CosingIngredient,
  annexEntries: CosingAnnexEntry[],
) {
  return annexEntries.filter(
    (entry) =>
      entry.status === "active" &&
      (entry.ingredientIds.includes(ingredient.substanceId) ||
        ingredient.annexEntryIds.includes(entry.substanceId) ||
        ingredient.restrictionRefs.includes(cosingAnnexRef(entry))),
  );
}

export function assessCosingIngredient(
  ingredient: CosingIngredient,
  annexEntries: CosingAnnexEntry[],
): CosingIngredientAssessment {
  const entries = annexEntriesForIngredient(ingredient, annexEntries);
  const annexes = ANNEX_ORDER.filter((annex) => entries.some((entry) => entry.annex === annex));

  let status: CosingRegulatoryStatus;
  if (annexes.length === 0) {
    // A restriction note with no matching entry is free text ("please
    // consider whether entry 419 of Annex II applies") or cites an entry that
    // is not in the data. Either way it is not safe to call it unrestricted.
    status = ingredient.restrictionNote ? "needs-review" : "no-annex-entry";
  } else if (annexes.includes("II")) {
    // Annex II alongside another annex means "prohibited in one use, allowed
    // in another" (e.g. a colorant banned only in hair dyes).
    status = annexes.length === 1 ? "prohibited" : "needs-review";
  } else if (annexes.includes("III")) {
    status = "restricted";
  } else {
    status = "conditionally-allowed";
  }

  return {
    status,
    annexes,
    entries,
    ingredientNotActive: ingredient.status !== "active",
  };
}

/** CosIng has a few names listed twice; prefer the active, better-described row. */
function pickPreferred(candidates: CosingIngredient[]) {
  return [...candidates].sort(
    (a, b) =>
      Number(b.status === "active") - Number(a.status === "active") ||
      b.functions.length - a.functions.length ||
      a.substanceId.localeCompare(b.substanceId),
  )[0];
}

/** Every key worth sending to the database for a product's INCI list. */
export function cosingLookupNames(inciList: string[]) {
  const names = new Set<string>();
  for (const name of inciList) {
    const key = cosingInciKey(name);
    if (!key) continue;
    names.add(key);
    for (const part of cosingInciKeyParts(name)) names.add(part);
  }
  return [...names];
}

/**
 * Matches a product's INCI list against CosIng rows already fetched for it.
 * Pure: pass in the ingredients and annex entries, get back what matched,
 * what the annexes say about each, and what could not be matched.
 */
export function buildCosingInciReport(
  inciList: string[],
  ingredients: CosingIngredient[],
  annexEntries: CosingAnnexEntry[],
): CosingInciReport {
  const byKey = new Map<string, CosingIngredient[]>();
  for (const ingredient of ingredients) {
    const key = cosingInciKey(ingredient.inciName);
    byKey.set(key, [...(byKey.get(key) ?? []), ingredient]);
  }

  const matches: CosingInciMatch[] = [];
  const unmatched: string[] = [];

  for (const inputName of inciList) {
    if (!cosingInciKey(inputName)) continue;

    let matchedBy: CosingInciMatch["matchedBy"] = "name";
    let candidates = byKey.get(cosingInciKey(inputName));

    if (!candidates) {
      // Fall back to slash-separated parts, but only when exactly one part
      // is a CosIng name. Two different hits would be a guess.
      const partHits = cosingInciKeyParts(inputName)
        .map((part) => byKey.get(part))
        .filter((hit): hit is CosingIngredient[] => hit !== undefined);
      if (partHits.length === 1) {
        candidates = partHits[0];
        matchedBy = "name-part";
      }
    }

    if (!candidates) {
      unmatched.push(inputName);
      continue;
    }

    const ingredient = pickPreferred(candidates);
    matches.push({
      inputName,
      ingredient,
      matchedBy,
      assessment: assessCosingIngredient(ingredient, annexEntries),
    });
  }

  return { matches, unmatched };
}
