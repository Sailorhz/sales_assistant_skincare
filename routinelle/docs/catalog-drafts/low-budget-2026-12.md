# Low-budget moisturiser and sunscreen drafts (10 Dec 2026)

**Goal:** add more fragrance-free options under ~15 EUR, the onboarding "Low" band. In production, each low-budget profile currently gets one moisturiser and one sunscreen.

**Files:**
- `low-budget-2026-12.json`: the 5 drafts in the admin product format.
- `low-budget-2026-12.sql`: the same 5 drafts as SQL, inserted as `draft`.

## The 5 drafts

| # | Product | Step | INCI source | Price | Ready? |
|---|---|---|---|---|---|
| 1 | Bioderma Atoderm Crème Ultra (non parfumée), 200 ml | hydrate | bioderma.fr (brand) | 12,80 EUR (brand site shows a 12,80-16,50 range) | Confirm 200 ml = 12,80. Fragrance-free; a separate fragranced version exists |
| 2 | The Ordinary Natural Moisturizing Factors + HA, 30 ml | hydrate | theordinary.com (brand) | 7,50 EUR (brand site) | Yes, after confirming 7,50 is the 30 ml price |
| 3 | Garnier Ambre Solaire Sensitive Expert+ Lait FPS 50+, 175 ml | protect | garnier.fr (brand) | Not shown on brand site | Add price. Fragrance-free, but alcohol denat. is the 3rd ingredient |
| 4 | CeraVe Crème Hydratante, 177 ml | hydrate | Open Beauty Facts only (barcode 3337875598996) | Unknown | Check INCI on the pack or the brand site, and add price |
| 5 | Uriage Bariésun Crème Minérale SPF 50+, 100 ml | protect | Open Beauty Facts only (barcode 06880773, 2024) | Unknown, band set to `unknown` | Check INCI and price. Probably moderate, not low |

**Dropped:**
- La Roche-Posay Toleriane Sensitive: laroche-posay.fr refused access (HTTP 403), Open Beauty Facts only had a garbled scan of the label, and it is usually above 15 EUR.
- Nivea Sun Sensitive Immediate Protect+: not found on nivea.fr, and alcohol denat. is the 2nd ingredient.
- Awin: no Awin feed or account is set up yet, so it could not be used.

## How each draft scores against the ingredient rules

Scored with `assessProductIngredientFit`. All 5 pass the save checks, and their tags and claims pass `isApprovedCosmeticCopy`. **None is excluded for any profile, including irritated skin.**

| Product | Dry skin | Stinging/burning skin | Caution |
|---|---|---|---|
| Atoderm Crème Ultra | hydration (strong) | barrier (moderate) | none |
| The Ordinary NMF | hydration (strong) | barrier (moderate) | urea, so ranked lower on a compromised barrier |
| Garnier Sensitive Expert+ | photoprotection + hydration | photoprotection + barrier | high alcohol (#3), so ranked lower for dry or irritated skin |
| CeraVe Crème Hydratante | hydration (strong) | barrier (strong) | none |
| Uriage Bariésun Minérale | photoprotection + hydration | photoprotection + barrier | none |

This check also turned up a bug: EU labels write nanomaterials as `ZINC OXIDE [NANO]`, so mineral sunscreens didn't match. The `[NANO]` marker is now ignored, and a test covers it.

## How I checked (repeatable)

Open Beauty Facts (ODbL, public API, no scraping):

```bash
curl -s "https://world.openbeautyfacts.org/cgi/search.pl?search_terms=cerave+moisturising+cream&search_simple=1&json=1&fields=code,product_name,brands,ingredients_text"
curl -s "https://world.openbeautyfacts.org/api/v2/product/3337875598996.json?fields=product_name,ingredients_text,last_modified_t"
```

Brand pages read for INCI and price:
- https://www.bioderma.fr/p/atoderm-creme-ultra
- https://theordinary.com/fr-fr/facteurs-naturels-d-hydratation-ha-cremes-hydratantes-100435.html
- https://www.garnier.fr/nos-marques/soin-solaire/ambre-solaire/sensitive-expert-plus/lait-protecteur-sensitive-expertplus

## What you approve, and how

1. **Fill in the gaps:** the missing prices (Garnier, CeraVe, Uriage), and the CeraVe and Uriage INCI checked against the pack. Each draft's `data_freshness_notes` says what is open.
2. **Load as drafts:** in the Supabase SQL Editor for production, run `low-budget-2026-12.sql`. It only inserts `draft` rows and skips products that already exist. Nothing changes for users yet.
3. **Publish:** in the app, go to `/admin/catalog-products`. Review each draft, set its price, and publish the ones you approve.
4. **Re-check:** run `npm run check:live-catalog` against production. The `low` lines should now show more than one option for moisturiser and sunscreen.
