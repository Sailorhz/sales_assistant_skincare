import { describe, expect, it } from "vitest";

import { costPerUnitMinor, formatMinorAsPrice, parsePriceToMinor } from "@/lib/catalog/price-input";

describe("parsePriceToMinor", () => {
  it("accepts euros with a dot, a comma, a currency sign or no decimals", () => {
    expect(parsePriceToMinor("13.9")).toBe(1390);
    expect(parsePriceToMinor("13,90")).toBe(1390);
    expect(parsePriceToMinor(" 13,90 € ")).toBe(1390);
    expect(parsePriceToMinor("7")).toBe(700);
    expect(parsePriceToMinor("12.")).toBe(1200);
    expect(parsePriceToMinor("0.1")).toBe(10);
  });

  it("avoids floating-point drift", () => {
    expect(parsePriceToMinor("16.55")).toBe(1655);
  });

  it("returns null for empty and undefined for anything that is not a price", () => {
    expect(parsePriceToMinor("")).toBeNull();
    expect(parsePriceToMinor("abc")).toBeUndefined();
    expect(parsePriceToMinor("13.999")).toBeUndefined();
    expect(parsePriceToMinor("-5")).toBeUndefined();
    expect(parsePriceToMinor("1,234.50")).toBeUndefined();
  });
});

describe("formatMinorAsPrice", () => {
  it("shows two decimals", () => {
    expect(formatMinorAsPrice(1390)).toBe("13.90");
    expect(formatMinorAsPrice(750)).toBe("7.50");
    expect(formatMinorAsPrice(null)).toBe("");
  });
});

describe("costPerUnitMinor", () => {
  it("divides price by size, or gives null when one is missing", () => {
    expect(costPerUnitMinor(1280, 200)).toBe(6);
    expect(costPerUnitMinor(null, 200)).toBeNull();
    expect(costPerUnitMinor(1280, null)).toBeNull();
  });
});
