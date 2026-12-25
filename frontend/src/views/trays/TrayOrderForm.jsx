import { useState } from "preact/hooks";
import { FulfillmentFields, SlotPicker } from "../../components/FulfillmentFields.jsx";
import {
  formatCutoffLabel,
  formatMoney,
  formatPlainPrice,
  formatTime,
  numWord,
} from "../../lib/format.js";
import {
  actions,
  findBestDayAndSlot,
  getBasketIssues,
  getBasketLines,
  getBasketSummary,
  getIssueActions,
} from "../../store.js";

export function TrayOrderForm({ store, onBackItem, onSubmit, onOpenSeatMap, seatBtnRef }) {
  const [showExtras, setShowExtras] = useState(
    Boolean(store.email || store.notes || store.errors.email),
  );
  const lines = getBasketLines(store);
  const summary = getBasketSummary(store);
  const issues = getBasketIssues(store);
  const bestFix =
    issues.length > 1 ? findBestDayAndSlot(store.basket, store.day, store.slot, store) : null;
  const currentDay = store.days.find((d) => d.key === store.day);
  const extrasOpen = showExtras || Boolean(store.errors.email);

  return (
    <form class="lid" noValidate onSubmit={(e) => { e.preventDefault(); onSubmit(e.currentTarget); }}>
      {store.editing && (
        <p class="editing">
          Changing order {store.editing}.{" "}
          <button type="button" class="way" onClick={actions.keepOriginalOrder}>
            Leave it as it was
          </button>
        </p>
      )}
      {bestFix && (
        <p class="together" role="alert">
          One move settles all {numWord(issues.length)}.{" "}
          <button type="button" class="way" onClick={() => actions.setWhen(bestFix.day, bestFix.slot)}>
            Move to {bestFix.day === store.day ? "" : `${store.days.find((d) => d.key === bestFix.day)?.name}, `}
            {formatTime(bestFix.slot)}
          </button>
        </p>
      )}
      <ul class="list">
        {lines.map((line) => {
          const issue = issues.find((x) => x.id === line.id);
          return (
            <li key={line.id} class={issue ? "is-wrong" : ""}>
              <b>{line.n}</b>
              <span>{line.name}</span>
              <span class="sum">{formatPlainPrice(line.sum)}</span>
              <button type="button" onClick={() => onBackItem(line.id)} aria-label={`Put one ${line.name} back`}>
                &minus;
              </button>
              {issue && (
                <p role="alert">
                  {issue.text}{" "}
                  {getIssueActions(issue, store).map((act) => (
                    <button key={act.label} type="button" class="way" onClick={act.run}>
                      {act.label}
                    </button>
                  ))}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <p class="total" aria-live="polite">
        <span>Pay at the counter</span>
        <b>{formatMoney(summary.cents, store.shop.currency)}</b>
      </p>

      <FulfillmentFields
        store={store}
        variant="trays"
        onOpenSeatMap={onOpenSeatMap}
        seatBtnRef={seatBtnRef}
      />

      <SlotPicker store={store} name="tray-slot" variant="trays" />

      <div class="who">
        <label class={`field${store.errors.name ? " is-wrong" : ""}`}>
          <span>Name</span>
          <input
            name="name"
            type="text"
            autoComplete="name"
            placeholder="Your name"
            value={store.name}
            onInput={(e) => actions.setField("name", e.currentTarget.value)}
            aria-invalid={Boolean(store.errors.name)}
          />
          {store.errors.name && <small class="wrong" role="alert">{store.errors.name}</small>}
        </label>
        <label class={`field${store.errors.phone ? " is-wrong" : ""}`}>
          <span>Phone</span>
          <input
            name="phone"
            type="tel"
            autoComplete="tel"
            placeholder="555-0199"
            value={store.phone}
            onInput={(e) => actions.setField("phone", e.currentTarget.value)}
            aria-invalid={Boolean(store.errors.phone)}
          />
          {store.errors.phone && <small class="wrong" role="alert">{store.errors.phone}</small>}
        </label>
      </div>

      {!extrasOpen ? (
        <button
          type="button"
          class="extras-toggle"
          onClick={() => setShowExtras(true)}
        >
          + Add email or note
        </button>
      ) : (
        <div class="who-extra">
          <label class={`field${store.errors.email ? " is-wrong" : ""}`}>
            <span>Email (optional)</span>
            <input
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={store.email}
              onInput={(e) => actions.setField("email", e.currentTarget.value)}
              aria-invalid={Boolean(store.errors.email)}
            />
            {store.errors.email && <small class="wrong" role="alert">{store.errors.email}</small>}
          </label>
          <label class="field">
            <span>Note (optional)</span>
            <input
              name="notes"
              type="text"
              maxLength={300}
              placeholder="Slice loaf, pickup note…"
              value={store.notes}
              onInput={(e) => actions.setField("notes", e.currentTarget.value)}
            />
          </label>
        </div>
      )}

      {store.errors.send && <p class="wrong" role="alert">{store.errors.send}</p>}
      <button class="close" disabled={store.sending || !summary.n}>
        {store.sending ? "Closing the box" : store.editing ? "Save the changes" : "Order this box"}
      </button>
      <p class="until">
        You can change it until {formatCutoffLabel(currentDay, store.shop.cutoff, store.todayKey)}.
      </p>
    </form>
  );
}
