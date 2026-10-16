import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Apartment } from "../data/types";
import { CompareIcon } from "../icons";
import {
  bookmarks,
  commuteMaxMi,
  commutePoint,
  compareIds,
  customPins,
  distanceToCommuteMi,
  mapActions,
  selectedPlaceId,
  selectedTowns,
  setCommuteMaxMi,
  setCommutePoint,
  toggleBookmark,
  toggleCompare,
  visibleApartments,
} from "../store";

const MAX_TILES = 300;

// Choices for the "within N mi" filter; 0 = no limit.
const WITHIN_OPTIONS = [0, 2, 3, 5, 8, 10, 15, 20];

type SortKey = "area" | "name" | "meade";

// Unnamed OSM buildings ("Apartment Building (Foo Street)") sort after the
// real complexes so the named ones aren't buried.
const generic = (a: Apartment) => (/^apartment building/i.test(a.name) ? 1 : 0);

// Responsive grid of apartment tiles for the selected areas (∩ search ∩
// viewport ∩ commute radius), with sort + bookmarked-only controls and the
// commute point picker. Clicking a tile selects + flies the map.
export function ApartmentTiles() {
  const [sort, setSort] = useState<SortKey>("area");
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);

  const base = visibleApartments.value; // subscribe
  const bm = bookmarks.value; // subscribe
  const selected = selectedPlaceId.value; // subscribe
  const anyArea = selectedTowns.value.size > 0; // subscribe
  const commute = commutePoint.value; // subscribe (distance sort follows it)
  const maxMi = commuteMaxMi.value; // subscribe
  const pins = customPins.value; // subscribe

  const list = useMemo(() => {
    const arr = bookmarkedOnly ? base.filter((a) => bm.has(a.id)) : base.slice();
    if (sort === "meade") {
      const dist = new Map(arr.map((a) => [a.id, distanceToCommuteMi(a.lat, a.lng)]));
      arr.sort((a, b) => dist.get(a.id)! - dist.get(b.id)!);
    } else {
      arr.sort((a, b) =>
        sort === "name"
          ? generic(a) - generic(b) || a.name.localeCompare(b.name)
          : (a.town ?? "").localeCompare(b.town ?? "") ||
            generic(a) - generic(b) ||
            a.name.localeCompare(b.name),
      );
    }
    return arr;
  }, [base, bm, sort, bookmarkedOnly, commute]);

  const total = list.length;
  const shown = total > MAX_TILES ? list.slice(0, MAX_TILES) : list;
  const overflow = total - shown.length;

  // Arrow keys move between tiles, Home/End jump to the ends. The column
  // count comes from the layout so Up/Down follow the grid at any width.
  const onGridKey = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement;
    if (!target.classList.contains("apt-name")) return;
    const grid = e.currentTarget as HTMLElement;
    const names = [...grid.querySelectorAll<HTMLButtonElement>(".apt-name")];
    const i = names.indexOf(target as HTMLButtonElement);
    if (i < 0) return;
    const top0 = names[0].getBoundingClientRect().top;
    let cols = 1;
    while (cols < names.length && Math.abs(names[cols].getBoundingClientRect().top - top0) < 2) cols++;
    let j: number;
    switch (e.key) {
      case "ArrowRight": j = i + 1; break;
      case "ArrowLeft": j = i - 1; break;
      case "ArrowDown": j = i + cols; break;
      case "ArrowUp": j = i - cols; break;
      case "Home": j = 0; break;
      case "End": j = names.length - 1; break;
      default: return;
    }
    e.preventDefault();
    if (j >= 0 && j < names.length) {
      names[j].focus();
      names[j].scrollIntoView({ block: "nearest" });
    }
  };

  return (
    <section class="apt-panel">
      <div class="apt-panel-header">
        <span>
          Apartments{anyArea ? ` (${total})` : ""}
          {anyArea ? <span class="apt-sub"> in view</span> : null}
        </span>
        {anyArea ? (
          <div class="apt-controls">
            <label class="apt-bm-only">
              <input
                type="checkbox"
                checked={bookmarkedOnly}
                onChange={() => setBookmarkedOnly((v) => !v)}
              />
              ★ only
            </label>
            <select
              class="apt-sort"
              value={sort}
              onChange={(e) => setSort(e.currentTarget.value as SortKey)}
              aria-label="Sort apartments"
            >
              <option value="area">Sort: Area</option>
              <option value="name">Sort: Name</option>
              <option value="meade">Sort: Distance</option>
            </select>
          </div>
        ) : null}
      </div>

      {anyArea ? (
        <div class="apt-commute">
          <label class="apt-commute-field">
            <span>Distance to</span>
            <select
              class="apt-sel"
              value={commute.id}
              aria-label="Measure distance to"
              onChange={(e) => setCommutePoint(e.currentTarget.value)}
            >
              <option value="meade">Fort Meade</option>
              {pins.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label class="apt-commute-field">
            <span>within</span>
            <select
              class="apt-sel"
              value={String(maxMi)}
              aria-label="Only apartments within this many miles"
              onChange={(e) => setCommuteMaxMi(Number(e.currentTarget.value))}
            >
              {WITHIN_OPTIONS.map((mi) => (
                <option key={mi} value={String(mi)}>
                  {mi === 0 ? "any distance" : `${mi} mi`}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}

      {!anyArea ? (
        <div class="apt-empty">Select an area above to list its apartments.</div>
      ) : total === 0 ? (
        <div class="apt-empty">
          {bookmarkedOnly
            ? "No bookmarked apartments in view."
            : maxMi > 0
              ? `No apartments within ${maxMi} mi of ${commute.name} in view. Zoom out or widen the radius.`
              : "No apartments in view. Zoom out or widen the area."}
        </div>
      ) : (
        <div class="apt-grid" onKeyDown={onGridKey}>
          {shown.map((apt) => (
            <Tile key={apt.id} apt={apt} selected={selected === apt.id} />
          ))}
        </div>
      )}
      {overflow > 0 ? (
        <div class="apt-more">+{overflow} more — zoom/search to narrow</div>
      ) : null}
      <style>{styles}</style>
    </section>
  );
}

function Tile({ apt, selected }: { apt: Apartment; selected: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const onOpen = () => {
    selectedPlaceId.value = apt.id;
    mapActions.value?.openPopup(apt.id);
  };

  // When a dot is clicked on the map, bring its tile into view in the list.
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  const links = apt.links;
  const marked = bookmarks.value.has(apt.id);
  const compared = compareIds.value.includes(apt.id);
  const commute = commutePoint.value;

  const cls =
    "apt-tile" + (selected ? " selected" : "") + (marked ? " bookmarked" : "");

  // The whole tile is clickable with a mouse; for keyboard and screen readers
  // the name is the button, so the star and links aren't nested inside one.
  return (
    <div class={cls} ref={ref} onClick={onOpen}>
      <div class="apt-row">
        <button
          class="apt-name"
          type="button"
          title={apt.name}
          aria-current={selected ? "true" : undefined}
          onClick={(e) => {
            e.stopPropagation();
            onOpen();
          }}
        >
          {apt.name || "Unnamed"}
        </button>
        <button
          class={compared ? "apt-cmp on" : "apt-cmp"}
          type="button"
          title={compared ? "Remove from compare" : "Compare this apartment"}
          aria-label={compared ? `Stop comparing ${apt.name}` : `Compare ${apt.name}`}
          aria-pressed={compared}
          onClick={(e) => {
            e.stopPropagation();
            toggleCompare(apt.id);
          }}
        >
          <CompareIcon />
        </button>
        <button
          class={marked ? "apt-star on" : "apt-star"}
          type="button"
          title={marked ? "Remove bookmark" : "Bookmark this apartment"}
          aria-label={marked ? `Remove bookmark for ${apt.name}` : `Bookmark ${apt.name}`}
          aria-pressed={marked}
          onClick={(e) => {
            e.stopPropagation();
            toggleBookmark(apt.id);
          }}
        >
          {marked ? "★" : "☆"}
        </button>
      </div>
      {apt.town ? <div class="apt-town">{apt.town}</div> : null}
      <div class="apt-dist">
        {distanceToCommuteMi(apt.lat, apt.lng).toFixed(1)} mi to {commute.name}
      </div>
      <div class="apt-links">
        <LinkBtn href={links?.googleMaps} label="Maps" title={`${apt.name} on Google Maps`} />
        <LinkBtn href={links?.apartmentsCom} label="Apts" title="Apartments.com listings nearby" />
        <LinkBtn href={links?.zillow} label="Zillow" title="Zillow rentals nearby" />
      </div>
    </div>
  );
}

function LinkBtn({ href, label, title }: { href?: string; label: string; title: string }) {
  if (!href) return <span class="apt-link disabled">{label}</span>;
  return (
    <a
      class="apt-link"
      href={href}
      title={title}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
    >
      {label}
    </a>
  );
}

const styles = `
.apt-panel { border-top: 1px solid var(--border); }
.apt-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 10px;
  font-size: 13px;
  font-weight: 700;
  color: var(--text);
  background: var(--panel);
}
.apt-controls { display: flex; align-items: center; gap: 8px; font-weight: 400; }
.apt-bm-only {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 11px;
  color: var(--muted);
  white-space: nowrap;
  cursor: pointer;
}
.apt-bm-only input { accent-color: var(--bookmark); cursor: pointer; }
.apt-sort, .apt-sel {
  font-size: 11px;
  color: var(--text);
  background: var(--panel-2);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 3px 4px;
  cursor: pointer;
}
.apt-commute {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
  padding: 0 10px 8px;
}
.apt-commute-field {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: var(--muted);
  white-space: nowrap;
}
.apt-commute-field .apt-sel { max-width: 150px; }
.apt-empty {
  padding: 12px 10px;
  font-size: 12px;
  color: var(--muted);
  line-height: 1.4;
}
.apt-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 8px;
  padding: 4px 10px 10px 10px;
}
.apt-tile {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px;
  background: var(--panel-2);
  border: 1px solid var(--border);
  border-left: 3px solid var(--apartments);
  border-radius: 6px;
  cursor: pointer;
}
.apt-tile:hover { border-color: var(--accent); }
.apt-tile.selected {
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent);
}
.apt-tile.bookmarked {
  border-left-color: var(--bookmark);
  background: var(--bookmark-soft);
}
.apt-row {
  display: flex;
  align-items: flex-start;
  gap: 4px;
}
.apt-panel-header > span { white-space: nowrap; }
.apt-sub { font-weight: 400; color: var(--muted); font-size: 11px; }
.apt-name {
  flex: 1 1 auto;
  min-width: 0;
  padding: 0;
  text-align: left;
  background: transparent;
  border: none;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.apt-star, .apt-cmp {
  flex: 0 0 auto;
  padding: 0 2px;
  font-size: 14px;
  line-height: 1;
  color: var(--muted);
  background: transparent;
  border: none;
}
.apt-cmp { display: inline-flex; align-items: center; }
.apt-cmp svg { width: 13px; height: 13px; }
.apt-cmp:hover, .apt-cmp.on { color: var(--accent); }
.apt-star:hover { color: var(--bookmark); }
.apt-star.on { color: var(--bookmark); }
.apt-town {
  font-size: 11px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.apt-dist {
  font-size: 10.5px;
  color: var(--accent);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.apt-links {
  display: flex;
  gap: 4px;
  margin-top: 2px;
}
.apt-link {
  flex: 1 1 auto;
  padding: 3px 4px;
  font-size: 10px;
  text-align: center;
  text-decoration: none;
  color: var(--accent);
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: 4px;
}
.apt-link:hover { border-color: var(--accent); }
.apt-link.disabled {
  color: var(--muted);
  opacity: 0.5;
  pointer-events: none;
}
.apt-more {
  padding: 8px 10px 12px 10px;
  font-size: 11px;
  color: var(--muted);
}
`;
