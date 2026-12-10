import { describe, expect, it } from "vitest";

import {
  cleanText,
  nextPrefix,
  parseClassification,
  parseRestrictionRefs,
  toAnnexEntryRow,
  toFunctionRow,
  toIngredientRow,
} from "../../../scripts/cosing/normalize.mjs";
import {
  adhesiveFunction,
  notActiveIngredient,
  salicylicAcidAnnexIII,
  salicylicAcidAnnexV,
  salicylicAcidIngredient,
} from "./cosing-fixtures";

describe("CosIng record mapping", () => {
  it("maps an inventory ingredient with its functions and annex links", () => {
    expect(toIngredientRow(salicylicAcidIngredient)).toMatchObject({
      substance_id: "37595",
      inci_name: "SALICYLIC ACID",
      inn_name: "salicylic acid",
      cas_no: "69-72-7",
      functions: [
        "ANTI-SEBORRHEIC",
        "HAIR CONDITIONING",
        "KERATOLYTIC",
        "FRAGRANCE",
        "PRESERVATIVE",
        "SKIN CONDITIONING",
      ],
      restriction_note: "III/98\nV/3",
      restriction_refs: ["III/98", "V/3"],
      annex_entry_ids: ["28121", "29470"],
      is_perfuming: false,
      in_official_journal: true,
      status: "active",
    });
  });

  it("treats a row with no status as not active", () => {
    expect(toIngredientRow(notActiveIngredient)).toMatchObject({
      status: "not_active",
      restriction_note: null,
      restriction_refs: [],
      annex_entry_ids: [],
    });
  });

  it("maps an annex entry with limits, conditions and classification", () => {
    expect(toAnnexEntryRow(salicylicAcidAnnexIII)).toMatchObject({
      substance_id: "29470",
      annex: "III",
      ref_no: "98",
      name: "Benzoic acid, 2-hydroxy-",
      glossary_names: "SALICYLIC ACID",
      maximum_concentration: "(a) 3.0%\n\n(b) 2.0%\n\n(c) 0.5%",
      wording_of_conditions: "Not to be used for children under 3 years of age*",
      related_regulations: ["(EU) 2021/850"],
      publication_date: "2021-05-28",
      classification: [["2", "Reprotoxic", ""]],
      ingredient_ids: ["28121", "37595"],
      status: "active",
    });
  });

  it("maps an empty classification to null", () => {
    expect(toAnnexEntryRow(salicylicAcidAnnexV)).toMatchObject({
      annex: "V",
      ref_no: "3",
      classification: null,
    });
  });

  it("rejects records it cannot identify instead of guessing", () => {
    expect(toIngredientRow({ metadata: { inciName: ["GLYCERIN"] } })).toBeNull();
    expect(toIngredientRow({ metadata: { substanceId: ["1"] } })).toBeNull();
    expect(
      toAnnexEntryRow({ metadata: { substanceId: ["1"], inciName: ["x"], annexNo: ["VII"] } }),
    ).toBeNull();
    expect(toFunctionRow({ metadata: {} })).toBeNull();
  });

  it("maps a function", () => {
    expect(toFunctionRow(adhesiveFunction)).toEqual({
      name: "ADHESIVE",
      description: "Tending to unite/bind/bond surfaces together.",
    });
  });
});

describe("parseRestrictionRefs", () => {
  it.each([
    ["III/98\r\nV/3", ["III/98", "V/3"]],
    ["II/37, II/390", ["II/37", "II/390"]],
    ["III/108 and III/109", ["III/108", "III/109"]],
    ["IV/143, VI/27, VI/27a", ["IV/143", "VI/27", "VI/27a"]],
    ["IV/14 (CI 12490)\r\nII/1347 (Pigment Red 5)", ["IV/14", "II/1347"]],
    ["Annex: II/68", ["II/68"]],
    // Only the explicit reference; "126a" on its own names no annex.
    ["IV/126 and 126a", ["IV/126"]],
  ])("reads %j", (text, expected) => {
    expect(parseRestrictionRefs(text)).toEqual(expected);
  });

  it("does not turn an advisory note into a hard reference", () => {
    expect(
      parseRestrictionRefs(
        "Please consider whether entry 419 of Annex II to the Cosmetics Regulation 1223/2009 is applicable.",
      ),
    ).toEqual([]);
    expect(parseRestrictionRefs("(NOT an authorised preservative)")).toEqual([]);
    expect(parseRestrictionRefs(null)).toEqual([]);
  });
});

describe("helpers", () => {
  it("cleans CosIng filler text", () => {
    expect(cleanText("  a\r\nb  ")).toBe("a\nb");
    expect(cleanText("<empty>")).toBeNull();
    expect(cleanText("")).toBeNull();
    expect(cleanText(undefined)).toBeNull();
  });

  it("parses classification defensively", () => {
    expect(parseClassification("[]")).toBeNull();
    expect(parseClassification("not json")).toBeNull();
    expect(parseClassification('[["1B","Reprotoxic",""]]')).toEqual([["1B", "Reprotoxic", ""]]);
  });

  it("computes the exclusive upper bound of a substanceId prefix", () => {
    expect(nextPrefix("1")).toBe("2");
    expect(nextPrefix("8")).toBe("9");
    expect(nextPrefix("19")).toBe("2");
    expect(nextPrefix("83")).toBe("84");
    expect(nextPrefix("9")).toBeNull();
    expect(nextPrefix("99")).toBeNull();
  });
});
