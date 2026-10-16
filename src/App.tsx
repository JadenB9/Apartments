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
import { CheckIcon, LinkIcon, MoonIcon, SunIcon } from "./icons";

export function App() {
  const dark = theme.value === "dark"; // subscribe

  return (
    <>
      <aside class="panel-col">
        <SplitHandle />
        <header class="app-head">
          <div class="app-head-row">
            <h1>BW&nbsp;Corridor</h1>
            <div class="head-btns">
              <ShareButton />
              <button
                class="theme-btn"
                type="button"
                onClick={toggleTheme}
                aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
                title={dark ? "Light theme" : "Dark theme"}
              >
                {dark ? <SunIcon /> : <MoonIcon />}
              </button>
            </div>
          </div>
          <p>Apartments, food, shopping &amp; entertainment between Baltimore and DC.</p>
        </header>
        <SearchBox />
        <div class="panel-scroll">
          <ComparePanel />
          <NearbyPanel />
          <PinsPanel />
          <BookmarksPanel />
          <AreaPanel />
          <Sidebar />
          <ApartmentTiles />
        </div>
      </aside>
      <main class="map-col">
        <MapView />
      </main>
      <style>{css}</style>
    </>
  );
}

// Copies the current URL, which carries the map view, selected areas, nearby
// focus and open popup (see urlState.ts).
function ShareButton() {
  const [copied, setCopied] = useState(false);
  return (
    <button
      class={copied ? "share-btn on" : "share-btn"}
      type="button"
      title="Copy a link to this view"
      aria-label="Copy a link to this view"
      onClick={async () => {
        if (await copyLink()) {
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        }
      }}
    >
      {copied ? <CheckIcon /> : <LinkIcon />}
      <span>{copied ? "Copied" : "Share"}</span>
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

const css = `
.panel-col {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--panel);
  border-right: 1px solid var(--border);
  min-height: 0;
}
.app-head {
  padding: 18px 18px 14px;
  border-bottom: 1px solid var(--border);
  background:
    linear-gradient(180deg, var(--head-sheen), transparent 60%),
    var(--panel);
}
.app-head h1 {
  margin: 0;
  font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif;
  font-size: 23px;
  font-weight: 600;
  letter-spacing: .2px;
  color: var(--text);
  display: inline-block;
  border-bottom: 2px solid var(--accent);
  padding-bottom: 3px;
}
.app-head p {
  margin: 9px 0 0;
  font-size: 12px;
  color: var(--muted);
  line-height: 1.45;
  max-width: 30ch;
}
.app-head-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.head-btns { display: flex; align-items: center; gap: 6px; flex: 0 0 auto; }
.theme-btn {
  flex: 0 0 auto;
  display: inline-flex; align-items: center; justify-content: center;
  width: 30px; height: 30px; padding: 0;
  color: var(--muted); background: var(--panel-2);
  border: 1px solid var(--border); border-radius: 999px;
}
.theme-btn:hover { color: var(--text); border-color: var(--accent); }
.share-btn {
  display: inline-flex; align-items: center; gap: 5px;
  height: 30px; padding: 0 11px 0 9px;
  font-size: 11.5px; font-weight: 600;
  color: var(--muted); background: var(--panel-2);
  border: 1px solid var(--border); border-radius: 999px;
}
.share-btn:hover { color: var(--text); border-color: var(--accent); }
.share-btn.on { color: var(--accent); border-color: var(--accent); }
/* Bottom padding keeps the last tile clear of j4den's back chip. */
.panel-scroll { flex: 1; overflow-y: auto; min-height: 0; padding-bottom: 52px; }
.map-col { position: relative; height: 100%; min-width: 0; }
.map-col > * { position: absolute; inset: 0; }
.split-handle { display: none; }

@media (max-width: 760px) {
  #app {
    --map-h: 45vh;
    --map-h: 45dvh;
    grid-template-columns: 1fr;
    grid-template-rows: var(--map-h) minmax(0, 1fr);
  }
  .app-head { padding: 8px 14px 8px; }
  .app-head h1 { font-size: 19px; }
  .app-head p { display: none; }
  .panel-col { order: 2; border-right: none; border-top: 1px solid var(--border); }
  .map-col { order: 1; }
  .split-handle {
    flex: 0 0 auto;
    display: flex; align-items: center; justify-content: center;
    width: 100%; height: 22px; padding: 0;
    background: var(--panel);
    border: none; border-bottom: 1px solid var(--border);
    touch-action: none;
    cursor: row-resize;
  }
  .split-pill { width: 44px; height: 4px; border-radius: 2px; background: var(--border); }
  .split-handle:active .split-pill, .split-handle:focus-visible .split-pill { background: var(--accent); }
  .split-handle:focus-visible { outline-offset: -2px; }
}
`;
