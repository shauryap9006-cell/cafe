import { useEffect, useRef } from "preact/hooks";
import {
  formatCutoffLabel,
  formatFulfillment,
  formatMoney,
  formatTime,
  getOrderPermissions,
} from "../../lib/format.js";
import { actions } from "../../store.js";
import { BoxFrame, PackedBox } from "./BoxScene.jsx";

export function BoxReceipt({ order, store, width }) {
  const headingRef = useRef();
  const day = store.days.find((d) => d.key === order.day) || { name: order.day };
  const items = order.items || [];
  const boxW = Math.min(order.cancelled ? 460 : 680, width - (order.cancelled ? 120 : 48));
  const tall = width < 700 && !order.cancelled;
  const boxH =
    Math.round(boxW * (tall ? 1.32 : 0.68)) +
    (tall && items.length < 6 ? Math.max(0, items.length - 2) * 40 : 0);
  const { canChange, canRestore } = getOrderPermissions(order);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [order.cancelled]);

  return (
    <main class={`closed${order.cancelled ? " is-cancelled" : ""}`}>
      <div class="parcel">
        <BoxFrame w={boxW} h={boxH} shut={!order.cancelled} tied={!order.cancelled}>
          {order.cancelled && (
            <PackedBox
              basket={order.basket}
              productsMap={store.productsMap}
              w={Math.max(120, boxW - 24)}
              h={Math.max(100, boxH - 28)}
              most={8}
              gone
            />
          )}
        </BoxFrame>
        {!order.cancelled && (
          <div class={`tag${items.length > 5 ? " is-long" : ""}`}>
            <h1 ref={headingRef} tabIndex={-1}>
              <span>Say this number</span> {order.no}
            </h1>
            <p class="for">
              <b>{order.name}</b>
              {day.name}, {formatTime(order.slot)}
              <br />
              {formatFulfillment(order, { short: true })}
            </p>
            <ul>
              {items.map((it) => {
                const p = store.productsMap[it.productId];
                return (
                  <li key={it.productId}>
                    {it.qty}{" "}
                    {it.qty === 1 ? (p?.name || it.name).toLowerCase() : p?.plural || it.name}
                  </li>
                );
              })}
            </ul>
            <p class="pay">{formatMoney(order.totalCents, store.shop.currency)} to pay</p>
          </div>
        )}
      </div>
      {order.cancelled && (
        <h1 ref={headingRef} tabIndex={-1} class="called-off">
          Order {order.no} is cancelled, and everything is back on the trays.
        </h1>
      )}
      {store.errors.send && (
        <p class="wrong" role="alert" style={{ color: "#ffe2e2" }}>
          {store.errors.send}
        </p>
      )}
      <p class="after">
        {order.cancelled ? (
          canRestore ? (
            <button onClick={() => actions.restoreOrder()} disabled={store.sending}>
              Put it all back in
            </button>
          ) : (
            <span>Cutoff has passed for restoring this order.</span>
          )
        ) : canChange ? (
          <>
            Until {formatCutoffLabel(day, store.shop.cutoff, store.todayKey)} you can{" "}
            <button onClick={() => actions.startEditOrder(order)}>
              open the box to change it
            </button>{" "}
            or{" "}
            <button onClick={() => actions.cancelOrder()} disabled={store.sending}>
              cancel it
            </button>
            .
          </>
        ) : (
          <span>Status: {order.status.replace("_", " ")}.</span>
        )}{" "}
        <button class="another" onClick={actions.startAnother}>Start another</button>
      </p>
    </main>
  );
}
