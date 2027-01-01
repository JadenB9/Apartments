import { useState } from "preact/hooks";
import {
  apartmentCountByTown,
  clearSelectedTowns,
  failedLoads,
  isTownSelected,
  mapActions,
  selectAllTowns,
  selectedTowns,
  setCountySelected,
  setTownsSelected,
  toggleTown,
  townsByCounty,
  townsWithApartments,
  visibleApartments,
  pickedApartments,
  showPicked,
} from "../store";
import { loadCore } from "../data/loader";

// Towns with fewer apartments than this are folded into one "Other" row per
// county so the list stays short.
const MAJOR_TOWN_MIN = 8;

// Apartment area drill-down: County → Town. Starts with nothing selected; the
// map only shows apartments for the selected towns. Selecting a county toggles
// all of its towns; clicking a town name flies the map there.
export function AreaPanel() {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const byCounty = townsByCounty.value; // subscribe
  const counts = apartmentCountByTown.value; // subscribe
  const selected = selectedTowns.value; // subscribe

  // Only surface counties/towns that actually have apartments.
  const counties = [...byCounty.entries()]
    .map(([county, allTowns]) => {
      const towns = allTowns.filter((t) => (counts.get(t.name) ?? 0) > 0);
      const total = towns.reduce((s, t) => s + (counts.get(t.name) ?? 0), 0);
      const selCount = towns.filter((t) => selected.has(t.name)).length;
      return { county, towns, total, selCount };
    })
    .filter((c) => c.towns.length > 0)
    .sort((a, b) => b.total - a.total);

  const toggle = (k: string) =>
    setExpanded((e) => ({ ...e, [k]: !e[k] }));

  const allTowns = townsWithApartments.value;
  const allSelected = allTowns.length > 0 && allTowns.every((t) => selected.has(t));
  const picked = pickedApartments.value.length; // subscribe
  const inView = visibleApartments.value.length; // subscribe
  const totalApts = [...counts.values()].reduce((s, c) => s + c, 0);

  return (
    <section class="sec">
      <div class="sec-head">
        <h2>Apartments by area</h2>
        {selected.size > 0 ? (
          <button class="txt" type="button" onClick={clearSelectedTowns}>
            Clear
          </button>
        ) : null}
      </div>
      {failedLoads.value.has("apartments") ? (
        <p class="hint" role="alert">
          The apartments could not be loaded.{" "}
          <button class="txt" type="button" onClick={() => void loadCore()}>
            Try again
          </button>
        </p>
      ) : selected.size === 0 ? (
        <p class="hint">Pick a county or a town to see its apartments on the map and in a list.</p>
      ) : (
        // The list is the last thing in the panel, often below the fold, and on
        // a phone the area picked is often outside the small map.
        <p class="hint">
          {inView.toLocaleString()} of {picked.toLocaleString()} on this part of the map.{" "}
          {inView > 0 ? (
            <button
              class="txt"
              type="button"
              onClick={() => document.getElementById("apt-list")?.scrollIntoView({ block: "start" })}
            >
              Go to the list
            </button>
          ) : picked > 0 ? (
            <button class="txt" type="button" onClick={showPicked}>
              Show them
            </button>
          ) : null}
        </p>
      )}

      <label class="row">
        <input
          type="checkbox"
          checked={allSelected}
          ref={(el) => {
            if (el)
              (el as HTMLInputElement).indeterminate =
                selected.size > 0 && !allSelected;
          }}
          onChange={() => (allSelected ? clearSelectedTowns() : selectAllTowns())}
        />
        <span class="name">All areas</span>
        <span class="n">{totalApts.toLocaleString()}</span>
      </label>

      {counties.map(({ county, towns, total, selCount }) => {
        const open = !!expanded[county];
        const all = selCount === towns.length && towns.length > 0;
        const some = selCount > 0 && !all;
        return (
          <div key={county}>
            <div class="row">
              <label class="tick">
                <input
                  type="checkbox"
                  checked={all}
                  ref={(el) => {
                    if (el) (el as HTMLInputElement).indeterminate = some;
                  }}
                  onChange={() => setCountySelected(county, !all)}
                  aria-label={`Show all apartments in ${county}`}
                />
              </label>
              <button
                class="name"
                type="button"
                title={open ? "Hide the towns" : "Show the towns"}
                aria-expanded={open}
                onClick={() => toggle(county)}
              >
                {county}
                <span class="caret" />
              </button>
              <span class="n">{total}</span>
            </div>

            {open ? (
              <div>
                {(() => {
                  const sorted = [...towns].sort(
                    (a, b) => (counts.get(b.name) ?? 0) - (counts.get(a.name) ?? 0),
                  );
                  const majors = sorted.filter(
                    (t) => (counts.get(t.name) ?? 0) >= MAJOR_TOWN_MIN,
                  );
                  const others = sorted.filter(
                    (t) => (counts.get(t.name) ?? 0) < MAJOR_TOWN_MIN,
                  );
                  const otherNames = others.map((t) => t.name);
                  const otherApts = others.reduce(
                    (s, t) => s + (counts.get(t.name) ?? 0),
                    0,
                  );
                  const otherSel =
                    otherNames.length > 0 && otherNames.every((n) => selected.has(n));
                  return (
                    <>
                      {majors.map((t) => (
                        <div class="row sub" key={t.name}>
                          <label class="tick">
                            <input
                              type="checkbox"
                              checked={isTownSelected(t.name)}
                              onChange={() => toggleTown(t.name)}
                              aria-label={`Show ${t.name} apartments`}
                            />
                          </label>
                          <button
                            class="name go"
                            type="button"
                            title={`Zoom to ${t.name}`}
                            onClick={() => mapActions.value?.flyTo(t.lng, t.lat, 13)}
                          >
                            {t.name}
                          </button>
                          <span class="n">{counts.get(t.name) ?? 0}</span>
                        </div>
                      ))}
                      {others.length > 0 ? (
                        <label class="row sub" key="__other__">
                          <input
                            type="checkbox"
                            checked={otherSel}
                            ref={(el) => {
                              if (el)
                                (el as HTMLInputElement).indeterminate =
                                  !otherSel && otherNames.some((n) => selected.has(n));
                            }}
                            onChange={() => setTownsSelected(otherNames, !otherSel)}
                          />
                          <span class="name" title={otherNames.join(", ")}>
                            {others.length} smaller {others.length === 1 ? "town" : "towns"}
                          </span>
                          <span class="n">{otherApts}</span>
                        </label>
                      ) : null}
                    </>
                  );
                })()}
              </div>
            ) : null}
          </div>
        );
      })}
    </section>
  );
}
