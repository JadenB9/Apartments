import { useRef, useState } from "preact/hooks";
import { MapView } from "./map/MapView";
import { SearchBox } from "./components/SearchBox";
import { AreaPanel } from "./components/AreaPanel";
import { BookmarksPanel } from "./components/BookmarksPanel";
import { ComparePanel } from "./components/ComparePanel";
import { PinsPanel } from "./components/PinsPanel";
import { NearbyPanel } from "./components/NearbyPanel";
import { Sidebar } from "./components/Sidebar";
import { ApartmentTiles } from "./components/ApartmentTiles";
import { mapActions, theme, toggleTheme } from "./store";
import { copyLink } from "./urlState";

export function App() {
  const dark = theme.value === "dark"; // subscribe

  return (
    <>
      <aside class="panel-col">
        <SplitHandle />
        <header class="app-head">
          <div class="app-head-row">
            <h1>BW Corridor Map</h1>
            <div class="head-btns">
              <ShareButton />
              <button class="txt" type="button" onClick={toggleTheme}>
                {dark ? "Light" : "Dark"}
                <span class="unseen"> theme</span>
              </button>
            </div>
          </div>
          <p>Apartments between Baltimore and Washington, and what is around them.</p>
        </header>
        <SearchBox />
        <div class="panel-scroll">
          <ComparePanel />
          <NearbyPanel />
          <AreaPanel />
          <BookmarksPanel />
          <PinsPanel />
          <Sidebar />
          <ApartmentTiles />
        </div>
      </aside>
      <main class="map-col">
        <MapView />
      </main>
    </>
  );
}

// Copies the current URL, which carries the map view, selected areas, nearby
// focus and open popup (see urlState.ts).
function ShareButton() {
  const [copied, setCopied] = useState(false);
  return (
    <button
      class="txt"
      type="button"
      title="Copy a link to what you see now"
      onClick={async () => {
        if (await copyLink()) {
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        }
      }}
    >
      {copied ? "Copied" : "Copy link"}
    </button>
  );
}

// On phones the map and the panel split the screen; the bar between them
// drags the split so you can see more map or more list. A tap cycles through
// the stops, Up/Down arrows do the same from the keyboard.
const SPLIT_STOPS = [0.24, 0.45, 0.7];

function SplitHandle() {
  const drag = useRef<{ startY: number; startH: number; moved: boolean } | null>(null);

  const mapHeight = () =>
    document.querySelector(".map-col")?.getBoundingClientRect().height ??
    window.innerHeight * SPLIT_STOPS[1];
  const setMapHeight = (px: number) => {
    document.getElementById("app")?.style.setProperty("--map-h", `${Math.round(px)}px`);
  };
  const settle = (fraction: number) => {
    setMapHeight(fraction * window.innerHeight);
    mapActions.value?.resize();
  };
  const nearestStop = () => {
    const cur = mapHeight() / window.innerHeight;
    let best = 0;
    SPLIT_STOPS.forEach((s, i) => {
      if (Math.abs(s - cur) < Math.abs(SPLIT_STOPS[best] - cur)) best = i;
    });
    return best;
  };

  return (
    <button
      class="split-handle"
      type="button"
      aria-label="Resize the map"
      title="Drag to resize the map"
      onPointerDown={(e) => {
        drag.current = { startY: e.clientY, startH: mapHeight(), moved: false };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const dy = e.clientY - d.startY;
        if (Math.abs(dy) > 4) d.moved = true;
        const vh = window.innerHeight;
        setMapHeight(Math.min(vh * 0.85, Math.max(120, d.startH + dy)));
      }}
      onPointerUp={() => {
        const d = drag.current;
        drag.current = null;
        if (!d) return;
        const i = nearestStop();
        // A tap (no real drag) goes to the next stop; a drag snaps to the nearest.
        settle(d.moved ? SPLIT_STOPS[i] : SPLIT_STOPS[(i + 1) % SPLIT_STOPS.length]);
      }}
      onPointerCancel={() => {
        drag.current = null;
        settle(SPLIT_STOPS[nearestStop()]);
      }}
      onKeyDown={(e) => {
        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
        e.preventDefault();
        const i = nearestStop();
        const next = e.key === "ArrowDown" ? Math.min(i + 1, SPLIT_STOPS.length - 1) : Math.max(i - 1, 0);
        settle(SPLIT_STOPS[next]);
      }}
    >
      <span class="split-pill" />
    </button>
  );
}
