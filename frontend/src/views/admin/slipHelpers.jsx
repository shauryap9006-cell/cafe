import { formatFulfillment, formatMoney, formatTime } from "../../lib/format.js";

export const MINI_INDEX = {
  country: 0, rye: 1, baguette: 2, milk: 3, focaccia: 4, challah: 5,
  croissant: 6, cardamom: 7, pistachio: 8, danish: 9, handpie: 10, cookie: 11,
  lemon: 12, tart: 13, chocolate: 14,
};

export function SlipFilters() {
  return (
    <svg class="slip-defs" aria-hidden="true">
      <defs>
        <filter id="slip-graphite">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="0.7" />
        </filter>
      </defs>
    </svg>
  );
}

export function nextStatusActions(order) {
  if (order.status === "confirmed") {
    return [
      { next: "baking", label: "Start baking", cls: "is-solid" },
      { next: "ready", label: "Mark ready", cls: "is-ok" },
      { next: "cancelled", label: "Void / Cancel", cls: "is-red" },
    ];
  }
  if (order.status === "baking") {
    return [
      { next: "ready", label: "Mark ready", cls: "is-ok" },
      { next: "picked_up", label: "Picked up", cls: "is-solid" },
      { next: "cancelled", label: "Void / Cancel", cls: "is-red" },
    ];
  }
  if (order.status === "ready") {
    return [
      { next: "picked_up", label: "Picked up", cls: "is-solid" },
      { next: "baking", label: "Back to oven", cls: "" },
    ];
  }
  if (order.status === "picked_up") {
    return [{ next: "ready", label: "Undo pickup", cls: "" }];
  }
  if (order.status === "cancelled") {
    return [{ next: "confirmed", label: "Put back on pad", cls: "is-solid" }];
  }
  return [];
}

export function SlipDocket({ order, dayText, currency = "USD", actionsSlot }) {
  const fulfillShort = formatFulfillment(order, { short: true }).toUpperCase();
  const slotStamp = `${dayText.toUpperCase()} ${formatTime(order.slot)}`;
  const payLabel = order.paymentStatus === "paid" ? "PAID" : "COUNTER";

  return (
    <article
      class={`docket${order.cancelled ? " is-cancelled" : ""}${order.status === "ready" ? " is-ready" : ""}`}
    >
      <div class="slip-band">
        <span class="band-main">{fulfillShort} · {slotStamp}</span>
        <span class="band-pay">{payLabel}</span>
      </div>
      <div class="docket-head">
        <span class="docket-no">{order.no}</span>
        <div class="docket-who">
          <b>{order.name}</b>
          <span class="docket-phone">{order.phone}</span>
          {order.email && <span class="docket-email">{order.email}</span>}
        </div>
        <span class={`stamp-pill is-${order.status}`}>
          {order.status.replace("_", " ")}
        </span>
      </div>

      <ul class="docket-items">
        {order.items.map((it) => (
          <li key={it.productId}>
            <b>{it.qty}</b>
            <span>{it.name}</span>
            <span>{(it.lineTotalCents / 100).toFixed(2)}</span>
          </li>
        ))}
      </ul>

      {order.notes && <p class="docket-note">Note: {order.notes}</p>}

      <div class="docket-stub">
        <div class="docket-total">
          <span>TOTAL DUE</span>
          <b>{formatMoney(order.totalCents, currency)}</b>
        </div>
        {actionsSlot && <div class="docket-acts">{actionsSlot}</div>}
      </div>

      {order.cancelled && (
        <div class="void-stamp" aria-hidden="true">VOID</div>
      )}
    </article>
  );
}
