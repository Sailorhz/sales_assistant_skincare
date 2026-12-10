/**
 * CosIng is the European Commission's cosmetic ingredient database. It is
 * informational: the binding rules are the annexes of Regulation (EC)
 * No 1223/2009, which CosIng mirrors.
 *
 *   II  prohibited          III restricted
 *   IV  allowed colorants   V   allowed preservatives   VI allowed UV filters
 */
export type CosingAnnex = "II" | "III" | "IV" | "V" | "VI";

export type CosingStatus = "active" | "not_active";

export type CosingIngredient = {
  substanceId: string;
  inciName: string;
  inciKey: string;
  innName: string | null;
  phEurName: string | null;
  chemicalName: string | null;
  description: string | null;
  casNo: string | null;
  ecNo: string | null;
  /** CosIng function names, e.g. "HUMECTANT", "SKIN CONDITIONING - EMOLLIENT". */
  functions: string[];
  /** CosIng's free-text restriction field, verbatim. */
  restrictionNote: string | null;
  /** Annex references parsed from restrictionNote, e.g. ["III/98", "V/3"]. */
  restrictionRefs: string[];
  annexEntryIds: string[];
  isPerfuming: boolean;
  inOfficialJournal: boolean;
  status: CosingStatus;
  sccsOpinionUrls: string[];
  syncedAt: string;
};

export type CosingAnnexEntry = {
  substanceId: string;
  annex: CosingAnnex;
  refNo: string | null;
  name: string;
  glossaryNames: string | null;
  casNo: string | null;
  ecNo: string | null;
  productTypeBodyParts: string | null;
  maximumConcentration: string | null;
  otherConditions: string | null;
  wordingOfConditions: string | null;
  relatedRegulations: string[];
  publicationDate: string | null;
  ingredientIds: string[];
  status: CosingStatus;
  sccsOpinionUrls: string[];
};

/**
 * What the annexes say about one ingredient.
 *
 * - "prohibited": only Annex II entries apply.
 * - "restricted": an Annex III entry applies (limits, conditions, warnings).
 * - "conditionally-allowed": on a positive list (IV, V or VI) with its limits.
 * - "needs-review": the picture is mixed or free-text only -- for example a
 *   colorant that is allowed in general but prohibited in hair dyes, or a
 *   "please consider whether entry 419 of Annex II applies" note. A person
 *   has to read the entries.
 * - "no-annex-entry": nothing in the annexes names it. Allowed by default,
 *   subject to the product's own safety assessment.
 */
export type CosingRegulatoryStatus =
  | "prohibited"
  | "restricted"
  | "conditionally-allowed"
  | "needs-review"
  | "no-annex-entry";

export type CosingIngredientAssessment = {
  status: CosingRegulatoryStatus;
  annexes: CosingAnnex[];
  entries: CosingAnnexEntry[];
  /** True when CosIng lists the ingredient as no longer active. */
  ingredientNotActive: boolean;
};

export type CosingInciMatch = {
  /** The name as written on the product's INCI list. */
  inputName: string;
  ingredient: CosingIngredient;
  /**
   * "name": the whole name matched. "name-part": only one slash-separated
   * part matched (e.g. "Aqua/Water/Eau" -> AQUA) -- worth a curator's glance.
   */
  matchedBy: "name" | "name-part";
  assessment: CosingIngredientAssessment;
};

export type CosingInciReport = {
  matches: CosingInciMatch[];
  /** Names with no CosIng match, or with an ambiguous one. */
  unmatched: string[];
};

export type CosingSyncRun = {
  id: string;
  completedAt: string | null;
  ingredientCount: number | null;
  annexEntryCount: number | null;
  functionCount: number | null;
};
