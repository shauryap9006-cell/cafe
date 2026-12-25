import { api } from "../../lib/api.js";

export function SettingsTab({ draft, overview, busy, onChange, onRunAction }) {
  const fields = [
    ["name", "Bakery name", "text", ""],
    ["tagline", "Tagline", "text", ""],
    ["street", "Street address", "text", "142 Alder Lane"],
    ["phone", "Phone", "text", "555-0100"],
    ["email", "Email", "email", "hello@osgood.local"],
    ["currency", "Currency (ISO)", "text", ""],
    ["cutoff", "Cutoff (min/day)", "number", ""],
    ["kitchen", "Kitchen note", "text", ""],
    ["holidaysText", "Holiday dates", "text", "2026-12-25, 2027-01-01"],
  ];

  return (
    <section style={{ maxWidth: "700px" }}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const holidays = draft.holidaysText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
          const cutoffNum = Number(draft.cutoff);
          onRunAction(
            () =>
              api.admin.updateSettings({
                name: draft.name,
                tagline: draft.tagline,
                street: draft.street,
                phone: draft.phone,
                email: draft.email,
                kitchen: draft.kitchen,
                currency: draft.currency,
                cutoff: Number.isFinite(cutoffNum) ? cutoffNum : overview.settings.cutoff_min,
                holidays,
              }),
            "Shop pad updated.",
          );
        }}
      >
        <div class="ruled-box">
          <div class="slip-band">
            <span class="band-main">SHOP DETAILS</span>
            <span class="band-pay">LIVE CONFIG</span>
          </div>
          {fields.map(([key, label, type, placeholder]) => (
            <div key={key} class="ruled-field">
              <label>{label}</label>
              <input
                type={type}
                maxLength={key === "currency" ? 3 : undefined}
                min={type === "number" ? "0" : undefined}
                max={type === "number" ? "1439" : undefined}
                value={draft[key]}
                placeholder={placeholder}
                onInput={(e) => onChange({ ...draft, [key]: e.currentTarget.value })}
              />
            </div>
          ))}
        </div>
        <div style={{ marginTop: "12px" }}>
          <button class="ruled-submit" disabled={busy}>Save shop details</button>
        </div>
      </form>
    </section>
  );
}
