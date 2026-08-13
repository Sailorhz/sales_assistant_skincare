import type {
  CatalogAvailabilityStatus,
  CatalogProductCategory,
  CatalogRoutineStep,
} from "@/lib/domain/catalog-product";

/**
 * One row from an Awin advertiser product feed, using Awin's own documented
 * field names (https://help.awin.com/docs/hosting-feeds) so a real feed can
 * be mapped without translation. Awin feeds are wider than this in
 * practice -- only the fields this import actually uses are typed.
 */
export type AwinFeedRow = {
  aw_product_id: string;
  product_name: string;
  brand_name: string;
  description?: string;
  merchant_category?: string;
  aw_deep_link: string;
  search_price: string;
  currency: string;
  in_stock: string;
  is_for_sale?: string;
};

/**
 * What an affiliate feed can and can't tell us. Confidently-mapped fields
 * are ready to insert; missingFields lists what has to come from elsewhere
 * (ingredient data, human judgment) before this can become a real
 * catalog_products row -- inci_list in particular is a NOT NULL, non-empty
 * DB constraint, so a staging row is never insert-ready on its own.
 */
export type AwinImportStagingRow = {
  sourceProductId: string;
  brandName: string;
  productName: string;
  productUrl: string;
  sourceUrl: string;
  priceAmountMinor: number | null;
  priceCurrency: string | null;
  availabilityStatus: CatalogAvailabilityStatus;
  suggestedProductCategory: CatalogProductCategory | null;
  suggestedRoutineStep: CatalogRoutineStep | null;
  rawMerchantCategory: string | null;
  missingFields: string[];
};

const categoryKeywords: Partial<Record<CatalogProductCategory, string[]>> = {
  cleanser: ["cleanser", "wash", "micellar", "nettoyant", "démaquillant", "cleansing"],
  moisturizer: ["moisturizer", "moisturiser", "cream", "crème", "creme", "lotion", "hydratant", "balm"],
  sunscreen: ["spf", "sunscreen", "sun cream", "solaire", "uv protection"],
  serum: ["serum", "sérum"],
  active: ["retinol", "retinoid", "vitamin c", "niacinamide", " aha ", " bha ", "peptide", "acid"],
  exfoliant: ["exfoliant", "exfoliator", "scrub", "peel", "gommage"],
  toner: ["toner", "tonique", "toning lotion"],
  mask: ["mask", "masque"],
};

/**
 * A best-effort guess from the product name and the merchant's own (free-text,
 * inconsistent) category label -- not authoritative. Every staging row keeps
 * this as a suggestion, never writes it straight into catalog_products.
 */
export function guessProductCategory(
  productName: string,
  merchantCategory?: string,
): CatalogProductCategory | null {
  const haystack = ` ${productName} ${merchantCategory ?? ""} `.toLowerCase();

  for (const [category, keywords] of Object.entries(categoryKeywords)) {
    if (keywords?.some((keyword) => haystack.includes(keyword))) {
      return category as CatalogProductCategory;
    }
  }

  return null;
}

function categoryToRoutineStep(
  category: CatalogProductCategory | null,
): CatalogRoutineStep | null {
  switch (category) {
    case "cleanser":
      return "cleanse";
    case "moisturizer":
      return "hydrate";
    case "sunscreen":
      return "protect";
    case "serum":
    case "active":
    case "exfoliant":
    case "mask":
    case "toner":
      return "support";
    default:
      return null;
  }
}

function parsePriceToMinorUnits(rawPrice: string): number | null {
  const value = Number.parseFloat(rawPrice);
  return Number.isFinite(value) ? Math.round(value * 100) : null;
}

function mapAvailability(row: AwinFeedRow): CatalogAvailabilityStatus {
  if (row.is_for_sale === "0") return "unavailable";
  if (row.in_stock === "1") return "available";
  if (row.in_stock === "0") return "unavailable";
  return "unknown";
}

/**
 * Every field a raw affiliate feed can never supply, regardless of which
 * advertiser or network -- ingredient/formulation facts and the curatorial
 * judgment calls (price band, verified claims) this catalog has relied on
 * since day one.
 */
const ALWAYS_MISSING_FIELDS = [
  "inciList",
  "keyIngredients",
  "functionTags",
  "cautionTags",
  "priceBand",
  "verifiedClaims",
];

export function mapAwinRow(row: AwinFeedRow): AwinImportStagingRow {
  const suggestedProductCategory = guessProductCategory(row.product_name, row.merchant_category);

  return {
    sourceProductId: row.aw_product_id,
    brandName: row.brand_name.trim(),
    productName: row.product_name.trim(),
    productUrl: row.aw_deep_link,
    sourceUrl: row.aw_deep_link,
    priceAmountMinor: parsePriceToMinorUnits(row.search_price),
    priceCurrency: row.currency || null,
    availabilityStatus: mapAvailability(row),
    suggestedProductCategory,
    suggestedRoutineStep: categoryToRoutineStep(suggestedProductCategory),
    rawMerchantCategory: row.merchant_category ?? null,
    missingFields: ALWAYS_MISSING_FIELDS,
  };
}

/**
 * Tab-separated, not comma-separated: Awin explicitly supports TSV export,
 * and product descriptions routinely contain commas, which would otherwise
 * need a full quoted-CSV parser. Request a TSV export from Awin instead of
 * fighting comma-in-description ambiguity.
 */
export function parseAwinTsv(tsvText: string): AwinFeedRow[] {
  const lines = tsvText.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) return [];

  const headers = lines[0].split("\t").map((header) => header.trim());
  return lines.slice(1).map((line) => {
    const cells = line.split("\t");
    const row: Record<string, string> = {};
    headers.forEach((header, index) => {
      row[header] = (cells[index] ?? "").trim();
    });
    return row as unknown as AwinFeedRow;
  });
}
