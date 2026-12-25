import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import {
  cap,
  formatDaysSummary,
  formatHourAmPm,
  formatMoney,
  formatOpenDays,
  formatStatusText,
  joinList,
  numWord,
} from "../lib/format.js";
import { prefetchTone } from "../lib/halftone.js";
import {
  actions,
  findNextDayForProduct,
  getAvailability,
  getBasketSummary,
} from "../store.js";
import { AllPostersSheet } from "./posters/AllPostersSheet.jsx";
import { PosterOrderSheet } from "./posters/PosterOrderSheet.jsx";
import { PosterReceipt } from "./posters/PosterReceipt.jsx";
import {
  DARK_FLOODS,
  fitFont,
  FONT,
  PALETTE,
  posterBlockReason,
  POSTERS,
} from "./posters/postersCatalog.jsx";
import "./posters.css";

export function PostersView({ store }) {
  const rootRef = useRef();
  const pileRef = useRef();
  const patchesRef = useRef();
  const [size, setSize] = useState([window.innerWidth, Math.max(400, window.innerHeight - 44)]);
  const [fontReady, setFontReady] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [readyIdx, setReadyIdx] = useState(0);
  const [showAll, setShowAll] = useState(false);

  const [W, viewH] = size;
  const barH = W < 900 ? 68 : 76;
  const stageH = Math.max(300, viewH - barH);
  const inDetails = store.step === "details";
  const inDone = store.step === "done" && store.order;

  useEffect(() => {
    if (!rootRef.current) return;
    const ro = new ResizeObserver(() => {
      if (!rootRef.current) return;
      setSize([
        rootRef.current.clientWidth || window.innerWidth,
        rootRef.current.clientHeight || window.innerHeight - 44,
      ]);
    });
    ro.observe(rootRef.current);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    document.fonts.load(`100px ${FONT}`).then(() => setFontReady(true)).catch(() => setFontReady(true));
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setReadyIdx(activeIdx);
      for (const n of [activeIdx + 2, activeIdx - 2]) {
        if (POSTERS[n]) prefetchTone(POSTERS[n].id);
      }
    }, 140);
    return () => clearTimeout(t);
  }, [activeIdx]);

  useLayoutEffect(() => {
    pileRef.current?.scrollTo({ top: activeIdx * stageH });
  }, [stageH, fontReady, inDetails, inDone]);

  useEffect(() => {
    const child = patchesRef.current?.children?.[activeIdx];
    if (child && patchesRef.current) {
      patchesRef.current.scrollTo({
        left: child.offsetLeft - patchesRef.current.clientWidth / 2 + child.clientWidth / 2,
        behavior: "smooth",
      });
    }
  }, [activeIdx]);

  const jumpTo = (idx, instant = false) => {
    const clamped = Math.max(0, Math.min(POSTERS.length - 1, idx));
    const useInstant =
      instant ||
      Math.abs(clamped - activeIdx) > 1 ||
      matchMedia("(prefers-reduced-motion: reduce)").matches;
    pileRef.current?.scrollTo({ top: clamped * stageH, behavior: useInstant ? "instant" : "smooth" });
  };

  useEffect(() => {
    const onKey = (e) => {
      if (inDetails || inDone || showAll || e.target.closest?.("select, input, textarea") || e.metaKey || e.ctrlKey || e.altKey) return;
      const delta =
        { ArrowDown: 1, ArrowRight: 1, PageDown: 1, ArrowUp: -1, ArrowLeft: -1, PageUp: -1, Home: -99, End: 99 }[e.key] ??
        (e.key === " " && e.target.tagName !== "BUTTON" ? (e.shiftKey ? -1 : 1) : 0);
      if (delta) {
        e.preventDefault();
        jumpTo(activeIdx + delta);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeIdx, inDetails, inDone, showAll, stageH]);

  const summary = getBasketSummary(store);
  const currentPoster = POSTERS[activeIdx] || POSTERS[0];

  return (
    <div ref={rootRef} class="view-posters">
      {!fontReady ? (
        <div class="wait">Osgood</div>
      ) : inDone ? (
        <PosterReceipt order={store.order} store={store} W={W} H={viewH} />
      ) : (
        <>
          <div
            ref={pileRef}
            class="pile"
            style={{ height: `${stageH}px` }}
            inert={inDetails || showAll}
            tabIndex={-1}
            onScroll={(e) =>
              setActiveIdx(
                Math.max(0, Math.min(POSTERS.length - 1, Math.round(e.currentTarget.scrollTop / stageH))),
              )
            }
          >
            {POSTERS.map((poster, idx) => {
              const prod = store.productsMap[poster.id];
              if (!prod) return null;
              const qty = store.basket[prod.id] ?? 0;
              const blocked = posterBlockReason(prod, store, findNextDayForProduct);
              const tall = stageH > W;
              const topH = tall ? 66 : 54;
              const artH = Math.max(180, stageH - topH - (tall ? 222 : 128));
              const inv = getAvailability(prod.id, store.day, store);
              const heldBySelf = store.editing && store.was?.day === store.day ? (store.was.basket?.[prod.id] ?? 0) : 0;
              const roomLeft =
                store.menuStatus === "ready" && !blocked && !prod.notice
                  ? (inv ? (inv.soldOut ? 0 : inv.remaining + heldBySelf) : prod.tray) - qty
                  : 99;
              const lightFlood = [PALETTE.sun, PALETTE.mint, PALETTE.white].includes(poster.flood);
              return (
                <section
                  key={poster.id}
                  class="sheet"
                  style={{ background: poster.flood, color: poster.type, "--flood": poster.flood, "--type": poster.type }}
                  aria-label={prod.name}
                  inert={idx !== activeIdx}
                >
                  <div class="art" style={{ top: `${topH}px`, height: `${artH}px` }}>
                    {poster.art({ W, H: artH, tall, ready: Math.abs(idx - readyIdx) <= 1 || idx === activeIdx })}
                  </div>
                  <div class="band" style={{ height: `${topH}px` }} />
                  {blocked && (
                    <div
                      class="snipe"
                      style={{
                        background: poster.strip ?? PALETTE.white,
                        color: poster.strip === PALETTE.black ? PALETTE.white : PALETTE.black,
                        top: `${topH + artH * 0.58}px`,
                        fontSize: `${Math.min(fitFont(blocked.say, W * 0.9), artH * 0.34)}px`,
                      }}
                      aria-hidden="true"
                    >
                      <span>{blocked.say}</span>
                    </div>
                  )}
                  {qty > 0 && (
                    <div
                      class="stamp"
                      style={{ background: lightFlood ? PALETTE.red : PALETTE.sun, color: lightFlood ? PALETTE.white : PALETTE.black }}
                      aria-hidden="true"
                    >
                      <b>{qty}</b>
                    </div>
                  )}
                  <div class="foot">
                    <h2>{prod.name} <span>{formatMoney(prod.price, store.shop.currency)}</span></h2>
                    <p>
                      {prod.about} {prod.size}. {prod.keeps}.{" "}
                      <span>
                        {blocked ? blocked.line : `Baked ${formatDaysSummary(prod)}${prod.notice ? `, ${prod.notice} days ahead` : ""}.`} Contains {joinList(prod.contains)}.
                      </span>
                    </p>
                    {blocked ? (
                      blocked.to && (
                        <button class="take" onClick={() => actions.setDay(blocked.to.key)}>
                          {summary.n ? "Move the order to " : "Make it "}
                          {blocked.to.name}
                        </button>
                      )
                    ) : qty === 0 ? (
                      <button class="take" onClick={() => actions.add(prod.id, 1)} disabled={store.menuStatus === "loading"}>
                        Take one
                      </button>
                    ) : (
                      <div class="take is-taken" role="group" aria-label={prod.name}>
                        <button onClick={() => actions.add(prod.id, -1)} aria-label="One fewer">&minus;</button>
                        <output>{qty}</output>
                        <button onClick={() => actions.add(prod.id, 1)} disabled={roomLeft < 1} aria-label="One more">+</button>
                      </div>
                    )}
                    {store.menuStatus === "error" && (
                      <p class="few">
                        Offline. <button onClick={() => actions.loadMenu(store.day)}>Retry</button>
                      </p>
                    )}
                    {roomLeft <= 3 && !blocked && (
                      <p class="few">{roomLeft < 1 ? "That\u2019s all of them" : `${cap(numWord(roomLeft))} left`}</p>
                    )}
                  </div>
                </section>
              );
            })}
          </div>

          <header class="top" style={{ color: showAll ? PALETTE.black : currentPoster.type }} inert={inDetails}>
            <h1>Posters</h1>
            {store.editing ? (
              <p class="changing">
                Changing order {store.editing}.{" "}
                <button onClick={actions.keepOriginalOrder}>Leave it as it was</button>
              </p>
            ) : (
              <p>
                {formatOpenDays(store.shop.closed)}, {formatHourAmPm(store.shop.open)} to {formatHourAmPm(store.shop.close)}. {formatStatusText(store.status)}.
              </p>
            )}
            <label class="day">
              <span>For</span>
              <select value={store.day} onChange={(e) => actions.setDay(e.currentTarget.value)} aria-label="Day to collect">
                {store.days.map((d) => <option key={d.key} value={d.key}>{d.name} {d.num}</option>)}
              </select>
            </label>
          </header>

          {showAll && (
            <AllPostersSheet
              store={store}
              W={W}
              H={stageH}
              onPick={(idx) => { setShowAll(false); jumpTo(idx, true); }}
              onClose={() => setShowAll(false)}
            />
          )}

          <nav class="bar" aria-label="Posters">
            <button class="everything" aria-pressed={showAll} onClick={() => setShowAll(!showAll)}>All</button>
            <div class="patches" ref={patchesRef}>
              {POSTERS.map((poster, idx) => {
                const prod = store.productsMap[poster.id];
                if (!prod) return null;
                const qty = store.basket[poster.id] ?? 0;
                const refused = Boolean(posterBlockReason(prod, store, findNextDayForProduct));
                return (
                  <button
                    key={poster.id}
                    class={`patch${qty ? " is-taken" : ""}${refused ? " is-refused" : ""}`}
                    aria-current={idx === activeIdx && !showAll ? "true" : undefined}
                    onClick={() => { setShowAll(false); jumpTo(idx); }}
                    aria-label={`${prod.name}${qty ? `, ${qty} taken` : ""}`}
                    style={{ "--flood": poster.flood, "--ink": DARK_FLOODS.has(poster.flood) ? PALETTE.white : PALETTE.black, "--i": idx }}
                  >
                    <i />
                    {qty > 0 && <b>{qty}</b>}
                  </button>
                );
              })}
            </div>
            <button class="order" onClick={() => { setShowAll(false); actions.setStep("details"); }} disabled={!summary.n}>
              {summary.n ? <>Order <span>{formatMoney(summary.cents, store.shop.currency)}</span></> : "Order"}
            </button>
          </nav>

          {inDetails && (
            <PosterOrderSheet
              store={store}
              W={W}
              H={viewH}
              onBack={(idx) => {
                actions.setStep("pick");
                if (idx != null) requestAnimationFrame(() => jumpTo(idx, true));
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
