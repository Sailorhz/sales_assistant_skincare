import type { IngredientCautionRule, IngredientKnowledgeEntry } from "@/lib/domain/ingredient-fit";

/**
 * Curated ingredient-to-condition knowledge, keyed by CosIng INCI name.
 *
 * Rules for adding an entry:
 * - Every support needs a reference in `references` (peer-reviewed study,
 *   review, or SCCS opinion). No marketing sources, no retailer copy.
 * - Grade evidence conservatively (see EvidenceLevel). One small trial is
 *   "limited", however good the result looks.
 * - Effects are cosmetic (appearance, feel, hydration), never therapeutic.
 * - Regulatory limits come from CosIng / Reg. (EC) 1223/2009 at runtime,
 *   not from this file.
 * - `inci` must exist in CosIng: the knowledge check test and
 *   checkIngredientKnowledgeAgainstCosing() catch typos.
 */

// --- shared caution sets ---------------------------------------------------

const FRAGRANCE_CAUTIONS: IngredientCautionRule[] = [
  { code: "fragrance", context: "barrierCompromised", severity: "avoid" },
  { code: "fragrance", context: "sensitive", severity: "caution" },
];

const FRAGRANCE_ALLERGEN_CAUTIONS: IngredientCautionRule[] = [
  { code: "fragrance-allergen", context: "barrierCompromised", severity: "caution" },
  { code: "fragrance-allergen", context: "sensitive", severity: "caution" },
];

const ESSENTIAL_OIL_CAUTIONS: IngredientCautionRule[] = [
  { code: "essential-oil", context: "barrierCompromised", severity: "avoid" },
  { code: "essential-oil", context: "sensitive", severity: "caution" },
];

const EXFOLIATING_ACID_CAUTIONS: IngredientCautionRule[] = [
  { code: "exfoliating-acid", context: "barrierCompromised", severity: "avoid" },
  { code: "exfoliating-acid", context: "sensitive", severity: "caution" },
];

const RETINOID_CAUTIONS: IngredientCautionRule[] = [
  { code: "retinoid", context: "barrierCompromised", severity: "avoid" },
  { code: "retinoid", context: "sensitive", severity: "caution" },
];

const UV_FILTER_REFS = [
  "Hughes MCB et al. Sunscreen and prevention of skin aging: a randomized trial. Ann Intern Med 2013;158:781-90.",
];

const FRAGRANCE_REFS = [
  "SCCS/1459/11. Opinion on fragrance allergens in cosmetic products (2012).",
  "Commission Regulation (EU) 2023/1545 (labelling of fragrance allergens).",
];

const ESSENTIAL_OIL_REFS = [
  "de Groot AC, Schmidt E. Essential oils, part III: chemical composition. Dermatitis 2016;27:161-9.",
  ...FRAGRANCE_REFS,
];

function uvFilter(inci: string): IngredientKnowledgeEntry {
  return {
    inci,
    supports: [
      { condition: "photoprotection", evidence: "strong" },
      { condition: "earlyAgingSupport", evidence: "strong" },
      { condition: "darkSpotsUnevenTone", evidence: "moderate" },
    ],
    cautions: [],
    references: UV_FILTER_REFS,
  };
}

function fragranceAllergen(inci: string): IngredientKnowledgeEntry {
  return { inci, supports: [], cautions: FRAGRANCE_ALLERGEN_CAUTIONS, references: FRAGRANCE_REFS };
}

function essentialOil(inci: string): IngredientKnowledgeEntry {
  return { inci, supports: [], cautions: ESSENTIAL_OIL_CAUTIONS, references: ESSENTIAL_OIL_REFS };
}

// --- entries ---------------------------------------------------------------

export const INGREDIENT_KNOWLEDGE: IngredientKnowledgeEntry[] = [
  // Humectants, barrier lipids, emollients and occlusives
  {
    inci: "GLYCERIN",
    aliases: ["GLYCEROL"],
    supports: [
      { condition: "hydration", evidence: "strong" },
      { condition: "barrier", evidence: "moderate" },
    ],
    cautions: [],
    references: [
      "Fluhr JW, Darlenski R, Surber C. Glycerol and the skin: holistic approach to its origin and functions. Br J Dermatol 2008;159:23-34.",
    ],
  },
  {
    inci: "SODIUM HYALURONATE",
    supports: [{ condition: "hydration", evidence: "moderate" }],
    cautions: [],
    references: [
      "Pavicic T et al. Efficacy of cream-based novel formulations of hyaluronic acid of different molecular weights in anti-wrinkle treatment. J Drugs Dermatol 2011;10:990-1000.",
    ],
  },
  {
    inci: "HYALURONIC ACID",
    supports: [{ condition: "hydration", evidence: "moderate" }],
    cautions: [],
    references: [
      "Pavicic T et al. Efficacy of cream-based novel formulations of hyaluronic acid of different molecular weights in anti-wrinkle treatment. J Drugs Dermatol 2011;10:990-1000.",
    ],
  },
  ...["CERAMIDE NP", "CERAMIDE AP", "CERAMIDE EOP", "CERAMIDE NS"].map(
    (inci): IngredientKnowledgeEntry => ({
      inci,
      supports: [
        { condition: "barrier", evidence: "moderate" },
        { condition: "hydration", evidence: "moderate" },
      ],
      cautions: [],
      references: [
        "Meckfessel MH, Brandt S. The structure, function, and importance of ceramides in skin and their use as therapeutic agents in skin-care products. J Am Acad Dermatol 2014;71:177-84.",
      ],
    }),
  ),
  {
    inci: "PANTHENOL",
    aliases: ["DEXPANTHENOL"],
    supports: [
      { condition: "barrier", evidence: "moderate" },
      { condition: "hydration", evidence: "moderate" },
      { condition: "irritationRedness", evidence: "limited" },
    ],
    cautions: [],
    references: [
      "Proksch E, Nissen HP. Dexpanthenol enhances skin barrier repair and reduces inflammation after sodium lauryl sulphate-induced irritation. J Dermatolog Treat 2002;13:173-8.",
    ],
  },
  {
    inci: "UREA",
    supports: [
      { condition: "hydration", evidence: "strong" },
      { condition: "barrier", evidence: "moderate" },
    ],
    cautions: [{ code: "urea-sting", context: "barrierCompromised", severity: "caution" }],
    references: [
      "Pan M, Heinecke G, Bernardo S, Tsui C, Levitt J. Urea: a comprehensive review of the clinical literature. Dermatol Online J 2013;19:20392.",
    ],
  },
  {
    inci: "PETROLATUM",
    supports: [
      { condition: "barrier", evidence: "strong" },
      { condition: "hydration", evidence: "strong" },
    ],
    cautions: [],
    references: [
      "Ghadially R, Halkier-Sorensen L, Elias PM. Effects of petrolatum on stratum corneum structure and function. J Am Acad Dermatol 1992;26:387-96.",
    ],
  },
  {
    inci: "SQUALANE",
    supports: [{ condition: "hydration", evidence: "limited" }],
    cautions: [],
    references: [
      "Huang ZR, Lin YK, Fang JY. Biological and pharmacological activities of squalene and related compounds: potential uses in cosmetic dermatology. Molecules 2009;14:540-54.",
    ],
  },
  {
    inci: "BUTYROSPERMUM PARKII BUTTER",
    aliases: ["SHEA BUTTER"],
    supports: [{ condition: "hydration", evidence: "limited" }],
    cautions: [],
    references: [
      "Lin TK, Zhong L, Santiago JL. Anti-inflammatory and skin barrier repair effects of topical application of some plant oils. Int J Mol Sci 2018;19:70.",
    ],
  },

  // Niacinamide
  {
    inci: "NIACINAMIDE",
    supports: [
      { condition: "barrier", evidence: "moderate" },
      { condition: "poresOiliness", evidence: "moderate" },
      { condition: "darkSpotsUnevenTone", evidence: "moderate" },
      { condition: "earlyAgingSupport", evidence: "moderate" },
      { condition: "irritationRedness", evidence: "limited" },
    ],
    cautions: [],
    references: [
      "Tanno O et al. Nicotinamide increases biosynthesis of ceramides as well as other stratum corneum lipids to improve the epidermal permeability barrier. Br J Dermatol 2000;143:524-31.",
      "Draelos ZD, Matsubara A, Smiles K. The effect of 2% niacinamide on facial sebum production. J Cosmet Laser Ther 2006;8:96-101.",
      "Bissett DL et al. Niacinamide: a B vitamin that improves aging facial skin appearance. Dermatol Surg 2005;31:860-5.",
      "Draelos ZD, Ertel K, Berge C. Niacinamide-containing facial moisturizer improves skin barrier and benefits subjects with rosacea. Cutis 2005;76:135-41.",
    ],
  },

  // Exfoliating acids
  {
    inci: "SALICYLIC ACID",
    supports: [
      { condition: "blemishes", evidence: "moderate" },
      { condition: "poresOiliness", evidence: "moderate" },
    ],
    cautions: [
      ...EXFOLIATING_ACID_CAUTIONS,
      { code: "exfoliating-acid", context: "dry", severity: "caution" },
    ],
    references: [
      "Arif T. Salicylic acid as a peeling agent: a comprehensive review. Clin Cosmet Investig Dermatol 2015;8:455-61.",
    ],
  },
  ...["GLYCOLIC ACID", "LACTIC ACID", "MANDELIC ACID"].map(
    (inci): IngredientKnowledgeEntry => ({
      inci,
      supports: [
        { condition: "darkSpotsUnevenTone", evidence: "moderate" },
        { condition: "earlyAgingSupport", evidence: "moderate" },
      ],
      cautions: EXFOLIATING_ACID_CAUTIONS,
      references: [
        "Kornhauser A, Coelho SG, Hearing VJ. Applications of hydroxy acids: classification, mechanisms, and photoactivity. Clin Cosmet Investig Dermatol 2010;3:135-42.",
      ],
    }),
  ),
  {
    inci: "GLUCONOLACTONE",
    supports: [
      { condition: "earlyAgingSupport", evidence: "limited" },
      { condition: "hydration", evidence: "limited" },
    ],
    // Polyhydroxy acids are gentler than AHAs: no caution for merely sensitive skin.
    cautions: [{ code: "exfoliating-acid", context: "barrierCompromised", severity: "caution" }],
    references: [
      "Edison BL, Green BA, Wildnauer RH, Sigler ML. A polyhydroxy acid skin care regimen provides antiaging effects comparable to an alpha-hydroxyacid regimen. Cutis 2004;73(2 Suppl):14-7.",
    ],
  },

  // Retinoids and alternatives
  ...["RETINOL", "RETINAL", "RETINYL PALMITATE", "HYDROXYPINACOLONE RETINOATE"].map(
    (inci): IngredientKnowledgeEntry => ({
      inci,
      supports: [
        {
          condition: "earlyAgingSupport",
          evidence: inci === "RETINOL" || inci === "RETINAL" ? "strong" : "limited",
        },
      ],
      cautions: RETINOID_CAUTIONS,
      references: [
        "Kong R et al. A comparative study of the effects of retinol and retinoic acid on histological, molecular, and clinical properties of human skin. J Cosmet Dermatol 2016;15:49-57.",
        "Commission Regulation (EU) 2024/996 (vitamin A concentration limits in cosmetics).",
      ],
    }),
  ),
  {
    inci: "BAKUCHIOL",
    supports: [{ condition: "earlyAgingSupport", evidence: "limited" }],
    cautions: [],
    references: [
      "Dhaliwal S et al. Prospective, randomized, double-blind assessment of topical bakuchiol and retinol for facial photoageing. Br J Dermatol 2019;180:289-96.",
    ],
  },

  // Tone and brightening
  {
    inci: "ASCORBIC ACID",
    supports: [
      { condition: "darkSpotsUnevenTone", evidence: "moderate" },
      { condition: "earlyAgingSupport", evidence: "moderate" },
    ],
    cautions: [{ code: "low-ph-vitamin-c", context: "barrierCompromised", severity: "caution" }],
    references: [
      "Al-Niaimi F, Chiang NYZ. Topical vitamin C and the skin: mechanisms of action and clinical applications. J Clin Aesthet Dermatol 2017;10:14-7.",
    ],
  },
  ...[
    "3-O-ETHYL ASCORBIC ACID",
    "ASCORBYL GLUCOSIDE",
    "SODIUM ASCORBYL PHOSPHATE",
    "MAGNESIUM ASCORBYL PHOSPHATE",
  ].map(
    (inci): IngredientKnowledgeEntry => ({
      inci,
      supports: [{ condition: "darkSpotsUnevenTone", evidence: "limited" }],
      cautions: [],
      references: [
        "Al-Niaimi F, Chiang NYZ. Topical vitamin C and the skin: mechanisms of action and clinical applications. J Clin Aesthet Dermatol 2017;10:14-7.",
      ],
    }),
  ),
  {
    inci: "TRANEXAMIC ACID",
    supports: [{ condition: "darkSpotsUnevenTone", evidence: "moderate" }],
    cautions: [],
    references: [
      "Kim SJ et al. Efficacy and possible mechanisms of topical tranexamic acid in melasma. Clin Exp Dermatol 2016;41:480-5.",
    ],
  },
  {
    inci: "ALPHA-ARBUTIN",
    supports: [{ condition: "darkSpotsUnevenTone", evidence: "limited" }],
    cautions: [],
    references: [
      "SCCS/1642/22. Final opinion on the safety of alpha-arbutin and beta-arbutin in cosmetic products (adopted 31 Jan 2023).",
      "Commission Regulation (EU) 2024/996 (alpha-arbutin concentration limits).",
    ],
  },

  // Soothing botanicals
  ...["CENTELLA ASIATICA EXTRACT", "MADECASSOSIDE"].map(
    (inci): IngredientKnowledgeEntry => ({
      inci,
      supports: [
        { condition: "irritationRedness", evidence: "limited" },
        { condition: "barrier", evidence: "limited" },
      ],
      cautions: [],
      references: [
        "Bylka W, Znajdek-Awizen P, Studzinska-Sroka E, Brzezinska M. Centella asiatica in cosmetology. Postepy Dermatol Alergol 2013;30:46-9.",
      ],
    }),
  ),

  // UV filters (Annex VI). CosIng's UV FILTER function covers the rest.
  ...[
    "ZINC OXIDE",
    "TITANIUM DIOXIDE",
    "BIS-ETHYLHEXYLOXYPHENOL METHOXYPHENYL TRIAZINE",
    "ETHYLHEXYL TRIAZONE",
    "DIETHYLAMINO HYDROXYBENZOYL HEXYL BENZOATE",
    "BUTYL METHOXYDIBENZOYLMETHANE",
    "METHYLENE BIS-BENZOTRIAZOLYL TETRAMETHYLBUTYLPHENOL",
    "DROMETRIZOLE TRISILOXANE",
    "TEREPHTHALYLIDENE DICAMPHOR SULFONIC ACID",
    "ETHYLHEXYL SALICYLATE",
    "HOMOSALATE",
    "OCTOCRYLENE",
  ].map(uvFilter),

  // Fragrance, fragrance allergens, essential oils
  {
    inci: "PARFUM",
    aliases: ["FRAGRANCE", "AROMA", "PARFUM/FRAGRANCE"],
    supports: [],
    cautions: FRAGRANCE_CAUTIONS,
    references: FRAGRANCE_REFS,
  },
  // Long-standing EU-labelled allergens still permitted (prohibited ones such
  // as BUTYLPHENYL METHYLPROPIONAL are caught by CosIng Annex II instead).
  ...[
    "LIMONENE",
    "LINALOOL",
    "CITRONELLOL",
    "GERANIOL",
    "CITRAL",
    "EUGENOL",
    "ISOEUGENOL",
    "COUMARIN",
    "HYDROXYCITRONELLAL",
    "CINNAMAL",
    "CINNAMYL ALCOHOL",
    "AMYL CINNAMAL",
    "AMYLCINNAMYL ALCOHOL",
    "HEXYL CINNAMAL",
    "BENZYL SALICYLATE",
    "BENZYL BENZOATE",
    "BENZYL CINNAMATE",
    "FARNESOL",
    "ANISE ALCOHOL",
    "ALPHA-ISOMETHYL IONONE",
    "METHYL 2-OCTYNOATE",
    "EVERNIA PRUNASTRI EXTRACT",
    "EVERNIA FURFURACEA EXTRACT",
  ].map(fragranceAllergen),
  ...[
    "LAVANDULA ANGUSTIFOLIA OIL",
    "CITRUS LIMON PEEL OIL",
    "CITRUS AURANTIUM DULCIS PEEL OIL",
    "CITRUS AURANTIUM BERGAMIA PEEL OIL",
    "MENTHA PIPERITA OIL",
    "MELALEUCA ALTERNIFOLIA LEAF OIL",
    "EUCALYPTUS GLOBULUS LEAF OIL",
    "ROSMARINUS OFFICINALIS LEAF OIL",
  ].map(essentialOil),
  {
    inci: "MENTHOL",
    supports: [],
    cautions: [
      { code: "cooling-agent", context: "barrierCompromised", severity: "avoid" },
      { code: "cooling-agent", context: "sensitive", severity: "caution" },
    ],
    references: [
      "Patel T, Ishiuji Y, Yosipovitch G. Menthol: a refreshing look at this ancient compound. J Am Acad Dermatol 2007;57:873-8.",
    ],
  },

  // Drying alcohol, only when it is a main ingredient
  {
    inci: "ALCOHOL DENAT.",
    aliases: ["ALCOHOL DENAT", "SD ALCOHOL", "ALCOHOL"],
    supports: [],
    cautions: [
      { code: "high-alcohol", context: "barrierCompromised", severity: "caution", maxPosition: 5 },
      { code: "high-alcohol", context: "dry", severity: "caution", maxPosition: 5 },
    ],
    references: [
      "Lachenmeier DW. Safety evaluation of topical applications of ethanol on the skin and inside the oral cavity. J Occup Med Toxicol 2008;3:26.",
    ],
  },
];
