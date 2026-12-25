import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { SeatPickerModal } from "../components/SeatPickerModal.jsx";
import {
  formatCutoffLabel,
  formatHourAmPm,
  formatMoney,
  formatOpenDays,
  formatStatusText,
} from "../lib/format.js";
import { flyElement, pickVisibleIndices, sortTrayOrder } from "../lib/traysLayout.js";
import { actions, getAvailability, getBasketIssues, getBasketSummary } from "../store.js";
import { BoxReceipt } from "./trays/BoxReceipt.jsx";
import { BoxFrame, PackedBox } from "./trays/BoxScene.jsx";
import { TrayCard } from "./trays/TrayCard.jsx";
import { TrayOrderForm } from "./trays/TrayOrderForm.jsx";
import "./trays.css";

const GROUPS = [
  { id: "bread", name: "Bread" },
  { id: "pastry", name: "Pastry" },
  { id: "cake", name: "Cakes" },
];

const FILTERS = [
  { id: "all", label: "All" },
  { id: "no-nuts", label: "No nuts", test: (p) => !p.contains.includes("nuts") },
  { id: "no-sesame", label: "No sesame", test: (p) => !p.contains.includes("sesame") },
  { id: "dairy-free", label: "Dairy-free", test: (p) => !p.contains.includes("milk") },
  { id: "egg-free", label: "Egg-free", test: (p) => !p.contains.includes("egg") },
];

export function TraysView({ store, drawerSignal }) {
  const [width, setWidth] = useState(window.innerWidth);
  const [open, setOpen] = useState(false);
  const [seatMapOpen, setSeatMapOpen] = useState(false);
  const [filterId, setFilterId] = useState("all");
  const takenRef = useRef({});
  const arrivals = useRef([]);
  const backAnim = useRef(null);
  const asideRef = useRef();
  const seatBtnRef = useRef();
  const narrow = width < 900;

  useEffect(() => {
    let raf = 0;
    const onResize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setWidth(window.innerWidth));
    };
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  useEffect(() => {
    if (drawerSignal > 0) setOpen(true);
  }, [drawerSignal]);

  useEffect(() => {
    if (store.step === "details" || store.editing) setOpen(true);
  }, [store.step, store.editing]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && !seatMapOpen) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [seatMapOpen]);

  for (const p of store.products) {
    const inv = getAvailability(p.id, store.day, store);
    const heldBySelf = store.editing && store.was?.day === store.day ? (store.was.basket?.[p.id] ?? 0) : 0;
    const availableTotal = Math.min(p.tray, inv ? (inv.soldOut ? 0 : inv.remaining + heldBySelf) : p.tray);
    const visible = pickVisibleIndices(p, store.day, availableTotal);
    const qty = store.basket[p.id] ?? 0;
    const list = (takenRef.current[p.id] ?? []).filter((idx) => visible.includes(idx)).slice(0, qty);
    for (const idx of [...visible].reverse()) {
      if (list.length < qty && !list.includes(idx)) list.push(idx);
    }
    takenRef.current[p.id] = list;
  }

  useLayoutEffect(() => {
    const anim = backAnim.current;
    backAnim.current = null;
    if (!anim || (narrow && open)) return;
    const target = document.querySelector(`[data-bun="${anim.bun}"]`);
    flyElement(target, anim.from);
  }, [store.basket]);

  const summary = getBasketSummary(store);
  const issueCount = getBasketIssues(store).length;

  const takeItem = (id, idx, el) => {
    const p = store.productsMap[id];
    if (!p) return;
    const inv = getAvailability(id, store.day, store);
    const heldBySelf = store.editing && store.was?.day === store.day ? (store.was.basket?.[id] ?? 0) : 0;
    const availableTotal = Math.min(p.tray, inv ? (inv.soldOut ? 0 : inv.remaining + heldBySelf) : p.tray);
    const visible = pickVisibleIndices(p, store.day, availableTotal);
    const current = takenRef.current[id] ?? [];
    const chosen = idx ?? [...visible].reverse().find((i) => !current.includes(i));
    if (chosen == null) return;
    current.push(chosen);
    takenRef.current[id] = current;
    const srcEl = el ?? document.querySelector(`[data-bun="${id}-${chosen}"]`);
    arrivals.current = [srcEl?.getBoundingClientRect()];
    actions.add(id, 1);
  };

  const putBackItem = (id, el) => {
    const list = [...document.querySelectorAll(`[data-packed^="${id}-"]`)].filter((n) => n.offsetParent);
    const srcEl = el ?? list[list.length - 1];
    backAnim.current = {
      bun: `${id}-${(takenRef.current[id] ?? []).at(-1)}`,
      from: srcEl?.getBoundingClientRect(),
    };
    actions.add(id, -1);
  };

  const submitForm = async (formEl) => {
    asideRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    const ok = await actions.placeOrder();
    if (ok) {
      setOpen(false);
      return;
    }
    requestAnimationFrame(() =>
      formEl.querySelector(".way, .times.is-wrong input:not(:disabled), [aria-invalid=true]")?.focus(),
    );
  };

  if (store.step === "done" && store.order) {
    return (
      <div class="view-trays">
        <BoxReceipt order={store.order} store={store} width={width} />
      </div>
    );
  }

  const currentDay = store.days.find((d) => d.key === store.day);
  const filterDef = FILTERS.find((f) => f.id === filterId) || FILTERS[0];
  const filteredIds = store.products
    .filter((p) => (filterDef.test ? filterDef.test(p) : true))
    .map((p) => p.id);
  const orderedIds = currentDay
    ? sortTrayOrder(filteredIds, currentDay.dow, narrow, store.productsMap)
    : filteredIds;

  const jumpToGroup = (groupId) => {
    const first = orderedIds.find((id) => store.productsMap[id]?.group === groupId);
    if (!first) return;
    document.getElementById(`tray-${first}`)?.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  };

  return (
    <div class="view-trays">
      <div class="shop">
        <div class="table" inert={narrow && open}>
          <header class="trays-header">
            <h1>The trays</h1>
            <fieldset class="days">
              <legend class="unseen">Day to collect</legend>
              {store.days.map((d) => (
                <label key={d.key}>
                  <input
                    type="radio"
                    name="tray-day"
                    checked={d.key === store.day}
                    onChange={() => actions.setDay(d.key)}
                  />
                  <span>
                    <b>{d.name}</b> {d.num}
                  </span>
                </label>
              ))}
            </fieldset>
            <p>
              {formatOpenDays(store.shop.closed)}, {formatHourAmPm(store.shop.open)} to {formatHourAmPm(store.shop.close)}
              <br />
              <b>{formatStatusText(store.status)}</b>
            </p>
          </header>

          <div class="meta-bar">
            <p class="kitchen">{store.shop.kitchen}</p>
            <div class="filter-bar" role="group" aria-label="Dietary filters">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  class="chip"
                  aria-pressed={filterId === f.id}
                  onClick={() => setFilterId(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {store.menuStatus === "error" && (
            <p class="lost" role="alert">
              Couldn&rsquo;t load live tray counts from the server.{" "}
              <button onClick={() => actions.loadMenu(store.day)}>Try again</button>
            </p>
          )}

          {narrow && (
            <nav class="kinds" aria-label="Categories">
              {GROUPS.map((g) => (
                <button key={g.id} onClick={() => jumpToGroup(g.id)}>
                  {g.name}
                </button>
              ))}
            </nav>
          )}

          {store.products.length === 0 ? (
            store.menuStatus === "loading" ? (
              <p class="lost" role="status">
                Loading live tray counts&hellip;
              </p>
            ) : null
          ) : orderedIds.length === 0 ? (
            <div class="empty-filter">
              <p>No items match that dietary filter.</p>
              <button onClick={() => setFilterId("all")}>Show all items</button>
            </div>
          ) : (
            <main class="trays" aria-busy={store.menuStatus === "loading"}>
              {orderedIds.map((id) => {
                const product = store.productsMap[id];
                if (!product) return null;
                return (
                  <TrayCard
                    key={id}
                    product={product}
                    store={store}
                    narrow={narrow}
                    taken={takenRef.current[id] ?? []}
                    onTake={takeItem}
                    onBack={putBackItem}
                  />
                );
              })}
            </main>
          )}
        </div>

        <aside ref={asideRef} class={`side${open ? " is-open" : ""}`} aria-label="Your box">
          <button
            class={`peek${summary.n || open ? "" : " is-empty"}`}
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            disabled={!summary.n && !open}
          >
            {narrow && summary.n > 0 && (
              <PackedBox
                basket={store.basket}
                productsMap={store.productsMap}
                w={112}
                h={62}
                most={5}
                arrivals={open ? null : arrivals}
              />
            )}
            <span>
              {summary.n ? (
                <>
                  <b>{formatMoney(summary.cents, store.shop.currency)}</b>{" "}
                  {issueCount ? (
                    <strong>{issueCount} to sort out</strong>
                  ) : store.editing ? (
                    `Changing ${store.editing}`
                  ) : summary.n === 1 ? (
                    "1 thing"
                  ) : (
                    `${summary.n} things`
                  )}
                </>
              ) : (
                "Your box is empty"
              )}
            </span>
            {(summary.n > 0 || open) && <em>{open ? "Back to the trays" : "Open the box"}</em>}
          </button>
          <div class="inner">
            <BoxFrame w={276} h={200} shut={store.sending}>
              {summary.n ? (
                <PackedBox
                  basket={store.basket}
                  productsMap={store.productsMap}
                  w={252}
                  h={172}
                  most={7.4}
                  arrivals={narrow && !open ? null : arrivals}
                  onPick={putBackItem}
                />
              ) : (
                <p class="empty">
                  {store.errors.basket ? "Nothing in it yet. " : ""}Take something off a tray.
                </p>
              )}
            </BoxFrame>
            {summary.n > 0 ? (
              <TrayOrderForm
                store={store}
                onBackItem={putBackItem}
                onSubmit={submitForm}
                onOpenSeatMap={() => setSeatMapOpen(true)}
                seatBtnRef={seatBtnRef}
              />
            ) : (
              <p class="terms">
                {currentDay
                  ? `Orders for ${currentDay.name} close at ${formatCutoffLabel(currentDay, store.shop.cutoff, store.todayKey)}. `
                  : ""}
                You pay at the counter.
              </p>
            )}
          </div>
        </aside>
      </div>
      {seatMapOpen && (
        <SeatPickerModal
          store={store}
          theme="trays"
          returnFocusRef={seatBtnRef}
          onClose={() => setSeatMapOpen(false)}
        />
      )}
    </div>
  );
}
