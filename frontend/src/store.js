import { useEffect, useState } from "preact/hooks";
import { api } from "./lib/api.js";
import {
  findBestDayAndSlot as findBestImpl,
  findNextDayForProduct as findNextImpl,
  getAvailability as getAvailImpl,
  getBasketIssues as getIssuesImpl,
  getBasketLines as getLinesImpl,
  getBasketSummary as getSummaryImpl,
  getBookedAndBlockedTables as getTablesImpl,
  getItemIssue as getItemIssueImpl,
  getSlotInfo as getSlotImpl,
  isSlotFullForStore,
} from "./lib/basket.js";
import { formatTime, numWord } from "./lib/format.js";

const STORAGE_KEY = "osgood-store-v2";

function loadSaved() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
}

function writeSaved(s) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        basket: s.basket,
        day: s.day,
        slot: s.slot,
        fulfillmentType: s.fulfillmentType,
        tableId: s.tableId,
        partySize: s.partySize,
        name: s.name,
        phone: s.phone,
        email: s.email,
        notes: s.notes,
        lastOrderCode: s.order?.no || s.lastOrderCode || null,
        lookupToken: s.lookupToken || null,
      }),
    );
  } catch {
    // ignore storage errors
  }
}

let persistTimer = 0;
function schedulePersist(s, immediate = false) {
  clearTimeout(persistTimer);
  persistTimer = 0;
  if (immediate) {
    writeSaved(s);
    return;
  }
  persistTimer = setTimeout(() => {
    persistTimer = 0;
    writeSaved(state);
  }, 250);
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && persistTimer) {
      schedulePersist(state, true);
    }
  });
}

function createInitialState() {
  const saved = loadSaved();
  return {
    menuStatus: "loading",
    menuError: null,
    serverNow: null,
    todayKey: null,
    shop: {
      name: "Osgood Bakery",
      tagline: "",
      street: "",
      phone: "",
      email: "",
      currency: "USD",
      open: 420,
      close: 840,
      closed: [1],
      holidays: [],
      cutoff: 960,
      maxPerItem: 12,
      kitchen: "It\u2019s all one kitchen, so traces of everything travel.",
    },
    status: { open: false, min: 420, when: "tomorrow" },
    days: [],
    slotMinutes: [],
    products: [],
    productsMap: {},
    tables: [],
    tablesMap: {},
    availability: {},
    basket: saved.basket || {},
    day: saved.day || "",
    slot: saved.slot ?? null,
    fulfillmentType: saved.fulfillmentType === "dine_in" ? "dine_in" : "takeaway",
    tableId: saved.tableId || null,
    partySize: saved.partySize || 2,
    tableNotice: "",
    name: saved.name || "",
    phone: saved.phone || "",
    email: saved.email || "",
    notes: saved.notes || "",
    step: "pick",
    sending: false,
    errors: {},
    order: null,
    lookupToken: saved.lookupToken || null,
    lastOrderCode: saved.lastOrderCode || null,
    editing: null,
    was: null,
    pendingKey: null,
  };
}

let state = createInitialState();
const listeners = new Set();

function emit(patch, persistMode = "immediate") {
  state = { ...state, ...patch };
  if (persistMode === "immediate") schedulePersist(state, true);
  else if (persistMode === "debounced") schedulePersist(state, false);
  listeners.forEach((fn) => fn(state));
}

// Re-export pure selectors with state default so existing callers stay concise
export const getBasketSummary = (s = state) => getSummaryImpl(s);
export const getBasketLines = (s = state) => getLinesImpl(s);
export const getAvailability = (id, dayKey, s = state) => getAvailImpl(id, dayKey, s);
export const getSlotInfo = (dayKey, minute, s = state) => getSlotImpl(dayKey, minute, s);
export const isSlotFull = (dayKey, minute, s = state) => isSlotFullForStore(s, dayKey, minute);
export const getBookedAndBlockedTables = (dayKey, minute, s = state) => getTablesImpl(dayKey, minute, s);
export const getItemIssue = (id, qty, dayKey, slotMinute, s = state) =>
  getItemIssueImpl(id, qty, dayKey, slotMinute, s);
export const getBasketIssues = (s = state) => getIssuesImpl(s);
export const findNextDayForProduct = (id, s = state) => findNextImpl(id, s);
export const findBestDayAndSlot = (basket, preferredDay, preferredSlot, s = state) =>
  findBestImpl(basket, preferredDay, preferredSlot, s);

export function getIssueActions(issue, s = state) {
  const p = s.productsMap[issue.id];
  const opts = [];
  if (issue.code === "few") {
    opts.push({ label: `Take ${numWord(issue.left)}`, run: () => actions.setQty(issue.id, issue.left) });
  } else {
    const target = findBestDayAndSlot(
      { [issue.id]: s.basket[issue.id] ?? 1 },
      issue.code === "early" ? s.day : null,
      s.slot,
      s,
    );
    if (target) {
      const targetDay = s.days.find((d) => d.key === target.day);
      opts.push({
        label: `Move to ${issue.code === "early" ? formatTime(target.slot) : targetDay?.name || target.day}`,
        run: () =>
          actions.setWhen(
            target.day,
            issue.code === "early" || (s.slot != null && p?.out?.[0] && s.slot < p.out[0])
              ? target.slot
              : s.slot,
          ),
      });
    }
  }
  opts.push({ label: "Leave it out", run: () => actions.setQty(issue.id, 0) });
  return opts;
}

export const actions = {
  async loadMenu(requestedDate = null) {
    emit({ menuStatus: state.products.length ? state.menuStatus : "loading", menuError: null }, "none");
    try {
      const data = await api.getMenu(requestedDate || state.day || null);
      const productsMap = Object.fromEntries(data.products.map((p) => [p.id, p]));
      const tables = data.tables || [];
      const tablesMap = Object.fromEntries(tables.map((t) => [t.id, t]));
      const validDay = data.days.some((d) => d.key === state.day) ? state.day : data.selectedDay;
      const cleanedBasket = {};
      for (const [id, qty] of Object.entries(state.basket)) {
        if (productsMap[id] && qty > 0) cleanedBasket[id] = qty;
      }
      const slotInfo = state.slot != null ? data.availability?.[validDay]?.slots?.[state.slot] : null;
      const validSlot = slotInfo?.full && !state.editing ? null : state.slot;

      let validTableId = state.tableId && tablesMap[state.tableId] ? state.tableId : null;
      let nextNotice = state.tableNotice;
      if (validTableId && validSlot != null) {
        const ownTable =
          state.editing && state.was?.day === validDay && state.was?.slot === validSlot ? state.was.tableId : null;
        const booked = (data.availability?.[validDay]?.bookedTables?.[validSlot] || []).filter((id) => id !== ownTable);
        const blocked = data.availability?.[validDay]?.blockedTables?.[validSlot] || [];
        if (booked.includes(validTableId) || blocked.includes(validTableId)) {
          const oldLabel = tablesMap[validTableId]?.label || validTableId;
          validTableId = null;
          nextNotice = `${oldLabel} was cleared because it\u2019s no longer free at ${formatTime(validSlot)}.`;
        }
      }

      emit({
        menuStatus: "ready",
        menuError: null,
        serverNow: data.serverNow,
        todayKey: data.todayKey,
        shop: data.shop,
        status: data.status,
        days: data.days,
        slotMinutes: data.slotMinutes,
        products: data.products,
        productsMap,
        tables,
        tablesMap,
        availability: data.availability,
        day: validDay,
        slot: validSlot,
        tableId: validTableId,
        tableNotice: nextNotice,
        basket: cleanedBasket,
      });

      if (!state.order && state.lastOrderCode && state.lookupToken) {
        try {
          const res = await api.getOrder(state.lastOrderCode, state.lookupToken);
          if (res?.order && res.order.day >= data.todayKey) {
            emit({ order: res.order }, "none");
          }
        } catch {
          emit({ lastOrderCode: null, lookupToken: null });
        }
      }
    } catch (err) {
      emit({ menuStatus: "error", menuError: err.message || "Could not reach the bakery server." }, "none");
    }
  },

  setQty(id, qty) {
    const cap = state.shop.maxPerItem || 12;
    const clamped = Math.max(0, Math.min(cap, Math.floor(qty)));
    const next = { ...state.basket };
    if (clamped) next[id] = clamped;
    else delete next[id];
    const { basket: _b, send: _s, ...restErrors } = state.errors;
    emit({ basket: next, errors: restErrors, pendingKey: null });
  },

  add(id, delta = 1) {
    actions.setQty(id, (state.basket[id] ?? 0) + delta);
  },

  setWhen(day, slot) {
    const slotInfo = slot != null ? getSlotInfo(day, slot) : null;
    const nextSlot = slotInfo?.full ? null : slot;
    let nextTable = state.tableId;
    let nextNotice = "";
    if (nextTable && nextSlot != null) {
      const { bookedIds, blockedIds } = getBookedAndBlockedTables(day, nextSlot, state);
      if (bookedIds.includes(nextTable) || blockedIds.includes(nextTable)) {
        const oldLabel = state.tablesMap[nextTable]?.label || nextTable;
        const why = blockedIds.includes(nextTable) ? "held" : "booked";
        nextNotice = `${oldLabel} was cleared because it\u2019s ${why} at ${formatTime(nextSlot)}.`;
        nextTable = null;
      }
    }
    const { slot: _sl, day: _d, table: _tb, send: _s, ...restErrors } = state.errors;
    emit({
      day,
      slot: nextSlot,
      tableId: nextTable,
      tableNotice: nextNotice,
      errors: restErrors,
      pendingKey: null,
    });
  },

  setDay(day) {
    actions.setWhen(day, state.slot);
  },

  setSlot(slot) {
    actions.setWhen(state.day, slot);
  },

  setFulfillment(type) {
    const next = type === "dine_in" ? "dine_in" : "takeaway";
    const { table: _tb, partySize: _ps, send: _s, ...restErrors } = state.errors;
    emit({
      fulfillmentType: next,
      tableNotice: next === "takeaway" ? "" : state.tableNotice,
      errors: restErrors,
      pendingKey: null,
    });
  },

  setPartySize(size) {
    const n = Math.max(1, Math.min(8, Math.floor(size)));
    let nextTable = state.tableId;
    let nextNotice = "";
    if (nextTable && state.tablesMap[nextTable]?.seats < n) {
      const oldLabel = state.tablesMap[nextTable]?.label || nextTable;
      nextNotice = `${oldLabel} was cleared because it fits fewer than ${n} guests.`;
      nextTable = null;
    }
    const { table: _tb, partySize: _ps, ...restErrors } = state.errors;
    emit({ partySize: n, tableId: nextTable, tableNotice: nextNotice, errors: restErrors, pendingKey: null });
  },

  setTable(tableId) {
    const { table: _tb, send: _s, ...restErrors } = state.errors;
    emit({ tableId: tableId || null, tableNotice: "", errors: restErrors, pendingKey: null });
  },

  setField(field, value) {
    const { [field]: _f, send: _s, ...restErrors } = state.errors;
    emit({ [field]: value, errors: restErrors, pendingKey: null }, "debounced");
  },

  setStep(step) {
    emit({ step, errors: {} }, "none");
  },

  validateLocal() {
    const errs = {};
    if (!getBasketSummary(state).n) errs.basket = "Nothing picked yet.";
    if (state.slot == null) errs.slot = "Pick a time.";
    if (state.fulfillmentType === "dine_in" && !state.tableId) {
      errs.table = "Pick a seat or table on the café floor plan.";
    }
    if (!state.name.trim()) errs.name = "Add your name. We call it at the counter.";
    const digits = state.phone.replace(/\D/g, "");
    if (!digits) errs.phone = "Add a number. We ring only if something goes wrong.";
    else if (digits.length < 7 || digits.length > 15) errs.phone = "Enter a valid phone number.";
    if (state.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(state.email.trim())) {
      errs.email = "Enter a valid email address or leave it blank.";
    }
    return errs;
  },

  async placeOrder() {
    if (state.sending) return false;
    const localErrors = actions.validateLocal();
    if (Object.keys(localErrors).length || getBasketIssues(state).length) {
      emit({ errors: localErrors }, "none");
      return false;
    }

    const idempotencyKey = state.pendingKey || crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`;
    emit({ sending: true, errors: {}, pendingKey: idempotencyKey }, "none");

    const payload = {
      fulfillmentType: state.fulfillmentType,
      tableId: state.fulfillmentType === "dine_in" ? state.tableId : null,
      partySize: state.fulfillmentType === "dine_in" ? state.partySize : null,
      pickupDate: state.day,
      slotMinute: state.slot,
      name: state.name.trim(),
      phone: state.phone.trim(),
      email: state.email.trim(),
      notes: state.notes.trim(),
      basket: state.basket,
    };

    try {
      if (state.editing) {
        const res = await api.updateOrder(state.editing, {
          ...payload,
          token: state.lookupToken,
        });
        emit({
          sending: false,
          step: "done",
          editing: null,
          was: null,
          pendingKey: null,
          tableNotice: "",
          order: res.order,
          lastOrderCode: res.order.no,
        });
      } else {
        const res = await api.createOrder({ ...payload, idempotencyKey });
        emit({
          sending: false,
          step: "done",
          editing: null,
          was: null,
          pendingKey: null,
          tableNotice: "",
          order: res.order,
          lastOrderCode: res.order.no,
          lookupToken: res.lookupToken || state.lookupToken,
        });
      }
      actions.loadMenu(state.day);
      return true;
    } catch (err) {
      const nextErrors = { ...(err.fieldErrors || {}) };
      if (!Object.keys(nextErrors).length) {
        nextErrors.send = err.message || "That didn\u2019t reach us. Your order is still here — try again.";
      }
      emit({ sending: false, errors: nextErrors }, "none");
      if (err.code === "stock_conflict" || err.code === "slot_full" || err.code === "table_taken") {
        actions.loadMenu(state.day);
      }
      return false;
    }
  },

  startEditOrder(order = state.order) {
    if (!order) return;
    emit({
      basket: { ...order.basket },
      day: order.day,
      slot: order.slot,
      fulfillmentType: order.fulfillmentType || "takeaway",
      tableId: order.tableId || null,
      partySize: order.partySize || 2,
      tableNotice: "",
      name: order.name,
      phone: order.phone,
      email: order.email || "",
      notes: order.notes || "",
      editing: order.no,
      was: order,
      order: null,
      step: "pick",
      errors: {},
    });
  },

  keepOriginalOrder() {
    if (!state.was) return;
    emit({
      order: state.was,
      basket: { ...state.was.basket },
      day: state.was.day,
      slot: state.was.slot,
      fulfillmentType: state.was.fulfillmentType || "takeaway",
      tableId: state.was.tableId || null,
      partySize: state.was.partySize || 2,
      tableNotice: "",
      name: state.was.name,
      phone: state.was.phone,
      email: state.was.email || "",
      notes: state.was.notes || "",
      editing: null,
      was: null,
      step: "done",
      errors: {},
    });
  },

  async cancelOrder(overrideOrder = null, phoneOverride = null) {
    const target = overrideOrder || state.order;
    if (!target) return null;
    emit({ sending: true, errors: {} }, "none");
    try {
      const res = await api.cancelOrder(target.no, {
        token: state.lookupToken,
        phone: phoneOverride || target.phone,
      });
      emit({ sending: false, order: res.order, lastOrderCode: res.order.no });
      actions.loadMenu(res.order.day);
      return res.order;
    } catch (err) {
      emit({ sending: false, errors: { send: err.message } }, "none");
      throw err;
    }
  },

  async restoreOrder(overrideOrder = null, phoneOverride = null) {
    const target = overrideOrder || state.order;
    if (!target) return null;
    emit({ sending: true, errors: {} }, "none");
    try {
      const res = await api.restoreOrder(target.no, {
        token: state.lookupToken,
        phone: phoneOverride || target.phone,
      });
      emit({ sending: false, order: res.order, lastOrderCode: res.order.no });
      actions.loadMenu(res.order.day);
      return res.order;
    } catch (err) {
      emit({ sending: false, errors: { send: err.message } }, "none");
      throw err;
    }
  },

  startAnother() {
    const nextDay = state.days[0]?.key || state.day;
    emit({
      basket: {},
      day: nextDay,
      slot: null,
      fulfillmentType: "takeaway",
      tableId: null,
      partySize: 2,
      tableNotice: "",
      step: "pick",
      order: null,
      editing: null,
      was: null,
      lastOrderCode: null,
      lookupToken: null,
      notes: "",
      errors: {},
      pendingKey: null,
    });
  },

  setFoundOrder(order, phone, keepToken = false) {
    emit({
      order,
      lastOrderCode: order.no,
      phone: phone || order.phone,
      // Never carry a previous order's lookupToken onto a newly looked-up order
      lookupToken: keepToken ? state.lookupToken : null,
      step: "done",
    });
  },
};

export function useStore() {
  const [snap, setSnap] = useState(state);
  useEffect(() => {
    setSnap(state);
    listeners.add(setSnap);
    return () => listeners.delete(setSnap);
  }, []);
  return snap;
}
