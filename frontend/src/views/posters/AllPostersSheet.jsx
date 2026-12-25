import { useEffect, useRef } from "preact/hooks";
import { formatHourAmPm, formatMoney, formatOpenDays, joinList } from "../../lib/format.js";
import { findNextDayForProduct } from "../../store.js";
import { fitFont, posterBlockReason, POSTERS, textWidth } from "./postersCatalog.jsx";

const SHEET_ROWS = { wide: [4, 4, 4, 3], tall: [2, 2, 2, 2, 2, 2, 2, 1] };

export function AllPostersSheet({ store, W, H, onPick, onClose }) {
  const ref = useRef();
  const narrow = W < 900;
  const topH = narrow ? 66 : 54;
  const footH = narrow ? 52 : 38;
  useEffect(() => {
    ref.current?.querySelector("button")?.focus({ preventScroll: true });
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  let cursor = 0;
  const rows = SHEET_ROWS[narrow ? "tall" : "wide"].map((n) => POSTERS.slice(cursor, (cursor += n)));
  const rowH = Math.max(40, (H - topH - footH) / rows.length);

  return (
    <section ref={ref} class="contents" style={{ top: `${topH}px`, height: `${Math.max(100, H - topH)}px` }} aria-label="Everything we bake">
      {rows.map((row, rIdx) => {
        const weights = row.map((p) => Math.max(narrow ? 4.6 : 3.6, textWidth(store.productsMap[p.id]?.name || p.id, 1)));
        const weightSum = weights.reduce((a, b) => a + b, 0);
        return (
          <div key={rIdx} class="line" style={{ height: `${rowH}px` }}>
            {row.map((poster, cIdx) => {
              const prod = store.productsMap[poster.id];
              if (!prod) return null;
              const colW = narrow ? W / row.length : (W * weights[cIdx]) / weightSum;
              const blocked = posterBlockReason(prod, store, findNextDayForProduct);
              const qty = store.basket[poster.id];
              return (
                <button
                  key={poster.id}
                  style={{ width: `${colW}px`, background: poster.flood, color: poster.type, "--flood": poster.flood, "--type": poster.type }}
                  onClick={() => onPick(POSTERS.indexOf(poster))}
                >
                  <b style={{ fontSize: `${Math.min(fitFont(prod.name, colW - (narrow ? 24 : 44)), rowH * (narrow ? 0.4 : 0.44))}px` }}>
                    {prod.name}
                  </b>
                  <span>
                    <strong>{formatMoney(prod.price, store.shop.currency)}</strong> {joinList(prod.contains)}
                    {blocked && <em>{blocked.say}</em>}
                    {qty > 0 && <em>{qty} taken</em>}
                  </span>
                </button>
              );
            })}
          </div>
        );
      })}
      <p style={{ height: `${footH}px` }}>
        <span>
          {store.shop.kitchen}
          {narrow && (
            <>
              <br />
              {formatOpenDays(store.shop.closed)}, {formatHourAmPm(store.shop.open)} to {formatHourAmPm(store.shop.close)}.
            </>
          )}
        </span>
      </p>
    </section>
  );
}
