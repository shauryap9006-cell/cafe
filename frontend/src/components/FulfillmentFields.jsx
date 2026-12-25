import { actions, isSlotFull } from "../store.js";
import { formatTime } from "../lib/format.js";

export function FulfillmentFields({ store, variant = "trays", onOpenSeatMap, seatBtnRef }) {
  const selectedTable = store.tableId ? store.tablesMap[store.tableId] : null;
  const isDineIn = store.fulfillmentType === "dine_in";

  return (
    <div class={`fulfill-block is-${variant}`}>
      <div class="fulfill-row" role="group" aria-label="Order type">
        <button
          type="button"
          aria-pressed={!isDineIn}
          onClick={() => actions.setFulfillment("takeaway")}
        >
          Take away
        </button>
        <button
          type="button"
          aria-pressed={isDineIn}
          onClick={() => actions.setFulfillment("dine_in")}
        >
          Eat in
        </button>
      </div>

      {isDineIn && (
        <div class="seat-line">
          <span>
            {selectedTable
              ? `${selectedTable.label} · ${store.partySize} guest${store.partySize === 1 ? "" : "s"}`
              : `No seat picked (${store.partySize} guest${store.partySize === 1 ? "" : "s"})`}
          </span>
          <button ref={seatBtnRef} type="button" onClick={onOpenSeatMap}>
            {selectedTable ? "Change seat" : "Pick seat"}
          </button>
        </div>
      )}

      {store.tableNotice && isDineIn && (
        <p class="table-notice" role="status">{store.tableNotice}</p>
      )}
      {store.errors.table && <p class="wrong" role="alert">{store.errors.table}</p>}
    </div>
  );
}

export function SlotPicker({ store, name, variant = "trays" }) {
  const currentDay = store.days.find((d) => d.key === store.day);

  if (variant === "posters") {
    return (
      <>
        <fieldset class={`row times${store.errors.slot && store.slot == null ? " is-wrong" : ""}`}>
          <legend class="unseen">Time</legend>
          {store.slotMinutes.map((m) => {
            const full = isSlotFull(store.day, m, store);
            return (
              <label key={m}>
                <input
                  type="radio"
                  name={name}
                  checked={store.slot === m}
                  disabled={full}
                  onChange={() => actions.setSlot(m)}
                  aria-label={`${formatTime(m)}${full ? ", full" : ""}`}
                />
                <span>{formatTime(m)}</span>
              </label>
            );
          })}
        </fieldset>
        {store.errors.slot && <p class="wrong" role="alert">{store.errors.slot}</p>}
      </>
    );
  }

  return (
    <fieldset class={`times${store.errors.slot && store.slot == null ? " is-wrong" : ""}`}>
      <legend>{currentDay?.name}, at</legend>
      {store.slotMinutes.map((minute) => {
        const full = isSlotFull(store.day, minute, store);
        return (
          <label key={minute} class={full ? "is-full" : ""} title={full ? "Full" : undefined}>
            <input
              type="radio"
              name={name}
              value={minute}
              checked={store.slot === minute}
              disabled={full}
              onChange={() => actions.setSlot(minute)}
              aria-label={`${formatTime(minute)}${full ? ", full" : ""}`}
            />
            <span>{formatTime(minute)}</span>
          </label>
        );
      })}
      {store.errors.slot && <p class="wrong" role="alert">{store.errors.slot}</p>}
    </fieldset>
  );
}
