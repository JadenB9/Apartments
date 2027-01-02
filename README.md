# Maryland Map

A fast, lightweight web app mapping **the Baltimore–Washington corridor** — the
area *between* Baltimore City and Washington, DC (Columbia, Laurel, Jessup,
Odenton, Hanover, Glen Burnie, Bowie, Annapolis, and ~20 more towns).

It plots **every apartment building** as a clickable row (each links out to
Google Maps, Apartments.com, and Zillow), plus **food, shopping, and
entertainment**, broken down into categories and subcategories you can toggle on
the map. Search finds any town or complex, the list sorts by area, name or
distance, and bookmarks/custom pins are saved in the browser.
Light and dark themes follow j4den.com's saved choice, with a toggle in the header.

Things worth knowing about:

- **Share links.** "Copy link" copies a URL that holds the map view, the
  selected areas, the nearby focus and radius, the commute radius and the open
  popup, so a pasted link lands on the same picture (`src/urlState.ts`).
- **Commute distance.** Measure every apartment to Fort Meade or to any pin you
  dropped, and limit the list and map to apartments within N miles.
- **Forts.** A switch under the places draws Fort Meade, Fort McHenry, Fort
  Carroll and Fort Armistead. It is off until you turn it on.
- **Compare.** Mark two apartments and a side-by-side panel shows distances,
  nearby food/shopping/fun counts and links.
- **Keyboard.** Arrow keys move through the list and the nearby results, Enter opens a
  popup, Escape closes it. On phones the bar between map and list drags to
  resize the split.

Live at **https://j4den.com/apartments/**.

## Stack (built for speed)

- **Bun** + **Vite** + **TypeScript** + **Preact** (~30 kB gzipped app bundle, MapLibre is a separate chunk)
- **MapLibre GL JS** with native marker **clustering** (handles thousands of points)
- **@preact/signals** for zero-boilerplate shared state
- **Pre-baked static JSON** — the running app makes **zero external data API
  calls**, so it loads instantly. Assets are pre-compressed (gzip + brotli), and
  the data files get a content hash in their names so they can be cached forever.
  Label fonts (glyphs) are served from `public/glyphs/`, not a third party.

## Quick start

```bash
bun install
bun run dev        # http://localhost:5173
```

Production build:

```bash
bun run build      # -> dist/ (static, deploy anywhere)
bun run preview
```

### Publishing to j4den.com

The site serves the app from `/apartments/`, so build with that base path and
copy the output (minus the pre-compressed `.br`/`.gz` copies — Cloudflare
compresses on its own) into the j4den repo:

```bash
bun run build:j4den
rsync -a --delete --exclude '*.br' --exclude '*.gz' dist/ ../j4den/frontend/public/apartments/
```

Change styles and texts here, never in the site's copy: the next build replaces
that folder.

## Where the data comes from

All places are sourced from **OpenStreetMap** via the **Overpass API** and baked
into `public/data/*.json` at build time:

- `apartments.json` — every `building=apartments` (+ residential/condo) building,
  merged into one point per complex. The Google Maps / Apartments.com / Zillow
  links are built in the browser from `src/data/links.ts`.
- `food.json`, `shopping.json`, `entertainment.json` — named POIs classified
  into subcategories (cuisine types, grocery/mall/clothing, cinema/parks/fitness,
  …). Unnamed ones (mostly sports pitches) are skipped.
- `towns.json` — every town/village/suburb in the corridor.
- `categories.json` — the taxonomy, the counts and the day the data was fetched,
  which the panel shows.

### Refresh the full dataset

```bash
bun run fetch-data   # queries Overpass, regenerates public/data/*.json
```

> `fetch-data` needs outbound access to `overpass-api.de`. If Overpass is
> blocked on your network the fetch fails; run it somewhere it is reachable.

### Seed data (offline demo only)

`public/data/` holds the real OpenStreetMap dataset. `bun run seed-data`
overwrites it with a **made-up demo set** (real town names, invented
complexes/POIs tagged `seed:"true"`) for working without network — don't
commit or publish that output; run `bun run fetch-data` to restore the real
data.

## How it works

- `src/data/taxonomy.ts` — single source of truth mapping OSM tags →
  (category, subcategory). Used by both the data pipeline and the UI.
- `src/data/loader.ts` — loads apartments/towns/counts eagerly; lazy-loads
  food/shopping/entertainment GeoJSON the first time their layer is enabled.
- `src/store.ts` — signals shared by the map and the panels (filters, search,
  selection, viewport, commute point, compare, map actions).
- `src/urlState.ts` — keeps the URL hash in step with that state and restores it
  on load.
- `src/map/MapView.tsx` — MapLibre map, clustered layers, apartment popups.
- `src/components/` — `SearchBox`, `AreaPanel` (counties and towns), `Sidebar`
  (category tree), `PinsPanel`, `BookmarksPanel`, `NearbyPanel`, `ComparePanel`,
  `ApartmentTiles` (the list). Their styles are all in `src/panel.css`, the
  colours and the font in `src/styles.css`.

### Basemap

Uses keyless Esri World Imagery (satellite) with Esri road/label overlays. The
credit line on the map is required by Esri and OpenStreetMap: keep it visible
and uncollapsed. For
maximum speed/offline use,
swap in a self-hosted **Protomaps `.pmtiles`** regional extract (see the comment
at the top of `src/map/MapView.tsx`).

## Notes & limits

- "Every apartment" = every building OpenStreetMap has tagged as apartments in
  the corridor. OSM coverage is good but not 100%; `fetch-data` keeps it current.
- **No live rent prices** — those sources block scraping (ToS). Tiles link out to
  Google Maps / Apartments.com / Zillow where current listings & prices live.
