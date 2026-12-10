import { describe, expect, it } from "vitest";

import { cosingInciKey, cosingInciKeyParts } from "@/lib/cosing/inci-key";
import {
  assessCosingIngredient,
  buildCosingInciReport,
  cosingLookupNames,
} from "@/lib/cosing/inci-report";
import type { CosingAnnexEntry, CosingIngredient } from "@/lib/domain/cosing";

function ingredient(overrides: Partial<CosingIngredient> & { substanceId: string; inciName: string }): CosingIngredient {
  return {
    inciKey: cosingInciKey(overrides.inciName),
    innName: null,
    phEurName: null,
    chemicalName: null,
    description: null,
    casNo: null,
    ecNo: null,
    functions: [],
    restrictionNote: null,
    restrictionRefs: [],
    annexEntryIds: [],
    isPerfuming: false,
    inOfficialJournal: true,
    status: "active",
    sccsOpinionUrls: [],
    syncedAt: "2026-10-07T00:00:00.000Z",
    ...overrides,
  };
}

function entry(overrides: Partial<CosingAnnexEntry> & { substanceId: string; annex: CosingAnnexEntry["annex"] }): CosingAnnexEntry {
  return {
    refNo: null,
    name: "entry",
    glossaryNames: null,
    casNo: null,
    ecNo: null,
    productTypeBodyParts: null,
    maximumConcentration: null,
    otherConditions: null,
    wordingOfConditions: null,
    relatedRegulations: [],
    publicationDate: null,
    ingredientIds: [],
    status: "active",
    sccsOpinionUrls: [],
    ...overrides,
  };
}

const glycerin = ingredient({ substanceId: "34040", inciName: "GLYCERIN", functions: ["HUMECTANT"] });
const aqua = ingredient({ substanceId: "31575", inciName: "AQUA", functions: ["SOLVENT"] });
const salicylic = ingredient({
  substanceId: "37595",
  inciName: "SALICYLIC ACID",
  functions: ["KERATOLYTIC"],
  restrictionNote: "III/98\nV/3",
  restrictionRefs: ["III/98", "V/3"],
});
const annexIII98 = entry({ substanceId: "29470", annex: "III", refNo: "98", ingredientIds: ["37595"] });
const annexV3 = entry({ substanceId: "28121", annex: "V", refNo: "3", ingredientIds: ["37595"] });

describe("cosingInciKey", () => {
  it("ignores case and spacing, like the SQL cosing_inci_key function", () => {
    expect(cosingInciKey("  Salicylic   Acid ")).toBe("SALICYLIC ACID");
    expect(cosingInciKey("butylene\tglycol")).toBe("BUTYLENE GLYCOL");
  });

  it("offers slash-separated parts only when there is more than one", () => {
    expect(cosingInciKeyParts("Aqua / Water / Eau")).toEqual(["AQUA", "WATER", "EAU"]);
    expect(cosingInciKeyParts("Glycerin")).toEqual([]);
  });
});

describe("assessCosingIngredient", () => {
  it("is no-annex-entry when nothing in the annexes names the ingredient", () => {
    expect(assessCosingIngredient(glycerin, [annexIII98]).status).toBe("no-annex-entry");
  });

  it("is restricted when Annex III applies, even alongside a positive list", () => {
    const assessment = assessCosingIngredient(salicylic, [annexV3, annexIII98]);
    expect(assessment.status).toBe("restricted");
    expect(assessment.annexes).toEqual(["III", "V"]);
    expect(assessment.entries).toHaveLength(2);
  });

  it("is conditionally-allowed for positive-list entries only", () => {
    const phenoxyethanol = ingredient({ substanceId: "36331", inciName: "PHENOXYETHANOL" });
    const annexV29 = entry({ substanceId: "28147", annex: "V", refNo: "29", ingredientIds: ["36331"] });
    expect(assessCosingIngredient(phenoxyethanol, [annexV29]).status).toBe("conditionally-allowed");
  });

  it("is prohibited when only Annex II applies", () => {
    const banned = ingredient({ substanceId: "1", inciName: "BANNED" });
    const annexII = entry({ substanceId: "2", annex: "II", refNo: "10", ingredientIds: ["1"] });
    expect(assessCosingIngredient(banned, [annexII]).status).toBe("prohibited");
  });

  it("needs review when Annex II sits beside another annex", () => {
    // Hydroquinone: prohibited in general (II/1339), allowed in one use (III/14).
    const hydroquinone = ingredient({ substanceId: "34379", inciName: "HYDROQUINONE" });
    const entries = [
      entry({ substanceId: "a", annex: "II", refNo: "1339", ingredientIds: ["34379"] }),
      entry({ substanceId: "b", annex: "III", refNo: "14", ingredientIds: ["34379"] }),
    ];
    expect(assessCosingIngredient(hydroquinone, entries).status).toBe("needs-review");
  });

  it("links by the ingredient's own entry ids", () => {
    const viaOwnIds = ingredient({ substanceId: "9", inciName: "X", annexEntryIds: ["29470"] });
    expect(assessCosingIngredient(viaOwnIds, [annexIII98]).status).toBe("restricted");
  });

  it("links by citation text when the ids are missing, as for titanium dioxide", () => {
    const titaniumDioxide = ingredient({
      substanceId: "38315",
      inciName: "TITANIUM DIOXIDE",
      restrictionNote: "IV/143, VI/27, VI/27a",
      restrictionRefs: ["IV/143", "VI/27", "VI/27a"],
    });
    const entries = [
      entry({ substanceId: "c", annex: "IV", refNo: "143" }),
      entry({ substanceId: "d", annex: "VI", refNo: "27" }),
      // CosIng writes some ref numbers with a space.
      entry({ substanceId: "e", annex: "VI", refNo: "27 a" }),
    ];
    const assessment = assessCosingIngredient(titaniumDioxide, entries);
    expect(assessment.status).toBe("conditionally-allowed");
    expect(assessment.entries).toHaveLength(3);
  });

  it("ignores annex entries that are no longer active", () => {
    const retired = { ...annexIII98, status: "not_active" as const };
    const plain = ingredient({ substanceId: "37595", inciName: "SALICYLIC ACID" });
    expect(assessCosingIngredient(plain, [retired]).status).toBe("no-annex-entry");
  });

  it("needs review when there is a restriction note but no matching entry", () => {
    const advisory = ingredient({
      substanceId: "5",
      inciName: "PIG PLATELET-RICH PLASMA",
      restrictionNote: "Please consider whether entry 419 of Annex II is applicable.",
    });
    expect(assessCosingIngredient(advisory, []).status).toBe("needs-review");
  });

  it("flags an ingredient CosIng no longer lists as active", () => {
    const old = ingredient({ substanceId: "6", inciName: "OLD", status: "not_active" });
    expect(assessCosingIngredient(old, []).ingredientNotActive).toBe(true);
  });
});

describe("buildCosingInciReport", () => {
  it("matches names regardless of case and reports what it could not find", () => {
    const report = buildCosingInciReport(
      ["Aqua", "glycerin", "Salicylic Acid", "Unicorn Tears", "  "],
      [aqua, glycerin, salicylic],
      [annexIII98, annexV3],
    );

    expect(report.matches.map((match) => [match.inputName, match.ingredient.inciName, match.matchedBy])).toEqual([
      ["Aqua", "AQUA", "name"],
      ["glycerin", "GLYCERIN", "name"],
      ["Salicylic Acid", "SALICYLIC ACID", "name"],
    ]);
    expect(report.matches[2].assessment.status).toBe("restricted");
    expect(report.unmatched).toEqual(["Unicorn Tears"]);
  });

  it("matches a multilingual name by its one CosIng part and says so", () => {
    const report = buildCosingInciReport(["Aqua/Water/Eau"], [aqua], []);
    expect(report.matches[0]).toMatchObject({ inputName: "Aqua/Water/Eau", matchedBy: "name-part" });
    expect(report.matches[0].ingredient.inciName).toBe("AQUA");
  });

  it("prefers the whole name over its parts", () => {
    const crosspolymer = ingredient({
      substanceId: "7",
      inciName: "ACRYLATES/C10-30 ALKYL ACRYLATE CROSSPOLYMER",
    });
    const acrylates = ingredient({ substanceId: "8", inciName: "ACRYLATES" });
    const report = buildCosingInciReport(
      ["Acrylates/C10-30 Alkyl Acrylate Crosspolymer"],
      [crosspolymer, acrylates],
      [],
    );
    expect(report.matches[0]).toMatchObject({ matchedBy: "name" });
    expect(report.matches[0].ingredient.substanceId).toBe("7");
  });

  it("leaves a name unmatched when two different parts match", () => {
    const report = buildCosingInciReport(["Glycerin/Aqua"], [aqua, glycerin], []);
    expect(report.matches).toEqual([]);
    expect(report.unmatched).toEqual(["Glycerin/Aqua"]);
  });

  it("prefers the active row when CosIng lists a name twice", () => {
    const inactive = ingredient({ substanceId: "100", inciName: "DUPLICATE", status: "not_active" });
    const active = ingredient({ substanceId: "200", inciName: "DUPLICATE" });
    const report = buildCosingInciReport(["duplicate"], [inactive, active], []);
    expect(report.matches[0].ingredient.substanceId).toBe("200");
  });
});

describe("cosingLookupNames", () => {
  it("sends each name once, plus the parts of slash-separated names", () => {
    expect(cosingLookupNames(["Aqua/Water", "aqua", "Glycerin", ""])).toEqual([
      "AQUA/WATER",
      "AQUA",
      "WATER",
      "GLYCERIN",
    ]);
  });
});
