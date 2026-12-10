// Pure mapping from CosIng search-API records to Routinelle table rows.
// Kept free of I/O so it can be unit-tested (src/tests/cosing).

export const COSING_ANNEXES = ["II", "III", "IV", "V", "VI"];

/** CosIng metadata values are always arrays; most fields hold one string. */
function first(metadata, key) {
  const value = metadata?.[key];
  const item = Array.isArray(value) ? value[0] : value;
  return typeof item === "string" ? item : undefined;
}

/** Trims, normalises line endings, and maps CosIng's "<empty>" filler to null. */
export function cleanText(value) {
  if (typeof value !== "string") return null;
  const text = value.replace(/\r\n?/g, "\n").trim();
  return text === "" || text === "<empty>" ? null : text;
}

export function cleanList(values) {
  if (!Array.isArray(values)) return [];
  const seen = new Set();
  for (const value of values) {
    const text = cleanText(value);
    if (text) seen.add(text);
  }
  return [...seen];
}

/**
 * Pulls annex references ("III/98", "V/3") out of CosIng's free-text
 * restriction field. Advisory notes such as "please consider whether entry
 * 419 of Annex II applies" yield nothing: they are kept verbatim in
 * restriction_note for a human to read, not turned into a hard reference.
 */
export function parseRestrictionRefs(text) {
  if (typeof text !== "string") return [];
  const refs = new Set();
  for (const match of text.matchAll(/\b(III|II|IV|VI|V)\s?\/\s?(\d+[a-z]?)\b/g)) {
    refs.add(`${match[1]}/${match[2]}`);
  }
  return [...refs];
}

/** CosIng publishes classification as a JSON string, "[]" when there is none. */
export function parseClassification(value) {
  if (typeof value !== "string") return null;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

/** The site's Status filter is Active / Not active; "not active" rows carry no status. */
function toStatus(metadata) {
  return first(metadata, "status") === "Active" ? "active" : "not_active";
}

function toDate(value) {
  const match = typeof value === "string" ? /^(\d{4}-\d{2}-\d{2})/.exec(value) : null;
  return match ? match[1] : null;
}

export function toIngredientRow(result) {
  const m = result?.metadata;
  const substanceId = cleanText(first(m, "substanceId"));
  const inciName = cleanText(first(m, "inciName"));
  if (!substanceId || !inciName) return null;

  const restrictionNote = cleanText(first(m, "cosmeticRestriction"));

  return {
    substance_id: substanceId,
    cosing_reference: cleanText(first(m, "reference")),
    inci_name: inciName,
    inn_name: cleanText(first(m, "innName")),
    ph_eur_name: cleanText(first(m, "phEurName")),
    chemical_name: cleanText(first(m, "chemicalName")),
    description: cleanText(first(m, "chemicalDescription")),
    cas_no: cleanText(first(m, "casNo")),
    ec_no: cleanText(first(m, "ecNo")),
    functions: cleanList(m.functionName),
    restriction_note: restrictionNote,
    restriction_refs: parseRestrictionRefs(restrictionNote),
    annex_entry_ids: cleanList(m.identifiedIngredient),
    is_perfuming: first(m, "perfuming") === "Y",
    in_official_journal: first(m, "officialJournalPublication") !== "N",
    status: toStatus(m),
    sccs_opinion_urls: cleanList(m.sccsOpinionUrls),
  };
}

export function toAnnexEntryRow(result) {
  const m = result?.metadata;
  const substanceId = cleanText(first(m, "substanceId"));
  const name = cleanText(first(m, "inciName"));
  const annex = cleanText(first(m, "annexNo"));
  if (!substanceId || !name || !COSING_ANNEXES.includes(annex)) return null;

  return {
    substance_id: substanceId,
    cosing_reference: cleanText(first(m, "reference")),
    annex,
    ref_no: cleanText(first(m, "refNo")),
    name,
    glossary_names: cleanText(first(m, "nameOfCommonIngredientsGlossary")),
    cas_no: cleanText(first(m, "casNo")),
    ec_no: cleanText(first(m, "ecNo")),
    product_type_body_parts: cleanText(first(m, "productTypeBodyParts")),
    maximum_concentration: cleanText(first(m, "maximumConcentration")),
    other_conditions: cleanText(first(m, "other")),
    wording_of_conditions: cleanText(first(m, "wordingOfConditions")),
    related_regulations: cleanList(m.relatedRegulations),
    publication_date: toDate(first(m, "publicationDate")),
    classification: parseClassification(first(m, "classificationInformation")),
    ingredient_ids: cleanList(m.identifiedIngredient),
    status: toStatus(m),
    sccs_opinion_urls: cleanList(m.sccsOpinionUrls),
  };
}

export function toFunctionRow(result) {
  const m = result?.metadata;
  const name = cleanText(first(m, "functionName"));
  if (!name) return null;
  return { name, description: cleanText(first(m, "functionDescription")) };
}

/**
 * The search API refuses to page past 10,000 results, so large sets are split
 * into substanceId prefix ranges. substanceId is compared as a string, hence
 * "prefix" rather than numeric ranges. Returns the exclusive upper bound for
 * a prefix, or null when there is none ("9", "99", ...).
 */
export function nextPrefix(prefix) {
  const digits = prefix.split("");
  let i = digits.length - 1;
  while (i >= 0 && digits[i] === "9") i -= 1;
  if (i < 0) return null;
  digits[i] = String(Number(digits[i]) + 1);
  return digits.slice(0, i + 1).join("");
}
