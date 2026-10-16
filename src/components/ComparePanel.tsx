import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import type { Apartment } from "../data/types";
import { loadCategory } from "../data/loader";
import { CATEGORY_BY_ID } from "../data/taxonomy";
import type { CategoryId } from "../data/types";
import {
  categoryData,
  clearCompare,
  commutePoint,
  compareApartments,
  customPins,
  distanceToFortMeadeMi,
  mapActions,
  milesBetween,
  nearbyRadiusMi,
  selectedPlaceId,
  toggleCompare,
} from "../store";

const NEARBY: CategoryId[] = ["food", "shopping", "entertainment"];
const NEARBY_SHORT: Record<string, string> = { food: "Food", shopping: "Shops", entertainment: "Fun" };

// Two apartments side by side: where they are, how far from the commute
// point and every pin, what's within the nearby radius, and the outbound
// links. Appears as soon as one apartment is marked for comparison.
export function ComparePanel() {
  const list = compareApartments.value; // subscribe
  const commute = commutePoint.value; // subscribe
  const pins = customPins.value; // subscribe
  const radius = nearbyRadiusMi.value; // subscribe
  const data = categoryData.value; // subscribe
  const [loading, setLoading] = useState(false);

  if (list.length === 0) return null;

  const [a, b] = list;
  const nearbyLoaded = NEARBY.every((c) => !!data[c]);

  const countNearby = (apt: Apartment, cat: CategoryId): number => {
    const fc = data[cat];
    if (!fc) return 0;
    let n = 0;
    for (const f of fc.features) {
      const [lng, lat] = f.geometry.coordinates;
      if (milesBetween(lng, lat, apt.lng, apt.lat) <= radius) n++;
    }
    return n;
  };

  const loadNearby = async () => {
    setLoading(true);
    try {
      await Promise.all(NEARBY.map((c) => loadCategory(c)));
    } finally {
      setLoading(false);
    }
  };

  const open = (apt: Apartment) => {
    selectedPlaceId.value = apt.id;
    mapActions.value?.openPopup(apt.id);
  };

  // One row of the table: a label and a value per column.
  const row = (label: string, value: (apt: Apartment) => ComponentChildren) => (
    <tr>
      <th scope="row">{label}</th>
      <td>{a ? value(a) : ""}</td>
      <td>{b ? value(b) : <span class="cmp-empty">—</span>}</td>
    </tr>
  );

  const levels = (apt: Apartment) => apt.tags?.levels || apt.tags?.["building:levels"] || "—";
  const mi = (n: number) => `${n.toFixed(1)} mi`;

  return (
    <section class="cmp-panel" aria-label="Compare apartments">
      <div class="cmp-head">
        <span class="cmp-title">Compare ({list.length}/2)</span>
        <button class="cmp-clear" type="button" onClick={clearCompare}>
          Clear
        </button>
      </div>
      {list.length < 2 ? (
        <div class="cmp-hint">Mark one more apartment to compare it with {a.name}.</div>
      ) : null}
      <table class="cmp-table">
        <thead>
          <tr>
            <th scope="col" class="cmp-corner" />
            {[a, b].map((apt, i) =>
              apt ? (
                <th scope="col" key={apt.id}>
                  <button class="cmp-name" type="button" title="Show on map" onClick={() => open(apt)}>
                    {apt.name || "Unnamed"}
                  </button>
                  <button
                    class="cmp-remove"
                    type="button"
                    aria-label={`Remove ${apt.name} from compare`}
                    onClick={() => toggleCompare(apt.id)}
                  >
                    ✕
                  </button>
                </th>
              ) : (
                <th scope="col" key={`empty-${i}`} class="cmp-empty">
                  pick another
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {row("Area", (apt) => apt.town || "—")}
          {row("Levels", levels)}
          {row("Units", (apt) => apt.tags?.units || "—")}
          {row(`To ${commute.name}`, (apt) =>
            mi(milesBetween(apt.lng, apt.lat, commute.lng, commute.lat)),
          )}
          {commute.id !== "meade" ? row("To Fort Meade", (apt) => mi(distanceToFortMeadeMi(apt.lat, apt.lng))) : null}
          {pins
            .filter((p) => p.id !== commute.id)
            .map((p) => row(`To ${p.name}`, (apt) => mi(milesBetween(apt.lng, apt.lat, p.lng, p.lat))))}
          {nearbyLoaded
            ? NEARBY.map((c) =>
                row(`${NEARBY_SHORT[c]} within ${radius} mi`, (apt) => (
                  <span>
                    <span class="cmp-dot" style={{ background: CATEGORY_BY_ID[c].color }} />
                    {countNearby(apt, c)}
                  </span>
                )),
              )
            : null}
          {row("Links", (apt) => (
            <span class="cmp-links">
              <a href={apt.links.googleMaps} target="_blank" rel="noopener noreferrer">Maps</a>
              <a href={apt.links.apartmentsCom} target="_blank" rel="noopener noreferrer">Apts</a>
              <a href={apt.links.zillow} target="_blank" rel="noopener noreferrer">Zillow</a>
            </span>
          ))}
        </tbody>
      </table>
      {!nearbyLoaded ? (
        <button class="cmp-load" type="button" disabled={loading} onClick={loadNearby}>
          {loading ? "Counting…" : `Count food, shops & fun within ${radius} mi`}
        </button>
      ) : null}
      <style>{styles}</style>
    </section>
  );
}

const styles = `
.cmp-panel { border-bottom: 1px solid var(--border); background: var(--accent-soft); }
.cmp-head { display: flex; align-items: center; gap: 8px; padding: 9px 12px 4px; }
.cmp-title { flex: 1 1 auto; font-size: 13px; font-weight: 700; color: var(--accent); }
.cmp-clear {
  flex: 0 0 auto; padding: 2px 8px; font-size: 11px;
  color: var(--muted); background: var(--panel); border: 1px solid var(--border); border-radius: 999px;
}
.cmp-hint { padding: 0 12px 6px; font-size: 11.5px; color: var(--muted); line-height: 1.4; }
.cmp-table {
  width: 100%; border-collapse: collapse; table-layout: fixed;
  font-size: 11.5px; color: var(--text);
}
.cmp-table th, .cmp-table td { padding: 4px 6px; text-align: left; vertical-align: top; border-top: 1px solid var(--border); }
.cmp-table thead th { border-top: none; }
.cmp-table tbody th { width: 34%; padding-left: 12px; font-weight: 500; color: var(--muted); }
.cmp-corner { width: 34%; }
.cmp-name {
  display: block; width: 100%; padding: 0; text-align: left;
  font-size: 12px; font-weight: 600; color: var(--text); background: transparent; border: none;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.cmp-name:hover { color: var(--accent); text-decoration: underline; }
.cmp-remove {
  padding: 0 4px; font-size: 11px; line-height: 1.4; color: var(--muted);
  background: transparent; border: none;
}
.cmp-remove:hover { color: var(--text); }
.cmp-empty { color: var(--muted); font-weight: 400; font-style: italic; }
.cmp-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 5px; vertical-align: middle; }
.cmp-links { display: flex; flex-wrap: wrap; gap: 4px; }
.cmp-links a {
  padding: 1px 6px; font-size: 10.5px; text-decoration: none; color: var(--accent);
  background: var(--panel); border: 1px solid var(--border); border-radius: 4px;
}
.cmp-links a:hover { border-color: var(--accent); }
.cmp-load {
  display: block; margin: 6px 12px 10px; padding: 4px 10px; font-size: 11px; font-weight: 600;
  color: var(--accent); background: var(--panel); border: 1px solid var(--border); border-radius: 999px;
}
.cmp-load:hover { border-color: var(--accent); }
.cmp-load:disabled { opacity: .6; cursor: default; }
`;
