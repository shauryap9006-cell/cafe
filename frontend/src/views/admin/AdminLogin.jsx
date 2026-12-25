import { SlipFilters } from "./slipHelpers.jsx";

export function AdminLogin({ email, password, loginError, busy, onEmail, onPassword, onSubmit }) {
  return (
    <div class="view-admin-slip">
      <SlipFilters />
      <div class="pad-wrap is-login">
        <div class="sheet-under" />
        <div class="sheet-top">
          <header class="pad-head" style={{ gridTemplateColumns: "1fr auto" }}>
            <div class="pad-brand">
              <h1>Baker&rsquo;s pad</h1>
              <small>OSGOOD BAKERY · STAFF</small>
            </div>
            <div class="pad-cell">
              <b>STAFF ONLY</b>
              <span>Sign in</span>
            </div>
          </header>

          <form style={{ marginTop: "18px" }} onSubmit={onSubmit}>
            <div class="ruled-box">
              <div class="slip-band">
                <span class="band-main">COUNTER SIGN-IN</span>
                <span class="band-pay">NO. 01</span>
              </div>
              <div class="ruled-field">
                <label htmlFor="admin-email">Email</label>
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onInput={(e) => onEmail(e.currentTarget.value)}
                  placeholder="baker@osgood.local"
                  required
                />
              </div>
              <div class="ruled-field">
                <label htmlFor="admin-pw">Password</label>
                <input
                  id="admin-pw"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onInput={(e) => onPassword(e.currentTarget.value)}
                  placeholder="Enter password"
                  required
                />
              </div>
            </div>
            {loginError && <p class="slip-note" role="alert">{loginError}</p>}
            <div style={{ marginTop: "14px" }}>
              <button class="ruled-submit" disabled={busy}>
                {busy ? "Checking pad…" : "Open the order pad"}
              </button>
            </div>
            {import.meta.env.DEV && (
              <p class="pad-foot" style={{ marginTop: "16px", justifyContent: "flex-start" }}>
                <span>Dev login: <strong>baker@osgood.local</strong> / <strong>osgood-bake-123</strong></span>
              </p>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
