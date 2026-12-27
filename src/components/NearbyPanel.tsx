import { useMemo, useState } from "preact/hooks";
import {
  clearNearby,
  mapActions,
  nearbyFocus,
  nearbyPlaces,
  selectedPlaceId,
} from "../store";
import { CATEGORY_BY_ID, subcategoryLabel } from "../data/taxonomy";
import type { CategoryId } from "../data/types";

const CAT_OPTIONS: CategoryId[] = ["food", "shopping", "entertainment"];
const CAT_SHORT: Record<string, string> = {
  food: "Food",
  shopping: "Shopping",
  entertainment: "Fun",
};

// Shown only while a nearby focus is active. Lets you narrow the amenities by
// category then subcategory, and click any result to fly to + open it — instead
// of scrolling a map full of dots.
export function NearbyPanel() {
  const focus = nearbyFocus.value; // subscribe
  const all = nearbyPlaces.value; // subscribe
  const [cat, setCat] = useState<CategoryId | "all">("all");
  const [pickedSub, setSub] = useState<string>("all");

  // Subcategories present in the current radius for the chosen category.
  const subOptions = useMemo(() => {
    if (cat === "all") return [];
    const present = new Set(all.filter((p) => p.category === cat).map((p) => p.subcategory));
    return CATEGORY_BY_ID[cat].subcategories.filter((s) => present.has(s.id));
  }, [cat, all]);
  // A type picked for one place may not exist around the next one.
  const sub = subOptions.some((s) => s.id === pickedSub) ? pickedSub : "all";

  const list = useMemo(() => {
    return all.filter(
      (p) => (cat === "all" || p.category === cat) && (sub === "all" || p.subcategory === sub),
    );
  }, [all, cat, sub]);

  if (!focus) return null;

  const catCount = (c: CategoryId) => all.filter((p) => p.category === c).length;

  // Up/Down arrows walk the result rows from the keyboard.
  const onListKey = (e: KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const rows = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>(".nb-row")];
    const i = rows.indexOf(e.target as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    const j = e.key === "ArrowDown" ? Math.min(i + 1, rows.length - 1) : Math.max(i - 1, 0);
    rows[j].focus();
    rows[j].scrollIntoView({ block: "nearest" });
  };

  return (
    <section class="sec">
      <div class="sec-head">
        <h2>Near {focus.name}</h2>
        <button class="txt" type="button" onClick={clearNearby}>
          Close
        </button>
      </div>

      <div class="nb-cats">
        <button
          class="txt"
          type="button"
          aria-pressed={cat === "all"}
          onClick={() => {
            setCat("all");
            setSub("all");
          }}
        >
          All {all.length.toLocaleString()}
        </button>
        {CAT_OPTIONS.map((c) => (
          <button
            key={c}
            class="txt"
            type="button"
            aria-pressed={cat === c}
            onClick={() => {
              setCat(c);
              setSub("all");
            }}
          >
            <span class="key" style={{ background: CATEGORY_BY_ID[c].color }} />
            {CAT_SHORT[c]} {catCount(c).toLocaleString()}
          </button>
        ))}
      </div>

      {cat !== "all" && subOptions.length > 0 ? (
        <select
          class="nb-sub"
          value={sub}
          aria-label={`Kind of ${CAT_SHORT[cat].toLowerCase()}`}
          onChange={(e) => setSub(e.currentTarget.value)}
        >
          <option value="all">Every kind</option>
          {subOptions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      ) : null}

      {list.length === 0 ? (
        <p class="hint">Nothing of that kind this close. The slider under “Food, shops and entertainment” looks further out.</p>
      ) : (
        <div class="nb-list" onKeyDown={onListKey}>
          {list.slice(0, 200).map((p) => (
            <button
              key={p.id}
              class={selectedPlaceId.value === p.id ? "nb-row sel" : "nb-row"}
              type="button"
              onClick={() => {
                selectedPlaceId.value = p.id;
                mapActions.value?.flyTo(p.lng, p.lat, 16);
                mapActions.value?.openPopup(p.id);
              }}
            >
              <span class="key" style={{ background: CATEGORY_BY_ID[p.category].color }} />
              <span class="nb-name">{p.name || "Unnamed"}</span>
              <span class="nb-mi">{p.distanceMi.toFixed(1)} mi</span>
              <span class="nb-type">{subcategoryLabel(p.category, p.subcategory)}</span>
            </button>
          ))}
          {list.length > 200 ? (
            <p class="hint">And {(list.length - 200).toLocaleString()} more. Pick a kind to narrow it down.</p>
          ) : null}
        </div>
      )}
    </section>
  );
}
