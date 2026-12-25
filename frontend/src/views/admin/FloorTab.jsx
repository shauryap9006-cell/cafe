import { CafeFloorPlan } from "../../components/CafeFloorPlan.jsx";
import { api } from "../../lib/api.js";
import { formatTime } from "../../lib/format.js";

export function FloorTab({ overview, invDate, dateScope, floorSlot, onFloorSlot, onRunAction }) {
  const floorBookingsMap = overview.tableBookingsBySlot?.[floorSlot] || {};
  const floorBlocksMap = overview.tableBlocksBySlot?.[floorSlot] || {};

  return (
    <section>
      <div class="slip-toolbar">
        <span>
          Café Floor Plan for <strong>{invDate}</strong>
          {dateScope === "all" && " (pick a day chip above to view another day)"}
        </span>
        <div class="status-filters" role="group" aria-label="Select seating time slot">
          {overview.slots.map((sl) => {
            const count = Object.keys(overview.tableBookingsBySlot?.[sl.minute] || {}).length;
            return (
              <button
                key={sl.minute}
                class="filter-btn"
                aria-pressed={floorSlot === sl.minute}
                onClick={() => onFloorSlot(sl.minute)}
              >
                {formatTime(sl.minute)}{count > 0 ? ` (${count})` : ""}
              </button>
            );
          })}
        </div>
      </div>
      <div style={{ paddingTop: "14px" }}>
        <CafeFloorPlan
          tables={overview.tables || []}
          bookedIds={Object.keys(floorBookingsMap)}
          blockedIds={Object.keys(floorBlocksMap)}
          bookingsMap={floorBookingsMap}
          blocksMap={floorBlocksMap}
          theme="slip"
          adminMode
          onToggleBlock={(tableId, shouldBlock) =>
            onRunAction(
              () =>
                api.admin.toggleTableBlock({
                  tableId,
                  pickupDate: invDate,
                  slotMinute: floorSlot,
                  blocked: shouldBlock,
                  reason: "Held on Baker pad",
                }),
              shouldBlock
                ? `Table ${tableId} held at ${formatTime(floorSlot)}.`
                : `Table ${tableId} reopened.`,
            )
          }
        />
      </div>
    </section>
  );
}
