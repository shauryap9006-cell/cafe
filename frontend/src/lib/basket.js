import { WEEKDAYS, formatTime, joinList, numWord } from "./format.js";

export function getBasketSummary(s) {
  let n = 0;
  let cents = 0;
  for (const [id, qty] of Object.entries(s.basket)) {
    const p = s.productsMap[id];
    if (!p || !qty) continue;
    n += qty;
    cents += qty * p.price;
  }
  return { n, cents };
}

export function getBasketLines(s) {
  return s.products
    .filter((p) => s.basket[p.id])
    .map((p) => ({
      ...p,
      n: s.basket[p.id],
      sum: p.price * s.basket[p.id],
    }));
}

export function getAvailability(id, dayKey, s) {
  return s.availability?.[dayKey]?.products?.[id] || null;
}

export function getSlotInfo(dayKey, minute, s) {
  return s.availability?.[dayKey]?.slots?.[minute] || null;
}

export function isSlotFullForStore(s, dayKey, minute) {
  const slotInfo = getSlotInfo(dayKey, minute, s);
  const isOwn = s.editing && s.was?.day === dayKey && s.was?.slot === minute;
  return Boolean(slotInfo?.full) && !isOwn;
}

export function getBookedAndBlockedTables(dayKey, minute, s) {
  if (!dayKey || minute == null) return { bookedIds: [], blockedIds: [] };
  const rawBooked = s.availability?.[dayKey]?.bookedTables?.[minute] || [];
  const blockedIds = s.availability?.[dayKey]?.blockedTables?.[minute] || [];
  const ownTable =
    s.editing && s.was?.day === dayKey && s.was?.slot === minute ? s.was.tableId : null;
  const bookedIds = ownTable ? rawBooked.filter((id) => id !== ownTable) : rawBooked;
  return { bookedIds, blockedIds };
}

export function getItemIssue(id, qty, dayKey, slotMinute, s) {
  const p = s.productsMap[id];
  const day = s.days.find((d) => d.key === dayKey);
  if (!p || !day) return null;
  if (p.notice && day.ahead < p.notice) {
    return { id, code: "notice", text: `${p.name} needs ${p.notice} days\u2019 notice.` };
  }
  if (!p.days.includes(day.dow)) {
    const dText =
      p.days.length === 1
        ? `on ${WEEKDAYS[p.days[0]]}s only.`
        : `${joinList(p.days.map((d) => WEEKDAYS[d]))}.`;
    return { id, code: "day", text: `${p.name} is baked ${dText}` };
  }
  if (s.menuStatus === "ready") {
    const inv = getAvailability(id, dayKey, s);
    const heldBySelf = s.editing && s.was?.day === dayKey ? (s.was.basket?.[id] ?? 0) : 0;
    const left = inv ? (inv.soldOut ? 0 : Math.max(0, inv.remaining + heldBySelf)) : 0;
    if (left === 0) return { id, code: "gone", text: `${p.name} has sold out for ${day.name}.` };
    if (qty > left) {
      return {
        id,
        code: "few",
        left,
        text:
          left === 1
            ? `There is one ${p.name.toLowerCase()} left for ${day.name}.`
            : `There are ${numWord(left)} ${p.plural} left for ${day.name}.`,
      };
    }
  }
  if (slotMinute != null && p.out.length && slotMinute < p.out[0]) {
    return { id, code: "early", text: `${p.name} comes out of the oven at ${formatTime(p.out[0])}.` };
  }
  return null;
}

export function getBasketIssues(s) {
  return Object.entries(s.basket)
    .map(([id, qty]) => getItemIssue(id, qty, s.day, s.slot, s))
    .filter(Boolean);
}

export function findNextDayForProduct(id, s) {
  const p = s.productsMap[id];
  if (!p) return null;
  const gone = [];
  for (const day of s.days) {
    if (!p.days.includes(day.dow) || (p.notice && day.ahead < p.notice)) continue;
    const inv = getAvailability(id, day.key, s);
    if (!inv || inv.remaining > 0) return { day, gone };
    gone.push(day.name);
  }
  return null;
}

export function findBestDayAndSlot(basket, preferredDay, preferredSlot, s) {
  const startIdx = Math.max(0, s.days.findIndex((d) => d.key === preferredDay));
  const orderedDays = preferredDay
    ? [...s.days.slice(startIdx), ...s.days.slice(0, startIdx)]
    : s.days;
  const minOut = Math.max(
    s.shop.open,
    ...Object.keys(basket).map((id) => s.productsMap[id]?.out?.[0] ?? s.shop.open),
  );
  for (const day of orderedDays) {
    const anyIssue = Object.entries(basket).some(([id, qty]) =>
      getItemIssue(id, qty, day.key, null, s),
    );
    if (anyIssue) continue;
    const openSlots = s.slotMinutes.filter((m) => {
      if (m < minOut) return false;
      const info = getSlotInfo(day.key, m, s);
      return !info || !info.full;
    });
    if (openSlots.length) {
      return {
        day: day.key,
        slot: openSlots.find((m) => m >= (preferredSlot ?? 0)) ?? openSlots[0],
      };
    }
  }
  return null;
}
