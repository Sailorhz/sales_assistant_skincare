-- CosIng reference data (European Commission cosmetic ingredient database).
--
-- Loaded by `npm run cosing:sync` (scripts/cosing/sync.mjs) with the
-- service-role key, which bypasses RLS. There are deliberately no insert /
-- update / delete policies: the app only ever reads these tables.
--
-- CosIng is informational, not a list of "approved" ingredients. The binding
-- text is Regulation (EC) No 1223/2009; the annex entries below mirror it:
--   II  prohibited          III restricted
--   IV  allowed colorants   V   allowed preservatives   VI allowed UV filters

create or replace function public.cosing_inci_key(name text)
returns text
language sql
immutable
parallel safe
as $$
  select upper(regexp_replace(btrim(coalesce(name, '')), '\s+', ' ', 'g'));
$$;

create table if not exists public.cosing_sync_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  status text not null default 'running'
    check (status in ('running', 'completed', 'failed')),
  source_url text not null,
  ingredient_count integer,
  annex_entry_count integer,
  function_count integer,
  notes text
);

create table if not exists public.cosing_functions (
  name text primary key,
  description text,
  sync_run_id uuid not null references public.cosing_sync_runs(id),
  synced_at timestamptz not null default now()
);

create table if not exists public.cosing_ingredients (
  -- CosIng's own identifier ("substanceId"); stable across syncs.
  substance_id text primary key,
  cosing_reference text,
  inci_name text not null,
  inci_key text generated always as (public.cosing_inci_key(inci_name)) stored,
  inn_name text,
  ph_eur_name text,
  chemical_name text,
  description text,
  cas_no text,
  ec_no text,
  -- CosIng function names, e.g. HUMECTANT, SKIN CONDITIONING - EMOLLIENT.
  functions text[] not null default '{}',
  -- Free text from CosIng ("III/98\nV/3", or a "please consider whether
  -- entry 419 of Annex II applies" note). Shown to curators as-is.
  restriction_note text,
  -- Annex references parsed out of restriction_note, e.g. {III/98,V/3}.
  restriction_refs text[] not null default '{}',
  -- substance_id of the linked rows in cosing_annex_entries.
  annex_entry_ids text[] not null default '{}',
  is_perfuming boolean not null default false,
  in_official_journal boolean not null default true,
  status text not null check (status in ('active', 'not_active')),
  sccs_opinion_urls text[] not null default '{}',
  sync_run_id uuid not null references public.cosing_sync_runs(id),
  synced_at timestamptz not null default now()
);

-- Hash, not btree: a few INCI names are ~2,000 characters, close to the
-- btree entry limit, and lookups are equality-only.
create index if not exists cosing_ingredients_inci_key_idx
  on public.cosing_ingredients using hash (inci_key);

create index if not exists cosing_ingredients_functions_idx
  on public.cosing_ingredients using gin (functions);

create table if not exists public.cosing_annex_entries (
  substance_id text primary key,
  cosing_reference text,
  annex text not null check (annex in ('II', 'III', 'IV', 'V', 'VI')),
  ref_no text,
  name text not null,
  glossary_names text,
  cas_no text,
  ec_no text,
  product_type_body_parts text,
  maximum_concentration text,
  other_conditions text,
  wording_of_conditions text,
  related_regulations text[] not null default '{}',
  publication_date date,
  -- CMR classification rows as published by CosIng, or null.
  classification jsonb,
  -- substance_id of the cosing_ingredients this entry applies to.
  ingredient_ids text[] not null default '{}',
  status text not null check (status in ('active', 'not_active')),
  sccs_opinion_urls text[] not null default '{}',
  sync_run_id uuid not null references public.cosing_sync_runs(id),
  synced_at timestamptz not null default now()
);

create index if not exists cosing_annex_entries_annex_idx
  on public.cosing_annex_entries (annex, ref_no);

create index if not exists cosing_annex_entries_ingredient_ids_idx
  on public.cosing_annex_entries using gin (ingredient_ids);

alter table public.cosing_sync_runs enable row level security;
alter table public.cosing_functions enable row level security;
alter table public.cosing_ingredients enable row level security;
alter table public.cosing_annex_entries enable row level security;

drop policy if exists "Anyone can read CosIng sync runs"
  on public.cosing_sync_runs;
create policy "Anyone can read CosIng sync runs"
  on public.cosing_sync_runs for select using (true);

drop policy if exists "Anyone can read CosIng functions"
  on public.cosing_functions;
create policy "Anyone can read CosIng functions"
  on public.cosing_functions for select using (true);

drop policy if exists "Anyone can read CosIng ingredients"
  on public.cosing_ingredients;
create policy "Anyone can read CosIng ingredients"
  on public.cosing_ingredients for select using (true);

drop policy if exists "Anyone can read CosIng annex entries"
  on public.cosing_annex_entries;
create policy "Anyone can read CosIng annex entries"
  on public.cosing_annex_entries for select using (true);

-- Lookups go through functions so INCI names travel in the request body:
-- names contain commas, slashes and parentheses and can be very long, which
-- makes them awkward in a PostgREST `in.(...)` filter.
create or replace function public.cosing_lookup_ingredients(names text[])
returns setof public.cosing_ingredients
language sql
stable
as $$
  select i.*
  from public.cosing_ingredients i
  where i.inci_key in (
    select public.cosing_inci_key(n) from unnest(names) as n
  );
$$;

-- CosIng links an ingredient to its annex entries three ways, and none of
-- them is complete on its own (titanium dioxide, for one, is linked only by
-- the "IV/143, VI/27" text), so all three count.
create or replace function public.cosing_lookup_annex_entries(p_ingredient_ids text[])
returns setof public.cosing_annex_entries
language sql
stable
as $$
  select e.*
  from public.cosing_annex_entries e
  where exists (
    select 1
    from public.cosing_ingredients i
    where i.substance_id = any(p_ingredient_ids)
      and (
        e.ingredient_ids @> array[i.substance_id]
        or e.substance_id = any(i.annex_entry_ids)
        or (e.annex || '/' || regexp_replace(coalesce(e.ref_no, ''), '\s', '', 'g'))
          = any(i.restriction_refs)
      )
  );
$$;
