// Loads pre-baked static JSON from /public/data. No external API calls at
// runtime — everything was fetched at build time by scripts/fetch-data.ts.

import type {
  Apartment,
  CategoriesPayload,
  CategoryId,
  FeatureCollection,
  Town,
} from "./types";
import { buildApartmentLinks } from "./links";
import dataFiles from "virtual:data-files";
import {
  apartments,
  categoriesMeta,
  categoryData,
  failedLoads,
  towns,
} from "../store";

const base = import.meta.env.BASE_URL || "/";

// URL of a baked data file. The build renames them with a content hash (see
// hashedPublicDir in vite.config.ts); in dev they're served from public/ as is.
export function dataUrl(file: string): string {
  const key = `data/${file}`;
  return `${base}${dataFiles[key] ?? key}`;
}

async function getJSON<T>(path: string): Promise<T> {
  const res = await fetch(dataUrl(path));
  if (!res.ok) throw new Error(`Failed to load ${path}: ${res.status}`);
  return (await res.json()) as T;
}

// Notes that a file did not arrive, or that it now has (or is being tried
// again). peek(): an effect that loads something must not run again for this.
function markFailed(cat: CategoryId, failed: boolean): void {
  const now = failedLoads.peek();
  if (now.has(cat) === failed) return;
  const next = new Set(now);
  if (failed) next.add(cat);
  else next.delete(cat);
  failedLoads.value = next;
}

// Eager: things needed for first paint (taxonomy counts, towns, apartments).
// A failure is noted under "apartments"; the panel says so and can try again.
export async function loadCore(): Promise<void> {
  markFailed("apartments", false);
  try {
    await fetchCore();
  } catch {
    markFailed("apartments", true);
  }
}

async function fetchCore(): Promise<void> {
  const [meta, townList, aptFC] = await Promise.all([
    getJSON<CategoriesPayload>("categories.json"),
    getJSON<Town[]>("towns.json"),
    getJSON<FeatureCollection>("apartments.json"),
  ]);
  categoriesMeta.value = meta;
  towns.value = townList;
  // Outbound links aren't baked into the JSON; build them here so they always
  // follow the rules in links.ts. Written onto the feature too, since the map
  // popup reads the feature's properties.
  for (const f of aptFC.features) {
    const p = f.properties;
    p.links = buildApartmentLinks({ name: p.name, lat: p.lat, lng: p.lng, town: p.town });
  }
  apartments.value = aptFC.features.map((f) => f.properties as Apartment);
  categoryData.value = { ...categoryData.value, apartments: aptFC };
}

const FILE_BY_CATEGORY: Record<CategoryId, string> = {
  apartments: "apartments.json",
  food: "food.json",
  shopping: "shopping.json",
  entertainment: "entertainment.json",
};

const inflight = new Map<CategoryId, Promise<void>>();

// Lazy: load a category's GeoJSON the first time it's toggled on. Never
// rejects: a failure is noted in failedLoads, and the next call tries again.
export async function loadCategory(cat: CategoryId): Promise<void> {
  if (categoryData.value[cat]) return;
  let p = inflight.get(cat);
  if (!p) {
    markFailed(cat, false);
    p = getJSON<FeatureCollection>(FILE_BY_CATEGORY[cat])
      .then((fc) => {
        categoryData.value = { ...categoryData.value, [cat]: fc };
      })
      .catch(() => markFailed(cat, true))
      .finally(() => inflight.delete(cat));
    inflight.set(cat, p);
  }
  return p;
}
