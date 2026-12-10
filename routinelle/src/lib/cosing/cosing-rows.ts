import type {
  CosingAnnex,
  CosingAnnexEntry,
  CosingIngredient,
  CosingStatus,
  CosingSyncRun,
} from "@/lib/domain/cosing";

export type CosingIngredientRow = {
  substance_id: string;
  inci_name: string;
  inci_key: string;
  inn_name: string | null;
  ph_eur_name: string | null;
  chemical_name: string | null;
  description: string | null;
  cas_no: string | null;
  ec_no: string | null;
  functions: string[] | null;
  restriction_note: string | null;
  restriction_refs: string[] | null;
  annex_entry_ids: string[] | null;
  is_perfuming: boolean;
  in_official_journal: boolean;
  status: CosingStatus;
  sccs_opinion_urls: string[] | null;
  synced_at: string;
};

export type CosingAnnexEntryRow = {
  substance_id: string;
  annex: CosingAnnex;
  ref_no: string | null;
  name: string;
  glossary_names: string | null;
  cas_no: string | null;
  ec_no: string | null;
  product_type_body_parts: string | null;
  maximum_concentration: string | null;
  other_conditions: string | null;
  wording_of_conditions: string | null;
  related_regulations: string[] | null;
  publication_date: string | null;
  ingredient_ids: string[] | null;
  status: CosingStatus;
  sccs_opinion_urls: string[] | null;
};

export type CosingSyncRunRow = {
  id: string;
  completed_at: string | null;
  ingredient_count: number | null;
  annex_entry_count: number | null;
  function_count: number | null;
};

export function mapCosingIngredientRow(row: CosingIngredientRow): CosingIngredient {
  return {
    substanceId: row.substance_id,
    inciName: row.inci_name,
    inciKey: row.inci_key,
    innName: row.inn_name,
    phEurName: row.ph_eur_name,
    chemicalName: row.chemical_name,
    description: row.description,
    casNo: row.cas_no,
    ecNo: row.ec_no,
    functions: row.functions ?? [],
    restrictionNote: row.restriction_note,
    restrictionRefs: row.restriction_refs ?? [],
    annexEntryIds: row.annex_entry_ids ?? [],
    isPerfuming: row.is_perfuming,
    inOfficialJournal: row.in_official_journal,
    status: row.status,
    sccsOpinionUrls: row.sccs_opinion_urls ?? [],
    syncedAt: row.synced_at,
  };
}

export function mapCosingAnnexEntryRow(row: CosingAnnexEntryRow): CosingAnnexEntry {
  return {
    substanceId: row.substance_id,
    annex: row.annex,
    refNo: row.ref_no,
    name: row.name,
    glossaryNames: row.glossary_names,
    casNo: row.cas_no,
    ecNo: row.ec_no,
    productTypeBodyParts: row.product_type_body_parts,
    maximumConcentration: row.maximum_concentration,
    otherConditions: row.other_conditions,
    wordingOfConditions: row.wording_of_conditions,
    relatedRegulations: row.related_regulations ?? [],
    publicationDate: row.publication_date,
    ingredientIds: row.ingredient_ids ?? [],
    status: row.status,
    sccsOpinionUrls: row.sccs_opinion_urls ?? [],
  };
}

export function mapCosingSyncRunRow(row: CosingSyncRunRow): CosingSyncRun {
  return {
    id: row.id,
    completedAt: row.completed_at,
    ingredientCount: row.ingredient_count,
    annexEntryCount: row.annex_entry_count,
    functionCount: row.function_count,
  };
}
