/**
 * Lookup key for an INCI name. Must stay identical to the SQL function
 * public.cosing_inci_key (migration 0014), which builds the stored
 * cosing_ingredients.inci_key column.
 */
export function cosingInciKey(name: string) {
  return name.trim().replace(/\s+/g, " ").toUpperCase();
}

/**
 * Labels often write one ingredient in several languages, "Aqua/Water/Eau".
 * CosIng names also contain slashes ("ACRYLATES/C10-30 ALKYL ACRYLATE
 * CROSSPOLYMER"), so the parts are only a fallback for when the whole name
 * does not match.
 */
export function cosingInciKeyParts(name: string) {
  const parts = name
    .split("/")
    .map(cosingInciKey)
    .filter((part) => part.length > 0);

  return parts.length > 1 ? [...new Set(parts)] : [];
}
