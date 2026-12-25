import { useEffect, useRef } from "preact/hooks";
import {
  formatCutoffLabel,
  formatFulfillment,
  formatMoney,
  formatTime,
  getOrderPermissions,
} from "../../lib/format.js";
import { actions } from "../../store.js";
import { BreadCanvas, FatText, fitFont, PALETTE } from "./postersCatalog.jsx";

export function PosterReceipt({ order, store, W, H }) {
  const ref = useRef();
  const day = store.days.find((d) => d.key === order.day) || { name: order.day };
  const narrow = W < 900;
  const artH = Math.max(180, H - (narrow ? 262 : 150));
  const codeStr = String(order.no);
  const numSize = Math.min(fitFont(codeStr, W * 0.96), artH / 0.8);
  const heroItem = order.items?.[0];
  const heroProd = heroItem ? store.productsMap[heroItem.productId] : null;
  const ratio = heroProd ? heroProd.w / heroProd.h : 1;
  const itemsLine = (order.items || [])
    .map((it) => {
      const p = store.productsMap[it.productId];
      return `${it.qty} ${it.qty === 1 ? (p?.name || it.name).toLowerCase() : p?.plural || it.name}`;
    })
    .join(", ");
  const { canChange, canRestore } = getOrderPermissions(order);

  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, [order.cancelled]);

  return (
    <main class={`done${order.cancelled ? " is-cancelled" : ""}`}>
      <div class="art" style={{ height: `${artH}px` }} aria-hidden="true">
        <div class="pass">
          <FatText x={W / 2} y={artH / 2 + numSize * 0.365} mid size={numSize} ink={PALETTE.red}>
            {codeStr}
          </FatText>
        </div>
        {heroItem && (
          <div class="pass is-second">
            <BreadCanvas
              id={heroItem.productId}
              x={W * 0.5}
              y={artH * 0.5}
              width={Math.min(W * 0.94, artH * (ratio > 1.5 ? 1.7 : 0.98))}
              turn={heroItem.productId === "baguette" ? -14 : 8}
              ink={PALETTE.blue}
              cell={narrow ? 5 : 8}
            />
          </div>
        )}
        {order.cancelled && (
          <div class="pass">
            <FatText x={W / 2} y={artH * 0.62} mid turn={-8} size={fitFont("Cancelled", W * 0.9)} ink={PALETTE.white}>
              Cancelled
            </FatText>
          </div>
        )}
      </div>
      <div class="foot">
        <h1 ref={ref} tabIndex={-1}>
          {order.cancelled ? `Order ${codeStr} is cancelled` : `Say ${codeStr} at the counter`}
        </h1>
        <p>
          {day.name} at {formatTime(order.slot)}. {formatFulfillment(order)}. {order.name}
          {!order.cancelled && `, ${formatMoney(order.totalCents, store.shop.currency)} to pay`}.
          <br />
          {itemsLine}.
          {!order.cancelled && canChange && ` Change or cancel it until ${formatCutoffLabel(day, store.shop.cutoff, store.todayKey)}.`}
        </p>
        <p class="acts">
          {order.cancelled ? (
            canRestore && (
              <button onClick={() => actions.restoreOrder()} disabled={store.sending}>
                Put it back on
              </button>
            )
          ) : canChange ? (
            <>
              <button onClick={() => actions.startEditOrder(order)}>Change it</button>
              <button onClick={() => actions.cancelOrder()} disabled={store.sending}>
                Cancel it
              </button>
            </>
          ) : null}
          <button onClick={actions.startAnother}>Start another</button>
        </p>
      </div>
    </main>
  );
}
