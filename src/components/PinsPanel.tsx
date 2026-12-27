import {
  customPins,
  mapActions,
  pinPlacingMode,
  removePin,
  renamePin,
} from "../store";

// User-dropped custom pins: drop one anywhere on the map (for a complex OSM is
// missing, a job site, etc.), rename it, fly to it, or remove it. Persisted to
// localStorage.
export function PinsPanel() {
  const pins = customPins.value; // subscribe
  const placing = pinPlacingMode.value; // subscribe

  return (
    <section class="sec">
      <div class="sec-head">
        <h2>My pins</h2>
        <button
          class="txt"
          type="button"
          aria-pressed={placing}
          onClick={() => (pinPlacingMode.value = !placing)}
        >
          {placing ? "Cancel" : "Add a pin"}
        </button>
      </div>

      {placing ? (
        <p class="hint">Click the map where the pin should go.</p>
      ) : null}

      {pins.length > 0 ? (
        <div>
          {pins.map((p) => (
            <div class="pin-row" key={p.id}>
              <span class="key" style={{ background: "#e64980" }} />
              <input
                class="pin-name"
                value={p.name}
                aria-label="Pin name"
                maxLength={60}
                onChange={(e) => {
                  renamePin(p.id, e.currentTarget.value);
                  // An empty name is refused, so put back the one it has.
                  e.currentTarget.value =
                    customPins.value.find((x) => x.id === p.id)?.name ?? "";
                }}
              />
              <button
                class="txt"
                type="button"
                aria-label={`Show ${p.name} on the map`}
                onClick={() => mapActions.value?.flyTo(p.lng, p.lat, 16)}
              >
                Show
              </button>
              <button
                class="txt"
                type="button"
                aria-label={`Remove ${p.name}`}
                onClick={() => removePin(p.id)}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      ) : !placing ? (
        <p class="hint">Mark a spot like work or a gym, then measure every apartment to it.</p>
      ) : null}
    </section>
  );
}
