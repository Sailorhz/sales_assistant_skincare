#!/usr/bin/env node
// Downloads CosIng (the European Commission's cosmetic ingredient database)
// and loads it into the cosing_* tables created by migration 0014.
//
//   npm run cosing:sync                    download, save a snapshot, load Supabase
//   npm run cosing:sync -- --snapshot-only download and save the snapshot only
//   npm run cosing:sync -- --from-snapshot load Supabase from the saved snapshot
//
// Source: the search service behind https://ec.europa.eu/growth/tools-databases/cosing/
// It is the Commission's own endpoint but it is not a documented public API,
// so every assumption is checked and the script stops rather than load
// partial data. Re-run it whenever the annexes are amended.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  nextPrefix,
  toAnnexEntryRow,
  toFunctionRow,
  toIngredientRow,
} from "./normalize.mjs";

const COSING_SITE_URL = "https://ec.europa.eu/growth/tools-databases/cosing/";
// Published by the CosIng site itself in assets/env-json-config.json. Read
// from there at run time; these are only the fallback.
const FALLBACK_SEARCH_URL = "https://webgate.ec.europa.eu/es/search-api/rest/search";
const FALLBACK_SEARCH_KEY = "285a77fd-1257-4271-8507-f0c6b2961203";

const PAGE_SIZE = 200; // the service caps pageSize at 200
const MAX_WINDOW = 10_000; // and returns nothing past result 10,000
const REQUEST_PAUSE_MS = 120;
const UPSERT_BATCH = 500;
// Sanity floors: a download far below these means the source changed shape.
const MIN_INGREDIENTS = 30_000;
const MIN_ANNEX_ENTRIES = 2_000;
const MIN_FUNCTIONS = 50;

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const snapshotPath = path.join(repoRoot, "data/cosing/cosing-snapshot.json");

const args = new Set(process.argv.slice(2));
const snapshotOnly = args.has("--snapshot-only");
const fromSnapshot = args.has("--from-snapshot");
const force = args.has("--force");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function loadSearchConfig() {
  // Override for tests, or if the Commission moves the service.
  if (process.env.COSING_SEARCH_URL) {
    return {
      url: process.env.COSING_SEARCH_URL,
      key: process.env.COSING_SEARCH_KEY ?? FALLBACK_SEARCH_KEY,
    };
  }

  try {
    const response = await fetch(`${COSING_SITE_URL}assets/env-json-config.json`);
    if (response.ok) {
      const config = await response.json();
      if (config.euSearchApiUrl && config.euSearchApiKey) {
        return { url: config.euSearchApiUrl, key: config.euSearchApiKey };
      }
    }
  } catch {
    // fall through to the fallback below
  }
  console.warn("Could not read the CosIng site config; using the built-in endpoint.");
  return { url: FALLBACK_SEARCH_URL, key: FALLBACK_SEARCH_KEY };
}

function createSearch({ url, key }) {
  return async function search(must, pageNumber, pageSize = PAGE_SIZE) {
    const endpoint = `${url}?apiKey=${encodeURIComponent(key)}&text=*&pageSize=${pageSize}&pageNumber=${pageNumber}`;

    for (let attempt = 1; ; attempt += 1) {
      try {
        const body = new FormData();
        body.append(
          "query",
          new Blob([JSON.stringify({ bool: { must } })], { type: "application/json" }),
        );
        // A stable sort is required: without it pages overlap and rows go missing.
        body.append(
          "sort",
          new Blob([JSON.stringify([{ field: "substanceId", order: "ASC" }])], {
            type: "application/json",
          }),
        );
        const response = await fetch(endpoint, { method: "POST", body });
        if (!response.ok) {
          throw new Error(`CosIng search returned HTTP ${response.status}`);
        }
        const json = await response.json();
        if (!Array.isArray(json.results)) {
          throw new Error("CosIng search response has no results array");
        }
        await sleep(REQUEST_PAUSE_MS);
        return json;
      } catch (error) {
        if (attempt >= 4) throw error;
        await sleep(1000 * 2 ** attempt);
      }
    }
  };
}

/** Fetches every record matching `must`, paging within the 10,000-result window. */
async function fetchWindow(search, must, expectedTotal) {
  const results = [];
  const pages = Math.ceil(expectedTotal / PAGE_SIZE);
  for (let page = 1; page <= pages; page += 1) {
    const json = await search(must, page);
    results.push(...json.results);
  }
  return results;
}

/** Splits by substanceId prefix until each slice fits in the result window. */
async function fetchByPrefix(search, baseMust, prefix) {
  const upper = nextPrefix(prefix);
  const range = upper ? { gte: prefix, lt: upper } : { gte: prefix };
  const must = [...baseMust, { range: { substanceId: range } }];
  const total = Number((await search(must, 1, 1)).totalResults ?? 0);

  if (total === 0) return [];
  if (total <= MAX_WINDOW) return fetchWindow(search, must, total);
  if (prefix.length >= 6) {
    throw new Error(`Cannot split substanceId prefix ${prefix} any further (${total} results)`);
  }

  const results = [];
  for (const digit of "0123456789") {
    results.push(...(await fetchByPrefix(search, baseMust, `${prefix}${digit}`)));
  }
  return results;
}

async function fetchItemType(search, itemType) {
  const baseMust = [{ term: { itemType } }];
  const total = Number((await search(baseMust, 1, 1)).totalResults ?? 0);
  let results;

  if (total <= MAX_WINDOW) {
    results = await fetchWindow(search, baseMust, total);
  } else {
    results = [];
    for (const digit of "123456789") {
      results.push(...(await fetchByPrefix(search, baseMust, digit)));
      process.stdout.write(`\r  ${itemType}: ${results.length}/${total}`);
    }
    process.stdout.write("\n");
  }

  if (results.length !== total) {
    throw new Error(
      `CosIng reports ${total} ${itemType} records but ${results.length} were downloaded`,
    );
  }
  return results;
}

/**
 * CosIng's index holds a handful of exact duplicate records; keep one per id.
 * Returns the rows plus how many inputs were unusable or duplicated.
 */
function mapUnique(results, toRow, idKey) {
  const byId = new Map();
  let skipped = 0;
  for (const result of results) {
    const row = toRow(result);
    if (!row) {
      skipped += 1;
    } else {
      byId.set(row[idKey], row);
    }
  }
  return { rows: [...byId.values()], skipped, duplicates: results.length - skipped - byId.size };
}

async function download() {
  const config = await loadSearchConfig();
  const search = createSearch(config);
  console.log(`Downloading CosIng from ${config.url}`);

  const rawFunctions = await fetchItemType(search, "function");
  const rawIngredients = await fetchItemType(search, "ingredient");
  const rawSubstances = await fetchItemType(search, "substance");

  const functions = mapUnique(rawFunctions, toFunctionRow, "name");
  const ingredients = mapUnique(rawIngredients, toIngredientRow, "substance_id");
  const annexEntries = mapUnique(rawSubstances, toAnnexEntryRow, "substance_id");

  for (const [label, set] of Object.entries({ functions, ingredients, annexEntries })) {
    console.log(
      `  ${label}: ${set.rows.length} rows (${set.duplicates} duplicates merged, ${set.skipped} skipped)`,
    );
    // A skipped record is one this script does not understand. Stop rather
    // than silently drop a restriction.
    if (set.skipped > 0 && !force) {
      throw new Error(`${set.skipped} ${label} records could not be mapped (use --force to load anyway)`);
    }
  }

  return {
    fetchedAt: new Date().toISOString(),
    sourceUrl: COSING_SITE_URL,
    functions: functions.rows,
    ingredients: ingredients.rows,
    annexEntries: annexEntries.rows,
  };
}

function assertPlausible(snapshot) {
  const problems = [];
  if (snapshot.ingredients.length < MIN_INGREDIENTS) problems.push(`only ${snapshot.ingredients.length} ingredients`);
  if (snapshot.annexEntries.length < MIN_ANNEX_ENTRIES) problems.push(`only ${snapshot.annexEntries.length} annex entries`);
  if (snapshot.functions.length < MIN_FUNCTIONS) problems.push(`only ${snapshot.functions.length} functions`);
  if (problems.length > 0 && !force) {
    throw new Error(`Snapshot looks incomplete (${problems.join(", ")}). Not loading. Use --force to override.`);
  }
}

async function loadIntoSupabase(snapshot) {
  const { default: dotenv } = await import("dotenv");
  dotenv.config({ path: path.join(repoRoot, ".env.local"), quiet: true });
  dotenv.config({ path: path.join(repoRoot, ".env"), quiet: true });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    throw new Error(
      "Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local to load Supabase " +
        "(or run with --snapshot-only).",
    );
  }

  const { createClient } = await import("@supabase/supabase-js");
  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: run, error: runError } = await supabase
    .from("cosing_sync_runs")
    .insert({ source_url: snapshot.sourceUrl, started_at: new Date().toISOString() })
    .select("id")
    .single();
  if (runError) {
    throw new Error(
      `Could not start a sync run (${runError.message}). Has migration 0014_cosing_reference.sql been applied?`,
    );
  }

  const stamp = { sync_run_id: run.id, synced_at: snapshot.fetchedAt };
  const tables = [
    ["cosing_functions", "name", snapshot.functions],
    ["cosing_ingredients", "substance_id", snapshot.ingredients],
    ["cosing_annex_entries", "substance_id", snapshot.annexEntries],
  ];

  try {
    for (const [table, key, rows] of tables) {
      for (let start = 0; start < rows.length; start += UPSERT_BATCH) {
        const batch = rows.slice(start, start + UPSERT_BATCH).map((row) => ({ ...row, ...stamp }));
        const { error } = await supabase.from(table).upsert(batch, { onConflict: key });
        if (error) throw new Error(`${table}: ${error.message}`);
        process.stdout.write(`\r  ${table}: ${Math.min(start + UPSERT_BATCH, rows.length)}/${rows.length}`);
      }
      process.stdout.write("\n");
    }

    // Everything current now carries this run's id; what is left was removed
    // from CosIng since the previous sync.
    for (const [table] of tables) {
      const { error, count } = await supabase
        .from(table)
        .delete({ count: "exact" })
        .neq("sync_run_id", run.id);
      if (error) throw new Error(`${table} cleanup: ${error.message}`);
      if (count) console.log(`  ${table}: removed ${count} rows no longer in CosIng`);
    }

    const { error: doneError } = await supabase
      .from("cosing_sync_runs")
      .update({
        status: "completed",
        completed_at: new Date().toISOString(),
        function_count: snapshot.functions.length,
        ingredient_count: snapshot.ingredients.length,
        annex_entry_count: snapshot.annexEntries.length,
      })
      .eq("id", run.id);
    if (doneError) throw new Error(`cosing_sync_runs: ${doneError.message}`);
  } catch (error) {
    await supabase
      .from("cosing_sync_runs")
      .update({ status: "failed", completed_at: new Date().toISOString(), notes: String(error) })
      .eq("id", run.id);
    throw error;
  }
}

async function main() {
  let snapshot;
  if (fromSnapshot) {
    snapshot = JSON.parse(await readFile(snapshotPath, "utf8"));
    console.log(`Loaded snapshot from ${path.relative(repoRoot, snapshotPath)} (fetched ${snapshot.fetchedAt})`);
  } else {
    snapshot = await download();
    assertPlausible(snapshot);
    await mkdir(path.dirname(snapshotPath), { recursive: true });
    await writeFile(snapshotPath, JSON.stringify(snapshot));
    console.log(`Snapshot saved to ${path.relative(repoRoot, snapshotPath)}`);
  }

  assertPlausible(snapshot);

  if (snapshotOnly) return;

  await loadIntoSupabase(snapshot);
  console.log(
    `CosIng sync complete: ${snapshot.ingredients.length} ingredients, ` +
      `${snapshot.annexEntries.length} annex entries, ${snapshot.functions.length} functions.`,
  );
}

main().catch((error) => {
  console.error(`\nCosIng sync failed: ${error.message}`);
  process.exitCode = 1;
});
