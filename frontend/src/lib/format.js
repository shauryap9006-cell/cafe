export const WEEKDAYS = [
  "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
];
export const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const WORDS = [
  "no", "one", "two", "three", "four", "five", "six",
  "seven", "eight", "nine", "ten", "eleven", "twelve",
];

export const numWord = (n) => WORDS[n] ?? String(n);
export const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");

export function formatMoney(cents, currency = "USD") {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
  } catch {
    return `$${(cents / 100).toFixed(2)}`;
  }
}

export function formatPlainPrice(cents) {
  return (cents / 100).toFixed(2);
}

export function formatTime(minutes) {
  return `${(Math.floor(minutes / 60) % 12) || 12}:${String(minutes % 60).padStart(2, "0")}`;
}

export function formatHour(minutes) {
  const h = Math.floor(minutes / 60) % 12 || 12;
  const m = minutes % 60;
  return m ? `${h}:${String(m).padStart(2, "0")}` : String(h);
}

export function formatHourAmPm(minutes) {
  const h24 = Math.floor(minutes / 60) % 24;
  return `${formatHour(minutes)} ${h24 >= 12 ? "PM" : "AM"}`;
}

export function formatTimeAmPm(minutes) {
  const h24 = Math.floor(minutes / 60) % 24;
  return `${formatTime(minutes)} ${h24 >= 12 ? "PM" : "AM"}`;
}

export function joinList(list, conj = "and") {
  if (list.length < 2) return list.join("");
  return `${list.slice(0, -1).join(", ")} ${conj} ${list[list.length - 1]}`;
}

export function formatDaysSummary(product) {
  if (!product.days?.length) return "selected days";
  if (product.days.length === 7) return "every day";
  if (product.days.length === 6) {
    const off = [0, 1, 2, 3, 4, 5, 6].find((d) => !product.days.includes(d));
    return off != null ? `every day except ${WEEKDAYS[off]}` : "every day";
  }
  if (product.days.length === 1) return `${WEEKDAYS[product.days[0]]}s only`;
  return joinList(product.days.map((d) => WEEKDAYS[d]));
}

export function formatOpenDays(closedWeekdays = []) {
  const closed = new Set(Array.isArray(closedWeekdays) ? closedWeekdays : []);
  if (closed.size === 0) return "Every day";
  if (closed.size >= 7) return "By pre-order";
  // Order starting from the day after the first closed weekday for natural ranges
  const weekOrder = [1, 2, 3, 4, 5, 6, 0];
  const open = weekOrder.filter((d) => !closed.has(d));
  if (open.length === 1) return `${WEEKDAYS[open[0]]}s`;
  // Rotate so a contiguous run wraps cleanly (e.g. Tue-Sun when Mon is closed)
  const firstClosedIdx = weekOrder.findIndex((d) => closed.has(d));
  const rotated = [...weekOrder.slice(firstClosedIdx + 1), ...weekOrder.slice(0, firstClosedIdx)];
  const rotatedOpen = rotated.filter((d) => !closed.has(d));
  const isContiguous =
    rotatedOpen.length > 1 &&
    rotated.indexOf(rotatedOpen[rotatedOpen.length - 1]) - rotated.indexOf(rotatedOpen[0]) ===
      rotatedOpen.length - 1;
  if (isContiguous) {
    return `${WEEKDAYS[rotatedOpen[0]]} to ${WEEKDAYS[rotatedOpen[rotatedOpen.length - 1]]}`;
  }
  return joinList(open.map((d) => WEEKDAYS[d]));
}

export function formatClosedNotice(closedWeekdays = []) {
  const closed = Array.isArray(closedWeekdays) ? closedWeekdays : [];
  if (!closed.length) return "Open seven days a week.";
  return `Closed ${joinList(closed.map((d) => `${WEEKDAYS[d]}s`))}.`;
}

export function formatFulfillment(order, { short = false } = {}) {
  if (!order || order.fulfillmentType !== "dine_in") {
    return "Take away";
  }
  const seat = order.tableLabel || order.tableId;
  if (!seat) return "Eat in";
  const label = short && order.tableId ? order.tableId : seat;
  if (order.partySize) {
    return short
      ? `Eat in · ${label} (${order.partySize})`
      : `Eat in · ${label} (${order.partySize} guest${order.partySize === 1 ? "" : "s"})`;
  }
  return `Eat in · ${label}`;
}

export function getOrderPermissions(order) {
  if (!order) return { canChange: false, canRestore: false };
  const beforeCutoff = new Date(order.editableUntil).getTime() > Date.now();
  return {
    canChange:
      !order.cancelled &&
      order.status !== "ready" &&
      order.status !== "picked_up" &&
      beforeCutoff,
    canRestore: Boolean(order.cancelled) && beforeCutoff,
  };
}

export function formatCutoffLabel(pickupDay, cutoffMin, todayKey) {
  if (!pickupDay) return formatTime(cutoffMin);
  const [y, m, d] = pickupDay.key.split("-").map(Number);
  const prev = new Date(Date.UTC(y, m - 1, d - 1));
  const prevKey = `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, "0")}-${String(prev.getUTCDate()).padStart(2, "0")}`;
  if (prevKey === todayKey) return `${formatTime(cutoffMin)} today`;
  return `${formatTime(cutoffMin)} on ${WEEKDAYS[prev.getUTCDay()]}`;
}

export function formatStatusText(status) {
  if (!status) return "";
  if (status.open) return `Open now, until ${formatTimeAmPm(status.min)}`;
  const prefix = status.when === "today" || status.when === "tomorrow" ? "" : "on ";
  return `Closed now, open ${prefix}${status.when} at ${formatHourAmPm(status.min)}`;
}
