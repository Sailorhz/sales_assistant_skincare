# Ingredient-fit release checks

Three checks to do before shipping the ingredient-to-skin-condition matching
(branch `claude/project-thread-tlm82q`). Results below are from 10 Dec 2026.

## 1. Citations

**Where:** `src/lib/ingredients/ingredient-knowledge.ts`, in the `references` field of each entry.

**How I checked:** I searched PubMed (NCBI E-utilities) for each journal citation, using the title words plus the first author. Then I compared the year, volume and first page with the PubMed record.

```bash
# search: returns PMIDs
curl -s "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&term=glycerol+skin+holistic+origin+functions[ti]+AND+Fluhr[au]"
# record: journal, year, volume, pages
curl -s "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=18510666"
```

You can also open a citation by hand at `https://pubmed.ncbi.nlm.nih.gov/<PMID>/`.

**Result: all 24 journal citations exist and match.**

| Citation | PMID |
|---|---|
| Al-Niaimi 2017, J Clin Aesthet Dermatol 10:14 | 29104718 |
| Arif 2015, Clin Cosmet Investig Dermatol 8:455 | 26347269 |
| Bissett 2005, Dermatol Surg 31:860 | 16029679 |
| Bylka 2013, Postepy Dermatol Alergol 30:46 | 24278045 |
| de Groot 2016, Dermatitis 27:161 (Essential oils part III) | 27427817 |
| Dhaliwal 2019, Br J Dermatol 180:289 | 29947134 |
| Draelos 2005, Cutis 76:135 | 16209160 |
| Draelos 2006, J Cosmet Laser Ther 8:96 | 16766489 |
| Edison 2004, Cutis 73:14 | 15002657 |
| Fluhr 2008, Br J Dermatol 159:23 | 18510666 |
| Ghadially 1992, J Am Acad Dermatol 26:387 | 1564142 |
| Huang 2009, Molecules 14:540 | 19169201 |
| Hughes 2013, Ann Intern Med 158:781 | 23732711 |
| Kim 2016, Clin Exp Dermatol 41:480 | 27135282 |
| Kong 2016, J Cosmet Dermatol 15:49 | 26578346 |
| Kornhauser 2010, Clin Cosmet Investig Dermatol 3:135 | 21437068 |
| Lachenmeier 2008, J Occup Med Toxicol 3:26 | 19014531 |
| Lin 2018, Int J Mol Sci 19:70 (PubMed lists the Dec 2017 online date) | 29280987 |
| Meckfessel 2014, J Am Acad Dermatol 71:177 | 24656726 |
| Pan 2013, Dermatol Online J 19:20392 | 24314769 |
| Patel 2007, J Am Acad Dermatol 57:873 | 17498839 |
| Pavicic 2011, J Drugs Dermatol 10:990 | 22052267 |
| Proksch 2002, J Dermatolog Treat 13:173 | 19753737 |
| Tanno 2000, Br J Dermatol 143:524 | 10971324 |

The regulatory references were checked on EUR-Lex and the European Commission site:

- **Reg. (EU) 2024/996** restricts vitamin A (retinol, retinyl acetate and retinyl palmitate) and alpha-arbutin/arbutin: https://eur-lex.europa.eu/eli/reg/2024/996/oj
- **Reg. (EU) 2023/1545** expands fragrance-allergen labelling to more than 80 allergens. Non-compliant products cannot be placed on the market from 31 Jul 2026, and the sell-off period runs to 31 Jul 2028: https://eur-lex.europa.eu/eli/reg/2023/1545/oj
- **SCCS/1642/22**, the alpha- and beta-arbutin opinion, was adopted as final on 31 Jan 2023. I corrected the date in the code, which said 2022: https://health.ec.europa.eu/publications/safety-alpha-arbutin-and-beta-arbutin-cosmetic-products_en
- **SCCS/1459/11**, the fragrance allergens opinion, was finalised in June 2012.

**What is left for you:** the citations are real, but a person should confirm that the *evidence grade* fits each study (`strong`, `moderate` or `limited` in the same file). This is a judgment call, and I graded conservatively.

## 2. Live catalog: do irritated-skin users still get products?

**Where:** `src/tests/live/live-catalog-ingredient-fit.test.ts`. It is read-only and only reads published products.

**How:** the check runs the real routine generator against a Supabase project for six skin profiles and four budgets. It prints how many options each step gets and lists the products excluded by ingredient fit.

```bash
# dev project (uses .env.local)
set -a; . ./.env.local; set +a; npm run check:live-catalog

# production (the 43-product catalog): paste the prod project's publishable key
LIVE_SUPABASE_URL=https://chklzjhfzisxkkgrsrvl.supabase.co LIVE_SUPABASE_KEY=sb_publishable_... npm run check:live-catalog
```

The prod publishable key is in Supabase, under prod project, then Project Settings, then API Keys. It is public by design.

**Result on the dev project:** it has only 4 published products. Ingredient fit excluded **0 of 4**, and all irritated-skin profiles still get products. The low and premium budgets show empty steps, but that happens for every profile, including resilient skin. The cause is that dev has no low or premium moisturiser or sunscreen, not this change.

**What to look for on prod:** compare the lines for `stingingOrBurning`, `redness` and `currentlyUncomfortable` with the `resilient` line. If a step drops to `:0` only for the irritated profiles, ingredient fit emptied it. The "Excluded" list at the bottom names each product and the ingredient responsible.

## 3. Rule version bump

**Why:** each saved routine records the rule version that produced it, and the ranking logic has changed. Generation uses the most recently published row in `rule_versions`. There is no admin page for rule versions, so add the row with SQL.

**When:** after this branch is deployed. If you publish it earlier, routines from the old code would be labelled with the new rule version.

**Where:** Supabase dashboard, then the project, then SQL Editor. Do dev first, then prod. Current values: dev `mvp-rules-2026-05`, prod `pilot-rules-v1`.

```sql
-- see what's current
select version_key, status, published_at from public.rule_versions order by published_at desc nulls last;

-- add the new version
insert into public.rule_versions (version_key, status, summary)
values (
  'rules-2026-12-ingredient-fit',
  'published',
  'Ingredient-to-skin-condition fit: cited evidence ranking after texture and budget; fragrance, essential oils, exfoliating acids, retinoids and menthol excluded for a compromised barrier.'
);
```

**Check:** generate a routine in the app, then run:

```sql
select routine_payload->'versionContext'->>'ruleVersionKey' from public.generated_routines order by created_at desc limit 1;
```
