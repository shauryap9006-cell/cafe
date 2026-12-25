import { api } from "../../lib/api.js";
import { MINI_INDEX } from "./slipHelpers.jsx";

export function InventoryTab({ overview, prodMap, invDate, dateScope, busy, onRunAction }) {
  return (
    <section>
      <div class="slip-toolbar">
        <span>
          Live tray count for <strong>{invDate}</strong>
          {dateScope === "all" && " (pick a day chip above to edit another day)"}
        </span>
      </div>
      <div class="ledger-wrap">
        <table class="ledger">
          <thead>
            <tr>
              <th />
              <th>Item</th>
              <th class="num">Reserved</th>
              <th class="num">Remaining</th>
              <th>Tray capacity</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {overview.inventory.map((row) => {
              const prod = prodMap[row.productId];
              return (
                <tr key={row.productId} class={row.soldOut ? "is-soldout" : ""}>
                  <td class="cut-cell">
                    <span class="mini-cut" style={{ "--cell": MINI_INDEX[row.productId] ?? 0 }} aria-hidden="true" />
                  </td>
                  <td><strong>{prod?.name || row.productId}</strong></td>
                  <td class="num">{row.reserved}</td>
                  <td class="num"><span class="hand-num">{row.remaining}</span></td>
                  <td>
                    <div class="inline-actions">
                      <button
                        class="s-btn is-tiny"
                        disabled={busy || row.capacity <= 0}
                        onClick={() =>
                          onRunAction(
                            () =>
                              api.admin.updateInventory({
                                productId: row.productId,
                                pickupDate: invDate,
                                capacity: Math.max(0, row.capacity - 1),
                              }),
                            `Updated ${prod?.name} capacity.`,
                          )
                        }
                      >
                        −
                      </button>
                      <span class="hand-num" style={{ minWidth: "30px", textAlign: "center" }}>{row.capacity}</span>
                      <button
                        class="s-btn is-tiny"
                        disabled={busy}
                        onClick={() =>
                          onRunAction(
                            () =>
                              api.admin.updateInventory({
                                productId: row.productId,
                                pickupDate: invDate,
                                capacity: row.capacity + 1,
                              }),
                            `Updated ${prod?.name} capacity.`,
                          )
                        }
                      >
                        +
                      </button>
                    </div>
                  </td>
                  <td>
                    <button
                      class={`s-btn ${row.soldOut ? "is-red" : ""}`}
                      disabled={busy}
                      onClick={() =>
                        onRunAction(
                          () =>
                            api.admin.updateInventory({
                              productId: row.productId,
                              pickupDate: invDate,
                              soldOut: !row.soldOut,
                            }),
                          row.soldOut
                            ? `${prod?.name} restored to trays.`
                            : `${prod?.name} marked sold out.`,
                        )
                      }
                    >
                      {row.soldOut ? "Sold out (restore)" : "Mark sold out"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
