import { formatTime } from "../../lib/format.js";
import { MINI_INDEX } from "./slipHelpers.jsx";

export function BakeSheetTab({ overview, dateScope }) {
  const rows = overview.products
    .filter((p) => (overview.prepTotals[p.id] ?? 0) > 0)
    .sort((a, b) => (overview.prepTotals[b.id] ?? 0) - (overview.prepTotals[a.id] ?? 0));

  return (
    <section>
      <div class="slip-toolbar no-print">
        <span>
          Morning bake sheet for <strong>{dateScope === "all" ? "ALL OPEN ORDERS" : dateScope}</strong>
        </span>
        <button class="s-btn is-solid" onClick={() => window.print()}>Print bake sheet</button>
      </div>
      <div class="ledger-wrap">
        <table class="ledger">
          <thead>
            <tr>
              <th />
              <th>Product</th>
              <th>Oven times</th>
              <th class="num">To bake</th>
              <th class="num">Default tray</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td class="cut-cell">
                  <span class="mini-cut" style={{ "--cell": MINI_INDEX[p.id] ?? 0 }} aria-hidden="true" />
                </td>
                <td>
                  <strong>{p.name}</strong>
                  <div style={{ fontSize: "13px", opacity: 0.75 }}>{p.size}</div>
                </td>
                <td style={{ fontVariantNumeric: "tabular-nums" }}>{p.out.map(formatTime).join(", ")}</td>
                <td class="num"><span class="hand-num">{overview.prepTotals[p.id]}</span></td>
                <td class="num">{p.tray}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} style={{ textAlign: "center", padding: "28px" }}>
                  <span class="hand" style={{ fontSize: "22px" }}>Nothing reserved on the bake sheet yet.</span>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
