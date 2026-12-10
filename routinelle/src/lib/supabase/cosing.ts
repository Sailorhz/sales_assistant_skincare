import type { SupabaseClient } from "@supabase/supabase-js";

import {
  mapCosingAnnexEntryRow,
  mapCosingIngredientRow,
  mapCosingSyncRunRow,
  type CosingAnnexEntryRow,
  type CosingIngredientRow,
  type CosingSyncRunRow,
} from "@/lib/cosing/cosing-rows";
import { cosingInciKey } from "@/lib/cosing/inci-key";
import { buildCosingInciReport, cosingLookupNames } from "@/lib/cosing/inci-report";
import { ingredientKnowledgeInciNames } from "@/lib/ingredients/ingredient-fit";
import type { CosingInciReport } from "@/lib/domain/cosing";

/** CosIng ingredients whose INCI name matches any of `names` (case- and spacing-insensitive). */
export async function lookupCosingIngredients(supabase: SupabaseClient, names: string[]) {
  if (names.length === 0) return [];

  const { data, error } = await supabase.rpc("cosing_lookup_ingredients", { names });

  if (error) {
    throw error;
  }

  return ((data ?? []) as CosingIngredientRow[]).map(mapCosingIngredientRow);
}

/** Annex II-VI entries that apply to any of the given CosIng ingredient ids. */
export async function lookupCosingAnnexEntries(supabase: SupabaseClient, ingredientIds: string[]) {
  if (ingredientIds.length === 0) return [];

  const { data, error } = await supabase.rpc("cosing_lookup_annex_entries", {
    p_ingredient_ids: ingredientIds,
  });

  if (error) {
    throw error;
  }

  return ((data ?? []) as CosingAnnexEntryRow[]).map(mapCosingAnnexEntryRow);
}

/**
 * Looks up a product's INCI list in CosIng: functions and regulatory status
 * for each ingredient that matches, plus the names that did not. Meant for
 * one product at a time; Supabase caps a response at 1,000 rows by default.
 */
export async function getCosingInciReport(
  supabase: SupabaseClient,
  inciList: string[],
): Promise<CosingInciReport> {
  const ingredients = await lookupCosingIngredients(supabase, cosingLookupNames(inciList));
  const annexEntries = await lookupCosingAnnexEntries(
    supabase,
    ingredients.map((ingredient) => ingredient.substanceId),
  );

  return buildCosingInciReport(inciList, ingredients, annexEntries);
}

/** The last completed CosIng sync, for showing how fresh the data is. Null if never synced. */
export async function getLatestCosingSync(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from("cosing_sync_runs")
    .select("id, completed_at, ingredient_count, annex_entry_count, function_count")
    .eq("status", "completed")
    .order("completed_at", { ascending: false })
    .limit(1)
    .maybeSingle<CosingSyncRunRow>();

  if (error) {
    throw error;
  }

  return data ? mapCosingSyncRunRow(data) : null;
}

/**
 * INCI names in the curated ingredient knowledge base that CosIng does not
 * know. Should be empty after a sync; a hit is usually a typo or a renamed
 * INCI and means that entry never matches the CosIng side of a report.
 */
export async function checkIngredientKnowledgeAgainstCosing(supabase: SupabaseClient) {
  const names = ingredientKnowledgeInciNames();
  const found = new Set(
    (await lookupCosingIngredients(supabase, names)).map((ingredient) => cosingInciKey(ingredient.inciName)),
  );

  return names.filter((name) => !found.has(cosingInciKey(name)));
}
