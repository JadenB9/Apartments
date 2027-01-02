import { useState } from "preact/hooks";
import { CATEGORIES } from "../data/taxonomy";
import { loadCategory } from "../data/loader";
import type { CategoryId } from "../data/types";
import {
  activeFilters,
  categoriesMeta,
  failedLoads,
  isSubActive,
  nearbyRadiusMi,
  showForts,
  toggleCategory,
  toggleForts,
  toggleSub,
} from "../store";

// Category tree for the amenity layers (food / shopping / entertainment).
// Apartments are handled separately by the area picker, so they're excluded
// here. Each category folds open to its subcategories. Toggling ON lazy-loads
// the data.
const AMENITY_CATEGORIES = CATEGORIES.filter((c) => c.id !== "apartments");

export function Sidebar() {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  // Read these signals so the component re-renders on filter/meta changes.
  const counts = categoriesMeta.value?.counts ?? {};
  const filters = activeFilters.value; // subscribe to filter changes

  const radius = nearbyRadiusMi.value; // subscribe
  const failed = AMENITY_CATEGORIES.filter((c) => failedLoads.value.has(c.id));
  const asOf = categoriesMeta.value?.generatedAt;

  return (
    <section class="sec">
      <div class="sec-head">
        <h2>Food, shops and entertainment</h2>
      </div>
      <div class="radius-row">
        <span>“Nearby” means within</span>
        <input
          type="range"
          min="0.5"
          max="10"
          step="0.5"
          value={radius}
          aria-label="Nearby radius in miles"
          aria-valuetext={`${radius} miles`}
          onInput={(e) => {
            nearbyRadiusMi.value = Number(e.currentTarget.value);
          }}
        />
        <output>{radius} mi</output>
      </div>
      {failed.length > 0 ? (
        <p class="hint" role="alert">
          Some of these places could not be loaded.{" "}
          <button
            class="txt"
            type="button"
            onClick={() => failed.forEach((c) => void loadCategory(c.id))}
          >
            Try again
          </button>
        </p>
      ) : null}
      {AMENITY_CATEGORIES.map((cat) => {
        const isOpen = !!expanded[cat.id];
        const subKeys = cat.subcategories.map((s) => `${cat.id}:${s.id}`);
        const activeCount = subKeys.filter((k) => filters.has(k)).length;
        const allActive = activeCount === subKeys.length && subKeys.length > 0;
        const someActive = activeCount > 0 && !allActive;
        const catCount = counts[cat.id];

        const onMasterToggle = () => {
          const turningOn = !allActive;
          toggleCategory(cat.id, turningOn);
          if (turningOn && cat.id !== "apartments") {
            void loadCategory(cat.id as CategoryId);
          }
        };

        return (
          <div key={cat.id}>
            <div class="row">
              <label class="tick">
                <input
                  type="checkbox"
                  checked={allActive}
                  ref={(el) => {
                    if (el) (el as HTMLInputElement).indeterminate = someActive;
                  }}
                  onChange={onMasterToggle}
                  aria-label={`Show all ${cat.label}`}
                />
              </label>
              <span class="key" style={{ background: cat.color }} />
              <button
                class="name"
                type="button"
                title={isOpen ? "Hide the types" : "Show the types"}
                aria-expanded={isOpen}
                onClick={() =>
                  setExpanded((e) => ({ ...e, [cat.id]: !e[cat.id] }))
                }
              >
                {cat.label}
                <span class="caret" />
              </button>
              {catCount != null ? <span class="n">{catCount.toLocaleString()}</span> : null}
            </div>

            {isOpen ? (
              <div>
                {cat.subcategories.map((sub) => {
                  const active = isSubActive(cat.id, sub.id);
                  const subCount = counts[`${cat.id}:${sub.id}`];
                  return (
                    <label class="row sub" key={sub.id}>
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => {
                          toggleSub(cat.id, sub.id);
                          // toggleSub flips state; if it just turned ON, load data.
                          if (
                            !active &&
                            cat.id !== "apartments"
                          ) {
                            void loadCategory(cat.id as CategoryId);
                          }
                        }}
                      />
                      <span class="name">{sub.label}</span>
                      <span class="n">{(subCount ?? 0).toLocaleString()}</span>
                    </label>
                  );
                })}
              </div>
            ) : null}
          </div>
        );
      })}
      <div class="row">
        <label class="tick">
          <input type="checkbox" checked={showForts.value} onChange={toggleForts} id="forts" />
        </label>
        <span class="key ring" />
        <label class="name" for="forts">
          Forts
        </label>
      </div>
      {asOf ? (
        <p class="hint as-of">
          Apartments and places are from OpenStreetMap as of{" "}
          {new Date(asOf).toLocaleDateString("en-US", {
            year: "numeric",
            month: "long",
            day: "numeric",
            timeZone: "UTC",
          })}
          . Some may have opened, closed or moved since.
        </p>
      ) : null}
    </section>
  );
}
