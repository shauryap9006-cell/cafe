import { api } from "../../lib/api.js";
import { nextStatusActions, SlipDocket } from "./slipHelpers.jsx";

const STATUS_FILTERS = [
  ["all", "All"],
  ["confirmed", "Confirmed"],
  ["baking", "Baking"],
  ["ready", "Ready"],
  ["picked_up", "Picked up"],
  ["cancelled", "Cancelled"],
];

const TYPE_FILTERS = [
  ["all", "All types"],
  ["takeaway", "Take away"],
  ["dine_in", "Eat in"],
];

export function OrderDocketsTab({
  overview,
  dateScope,
  currency,
  search,
  statusFilter,
  fulfillFilter,
  busy,
  onSearch,
  onStatusFilter,
  onFulfillFilter,
  onRunAction,
}) {
  const dayLookup = Object.fromEntries(overview.days.map((d) => [d.key, d]));
  const q = search.trim().toLowerCase();
  const visibleOrders = overview.orders.filter((o) => {
    if (statusFilter !== "all" && o.status !== statusFilter) return false;
    if (fulfillFilter !== "all" && (o.fulfillmentType || "takeaway") !== fulfillFilter) return false;
    if (!q) return true;
    return (
      o.no.toLowerCase().includes(q) ||
      o.name.toLowerCase().includes(q) ||
      o.phone.toLowerCase().includes(q) ||
      (o.tableLabel || "").toLowerCase().includes(q) ||
      o.items.some((it) => it.name.toLowerCase().includes(q))
    );
  });

  return (
    <section>
      <div class="slip-toolbar">
        <div class="slip-search">
          <span>FIND:</span>
          <input
            type="search"
            value={search}
            onInput={(e) => onSearch(e.currentTarget.value)}
            placeholder="Order #, name, phone, or loaf…"
            aria-label="Search orders"
          />
        </div>
        <div class="status-filters" role="group" aria-label="Filter orders">
          {TYPE_FILTERS.map(([id, label]) => (
            <button
              key={`f-${id}`}
              class="filter-btn is-type"
              aria-pressed={fulfillFilter === id}
              onClick={() => onFulfillFilter(id)}
            >
              {label}
            </button>
          ))}
          <span class="filter-sep" aria-hidden="true" />
          {STATUS_FILTERS.map(([id, label]) => (
            <button
              key={id}
              class="filter-btn"
              aria-pressed={statusFilter === id}
              onClick={() => onStatusFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div class="slip-band">
        <span class="band-main">
          {dateScope === "all" ? "ALL INCOMING ORDERS" : `ORDERS FOR ${dateScope}`}
        </span>
        <span class="band-pay">{visibleOrders.length} SLIP{visibleOrders.length === 1 ? "" : "S"}</span>
      </div>

      {visibleOrders.length === 0 ? (
        <div class="empty-pad">
          <b>No order slips on the spike.</b>
          <span>
            {overview.orders.length === 0
              ? "Orders placed from Trays or Posters will appear here automatically."
              : "Try clearing the search or status filter."}
          </span>
        </div>
      ) : (
        <div class="docket-grid">
          {visibleOrders.map((order) => {
            const dayObj = dayLookup[order.day];
            const dayText = dayObj ? `${dayObj.short} ${dayObj.num}` : order.day;
            return (
              <SlipDocket
                key={order.no}
                order={order}
                dayText={dayText}
                currency={currency}
                actionsSlot={nextStatusActions(order).map((act) => (
                  <button
                    key={act.next}
                    class={`s-btn ${act.cls}`}
                    disabled={busy}
                    onClick={() =>
                      onRunAction(
                        () => api.admin.setOrderStatus(order.no, act.next),
                        `Slip #${order.no} marked ${act.next.replace("_", " ")}.`,
                      )
                    }
                  >
                    {act.label}
                  </button>
                ))}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
