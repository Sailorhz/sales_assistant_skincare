/**
 * Prices are stored as integer minor units (cents), but admins type them in
 * euros: "13.9", "13,90" (French decimal comma) or "13,90 €" all mean 1390.
 * Returns null for an empty field and undefined for input that isn't a price,
 * so the form can tell "cleared" apart from "still typing / invalid".
 */
export function parsePriceToMinor(text: string): number | null | undefined {
  const cleaned = text.replace(/[€\s ]/g, "").replace(",", ".");
  if (cleaned.length === 0) return null;
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return undefined;
  return Math.round(Number(cleaned) * 100);
}

/** 1390 -> "13.90"; null -> "". */
export function formatMinorAsPrice(minor: number | null): string {
  return minor === null ? "" : (minor / 100).toFixed(2);
}

/** Cost per size unit in minor units (e.g. cents per ml), or null when either side is missing. */
export function costPerUnitMinor(priceMinor: number | null, size: number | null): number | null {
  return priceMinor !== null && size !== null && size > 0 ? Math.round(priceMinor / size) : null;
}
