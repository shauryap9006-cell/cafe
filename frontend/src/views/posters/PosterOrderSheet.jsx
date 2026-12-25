import { useEffect, useRef, useState } from "preact/hooks";
import { FulfillmentFields, SlotPicker } from "../../components/FulfillmentFields.jsx";
import { SeatPickerModal } from "../../components/SeatPickerModal.jsx";
import { formatCutoffLabel, formatMoney, formatPlainPrice, formatTime } from "../../lib/format.js";
import {
  actions,
  getBasketIssues,
  getBasketLines,
  getBasketSummary,
  getIssueActions,
} from "../../store.js";
import { fitFont, PALETTE, POSTERS } from "./postersCatalog.jsx";

export function PosterOrderSheet({ store, W, H, onBack }) {
  const formRef = useRef();
  const titleRef = useRef();
  const seatBtnRef = useRef();
  const [seatMapOpen, setSeatMapOpen] = useState(false);
  const [showExtras, setShowExtras] = useState(
    Boolean(store.email || store.notes || store.errors.email),
  );
  const day = store.days.find((d) => d.key === store.day);
  const narrow = W < 900;
  const maxW = narrow ? W - 36 : Math.min(W * 0.56, 980);
  const maxH = narrow ? 110 : H * 0.16;
  const issues = getBasketIssues(store);
  const lines = getBasketLines(store);
  const summary = getBasketSummary(store);
  const extrasOpen = showExtras || Boolean(store.errors.email);

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && !seatMapOpen) onBack();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [seatMapOpen, onBack]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const ok = await actions.placeOrder();
    if (!ok) {
      requestAnimationFrame(() =>
        formRef.current?.querySelector(".way, .times.is-wrong input:not(:disabled), [aria-invalid=true]")?.focus(),
      );
    }
  };

  const slotLabel = store.slot == null ? "When?" : formatTime(store.slot);
  return (
    <form ref={formRef} class={`order-sheet${store.sending ? " is-sending" : ""}`} noValidate onSubmit={handleSubmit} aria-label="Your order">
      <div class="set">
        <p class="back">
          <button type="button" onClick={() => onBack()}>Back to the posters</button>
          {store.editing && (
            <span>
              Changing order {store.editing}.{" "}
              <button type="button" onClick={actions.keepOriginalOrder}>Leave it as it was</button>
            </span>
          )}
        </p>
        <h2 ref={titleRef} tabIndex={-1} class="huge is-red" style={{ fontSize: `${Math.min(fitFont(day?.name || "Pickup", maxW), maxH)}px` }}>
          {day?.name || "Pickup"}
        </h2>
        <fieldset class="row">
          <legend class="unseen">Day</legend>
          {store.days.map((d) => (
            <label key={d.key}>
              <input type="radio" name="poster-day" checked={d.key === store.day} onChange={() => actions.setDay(d.key)} />
              <span>{d.short} {d.num}</span>
            </label>
          ))}
        </fieldset>
        <p class={`huge is-blue${store.slot == null ? " is-open" : ""}`} style={{ fontSize: `${Math.min(fitFont(slotLabel, maxW), maxH)}px` }} aria-hidden="true">
          {slotLabel}
        </p>
        <SlotPicker store={store} name="poster-slot" variant="posters" />

        <FulfillmentFields
          store={store}
          variant="posters"
          onOpenSeatMap={() => setSeatMapOpen(true)}
          seatBtnRef={seatBtnRef}
        />

        <input
          class="huge is-red"
          name="name"
          type="text"
          autoComplete="name"
          placeholder="Your name"
          aria-label="Your name"
          aria-invalid={Boolean(store.errors.name)}
          value={store.name}
          onInput={(e) => actions.setField("name", e.currentTarget.value)}
          style={{ fontSize: `${Math.min(fitFont(`${store.name || "Your name"} `, maxW), maxH * 0.85)}px` }}
        />
        {store.errors.name && <p class="wrong" role="alert">{store.errors.name}</p>}

        <input
          class="huge is-blue"
          name="phone"
          type="tel"
          autoComplete="tel"
          placeholder="Your phone"
          aria-label="Your phone number"
          aria-invalid={Boolean(store.errors.phone)}
          value={store.phone}
          onInput={(e) => actions.setField("phone", e.currentTarget.value)}
          style={{ fontSize: `${Math.min(fitFont(`${store.phone || "Your phone"} `, maxW), maxH * 0.85)}px` }}
        />
        {store.errors.phone && <p class="wrong" role="alert">{store.errors.phone}</p>}

        {!extrasOpen ? (
          <button type="button" class="extras-toggle" onClick={() => setShowExtras(true)}>
            + Add email or pickup note
          </button>
        ) : (
          <div class="notes-row">
            <input
              class="notes-input"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="Email (optional)"
              aria-label="Your email"
              aria-invalid={Boolean(store.errors.email)}
              value={store.email}
              onInput={(e) => actions.setField("email", e.currentTarget.value)}
            />
            <input
              class="notes-input"
              name="notes"
              type="text"
              maxLength={300}
              placeholder="Pickup note (optional)"
              aria-label="Pickup note"
              value={store.notes}
              onInput={(e) => actions.setField("notes", e.currentTarget.value)}
            />
            {store.errors.email && <p class="wrong" role="alert">{store.errors.email}</p>}
          </div>
        )}
      </div>

      <div class="bill">
        <ul>
          {lines.map((line) => {
            const issue = issues.find((x) => x.id === line.id);
            const idx = POSTERS.findIndex((p) => p.id === line.id);
            const poster = POSTERS[idx] || { flood: PALETTE.black };
            return (
              <li key={line.id} class={poster.flood === PALETTE.white ? "is-white" : ""} style={{ "--flood": poster.flood }}>
                <button type="button" class="to" onClick={() => onBack(idx)}>{line.name}</button>
                <span class="steps">
                  <button type="button" onClick={() => actions.add(line.id, -1)} aria-label={`One fewer ${line.name}`}>&minus;</button>
                  <output>{line.n}</output>
                  <button type="button" onClick={() => actions.add(line.id, 1)} aria-label={`One more ${line.name}`}>+</button>
                </span>
                <span class="sum">{formatPlainPrice(line.sum)}</span>
                {issue && (
                  <p role="alert">
                    {issue.text}{" "}
                    {getIssueActions(issue, store).map((act) => (
                      <button key={act.label} type="button" class="way" onClick={act.run}>{act.label}</button>
                    ))}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
        {!summary.n && <p class="none">{store.errors.basket ?? "Nothing on the order yet."}</p>}
        <p class="total">
          <span>Pay at the counter</span>
          <b aria-live="polite">{formatMoney(summary.cents, store.shop.currency)}</b>
        </p>
        {store.errors.send && <p class="wrong" role="alert">{store.errors.send}</p>}
        <button class="print" disabled={store.sending}>
          {store.sending ? "Printing" : store.editing ? "Save it" : "Order it"}
        </button>
        <p class="small">
          You can change it until {formatCutoffLabel(day, store.shop.cutoff, store.todayKey)}. {store.shop.kitchen}
        </p>
      </div>
      {store.sending && <i class="roller" />}
      {seatMapOpen && (
        <SeatPickerModal
          store={store}
          theme="posters"
          returnFocusRef={seatBtnRef}
          onClose={() => setSeatMapOpen(false)}
        />
      )}
    </form>
  );
}
