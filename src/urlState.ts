// Shareable links. MapLibre keeps the view in the hash as "map=z/lat/lng";
// the rest of the picture rides along as extra params so a pasted link lands
// on the same thing:
//   towns   selected town names, comma separated
//   near    the nearby focus (an apartment id or "town:Name"), r its radius
//   amen    enabled amenity subcategories (food:italian,...) when no focus
//   within  commute radius in miles around Fort Meade
//   forts   1 while the forts are drawn
//   sel     the place whose popup is open
// Nothing is written until the params from the URL have been applied, so a
// link isn't wiped by the app's own empty starting state.

import { effect } from "@preact/signals";
import {
  activeFilters,
  apartments,
  categoryData,
  commutePointId,
  commuteMaxMi,
  mapActions,
  nearbyFocus,
  nearbyRadiusMi,
  selectedPlaceId,
  selectedTowns,
  showForts,
  showNearby,
  towns,
} from "./store";

const OURS = ["towns", "near", "r", "amen", "within", "forts", "sel"];

function readParams(): Map<string, string> {
  const out = new Map<string, string>();
  for (const part of location.hash.slice(1).split("&")) {
    const i = part.indexOf("=");
    if (i <= 0) continue;
    try {
      out.set(part.slice(0, i), decodeURIComponent(part.slice(i + 1)));
    } catch {
      /* skip a malformed value */
    }
  }
  return out;
}

// Keeps "," ":" and "/" readable; everything else is percent-encoded.
function enc(v: string): string {
  return encodeURIComponent(v).replace(/%2C/gi, ",").replace(/%3A/gi, ":").replace(/%2F/gi, "/");
}

function writeParams(params: Record<string, string | null>): void {
  // Keep MapLibre's "map=" and anything else we don't manage.
  const parts = location.hash
    .slice(1)
    .split("&")
    .filter((p) => p && !OURS.some((k) => p.startsWith(`${k}=`)));
  for (const k of OURS) {
    const v = params[k];
    if (v) parts.push(`${k}=${enc(v)}`);
  }
  const next = parts.length ? `#${parts.join("&")}` : "";
  if (next !== location.hash) {
    history.replaceState(null, "", location.pathname + location.search + next);
  }
}

let applied = false;

// Apply the URL's params once the data they refer to has loaded.
function applyParams(): void {
  const p = readParams();
  const townList = p.get("towns");
  if (townList) {
    const known = new Set(towns.value.map((t) => t.name));
    const names = townList.split(",").filter((n) => known.has(n));
    if (names.length) selectedTowns.value = new Set(names);
  }
  const r = Number(p.get("r"));
  if (r >= 0.5 && r <= 10) nearbyRadiusMi.value = r;
  const near = p.get("near");
  if (near) {
    if (near.startsWith("town:")) {
      const t = towns.value.find((x) => x.name === near.slice(5));
      if (t) showNearby({ id: near, name: t.name, lng: t.lng, lat: t.lat });
    } else {
      const a = apartments.value.find((x) => x.id === near);
      if (a) showNearby({ id: a.id, name: a.name || "Apartment", lng: a.lng, lat: a.lat });
    }
  } else {
    const amen = p.get("amen");
    if (amen) activeFilters.value = new Set(amen.split(",").filter((k) => k.includes(":")));
  }
  const within = Number(p.get("within"));
  if (within > 0) {
    // Set directly, not through setCommutePoint/setCommuteMaxMi: those save,
    // and opening somebody's link shouldn't replace your own saved choice.
    commutePointId.value = "meade";
    commuteMaxMi.value = within;
  }
  // Set directly as well: a link doesn't change what you chose yourself.
  if (p.get("forts") === "1") showForts.value = true;
  const sel = p.get("sel");
  if (sel && apartments.value.some((a) => a.id === sel)) {
    const a = apartments.value.find((x) => x.id === sel)!;
    if (a.town) selectedTowns.value = new Set([...selectedTowns.value, a.town]);
    mapActions.value?.openPopup(sel, true);
  } else if (sel) {
    // A restaurant, shop and so on: its file only loads once the link's
    // "near" or "amen" has switched the category on.
    pendingSel = sel;
  }
}

let pendingSel: string | null = null;

function openPendingSel(): void {
  const id = pendingSel;
  if (!id) return;
  for (const fc of Object.values(categoryData.value)) {
    if (!fc?.features.some((f) => f.properties.id === id)) continue;
    pendingSel = null;
    queueMicrotask(() => mapActions.value?.openPopup(id, true));
    return;
  }
}

export function startUrlState(): void {
  // Wait for the towns/apartments data and the map before applying, then
  // keep the hash in step with the state from there on.
  const stop = effect(() => {
    if (applied) return;
    // categoryData.apartments is set last by loadCore, after apartments.
    if (!towns.value.length || !categoryData.value.apartments || !mapActions.value) return;
    applied = true;
    applyParams();
    queueMicrotask(stop);
    effect(openPendingSel);
    effect(() => {
      const near = nearbyFocus.value;
      const amen = [...activeFilters.value].join(",");
      writeParams({
        towns: [...selectedTowns.value].join(","),
        near: near ? near.id : null,
        r: near ? String(nearbyRadiusMi.value) : null,
        amen: near ? null : amen,
        within:
          commutePointId.value === "meade" && commuteMaxMi.value > 0
            ? String(commuteMaxMi.value)
            : null,
        forts: showForts.value ? "1" : null,
        sel: selectedPlaceId.value,
      });
    });
  });
}

// Copies the current link; falls back to a prompt where the clipboard API
// isn't available (plain http, old browsers).
export async function copyLink(): Promise<boolean> {
  const url = location.href;
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    window.prompt("Copy this link", url);
    return false;
  }
}
