import { WEEKDAYS, formatPlainPrice, joinList } from "../../lib/format.js";
import { computeTrayLayout, itemScale, pickVisibleIndices, spriteStyle } from "../../lib/traysLayout.js";
import { actions, findNextDayForProduct, getAvailability } from "../../store.js";

export function TrayCard({ product, store, narrow, taken, onTake, onBack }) {
  const day = store.days.find((d) => d.key === store.day);
  const layout = computeTrayLayout(product, narrow);
  const qty = store.basket[product.id] ?? 0;
  const inv = getAvailability(product.id, store.day, store);
  const bakedToday = day ? product.days.includes(day.dow) : true;
  const needsNotice = day && product.notice && day.ahead < product.notice;
  const styleVars = { "--w": layout.w.toFixed(1), "--h": layout.h.toFixed(1) };

  const detailsText = (
    <>
      {product.about} {product.size.replace(" ", "\u00a0")}. {product.keeps}. Contains{" "}
      {joinList(product.contains)}.
    </>
  );

  if (!bakedToday || needsNotice) {
    const next = findNextDayForProduct(product.id, store);
    const hasBasket = Object.keys(store.basket).length > 0;
    return (
      <article class={`tray ${needsNotice ? "is-soon" : "is-off"}`} style={styleVars} id={`tray-${product.id}`}>
        <div class="pan">
          <div class="sheet">
            {needsNotice &&
              layout.places.map((pl) => (
                <span
                  key={pl.i}
                  class="bun"
                  style={{
                    left: `${pl.x * 100}%`,
                    top: `${pl.y * 100}%`,
                    "--turn": `${pl.turn.toFixed(1)}deg`,
                    "--late": `${pl.i * 22}ms`,
                    ...spriteStyle(product, pl.i, product.w * itemScale(product), "var(--k)"),
                  }}
                >
                  <i />
                </span>
              ))}
          </div>
        </div>
        <div class="label">
          <h2>{product.name}</h2>
          <span class="price">{formatPlainPrice(product.price)}</span>
          {next && (
            <button class="see" onClick={() => actions.setDay(next.day.key)}>
              {hasBasket ? "Move your box to " : "See "}
              {next.day.name}
            </button>
          )}
        </div>
        <p class="about">
          <b>
            {needsNotice
              ? `Needs ${product.notice} days\u2019 notice. `
              : `Baked ${product.days.length === 1 ? `on ${WEEKDAYS[product.days[0]]}s only` : joinList(product.days.map((d) => WEEKDAYS[d]))}${next?.gone.length ? `, and sold out for ${joinList(next.gone)}` : ""}. `}
          </b>
          {detailsText}
        </p>
      </article>
    );
  }

  const ready = store.menuStatus === "ready";
  const heldBySelf = store.editing && store.was?.day === store.day ? (store.was.basket?.[product.id] ?? 0) : 0;
  const availableTotal = ready
    ? Math.min(product.tray, inv ? (inv.soldOut ? 0 : inv.remaining + heldBySelf) : product.tray)
    : 0;
  const visible = ready ? pickVisibleIndices(product, store.day, availableTotal) : [];
  const takenSet = new Set(taken);
  const room = availableTotal - qty;

  return (
    <article class={`tray${ready ? "" : " is-waiting"}`} style={styleVars} id={`tray-${product.id}`}>
      <div class="pan">
        <div class="sheet">
          {ready &&
            layout.places.map((pl) => {
              const show = visible.includes(pl.i) && !takenSet.has(pl.i);
              return show ? (
                <span
                  key={pl.i}
                  class="bun"
                  data-bun={`${product.id}-${pl.i}`}
                  onClick={(e) => onTake(product.id, pl.i, e.currentTarget)}
                  style={{
                    left: `${pl.x * 100}%`,
                    top: `${pl.y * 100}%`,
                    "--turn": `${pl.turn.toFixed(1)}deg`,
                    "--late": `${pl.i * 22}ms`,
                    ...spriteStyle(product, pl.i, product.w * itemScale(product), "var(--k)"),
                  }}
                >
                  <i />
                </span>
              ) : (
                <span
                  key={pl.i}
                  class="gone"
                  style={{
                    left: `${pl.x * 100}%`,
                    top: `${pl.y * 100}%`,
                    "--turn": `${pl.turn.toFixed(1)}deg`,
                    "--flip": Math.floor(pl.i / 3) % 2 ? -1 : 1,
                    ...spriteStyle(product, pl.i, product.w * itemScale(product), "var(--k)", true),
                  }}
                />
              );
            })}
        </div>
      </div>
      <div class="label">
        <h2>{product.name}</h2>
        <span class="price">{formatPlainPrice(product.price)}</span>
        <span class={`count${qty ? "" : " is-none"}`} role="group" aria-label={product.name}>
          <button onClick={() => onBack(product.id)} aria-label={`Put one ${product.name} back`}>
            &minus;
          </button>
          <output aria-label={`${qty} in your box`}>{qty}</output>
          <button onClick={() => onTake(product.id)} disabled={room <= 0} aria-label={`Take one ${product.name}`}>
            +
          </button>
        </span>
      </div>
      <p class="about">
        {ready && availableTotal === 0 ? (
          <b>All gone for {day?.name}. </b>
        ) : ready && room <= 0 && qty > 0 ? (
          <b>You have the last of them. </b>
        ) : null}
        {detailsText}
      </p>
    </article>
  );
}
