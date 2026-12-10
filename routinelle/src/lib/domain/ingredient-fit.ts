/**
 * Ingredient-to-skin-condition matching.
 *
 * A "condition" here is a cosmetic goal or skin state Routinelle can address
 * (hydration, oiliness, uneven tone, ...), never a disease. Supports and
 * cautions come from a curated, cited knowledge base keyed by INCI name; CosIng
 * is used to validate those names and as a lower-confidence fallback through
 * its function classes (HUMECTANT, UV FILTER, ...).
 */
export type SkinCondition =
  | "hydration"
  | "barrier"
  | "blemishes"
  | "poresOiliness"
  | "darkSpotsUnevenTone"
  | "earlyAgingSupport"
  | "irritationRedness"
  | "photoprotection";

/**
 * How well the cosmetic effect is supported.
 * - strong: several controlled trials or an established consensus.
 * - moderate: at least one controlled trial plus mechanistic support.
 * - limited: small or single studies, or mechanism only.
 * - function-class: no curated entry; inferred from the CosIng function only.
 */
export type EvidenceLevel = "strong" | "moderate" | "limited" | "function-class";

/** Profile states that make an ingredient worth a caution. */
export type IngredientCautionContext =
  /** Stinging/burning, visible redness, currently uncomfortable, or recent strong actives. */
  | "barrierCompromised"
  /** Often sensitive, or any irritation/barrier signal. */
  | "sensitive"
  /** Dry-leaning skin type, or tight/dry or flaking signals. */
  | "dry"
  /** Applies to every profile (e.g. an Annex II prohibited ingredient). */
  | "any";

/**
 * - avoid: the product is excluded for that profile.
 * - caution: kept, ranked behind better-suited options.
 */
export type IngredientCautionSeverity = "avoid" | "caution";

export type IngredientCautionCode =
  | "fragrance"
  | "fragrance-allergen"
  | "essential-oil"
  | "exfoliating-acid"
  | "retinoid"
  | "low-ph-vitamin-c"
  | "high-alcohol"
  | "cooling-agent"
  | "urea-sting"
  | "eu-prohibited"
  | "eu-review-needed";

export type IngredientSupport = {
  condition: SkinCondition;
  evidence: Exclude<EvidenceLevel, "function-class">;
};

export type IngredientCautionRule = {
  code: IngredientCautionCode;
  context: IngredientCautionContext;
  severity: IngredientCautionSeverity;
  /**
   * Only when the ingredient sits at or above this INCI position (1-based).
   * EU labels list ingredients above 1% in descending order, so position is a
   * rough proxy for concentration.
   */
  maxPosition?: number;
};

export type IngredientKnowledgeEntry = {
  /** CosIng INCI name (upper case), validated against cosing_ingredients. */
  inci: string;
  /** Other label spellings that mean the same ingredient (e.g. FRAGRANCE). */
  aliases?: string[];
  supports: IngredientSupport[];
  cautions: IngredientCautionRule[];
  /** Short citations backing the supports and cautions. Curator-facing. */
  references: string[];
};

export type IngredientConditionHit = {
  condition: SkinCondition;
  /** Best evidence level among the matching ingredients. */
  evidence: EvidenceLevel;
  /** Label names (as written on the product) that support it. */
  ingredients: string[];
};

export type IngredientCautionHit = {
  code: IngredientCautionCode;
  context: IngredientCautionContext;
  severity: IngredientCautionSeverity;
  ingredient: string;
  position: number;
};

export type ProductIngredientFit = {
  /** Profile conditions this product's ingredients support. */
  supports: IngredientConditionHit[];
  /** Cautions that apply to this profile. */
  cautions: IngredientCautionHit[];
  /** Higher is a better fit. Supports add evidence weight, cautions subtract. */
  score: number;
  /** True when any caution has severity "avoid" for this profile. */
  shouldAvoid: boolean;
};
