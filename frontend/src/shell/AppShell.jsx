import { useCallback, useEffect, useState } from "preact/hooks";
import { formatMoney } from "../lib/format.js";
import { actions, getBasketSummary, useStore } from "../store.js";
import { CafeFloorHost } from "../components/CafeFloorPlan.jsx";
import { Preloader } from "../components/Preloader.jsx";
import { AdminView } from "../views/AdminView.jsx";
import { OrderLookupView } from "../views/OrderLookup.jsx";
import { PostersView } from "../views/PostersView.jsx";
import { ShopInfoView } from "../views/ShopInfo.jsx";
import { TraysView } from "../views/TraysView.jsx";
import "./shell.css";

const VALID_VIEWS = new Set(["trays", "posters", "order", "info", "admin"]);

function readHashView() {
  const h = location.hash.slice(1).toLowerCase();
  return VALID_VIEWS.has(h) ? h : "trays";
}

export function AppShell() {
  const store = useStore();
  const [view, setView] = useState(readHashView);
  const [trayDrawerSignal, setTrayDrawerSignal] = useState(0);
  const [preloaderDone, setPreloaderDone] = useState(false);
  const handlePreloaderDone = useCallback(() => setPreloaderDone(true), []);

  useEffect(() => {
    actions.loadMenu();
    const onHash = () => setView(readHashView());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const go = (next) => {
    if (next !== view) {
      location.hash = next;
      setView(next);
    }
  };

  const summary = getBasketSummary(store);
  const showBag = summary.n > 0 && !(store.step === "done" && store.order);
  const openBag = () => {
    if (view === "posters") {
      actions.setStep("details");
      return;
    }
    if (view === "trays") {
      setTrayDrawerSignal((n) => n + 1);
      return;
    }
    go("trays");
    setTrayDrawerSignal((n) => n + 1);
  };

  const locked = view === "posters";

  return (
    <div class={`app-shell${locked ? " is-locked" : ""}`} data-view={view}>
      <header class="store-nav">
        <button class="brand-btn" onClick={() => go("trays")} aria-label={`${store.shop.name} home`}>
          <span class={`brand-dot${store.status?.open ? " is-open" : ""}`} aria-hidden="true" />
          <span class="brand-text">Osgood</span>
        </button>

        <nav class="view-tabs" aria-label="Main navigation">
          <button class="view-tab tab-trays" aria-current={view === "trays" ? "page" : undefined} onClick={() => go("trays")}>
            Trays
          </button>
          <button class="view-tab tab-posters" aria-current={view === "posters" ? "page" : undefined} onClick={() => go("posters")}>
            Posters
          </button>
          <button class="view-tab" aria-current={view === "order" ? "page" : undefined} onClick={() => go("order")}>
            Find order
          </button>
          <button class="view-tab" aria-current={view === "info" ? "page" : undefined} onClick={() => go("info")}>
            Info
          </button>
        </nav>

        <div class="nav-right">
          <button class="nav-staff" aria-current={view === "admin" ? "page" : undefined} onClick={() => go("admin")}>
            Baker
          </button>
          {showBag && (
            <button class="nav-bag" onClick={openBag} aria-label={`Open order box: ${summary.n} items`}>
              <span class="bag-count">{summary.n}</span>
              <span class="bag-label">{formatMoney(summary.cents, store.shop.currency)}</span>
            </button>
          )}
        </div>
      </header>

      <div>
        {store.menuStatus === "error" && view !== "admin" && view !== "trays" && (
          <div class="net-banner" role="alert">
            <span>{store.menuError || "Cannot connect to the bakery backend."}</span>
            <button onClick={() => actions.loadMenu(store.day)}>Retry</button>
          </div>
        )}
        {view === "trays" && <TraysView store={store} drawerSignal={trayDrawerSignal} />}
        {view === "posters" && <PostersView store={store} />}
        {view === "order" && <OrderLookupView store={store} onGo={go} />}
        {view === "info" && <ShopInfoView store={store} onGo={go} />}
        {view === "admin" && <AdminView />}
      </div>
      <CafeFloorHost tables={store.tables} allowWarmup={preloaderDone} />
      {!preloaderDone && (
        <Preloader menuStatus={store.menuStatus} view={view} onDone={handlePreloaderDone} />
      )}
    </div>
  );
}
