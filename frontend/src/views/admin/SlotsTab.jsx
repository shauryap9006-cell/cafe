import { api } from "../../lib/api.js";
import { formatTime } from "../../lib/format.js";

export function SlotsTab({ overview, invDate, dateScope, busy, onRunAction }) {
  return (
    <section>
      <div class="slip-toolbar">
        <span>
          Pickup windows for <strong>{invDate}</strong>
          {dateScope === "all" && " (pick a day chip above to edit another day)"}
        </span>
      </div>
      <div class="slot-grid">
        {overview.slots.map((slot) => (
          <div key={slot.minute} class={`slot-cell${slot.closed ? " is-closed" : ""}`}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <span class="slot-time">{formatTime(slot.minute)}</span>
              <span class="hand-num">{slot.reserved}/{slot.capacity}</span>
            </div>
            <div class="inline-actions">
              <button
                class="s-btn is-tiny"
                disabled={busy || slot.capacity <= 0}
                onClick={() =>
                  onRunAction(
                    () =>
                      api.admin.updateSlot({
                        pickupDate: invDate,
                        slotMinute: slot.minute,
                        capacity: Math.max(0, slot.capacity - 1),
                      }),
                    "Slot cap updated.",
                  )
                }
              >
                −
              </button>
              <button
                class="s-btn is-tiny"
                disabled={busy}
                onClick={() =>
                  onRunAction(
                    () =>
                      api.admin.updateSlot({
                        pickupDate: invDate,
                        slotMinute: slot.minute,
                        capacity: slot.capacity + 1,
                      }),
                    "Slot cap updated.",
                  )
                }
              >
                +
              </button>
              <button
                class={`s-btn ${slot.closed ? "is-ok" : "is-red"}`}
                disabled={busy}
                style={{ marginLeft: "auto" }}
                onClick={() =>
                  onRunAction(
                    () =>
                      api.admin.updateSlot({
                        pickupDate: invDate,
                        slotMinute: slot.minute,
                        closed: !slot.closed,
                      }),
                    slot.closed ? "Slot reopened." : "Slot closed.",
                  )
                }
              >
                {slot.closed ? "Open" : "Close"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
