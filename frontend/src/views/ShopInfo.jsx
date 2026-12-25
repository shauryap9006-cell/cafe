import {
  formatClosedNotice,
  formatDaysSummary,
  formatHour,
  formatMoney,
  formatOpenDays,
  formatStatusText,
  formatTime,
  joinList,
} from "../lib/format.js";
import { MINI_INDEX, SlipFilters } from "./admin/slipHelpers.jsx";
import "./admin-slip.css";

export function ShopInfoView({ store, onGo }) {
  const { shop, status, products } = store;
  const openDays = formatOpenDays(shop.closed);
  const closedLine = formatClosedNotice(shop.closed);
  const hasContact = Boolean(shop.street || shop.phone || shop.email);

  return (
    <main class="view-admin-slip">
      <SlipFilters />
      <div class="pad-wrap is-info">
        <div class="sheet-under" />
        <div class="sheet-top">
          <header class="pad-head" style={{ gridTemplateColumns: "1fr auto auto" }}>
            <div class="pad-brand">
              <h1>{shop.name}</h1>
              <small>{shop.tagline || "SMALL-BATCH SOURDOUGH, PASTRY & CAKES"}</small>
            </div>
            <div class="pad-cell">
              <b><span class={status?.open ? "live-dot" : undefined} aria-hidden="true" />{formatStatusText(status)}</b>
              <span>{openDays}</span>
            </div>
            <div class="pad-actions">
              <button type="button" class="s-btn is-solid" onClick={() => onGo("trays")}>Browse trays</button>
              <button type="button" class="s-btn" onClick={() => onGo("posters")}>Browse posters</button>
            </div>
          </header>

          <section class="info-grid" aria-label="Shop hours and kitchen notes">
            <div class="info-cell">
              <h2>Hours &amp; cutoff</h2>
              <p>
                {openDays}, {formatHour(shop.open)} AM to {formatHour(shop.close)} PM.{" "}
                {closedLine} Next-day pre-orders close at {formatTime(shop.cutoff)} PM.
              </p>
            </div>

            <div class="info-cell">
              <h2>Counter &amp; contact</h2>
              {hasContact ? (
                <p>
                  {shop.street && <span>{shop.street}<br /></span>}
                  {shop.phone && <span>Phone: <a href={`tel:${shop.phone}`}>{shop.phone}</a><br /></span>}
                  {shop.email && <span>Email: <a href={`mailto:${shop.email}`}>{shop.email}</a></span>}
                </p>
              ) : (
                <p>Counter pickup and dine-in seating available during open hours. Pay when you collect your order.</p>
              )}
            </div>

            <div class="info-cell">
              <h2>Kitchen &amp; allergens</h2>
              <p>
                {shop.kitchen} Whole cakes require two days&rsquo; notice. Payment is collected at the counter.
              </p>
            </div>
          </section>

          <div class="slip-band">
            <span class="band-main">DAILY BAKE SCHEDULE</span>
            <span class="band-pay">{products.length} ITEMS</span>
          </div>

          <div class="ledger-wrap" style={{ borderTop: 0 }}>
            <table class="ledger">
              <thead>
                <tr>
                  <th />
                  <th>Item</th>
                  <th>Days baked</th>
                  <th>Out of oven</th>
                  <th>Allergens</th>
                  <th class="num">Price</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id}>
                    <td class="cut-cell">
                      <span class="mini-cut" style={{ "--cell": MINI_INDEX[p.id] ?? 0 }} aria-hidden="true" />
                    </td>
                    <td>
                      <strong>{p.name}</strong>
                      <div style={{ fontSize: "13px", opacity: 0.78 }}>{p.size} · {p.keeps}</div>
                    </td>
                    <td>{formatDaysSummary(p)}{p.notice ? ` (${p.notice}-day notice)` : ""}</td>
                    <td style={{ fontVariantNumeric: "tabular-nums" }}>{joinList(p.out.map(formatTime))}</td>
                    <td>
                      {p.contains.map((a) => (
                        <span class="allergen-tag" key={a}>{a}</span>
                      ))}
                    </td>
                    <td class="num"><span class="hand-num">{formatMoney(p.price, shop.currency)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <footer class="pad-foot">
            <span>{shop.name} · {openDays}</span>
            <span>Pre-orders close {formatTime(shop.cutoff)} PM the day before.</span>
          </footer>
        </div>
      </div>
    </main>
  );
}
