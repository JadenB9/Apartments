import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Apartment } from "../data/types";
import {
  bookmarks,
  commuteMaxMi,
  commutePoint,
  compareIds,
  customPins,
  distanceToCommuteMi,
  mapActions,
  searchQuery,
  selectedPlaceId,
  selectedTowns,
  setCommuteMaxMi,
  setCommutePoint,
  toggleBookmark,
  toggleCompare,
  pickedApartments,
  showPicked,
  visibleApartments,
} from "../store";

const MAX_TILES = 300;

// Choices for the "within N mi" filter; 0 = no limit.
const WITHIN_OPTIONS = [0, 2, 3, 5, 8, 10, 15, 20];

type SortKey = "area" | "name" | "meade";

// Unnamed OSM buildings ("Apartment Building (Foo Street)") sort after the
// real complexes so the named ones aren't buried.
const generic = (a: Apartment) => (/^apartment building/i.test(a.name) ? 1 : 0);

// The apartments of the selected areas (∩ search ∩ viewport ∩ commute radius),
// with sort + bookmarked-only controls and the commute point picker. Clicking
// one selects it and flies the map there.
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
  const query = searchQuery.value.trim(); // subscribe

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

  // Up/Down move between the names, Home/End jump to the ends.
  const onGridKey = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement;
    if (!target.classList.contains("apt-name")) return;
    const grid = e.currentTarget as HTMLElement;
    const names = [...grid.querySelectorAll<HTMLButtonElement>(".apt-name")];
    const i = names.indexOf(target as HTMLButtonElement);
    if (i < 0) return;
    let j: number;
    switch (e.key) {
      case "ArrowRight":
      case "ArrowDown": j = i + 1; break;
      case "ArrowLeft":
      case "ArrowUp": j = i - 1; break;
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

  // A link can carry a radius that isn't one of the choices.
  const withinOptions = WITHIN_OPTIONS.includes(maxMi)
    ? WITHIN_OPTIONS
    : [...WITHIN_OPTIONS, maxMi].sort((a, b) => a - b);

  if (!anyArea) return null;

  return (
    <section class="sec" id="apt-list">
      <div class="sec-head">
        <h2>
          {total.toLocaleString()} {total === 1 ? "apartment" : "apartments"} on the map
        </h2>
      </div>

      <div class="apt-controls">
        <label>
          <span>Distance to</span>
          <select value={commute.id} onChange={(e) => setCommutePoint(e.currentTarget.value)}>
            <option value="meade">Fort Meade</option>
            {pins.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Within</span>
          <select value={String(maxMi)} onChange={(e) => setCommuteMaxMi(Number(e.currentTarget.value))}>
            {withinOptions.map((mi) => (
              <option key={mi} value={String(mi)}>
                {mi === 0 ? "Any distance" : `${mi} mi`}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Sort by</span>
          <select value={sort} onChange={(e) => setSort(e.currentTarget.value as SortKey)}>
            <option value="area">Area</option>
            <option value="name">Name</option>
            <option value="meade">Distance</option>
          </select>
        </label>
        <label class="only">
          <input
            type="checkbox"
            checked={bookmarkedOnly}
            onChange={() => setBookmarkedOnly((v) => !v)}
          />
          <span>Bookmarked only</span>
        </label>
      </div>

      {total === 0 ? (
        <p class="hint">
          {bookmarkedOnly
            ? "None of the bookmarked ones are on this part of the map."
            : query
              ? `Nothing here matches “${query}”. Clear the search or zoom out.`
              : maxMi > 0
                ? `None within ${maxMi} mi of ${commute.name} on this part of the map.`
                : "None on this part of the map."}{" "}
          {!bookmarkedOnly && !query && pickedApartments.value.length > 0 ? (
            <button class="txt" type="button" onClick={showPicked}>
              Show them
            </button>
          ) : null}
        </p>
      ) : (
        <div onKeyDown={onGridKey}>
          {shown.map((apt) => (
            <Tile key={apt.id} apt={apt} selected={selected === apt.id} />
          ))}
        </div>
      )}
      {overflow > 0 ? (
        <p class="hint">And {overflow.toLocaleString()} more. Zoom in or search to narrow it down.</p>
      ) : null}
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

  // The whole tile is clickable with a mouse; for keyboard and screen readers
  // the name is the button, so the star and links aren't nested inside one.
  return (
    <div class={selected ? "apt-tile selected" : "apt-tile"} ref={ref} onClick={onOpen}>
      <div class="apt-row">
        <button
          class="apt-name"
          type="button"
          aria-current={selected ? "true" : undefined}
          onClick={(e) => {
            e.stopPropagation();
            onOpen();
          }}
        >
          {apt.name || "Unnamed"}
        </button>
        <span class="apt-dist">
          {distanceToCommuteMi(apt.lat, apt.lng).toFixed(1)} mi
          <span class="unseen"> to {commute.name}</span>
        </span>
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
      <div class="apt-links">
        <OutLink href={links?.googleMaps} label="Maps" title={`${apt.name} on Google Maps`} />
        <OutLink href={links?.apartmentsCom} label="Apartments.com" title="Apartments.com listings nearby" />
        <OutLink href={links?.zillow} label="Zillow" title="Zillow rentals nearby" />
        <button
          class="txt apt-cmp"
          type="button"
          aria-label={compared ? `Stop comparing ${apt.name}` : `Compare ${apt.name}`}
          aria-pressed={compared}
          onClick={(e) => {
            e.stopPropagation();
            toggleCompare(apt.id);
          }}
        >
          {compared ? "Comparing" : "Compare"}
        </button>
      </div>
    </div>
  );
}

function OutLink({ href, label, title }: { href?: string; label: string; title: string }) {
  if (!href) return null;
  return (
    <a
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
