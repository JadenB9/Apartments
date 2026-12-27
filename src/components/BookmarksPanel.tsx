import { useState } from "preact/hooks";
import {
  bookmarkedApartments,
  commutePoint,
  distanceToCommuteMi,
  mapActions,
  selectedPlaceId,
  toggleBookmark,
} from "../store";

// Collapsible list of bookmarked apartments. Independent of the area selection
// so saved places are always reachable; clicking one flies the map there and
// opens its popup. Bookmarked apartments also render as blue dots on the map.
export function BookmarksPanel() {
  const [open, setOpen] = useState(true);
  const list = bookmarkedApartments.value; // subscribe
  const commute = commutePoint.value; // subscribe

  if (list.length === 0) return null;

  const sorted = [...list].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <section class="sec">
      <div class="sec-head">
        <h2>
          <button class="fold" type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            Bookmarked
            <span class="caret" />
          </button>
        </h2>
      </div>
      {open ? (
        <div>
          {sorted.map((apt) => (
            <div class="bm-row" key={apt.id}>
              <span class="key" style={{ background: "#1971c2" }} />
              <button
                class="bm-name"
                type="button"
                title="Show on map"
                onClick={() => {
                  selectedPlaceId.value = apt.id;
                  mapActions.value?.flyTo(apt.lng, apt.lat, 16);
                  mapActions.value?.openPopup(apt.id);
                }}
              >
                <b>{apt.name || "Unnamed"}</b>
                <span>
                  {apt.town ? `${apt.town}, ` : ""}
                  {distanceToCommuteMi(apt.lat, apt.lng).toFixed(1)} mi to {commute.name}
                </span>
              </button>
              <button
                class="txt"
                type="button"
                aria-label={`Remove bookmark for ${apt.name}`}
                onClick={() => toggleBookmark(apt.id)}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
