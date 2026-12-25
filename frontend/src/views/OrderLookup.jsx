import { useState } from "preact/hooks";
import { api } from "../lib/api.js";
import { getOrderPermissions } from "../lib/format.js";
import { actions } from "../store.js";
import { SlipDocket, SlipFilters } from "./admin/slipHelpers.jsx";
import "./admin-slip.css";

export function OrderLookupView({ store, onGo }) {
  const [code, setCode] = useState(store.order?.no || "");
  const [phone, setPhone] = useState(store.phone || "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const found = store.order || null;

  async function onSubmit(e) {
    e.preventDefault();
    setErr("");
    setMsg("");
    setBusy(true);
    try {
      const res = await api.lookupOrder(code.trim(), phone.trim());
      // Clear previous order's lookupToken on a fresh phone lookup
      actions.setFoundOrder(res.order, phone.trim(), false);
    } catch (error) {
      setErr(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel() {
    if (!found) return;
    setErr("");
    setMsg("");
    setBusy(true);
    try {
      await actions.cancelOrder(found, phone.trim() || found.phone);
      setMsg("Order cancelled. Everything is back on the trays.");
    } catch (error) {
      setErr(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRestore() {
    if (!found) return;
    setErr("");
    setMsg("");
    setBusy(true);
    try {
      await actions.restoreOrder(found, phone.trim() || found.phone);
      setMsg("Order restored and reserved again.");
    } catch (error) {
      setErr(error.message);
    } finally {
      setBusy(false);
    }
  }

  const { canChange, canRestore } = getOrderPermissions(found);
  const dayObj = found ? store.days.find((d) => d.key === found.day) : null;
  const dayText = dayObj ? `${dayObj.short} ${dayObj.num}` : found?.day || "";

  return (
    <main class="view-admin-slip">
      <SlipFilters />
      <div class="pad-wrap is-lookup">
        <div class="sheet-under" />
        <div class="sheet-top">
          <header class="pad-head" style={{ gridTemplateColumns: "1fr auto" }}>
            <div class="pad-brand">
              <h1>Find your slip</h1>
              <small>CHECK LIVE STATUS · EDIT · CANCEL</small>
            </div>
            <div class="pad-cell">
              <b>PRE-ORDER PAD</b>
              <span>Counter lookup</span>
            </div>
          </header>

          <form style={{ marginTop: "18px" }} onSubmit={onSubmit} noValidate>
            <div class="ruled-box">
              <div class="slip-band">
                <span class="band-main">ORDER LOOKUP</span>
                <span class="band-pay">SLIP NO. + PHONE</span>
              </div>
              <div class="lookup-grid">
                <div class="ruled-field" style={{ gridTemplateColumns: "110px 1fr" }}>
                  <label htmlFor="lookup-code">Order no.</label>
                  <input
                    id="lookup-code"
                    value={code}
                    placeholder="e.g. 542"
                    onInput={(e) => setCode(e.currentTarget.value)}
                    required
                  />
                </div>
                <div class="ruled-field" style={{ gridTemplateColumns: "90px 1fr" }}>
                  <label htmlFor="lookup-phone">Phone</label>
                  <input
                    id="lookup-phone"
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    placeholder="Number on slip"
                    onInput={(e) => setPhone(e.currentTarget.value)}
                    required
                  />
                </div>
              </div>
            </div>

            {err && <p class="slip-note" role="alert">{err}</p>}
            {msg && <p class="slip-ok" role="status">{msg}</p>}

            <div style={{ marginTop: "12px", display: "flex", gap: "10px", flexWrap: "wrap" }}>
              <button class="ruled-submit" style={{ maxWidth: "240px" }} disabled={busy}>
                {busy ? "Checking pad…" : "Find order"}
              </button>
              <button type="button" class="s-btn" onClick={() => onGo("trays")}>
                Browse trays
              </button>
              <button type="button" class="s-btn" onClick={() => onGo("posters")}>
                Browse posters
              </button>
            </div>
          </form>

          {found && (
            <div style={{ marginTop: "22px" }}>
              <SlipDocket
                order={found}
                dayText={dayText}
                currency={store.shop.currency}
                actionsSlot={
                  <>
                    {canChange && (
                      <>
                        <button
                          type="button"
                          class="s-btn is-solid"
                          onClick={() => {
                            actions.startEditOrder(found);
                            onGo("trays");
                          }}
                        >
                          Edit on Trays
                        </button>
                        <button
                          type="button"
                          class="s-btn"
                          onClick={() => {
                            actions.startEditOrder(found);
                            onGo("posters");
                          }}
                        >
                          Edit on Posters
                        </button>
                        <button
                          type="button"
                          class="s-btn is-red"
                          disabled={busy}
                          onClick={handleCancel}
                        >
                          Cancel slip
                        </button>
                      </>
                    )}
                    {canRestore && (
                      <button
                        type="button"
                        class="s-btn is-solid"
                        disabled={busy}
                        onClick={handleRestore}
                      >
                        Restore slip
                      </button>
                    )}
                  </>
                }
              />
            </div>
          )}

          <footer class="pad-foot">
            <span>Changes and cancellations close at the daily cutoff before pickup.</span>
            <span>Pay when you collect at the counter.</span>
          </footer>
        </div>
      </div>
    </main>
  );
}
