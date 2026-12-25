import { useEffect, useRef, useState } from "preact/hooks";
import { api } from "../lib/api.js";
import { formatMoney } from "../lib/format.js";
import { actions } from "../store.js";
import { AdminLogin } from "./admin/AdminLogin.jsx";
import { BakeSheetTab } from "./admin/BakeSheetTab.jsx";
import { FloorTab } from "./admin/FloorTab.jsx";
import { InventoryTab } from "./admin/InventoryTab.jsx";
import { OrderDocketsTab } from "./admin/OrderDocketsTab.jsx";
import { SettingsTab } from "./admin/SettingsTab.jsx";
import { SlipFilters } from "./admin/slipHelpers.jsx";
import { SlotsTab } from "./admin/SlotsTab.jsx";
import "./admin-slip.css";

export function AdminView() {
  const [authState, setAuthState] = useState("checking");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [tab, setTab] = useState("orders");
  const [dateScope, setDateScope] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [fulfillFilter, setFulfillFilter] = useState("all");
  const [floorSlot, setFloorSlot] = useState(600);
  const [search, setSearch] = useState("");
  const [overview, setOverview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [lastSynced, setLastSynced] = useState("");
  const [newAlert, setNewAlert] = useState(0);
  const prevOrderIds = useRef(null);
  const [settingsDraft, setSettingsDraft] = useState(null);

  async function fetchOverview(targetScope = dateScope, { silent = false } = {}) {
    if (!silent) setError("");
    try {
      const data = await api.admin.overview(targetScope);
      if (prevOrderIds.current) {
        const added = data.orders.filter((o) => !prevOrderIds.current.has(o.no)).length;
        if (added > 0 && silent) setNewAlert((n) => n + added);
      }
      prevOrderIds.current = new Set(data.orders.map((o) => o.no));
      setOverview(data);
      setDateScope(data.date);
      setLastSynced(
        new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
      );
      if (!silent || !settingsDraft) {
        setSettingsDraft({
          name: data.settings.name,
          tagline: data.settings.tagline,
          street: data.settings.street,
          phone: data.settings.phone,
          email: data.settings.email,
          kitchen: data.settings.kitchen_note,
          currency: data.settings.currency,
          cutoff: String(data.settings.cutoff_min),
          holidaysText: (data.settings.holiday_dates || []).join(", "),
        });
      }
      setAuthState("logged_in");
    } catch (err) {
      if (err.status === 401) setAuthState("logged_out");
      else if (!silent) setError(err.message);
    }
  }

  useEffect(() => {
    api.admin
      .me()
      .then((res) => {
        if (res.user) fetchOverview("all");
        else setAuthState("logged_out");
      })
      .catch(() => setAuthState("logged_out"));
  }, []);

  // Poll every 15s only when tab is visible; refresh immediately when returning
  useEffect(() => {
    if (authState !== "logged_in") return;
    const id = setInterval(() => {
      if (!document.hidden) fetchOverview(dateScope, { silent: true });
    }, 15000);
    const onVisible = () => {
      if (!document.hidden) fetchOverview(dateScope, { silent: true });
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [authState, dateScope]);

  async function onLogin(e) {
    e.preventDefault();
    setLoginError("");
    setBusy(true);
    try {
      await api.admin.login(email.trim(), password);
      setPassword("");
      prevOrderIds.current = null;
      await fetchOverview("all");
    } catch (err) {
      setLoginError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function onLogout() {
    await api.admin.logout();
    setOverview(null);
    prevOrderIds.current = null;
    setAuthState("logged_out");
  }

  async function runAction(fn, okText) {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await fn();
      await fetchOverview(dateScope);
      actions.loadMenu(overview?.inventoryDate);
      setNotice(okText);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (authState === "checking") {
    return (
      <div class="view-admin-slip">
        <div class="pad-wrap is-login">
          <div class="sheet-under" />
          <div class="sheet-top" style={{ padding: "28px 24px", textAlign: "center" }}>
            <p class="hand" style={{ fontSize: "26px" }}>Opening the order pad…</p>
          </div>
        </div>
      </div>
    );
  }

  if (authState === "logged_out") {
    return (
      <AdminLogin
        email={email}
        password={password}
        loginError={loginError}
        busy={busy}
        onEmail={setEmail}
        onPassword={setPassword}
        onSubmit={onLogin}
      />
    );
  }

  if (!overview) return null;
  const prodMap = Object.fromEntries(overview.products.map((p) => [p.id, p]));
  const currency = overview.settings.currency || "USD";
  const invDate = overview.inventoryDate || overview.days[0]?.key || "";
  const totalItemsToBake = Object.values(overview.prepTotals).reduce((a, b) => a + b, 0);

  return (
    <div class="view-admin-slip">
      <SlipFilters />
      <div class="pad-wrap">
        <div class="sheet-under" />
        <div class="sheet-top">
          <header class="pad-head">
            <div class="pad-brand">
              <h1>Baker&rsquo;s pad</h1>
              <small>ORDER SLIPS &amp; BAKE SHEET</small>
            </div>
            <div class="pad-cell">
              <b><span class="live-dot" aria-hidden="true" />Live feed</b>
              <span>{lastSynced ? `Synced ${lastSynced}` : "Ready"}</span>
            </div>
            <div class="pad-days" role="group" aria-label="Filter by pickup day">
              <button
                class="day-chip is-all"
                aria-pressed={dateScope === "all"}
                onClick={() => { setNewAlert(0); fetchOverview("all"); }}
              >
                All
                <small>orders</small>
              </button>
              {overview.days.map((d) => (
                <button
                  key={d.key}
                  class="day-chip"
                  aria-pressed={dateScope === d.key}
                  onClick={() => { setNewAlert(0); fetchOverview(d.key); }}
                >
                  {d.short}
                  <small>{d.num}</small>
                </button>
              ))}
            </div>
            <div class="pad-actions">
              <button class="s-btn" onClick={() => { setNewAlert(0); fetchOverview(dateScope); }}>
                Refresh{newAlert > 0 ? ` (${newAlert} new)` : ""}
              </button>
              <button class="s-btn is-red" onClick={onLogout}>Sign out</button>
            </div>
          </header>

          <section class="slip-kpis" aria-label="Order summary">
            <div class="slip-kpi">
              <span>Active ({overview.summary.dineInCount ?? 0} eat-in)</span>
              <strong>{overview.summary.activeOrderCount}</strong>
            </div>
            <div class="slip-kpi">
              <span>Items to bake</span>
              <strong>{totalItemsToBake}</strong>
            </div>
            <div class="slip-kpi">
              <span>Counter value</span>
              <strong>{formatMoney(overview.summary.revenueCents, currency)}</strong>
            </div>
            <div class="slip-kpi is-cancelled">
              <span>Cancelled / Void</span>
              <strong>{overview.summary.cancelledCount}</strong>
            </div>
          </section>

          <nav class="slip-tabs" aria-label="Baker sections">
            {[
              ["orders", `Order Dockets (${overview.orders.length})`],
              ["floor", "Café Floor & Seats"],
              ["prep", "Bake Sheet"],
              ["inventory", `Trays & Stock (${invDate})`],
              ["slots", `Pickup Slots (${invDate})`],
              ["settings", "Shop Details"],
            ].map(([id, label]) => (
              <button key={id} class="slip-tab" aria-pressed={tab === id} onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
          </nav>

          {error && <p class="slip-note" role="alert">{error}</p>}
          {notice && <p class="slip-ok" role="status">{notice}</p>}

          {tab === "orders" && (
            <OrderDocketsTab
              overview={overview}
              dateScope={dateScope}
              currency={currency}
              search={search}
              statusFilter={statusFilter}
              fulfillFilter={fulfillFilter}
              busy={busy}
              onSearch={setSearch}
              onStatusFilter={setStatusFilter}
              onFulfillFilter={setFulfillFilter}
              onRunAction={runAction}
            />
          )}

          {tab === "floor" && (
            <FloorTab
              overview={overview}
              invDate={invDate}
              dateScope={dateScope}
              floorSlot={floorSlot}
              onFloorSlot={setFloorSlot}
              onRunAction={runAction}
            />
          )}

          {tab === "prep" && <BakeSheetTab overview={overview} dateScope={dateScope} />}

          {tab === "inventory" && (
            <InventoryTab
              overview={overview}
              prodMap={prodMap}
              invDate={invDate}
              dateScope={dateScope}
              busy={busy}
              onRunAction={runAction}
            />
          )}

          {tab === "slots" && (
            <SlotsTab
              overview={overview}
              invDate={invDate}
              dateScope={dateScope}
              busy={busy}
              onRunAction={runAction}
            />
          )}

          {tab === "settings" && settingsDraft && (
            <SettingsTab
              draft={settingsDraft}
              overview={overview}
              busy={busy}
              onChange={setSettingsDraft}
              onRunAction={runAction}
            />
          )}

          <footer class="pad-foot">
            <span>Signed in as <strong>{overview.user.name}</strong> ({overview.user.email})</span>
            <span>Auto-refreshes every 15s · {overview.settings.timezone}</span>
          </footer>
        </div>
      </div>
    </div>
  );
}
