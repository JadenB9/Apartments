// Shared app state (signals) — the integration contract between the map layer
// and the side panels. Both read/write these signals; no prop-drilling.

import { signal, computed } from "@preact/signals";
import type {
  Apartment,
  CategoriesPayload,
  CategoryId,
  FeatureCollection,
  PlaceFeature,
  Town,
} from "./data/types";
import { CATEGORIES } from "./data/taxonomy";
import { FORT_MEADE_CENTER } from "./data/config";

// Great-circle distance in miles.
export function milesBetween(
  aLng: number,
  aLat: number,
  bLng: number,
  bLat: number,
): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 3958.7613;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function distanceToFortMeadeMi(lat: number, lng: number): number {
  return milesBetween(lng, lat, FORT_MEADE_CENTER[0], FORT_MEADE_CENTER[1]);
}

// ---- Theme ----
// index.html sets data-theme before paint. The toggle writes the same
// localStorage key the site uses, so the choice carries across j4den.com.
export const theme = signal<"light" | "dark">(
  document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark",
);

export function toggleTheme(): void {
  const next = theme.value === "dark" ? "light" : "dark";
  theme.value = next;
  document.documentElement.setAttribute("data-theme", next);
  try {
    localStorage.setItem("theme", next);
  } catch {
    /* private mode: the choice just won't persist */
  }
}

// ---- Loaded data ----
export const categoriesMeta = signal<CategoriesPayload | null>(null);
export const towns = signal<Town[]>([]);
export const apartments = signal<Apartment[]>([]);
// Lazily-loaded GeoJSON per category (apartments loaded eagerly).
export const categoryData = signal<Partial<Record<CategoryId, FeatureCollection>>>({});
// What could not be fetched. "apartments" stands for everything the page needs
// at the start (see loadCore).
export const failedLoads = signal<ReadonlySet<CategoryId>>(new Set());

// ---- Forts: their outlines and names on the map. Off until asked for. ----
const FORTS_KEY = "bw-corridor-forts";
export const showForts = signal<boolean>(
  (() => {
    try {
      return localStorage.getItem(FORTS_KEY) === "1";
    } catch {
      return false;
    }
  })(),
);

export function toggleForts(): void {
  showForts.value = !showForts.value;
  try {
    if (showForts.value) localStorage.setItem(FORTS_KEY, "1");
    else localStorage.removeItem(FORTS_KEY);
  } catch {
    /* private mode: the choice just won't persist */
  }
}

// ---- Filters / selection ----
// Enabled subcategory keys: `${categoryId}:${subId}` for food/shopping/
// entertainment only. Apartments are driven by area selection (selectedTowns),
// not subcategories. Everything starts OFF so nothing shows until the user
// drills into an area / enables a layer.
export const activeFilters = signal<Set<string>>(new Set());

export const searchQuery = signal<string>("");
export const selectedPlaceId = signal<string | null>(null);

// ---- Apartment area selection (County → Town drill-down) ----
// The set of town names whose apartments are shown. Empty = nothing shown.
export const selectedTowns = signal<Set<string>>(new Set());

// Towns grouped by county, each list sorted by name. Drives the area picker.
export const townsByCounty = computed<Map<string, Town[]>>(() => {
  const m = new Map<string, Town[]>();
  for (const t of towns.value) {
    const c = t.county ?? "Other";
    if (!m.has(c)) m.set(c, []);
    m.get(c)!.push(t);
  }
  for (const list of m.values()) list.sort((a, b) => a.name.localeCompare(b.name));
  return m;
});

// Apartment counts per town (for the area picker badges).
export const apartmentCountByTown = computed<Map<string, number>>(() => {
  const m = new Map<string, number>();
  for (const a of apartments.value) {
    if (!a.town) continue;
    m.set(a.town, (m.get(a.town) ?? 0) + 1);
  }
  return m;
});

export function isTownSelected(name: string): boolean {
  return selectedTowns.value.has(name);
}

export function toggleTown(name: string): void {
  const next = new Set(selectedTowns.value);
  if (next.has(name)) next.delete(name);
  else next.add(name);
  selectedTowns.value = next;
}

export function setCountySelected(county: string, on: boolean): void {
  const next = new Set(selectedTowns.value);
  for (const t of townsByCounty.value.get(county) ?? []) {
    if (on) next.add(t.name);
    else next.delete(t.name);
  }
  selectedTowns.value = next;
}

export function setTownsSelected(names: string[], on: boolean): void {
  const next = new Set(selectedTowns.value);
  for (const n of names) {
    if (on) next.add(n);
    else next.delete(n);
  }
  selectedTowns.value = next;
}

// Every town that actually has apartments (used by the "All areas" toggle).
export const townsWithApartments = computed<string[]>(() => {
  const counts = apartmentCountByTown.value;
  return [...counts.entries()].filter(([, c]) => c > 0).map(([t]) => t);
});

export function selectAllTowns(): void {
  selectedTowns.value = new Set(townsWithApartments.value);
}

export function clearSelectedTowns(): void {
  selectedTowns.value = new Set();
}

// Counties whose apartment-bearing towns are ALL selected — these get outlined
// on the map so you can see the region you've picked.
export const selectedCountyNames = computed<string[]>(() => {
  const sel = selectedTowns.value;
  const out: string[] = [];
  for (const [county, towns] of townsByCounty.value) {
    const withApts = towns.filter((t) => (apartmentCountByTown.value.get(t.name) ?? 0) > 0);
    if (withApts.length > 0 && withApts.every((t) => sel.has(t.name))) {
      out.push(county);
    }
  }
  return out;
});

// ---- Bookmarks (persisted to localStorage) ----
// Apartments the user has starred. Bookmarked apartments render in a distinct
// dot color on the map and a highlighted tile in the list.
const BOOKMARKS_KEY = "bw-corridor-bookmarks";

function loadBookmarks(): Set<string> {
  try {
    const raw = localStorage.getItem(BOOKMARKS_KEY);
    if (raw) return new Set(JSON.parse(raw) as string[]);
  } catch {
    /* ignore malformed / unavailable storage */
  }
  return new Set();
}

export const bookmarks = signal<Set<string>>(loadBookmarks());

export function isBookmarked(id: string): boolean {
  return bookmarks.value.has(id);
}

// ---- Custom pins (user-dropped markers, persisted to localStorage) ----
export interface CustomPin {
  id: string;
  name: string;
  lng: number;
  lat: number;
}
const PINS_KEY = "bw-corridor-pins";

function loadPins(): CustomPin[] {
  try {
    const raw = localStorage.getItem(PINS_KEY);
    const list: unknown = raw ? JSON.parse(raw) : null;
    if (Array.isArray(list)) {
      // One bad entry would stop the whole map from being drawn.
      return (list as CustomPin[]).filter(
        (p) =>
          typeof p?.id === "string" &&
          typeof p.name === "string" &&
          Number.isFinite(p.lng) &&
          Number.isFinite(p.lat),
      );
    }
  } catch {
    /* ignore */
  }
  return [];
}

export const customPins = signal<CustomPin[]>(loadPins());
// When true, the next map click drops a pin.
export const pinPlacingMode = signal<boolean>(false);

function persistPins(): void {
  try {
    localStorage.setItem(PINS_KEY, JSON.stringify(customPins.value));
  } catch {
    /* ignore */
  }
}

export function addPin(lng: number, lat: number, name?: string): string {
  const id = `pin-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  // The first free number, so removing "Pin 1" doesn't lead to two "Pin 2"s.
  const taken = new Set(customPins.value.map((p) => p.name));
  let n = 1;
  while (taken.has(`Pin ${n}`)) n++;
  const pin: CustomPin = {
    id,
    name: name?.trim() || `Pin ${n}`,
    lng: +lng.toFixed(6),
    lat: +lat.toFixed(6),
  };
  customPins.value = [...customPins.value, pin];
  persistPins();
  return id;
}

// A blank name is ignored: it would leave a pin with no label anywhere.
export function renamePin(id: string, name: string): void {
  name = name.trim();
  if (!name) return;
  customPins.value = customPins.value.map((p) =>
    p.id === id ? { ...p, name } : p,
  );
  persistPins();
  if (nearbyFocus.value?.id === id) nearbyFocus.value = { ...nearbyFocus.value, name };
}

export function removePin(id: string): void {
  customPins.value = customPins.value.filter((p) => p.id !== id);
  persistPins();
  if (commutePointId.value === id) setCommutePoint("meade");
  if (nearbyFocus.value?.id === id) clearNearby();
}

// ---- Commute point: where "X mi to ..." is measured to ----
// "meade" is Fort Meade (the default); anything else is a custom pin's id, so
// you can measure every apartment against work, a gym, a friend's place.
// commuteMaxMi (0 = any) narrows the apartments on the map and in the list to
// that radius. Both persist alongside the pins.
const COMMUTE_KEY = "bw-corridor-commute";

function loadCommute(): { id: string; maxMi: number } {
  try {
    const raw = localStorage.getItem(COMMUTE_KEY);
    if (raw) {
      const v = JSON.parse(raw) as { id?: unknown; maxMi?: unknown };
      return {
        id: typeof v.id === "string" ? v.id : "meade",
        maxMi: typeof v.maxMi === "number" && v.maxMi > 0 ? v.maxMi : 0,
      };
    }
  } catch {
    /* ignore */
  }
  return { id: "meade", maxMi: 0 };
}

const savedCommute = loadCommute();
export const commutePointId = signal<string>(savedCommute.id);
export const commuteMaxMi = signal<number>(savedCommute.maxMi);

function persistCommute(): void {
  try {
    localStorage.setItem(
      COMMUTE_KEY,
      JSON.stringify({ id: commutePointId.value, maxMi: commuteMaxMi.value }),
    );
  } catch {
    /* ignore */
  }
}

export function setCommutePoint(id: string): void {
  commutePointId.value = id;
  persistCommute();
}

export function setCommuteMaxMi(mi: number): void {
  commuteMaxMi.value = Number.isFinite(mi) && mi > 0 ? mi : 0;
  persistCommute();
}

export interface CommutePoint {
  id: string;
  name: string;
  lng: number;
  lat: number;
}

// Falls back to Fort Meade when the chosen pin no longer exists.
export const commutePoint = computed<CommutePoint>(() => {
  const id = commutePointId.value;
  if (id !== "meade") {
    const pin = customPins.value.find((p) => p.id === id);
    if (pin) return { id: pin.id, name: pin.name, lng: pin.lng, lat: pin.lat };
  }
  return {
    id: "meade",
    name: "Fort Meade",
    lng: FORT_MEADE_CENTER[0],
    lat: FORT_MEADE_CENTER[1],
  };
});

export function distanceToCommuteMi(lat: number, lng: number): number {
  const c = commutePoint.value;
  return milesBetween(lng, lat, c.lng, c.lat);
}

// True when the commute radius is off or the place is inside it.
export function withinCommute(place: { lat: number; lng: number }): boolean {
  const max = commuteMaxMi.value;
  return max <= 0 || distanceToCommuteMi(place.lat, place.lng) <= max;
}

// ---- Compare: up to two apartments side by side ----
export const compareIds = signal<string[]>([]);

export function isCompared(id: string): boolean {
  return compareIds.value.includes(id);
}

// Adding a third replaces the older of the two.
export function toggleCompare(id: string): void {
  const cur = compareIds.value;
  if (cur.includes(id)) compareIds.value = cur.filter((x) => x !== id);
  else compareIds.value = [...cur.slice(-1), id];
}

export function clearCompare(): void {
  compareIds.value = [];
}

export const compareApartments = computed<Apartment[]>(() => {
  const all = apartments.value;
  const out: Apartment[] = [];
  for (const id of compareIds.value) {
    const a = all.find((x) => x.id === id);
    if (a) out.push(a);
  }
  return out;
});

// Bookmarked apartments (for the sidebar list), regardless of area selection.
export const bookmarkedApartments = computed<Apartment[]>(() => {
  const bm = bookmarks.value;
  if (bm.size === 0) return [];
  return apartments.value.filter((a) => bm.has(a.id));
});

export function toggleBookmark(id: string): void {
  const next = new Set(bookmarks.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  bookmarks.value = next;
  try {
    localStorage.setItem(BOOKMARKS_KEY, JSON.stringify([...next]));
  } catch {
    /* ignore storage write failures (private mode, quota) */
  }
}

// Current map viewport bounds [w,s,e,n] — kept in sync by the map so the tile
// panel can show only what's visible.
export const viewportBounds = signal<[number, number, number, number] | null>(null);

// ---- Actions wired by the map at mount ----
export interface MapActions {
  flyTo: (lng: number, lat: number, zoom?: number) => void;
  fitBounds: (bounds: [number, number, number, number]) => void;
  // keepView: open the popup where the map already is (restoring a link).
  openPopup: (placeId: string, keepView?: boolean) => void;
  closePopup: () => void;
  resize: () => void;
}
export const mapActions = signal<MapActions | null>(null);

// ---- Derived helpers ----
export const enabledCategories = computed<Set<CategoryId>>(() => {
  const cats = new Set<CategoryId>();
  for (const key of activeFilters.value) {
    cats.add(key.split(":")[0] as CategoryId);
  }
  return cats;
});

export function isSubActive(category: CategoryId, sub: string): boolean {
  return activeFilters.value.has(`${category}:${sub}`);
}

export function toggleSub(category: CategoryId, sub: string): void {
  const next = new Set(activeFilters.value);
  const key = `${category}:${sub}`;
  if (next.has(key)) next.delete(key);
  else next.add(key);
  activeFilters.value = next;
}

export function toggleCategory(category: CategoryId, on: boolean): void {
  const next = new Set(activeFilters.value);
  const def = CATEGORIES.find((c) => c.id === category);
  if (!def) return;
  for (const sub of def.subcategories) {
    const key = `${category}:${sub.id}`;
    if (on) next.add(key);
    else next.delete(key);
  }
  activeFilters.value = next;
}

// Every apartment with a dot on the map, on screen or not: selected areas ∩
// commute radius.
export const pickedApartments = computed<Apartment[]>(() => {
  const sel = selectedTowns.value;
  return apartments.value.filter((a) => !!a.town && sel.has(a.town) && withinCommute(a));
});

// Moves the map so all of those are in view.
export function showPicked(): void {
  const list = pickedApartments.value;
  if (!list.length) return;
  const lng = list.map((a) => a.lng);
  const lat = list.map((a) => a.lat);
  mapActions.value?.fitBounds([Math.min(...lng), Math.min(...lat), Math.max(...lng), Math.max(...lat)]);
}

// Filtered apartment list for the tiles panel: the picked ones ∩ search ∩
// viewport. Nothing selected => empty list.
export const visibleApartments = computed<Apartment[]>(() => {
  const q = searchQuery.value.trim().toLowerCase();
  const bounds = viewportBounds.value;
  return pickedApartments.value.filter((a) => {
    // The same fields the search box looks in, so a hit there is listed here.
    if (q && ![a.name, a.town, a.address].some((v) => v?.toLowerCase().includes(q))) {
      return false;
    }
    if (bounds) {
      const [w, s, e, n] = bounds;
      if (a.lng < w || a.lng > e || a.lat < s || a.lat > n) return false;
    }
    return true;
  });
});

// ---- "Nearby" focus: show food/shopping/entertainment within a radius of a
// chosen point (an apartment or a town). Null = off. The radius is controlled
// by the shared slider (nearbyRadiusMi). ----
export interface NearbyFocus {
  id: string;
  name: string;
  lng: number;
  lat: number;
}
export const nearbyFocus = signal<NearbyFocus | null>(null);

// Radius for the nearby food/fun reveal, in miles (slider 0.5–10).
export const nearbyRadiusMi = signal<number>(3);

const NEARBY_CATEGORIES: CategoryId[] = ["food", "shopping", "entertainment"];

// Reveal all food/shopping/entertainment within the focus radius. Enables those
// categories (the map lazy-loads + shows them); the map narrows their data to
// the radius and draws a ring.
export function showNearby(focus: NearbyFocus): void {
  nearbyFocus.value = focus;
  for (const cat of NEARBY_CATEGORIES) toggleCategory(cat, true);
}

export function clearNearby(): void {
  const had = nearbyFocus.value;
  nearbyFocus.value = null;
  if (had) for (const cat of NEARBY_CATEGORIES) toggleCategory(cat, false);
}

// Flat, distance-sorted list of amenities within the nearby radius — feeds the
// filterable nearby-places list.
export interface NearbyPlace {
  id: string;
  name: string;
  category: CategoryId;
  subcategory: string;
  lat: number;
  lng: number;
  distanceMi: number;
}

export const nearbyPlaces = computed<NearbyPlace[]>(() => {
  const focus = nearbyFocus.value;
  if (!focus) return [];
  const radius = nearbyRadiusMi.value;
  const out: NearbyPlace[] = [];
  for (const cat of NEARBY_CATEGORIES) {
    const fc = categoryData.value[cat];
    if (!fc) continue;
    for (const f of fc.features) {
      const [lng, lat] = f.geometry.coordinates;
      const distanceMi = milesBetween(lng, lat, focus.lng, focus.lat);
      if (distanceMi > radius) continue;
      const p = f.properties;
      out.push({
        id: p.id,
        name: p.name,
        category: p.category,
        subcategory: p.subcategory,
        lat,
        lng,
        distanceMi,
      });
    }
  }
  out.sort((a, b) => a.distanceMi - b.distanceMi);
  return out;
});

// Helper to know whether a feature passes the active subcategory filter.
export function featurePassesFilter(f: PlaceFeature): boolean {
  const p = f.properties;
  return activeFilters.value.has(`${p.category}:${p.subcategory}`);
}
