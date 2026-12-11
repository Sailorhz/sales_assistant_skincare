import { cosingInciKey, cosingInciKeyParts } from "@/lib/cosing/inci-key";
import type { CosingInciReport } from "@/lib/domain/cosing";
import type {
  EvidenceLevel,
  IngredientCautionContext,
  IngredientCautionHit,
  IngredientConditionHit,
  IngredientKnowledgeEntry,
  ProductIngredientFit,
  SkinCondition,
} from "@/lib/domain/ingredient-fit";
import type { OnboardingAnswers } from "@/lib/domain/skin-profile";
import { INGREDIENT_KNOWLEDGE } from "@/lib/ingredients/ingredient-knowledge";

const EVIDENCE_WEIGHT: Record<EvidenceLevel, number> = {
  strong: 3,
  moderate: 2,
  limited: 1,
  "function-class": 0.5,
};

const EVIDENCE_ORDER: EvidenceLevel[] = ["strong", "moderate", "limited", "function-class"];

const CAUTION_PENALTY = 2;

/**
 * Lower-confidence fallback for ingredients with no curated entry: what the
 * CosIng function class implies. Kept deliberately small.
 */
const COSING_FUNCTION_SUPPORTS: Record<string, SkinCondition[]> = {
  HUMECTANT: ["hydration"],
  "SKIN CONDITIONING - HUMECTANT": ["hydration"],
  "SKIN CONDITIONING - EMOLLIENT": ["hydration"],
  EMOLLIENT: ["hydration"],
  "UV FILTER": ["photoprotection"],
  "UV ABSORBER": ["photoprotection"],
};

function buildKnowledgeIndex(entries: IngredientKnowledgeEntry[]) {
  const index = new Map<string, IngredientKnowledgeEntry>();
  for (const entry of entries) {
    for (const name of [entry.inci, ...(entry.aliases ?? [])]) {
      index.set(cosingInciKey(name), entry);
    }
  }
  return index;
}

const KNOWLEDGE_INDEX = buildKnowledgeIndex(INGREDIENT_KNOWLEDGE);

/** Curated entry for a label name, trying the whole name, then "Aqua/Water"-style parts. */
export function findIngredientKnowledge(rawLabelName: string) {
  // EU labels must mark nanomaterials as "ZINC OXIDE [NANO]" (Reg. 1223/2009
  // Art. 19(1)(g)); the marker is not part of the INCI name.
  const labelName = rawLabelName.replace(/\s*[[(]\s*nano\s*[\])]/gi, "");
  const whole = KNOWLEDGE_INDEX.get(cosingInciKey(labelName));
  if (whole) return whole;

  const partHits = cosingInciKeyParts(labelName)
    .map((part) => KNOWLEDGE_INDEX.get(part))
    .filter((hit): hit is IngredientKnowledgeEntry => hit !== undefined);
  // Same rule as the CosIng matcher: only an unambiguous single-part hit counts.
  return new Set(partHits).size === 1 ? partHits[0] : undefined;
}

/** Every INCI name the knowledge base relies on, for validating against CosIng. */
export function ingredientKnowledgeInciNames() {
  return INGREDIENT_KNOWLEDGE.map((entry) => entry.inci);
}

/**
 * The conditions a profile is looking for. Photoprotection is always wanted:
 * daily sunscreen is the routine's baseline.
 */
export function targetConditionsForProfile(profile: OnboardingAnswers): Set<SkinCondition> {
  const targets = new Set<SkinCondition>(["photoprotection"]);

  for (const concern of profile.concerns) {
    if (concern !== "notSure") targets.add(concern);
  }

  if (profile.skinType === "dry" || profile.skinType === "dryCombination") targets.add("hydration");
  if (profile.skinType === "oily" || profile.skinType === "oilyCombination") targets.add("poresOiliness");

  for (const signal of profile.acneOilinessSignals) {
    if (signal === "frequentBlemishes" || signal === "cloggedPores") targets.add("blemishes");
    if (signal === "excessShine" || signal === "cloggedPores") targets.add("poresOiliness");
    if (signal === "postBlemishMarks") targets.add("darkSpotsUnevenTone");
  }

  for (const signal of profile.irritationBarrierSignals) {
    if (signal === "tightOrDry" || signal === "flakingOrRough") {
      targets.add("hydration");
      targets.add("barrier");
    }
    if (signal === "redness" || signal === "stingingOrBurning") {
      targets.add("irritationRedness");
      targets.add("barrier");
    }
    if (signal === "recentStrongActives") targets.add("barrier");
  }

  if (profile.sensitivity === "currentlyUncomfortable") targets.add("barrier");

  return targets;
}

/** Profile states that switch caution rules on. "any" always applies. */
export function cautionContextsForProfile(profile: OnboardingAnswers): Set<IngredientCautionContext> {
  const contexts = new Set<IngredientCautionContext>(["any"]);
  const signals = profile.irritationBarrierSignals;

  const barrierCompromised =
    profile.sensitivity === "currentlyUncomfortable" ||
    signals.some((signal) =>
      ["stingingOrBurning", "redness", "recentStrongActives"].includes(signal),
    );
  const sensitive =
    barrierCompromised ||
    profile.sensitivity === "oftenSensitive" ||
    signals.some((signal) => signal !== "none" && signal !== "notSure");
  const dry =
    profile.skinType === "dry" ||
    profile.skinType === "dryCombination" ||
    signals.some((signal) => signal === "tightOrDry" || signal === "flakingOrRough");

  if (barrierCompromised) contexts.add("barrierCompromised");
  if (sensitive) contexts.add("sensitive");
  if (dry) contexts.add("dry");

  return contexts;
}

type SupportAccumulator = Map<SkinCondition, { evidence: EvidenceLevel; ingredients: string[] }>;

function addSupport(
  acc: SupportAccumulator,
  condition: SkinCondition,
  evidence: EvidenceLevel,
  ingredient: string,
) {
  const current = acc.get(condition);
  if (!current) {
    acc.set(condition, { evidence, ingredients: [ingredient] });
    return;
  }
  if (EVIDENCE_ORDER.indexOf(evidence) < EVIDENCE_ORDER.indexOf(current.evidence)) {
    current.evidence = evidence;
  }
  if (!current.ingredients.includes(ingredient)) current.ingredients.push(ingredient);
}

/**
 * How a product's INCI list fits a profile: which wanted conditions its
 * ingredients support (graded by evidence) and which cautions apply.
 *
 * Pure. Pass a CosIng report for the same INCI list to add two things the
 * curated table can't know: function-class supports for uncurated
 * ingredients, and EU regulatory flags (Annex II prohibited -> avoid for
 * everyone; mixed/free-text annex status -> caution for everyone).
 */
export function assessProductIngredientFit(
  inciList: string[],
  profile: OnboardingAnswers,
  options: { cosingReport?: CosingInciReport } = {},
): ProductIngredientFit {
  const targets = targetConditionsForProfile(profile);
  const contexts = cautionContextsForProfile(profile);
  const supportAcc: SupportAccumulator = new Map();
  const cautions: IngredientCautionHit[] = [];
  const curatedNames = new Set<string>();

  inciList.forEach((labelName, index) => {
    const position = index + 1;
    const entry = findIngredientKnowledge(labelName);
    if (!entry) return;
    curatedNames.add(labelName);

    for (const support of entry.supports) {
      if (targets.has(support.condition)) {
        addSupport(supportAcc, support.condition, support.evidence, labelName);
      }
    }

    for (const rule of entry.cautions) {
      if (!contexts.has(rule.context)) continue;
      if (rule.maxPosition !== undefined && position > rule.maxPosition) continue;
      cautions.push({
        code: rule.code,
        context: rule.context,
        severity: rule.severity,
        ingredient: labelName,
        position,
      });
    }
  });

  if (options.cosingReport) {
    for (const match of options.cosingReport.matches) {
      const position = inciList.indexOf(match.inputName) + 1;

      if (match.assessment.status === "prohibited") {
        cautions.push({
          code: "eu-prohibited",
          context: "any",
          severity: "avoid",
          ingredient: match.inputName,
          position,
        });
      } else if (match.assessment.status === "needs-review") {
        cautions.push({
          code: "eu-review-needed",
          context: "any",
          severity: "caution",
          ingredient: match.inputName,
          position,
        });
      }

      if (curatedNames.has(match.inputName)) continue;
      for (const fn of match.ingredient.functions) {
        for (const condition of COSING_FUNCTION_SUPPORTS[fn.toUpperCase()] ?? []) {
          if (targets.has(condition)) {
            addSupport(supportAcc, condition, "function-class", match.inputName);
          }
        }
      }
    }
  }

  // One caution per (code, context): several fragrance allergens are one concern, not five.
  const dedupedCautions = cautions.filter(
    (caution, index) =>
      cautions.findIndex((other) => other.code === caution.code && other.context === caution.context) ===
      index,
  );

  const supports: IngredientConditionHit[] = [...supportAcc.entries()]
    .map(([condition, value]) => ({ condition, ...value }))
    .sort(
      (a, b) =>
        EVIDENCE_ORDER.indexOf(a.evidence) - EVIDENCE_ORDER.indexOf(b.evidence) ||
        a.condition.localeCompare(b.condition),
    );

  const score =
    supports.reduce((total, hit) => total + EVIDENCE_WEIGHT[hit.evidence], 0) -
    new Set(dedupedCautions.map((caution) => caution.code)).size * CAUTION_PENALTY;

  return {
    supports,
    cautions: dedupedCautions,
    score,
    shouldAvoid: dedupedCautions.some((caution) => caution.severity === "avoid"),
  };
}
