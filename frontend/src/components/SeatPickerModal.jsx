import { useEffect } from "preact/hooks";
import { formatTime } from "../lib/format.js";
import { actions, getBookedAndBlockedTables, isSlotFull } from "../store.js";
import { CafeFloorPlan } from "./CafeFloorPlan.jsx";

export function SeatPickerModal({ store, theme = "trays", returnFocusRef, onClose }) {
  const { bookedIds, blockedIds } = getBookedAndBlockedTables(store.day, store.slot, store);
  const currentDay = store.days.find((d) => d.key === store.day);

  useEffect(() => {
    const prevEl = returnFocusRef?.current || document.activeElement;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      prevEl?.focus?.();
    };
  }, [onClose, returnFocusRef]);

  const selectedTable = store.tableId ? store.tablesMap[store.tableId] : null;

  return (
    <div
      class="seat-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Choose a café seat or table"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div class={`seat-modal theme-${theme}`}>
        <div class="seat-modal-head">
          <div>
            <h2>Pick your seat</h2>
            <p class="seat-modal-sub">
              {currentDay ? `${currentDay.name} ${currentDay.num}` : store.day}
              {store.slot != null ? ` at ${formatTime(store.slot)}` : " — select a time to check live seats"}
              {selectedTable ? ` · Selected: ${selectedTable.label}` : ""}
            </p>
          </div>
          <button type="button" class="modal-action-btn is-primary" onClick={onClose}>
            Close
          </button>
        </div>

        <div class="guest-pills" role="group" aria-label="Time slot">
          <span class="time-label">Time</span>
          {store.slotMinutes.map((m) => {
            const full = isSlotFull(store.day, m, store);
            return (
              <button
                key={m}
                type="button"
                disabled={full}
                aria-pressed={store.slot === m}
                style={{ opacity: full ? 0.35 : 1 }}
                onClick={() => actions.setSlot(m)}
              >
                {formatTime(m)}
              </button>
            );
          })}
        </div>

        <CafeFloorPlan
          tables={store.tables}
          bookedIds={bookedIds}
          blockedIds={blockedIds}
          selectedTableId={store.tableId}
          partySize={store.partySize}
          theme={theme}
          onSelectTable={(id) => actions.setTable(id)}
          onPartyChange={(g) => actions.setPartySize(g)}
          onConfirm={() => onClose()}
          onCloseModal={onClose}
        />
      </div>
    </div>
  );
}
