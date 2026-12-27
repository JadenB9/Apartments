import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import type { Apartment } from "../data/types";
import { loadCategory } from "../data/loader";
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
      <td>{b ? value(b) : ""}</td>
    </tr>
  );

  const unknown = <span class="none">not listed</span>;
  const levels = (apt: Apartment) => apt.tags?.levels || apt.tags?.["building:levels"] || unknown;
  const mi = (n: number) => `${n.toFixed(1)} mi`;

  return (
    <section class="sec">
      <div class="sec-head">
        <h2>Compare</h2>
        <button class="txt" type="button" onClick={clearCompare}>
          Close
        </button>
      </div>
      {list.length < 2 ? (
        <p class="hint">Pick “Compare” on one more apartment to set it beside this one.</p>
      ) : null}
      <table class="cmp-table">
        <thead>
          <tr>
            <td />
            {[a, b].map((apt, i) =>
              apt ? (
                <th scope="col" key={apt.id}>
                  <button class="cmp-name" type="button" title="Show on map" onClick={() => open(apt)}>
                    {apt.name || "Unnamed"}
                  </button>
                  <button
                    class="txt"
                    type="button"
                    aria-label={`Remove ${apt.name} from compare`}
                    onClick={() => toggleCompare(apt.id)}
                  >
                    Remove
                  </button>
                </th>
              ) : (
                <td key={`empty-${i}`} />
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {row("Area", (apt) => apt.town || unknown)}
          {row("Levels", levels)}
          {row("Units", (apt) => apt.tags?.units || unknown)}
          {row(`To ${commute.name}`, (apt) =>
            mi(milesBetween(apt.lng, apt.lat, commute.lng, commute.lat)),
          )}
          {commute.id !== "meade" ? row("To Fort Meade", (apt) => mi(distanceToFortMeadeMi(apt.lat, apt.lng))) : null}
          {pins
            .filter((p) => p.id !== commute.id)
            .map((p) => row(`To ${p.name}`, (apt) => mi(milesBetween(apt.lng, apt.lat, p.lng, p.lat))))}
          {nearbyLoaded
            ? NEARBY.map((c) =>
                row(`${NEARBY_SHORT[c]} within ${radius} mi`, (apt) => countNearby(apt, c).toLocaleString()),
              )
            : null}
          {row("Links", (apt) => (
            <>
              <a href={apt.links.googleMaps} target="_blank" rel="noopener noreferrer">Google Maps</a>
              <a href={apt.links.apartmentsCom} target="_blank" rel="noopener noreferrer">Apartments.com</a>
              <a href={apt.links.zillow} target="_blank" rel="noopener noreferrer">Zillow</a>
            </>
          ))}
        </tbody>
      </table>
      {!nearbyLoaded ? (
        <button class="txt cmp-load" type="button" disabled={loading} onClick={loadNearby}>
          {loading ? "Counting…" : `Count food, shops and fun within ${radius} mi`}
        </button>
      ) : null}
    </section>
  );
}
