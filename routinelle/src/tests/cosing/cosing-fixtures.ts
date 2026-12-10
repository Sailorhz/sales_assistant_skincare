// Trimmed copies of real records from the CosIng search service (Oct 2026).
// Every metadata value is an array, exactly as the service returns it.

export const salicylicAcidIngredient = {
  metadata: {
    itemType: ["ingredient"],
    substanceId: ["37595"],
    reference: ["E8B44394A7D1A9D64F31AC94A62E3A83"],
    inciName: ["SALICYLIC ACID"],
    innName: ["salicylic acid"],
    phEurName: ["acidum salicylicum"],
    chemicalName: ["Salicylic acid"],
    chemicalDescription: ["Salicylic Acid is the aromatic acid that conforms to the formula:"],
    casNo: ["69-72-7"],
    ecNo: ["200-712-3"],
    cosmeticRestriction: ["III/98\r\nV/3"],
    identifiedIngredient: ["28121", "29470"],
    functionName: [
      "ANTI-SEBORRHEIC",
      "HAIR CONDITIONING",
      "KERATOLYTIC",
      "FRAGRANCE",
      "PRESERVATIVE",
      "SKIN CONDITIONING",
    ],
    officialJournalPublication: ["Y"],
    perfuming: ["N"],
    status: ["Active"],
    sccsOpinionUrls: [
      "https://ec.europa.eu/health/sites/health/files/scientific_committees/consumer_safety/docs/sccs_o_223.pdf",
    ],
    otherRestrictions: [],
    note: [],
  },
};

export const salicylicAcidAnnexIII = {
  metadata: {
    itemType: ["substance"],
    substanceId: ["29470"],
    reference: ["AB8C55F76B204C493CA8B953A74C2388"],
    inciName: ["Benzoic acid, 2-hydroxy-"],
    nameOfCommonIngredientsGlossary: ["SALICYLIC ACID"],
    annexNo: ["III"],
    refNo: ["98"],
    casNo: ["69-72-7"],
    ecNo: ["200-712-3"],
    maximumConcentration: ["(a) 3.0%\r\n\r\n(b) 2.0%\r\n\r\n(c) 0.5%"],
    productTypeBodyParts: [
      "(a) Rinse-off hair products\r\n\r\n(b) Other products except body lotion, eye shadow, mascara, eyeliner, lipstick, roll-on deodorant\r\n\r\n(c) Body lotion, eye shadow, mascara, eyeliner, lipstick, roll-on deodorant",
    ],
    other: ["Not to be used in preparations for children under 3 years of age."],
    wordingOfConditions: ["Not to be used for children under 3 years of age*"],
    identifiedIngredient: ["28121", "37595"],
    relatedRegulations: ["(EU) 2021/850"],
    publicationDate: ["2021-05-28T00:00:00.000+0200"],
    classificationInformation: ['[["2","Reprotoxic",""]]'],
    officialJournalPublication: ["Y"],
    perfuming: ["N"],
    status: ["Active"],
  },
};

export const salicylicAcidAnnexV = {
  metadata: {
    itemType: ["substance"],
    substanceId: ["28121"],
    inciName: ["Salicylic acid and its salts"],
    annexNo: ["V"],
    refNo: ["3"],
    maximumConcentration: ["Salicylic acid: 0,5 % (acid)"],
    otherRestrictions: ["<empty>", "<empty>"],
    identifiedIngredient: ["29470", "37595", "38052"],
    relatedRegulations: ["(EU) 2019/1966"],
    publicationDate: ["2019-12-13T00:00:00.000+0100"],
    classificationInformation: ["[]"],
    status: ["Active"],
  },
};

/** A "not active" inventory row: CosIng leaves the status field empty. */
export const notActiveIngredient = {
  metadata: {
    itemType: ["ingredient"],
    substanceId: ["75285"],
    inciName: ["CITRUS MEDICA LIMONUM PEEL EXTRACT"],
    functionName: ["SKIN CONDITIONING"],
    officialJournalPublication: ["Y"],
    perfuming: ["N"],
    status: [],
  },
};

export const adhesiveFunction = {
  metadata: {
    itemType: ["function"],
    functionId: ["101"],
    functionName: ["ADHESIVE"],
    functionDescription: ["Tending to unite/bind/bond surfaces together."],
  },
};
