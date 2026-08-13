import { describe, expect, it } from "vitest";

import {
  guessProductCategory,
  mapAwinRow,
  parseAwinTsv,
  type AwinFeedRow,
} from "@/lib/catalog/awin-import";

const baseRow: AwinFeedRow = {
  aw_product_id: "1001",
  product_name: "Hydrating Gel Cream",
  brand_name: "Example Brand",
  description: "A lightweight gel-cream moisturizer.",
  merchant_category: "Skincare > Moisturizers",
  aw_deep_link: "https://www.awin1.com/cread.php?awinmid=123&awinaffid=456&clickref=&p=hydrating-gel-cream",
  search_price: "24.90",
  currency: "EUR",
  in_stock: "1",
  is_for_sale: "1",
};

describe("guessProductCategory", () => {
  it.each([
    ["Gentle Foaming Cleanser", undefined, "cleanser"],
    ["Micellar Water", undefined, "cleanser"],
    ["Hydrating Gel Cream", undefined, "moisturizer"],
    ["Daily Defense SPF50 Fluid", undefined, "sunscreen"],
    ["Niacinamide 10% Serum", undefined, "serum"],
    ["Retinol Night Treatment", undefined, "active"],
    ["Weekly Exfoliating Scrub", undefined, "exfoliant"],
    ["Balancing Toner", undefined, "toner"],
    ["Clay Purifying Mask", undefined, "mask"],
    ["Mystery Product 3000", undefined, null],
  ])("categorizes %s as %s", (productName, merchantCategory, expected) => {
    expect(guessProductCategory(productName, merchantCategory)).toBe(expected);
  });

  it("falls back to the merchant category when the product name alone is ambiguous", () => {
    expect(guessProductCategory("Radiance Duo", "Skincare > Cleansers")).toBe("cleanser");
  });
});

describe("mapAwinRow", () => {
  it("maps confidently-available fields correctly", () => {
    const staged = mapAwinRow(baseRow);

    expect(staged.brandName).toBe("Example Brand");
    expect(staged.productName).toBe("Hydrating Gel Cream");
    expect(staged.productUrl).toBe(baseRow.aw_deep_link);
    expect(staged.priceAmountMinor).toBe(2490);
    expect(staged.priceCurrency).toBe("EUR");
    expect(staged.availabilityStatus).toBe("available");
    expect(staged.suggestedProductCategory).toBe("moisturizer");
    expect(staged.suggestedRoutineStep).toBe("hydrate");
  });

  it("always flags ingredient and curatorial fields as missing -- a feed can never supply them", () => {
    const staged = mapAwinRow(baseRow);

    expect(staged.missingFields).toEqual(
      expect.arrayContaining(["inciList", "functionTags", "priceBand", "verifiedClaims"]),
    );
  });

  it("marks a product unavailable when out of stock", () => {
    const staged = mapAwinRow({ ...baseRow, in_stock: "0" });
    expect(staged.availabilityStatus).toBe("unavailable");
  });

  it("marks a product unavailable when explicitly not for sale, even if in_stock says otherwise", () => {
    const staged = mapAwinRow({ ...baseRow, in_stock: "1", is_for_sale: "0" });
    expect(staged.availabilityStatus).toBe("unavailable");
  });

  it("returns unknown availability when the feed provides neither signal", () => {
    const staged = mapAwinRow({ ...baseRow, in_stock: "", is_for_sale: undefined });
    expect(staged.availabilityStatus).toBe("unknown");
  });

  it("returns a null price rather than a wrong number when the price field is unparseable", () => {
    const staged = mapAwinRow({ ...baseRow, search_price: "" });
    expect(staged.priceAmountMinor).toBeNull();
  });

  it("leaves the routine step unassigned when the category itself couldn't be guessed", () => {
    const staged = mapAwinRow({
      ...baseRow,
      product_name: "Mystery Product 3000",
      merchant_category: undefined,
    });
    expect(staged.suggestedProductCategory).toBeNull();
    expect(staged.suggestedRoutineStep).toBeNull();
  });
});

describe("parseAwinTsv", () => {
  it("parses a realistic multi-row feed export", () => {
    const tsv = [
      "aw_product_id\tproduct_name\tbrand_name\tmerchant_category\taw_deep_link\tsearch_price\tcurrency\tin_stock\tis_for_sale",
      "1001\tHydrating Gel Cream\tExample Brand\tSkincare > Moisturizers\thttps://example.test/1\t24.90\tEUR\t1\t1",
      "1002\tGentle Foaming Cleanser\tExample Brand\tSkincare > Cleansers\thttps://example.test/2\t14.50\tEUR\t0\t1",
    ].join("\n");

    const rows = parseAwinTsv(tsv);

    expect(rows).toHaveLength(2);
    expect(rows[0].product_name).toBe("Hydrating Gel Cream");
    expect(rows[1].in_stock).toBe("0");
  });

  it("handles descriptions containing commas without breaking column alignment", () => {
    const tsv = [
      "aw_product_id\tproduct_name\tbrand_name\tdescription\tsearch_price\tcurrency\tin_stock",
      "1001\tHydrating Gel Cream\tExample Brand\tLightweight, non-greasy, fragrance-free\t24.90\tEUR\t1",
    ].join("\n");

    const rows = parseAwinTsv(tsv);

    expect(rows[0].description).toBe("Lightweight, non-greasy, fragrance-free");
  });

  it("returns an empty array for an empty feed", () => {
    expect(parseAwinTsv("")).toEqual([]);
  });
});
