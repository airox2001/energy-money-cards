/* Energy Money Cards — live solar savings and grid cost bars for Home Assistant
 * solar-savings-card: how much the solar system is saving, ticking every second
 * grid-cost-card:     how much the grid (any supplier) is costing, ticking every second
 * Both are configured from the visual editor: entities, price per kWh from your bill, supplier name, currency.
 */
const EMC_VERSION = "1.0.2";

const EMC_I18N = {
  en: {
    savings_name: "Solar savings", cost_name: (g) => `${g} cost`, grid_default: "Grid",
    on_solar: (r) => `Solar · +${r}/h`, waiting: "Solar · waiting for load", house_on: (g, r) => `House on ${g} · spending ${r}/h`,
    grid_idle: (g) => `${g} not in use`, grid_spending: (r) => `Spending ${r}/h now`,
    today: "today", total: "total", not_found: "Entity not found",
    f: { name: "Name", power: "Live power sensor (W)", grid_power: "Grid power sensor (W) — stops savings while the house is on the grid",
      price: "Price per kWh (from your bill)", price_entity: "…or a price entity (overrides the number)", total: "Money total entity (optional)",
      energy: "Energy counter (kWh) — used when no money total is set", grid_name: "Grid / supplier name", currency: "Currency symbol",
      period: "Period label", language: "Language", threshold_w: "Minimum power (W)", icon: "Icon",
      details: "Second row: list of {name, entity} money totals (e.g. Today, Month, Year)" },
  },
  it: {
    savings_name: "Risparmio fotovoltaico", cost_name: (g) => `Costo ${g}`, grid_default: "Rete",
    on_solar: (r) => `Fotovoltaico · +${r}/h`, waiting: "Fotovoltaico · in attesa di consumi", house_on: (g, r) => `Casa su ${g} · spesa ${r}/h`,
    grid_idle: (g) => `${g} non in uso`, grid_spending: (r) => `Spesa adesso ${r}/h`,
    today: "oggi", total: "totale", not_found: "Entità non trovata",
    f: { name: "Nome", power: "Sensore potenza in tempo reale (W)", grid_power: "Sensore potenza rete (W) — ferma il risparmio quando la casa è sulla rete",
      price: "Prezzo al kWh (dalla bolletta)", price_entity: "…oppure un'entità con il prezzo (vince sul numero)", total: "Entità con il totale in denaro (facoltativa)",
      energy: "Contatore energia (kWh) — usato se manca il totale in denaro", grid_name: "Nome della rete / fornitore", currency: "Simbolo valuta",
      period: "Etichetta periodo", language: "Lingua", threshold_w: "Potenza minima (W)", icon: "Icona",
      details: "Seconda riga: elenco di {name, entity} con i totali in denaro (es. Oggi, Mese, Anno)" },
  },
};

const emcOwn = (t, k) => typeof k === "string" && Object.prototype.hasOwnProperty.call(t, k);
const emcEsc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);

class EnergyMoneyCard extends HTMLElement {
  static _mode = "savings";

  setConfig(config) {
    const mode = this.constructor._mode;
    const lg = config.language || config.lang;
    const lang = emcOwn(EMC_I18N, lg) ? lg : "en";
    this._L = EMC_I18N[lang];
    if (!config.power) throw new Error("'power' is required");
    const grid_name = config.grid_name || this._L.grid_default;
    this._c = {
      currency: "€", step_kwh: 0.1, threshold_w: 15, price: 0,
      icon: mode === "savings" ? "mdi:piggy-bank" : "mdi:transmission-tower",
      name: mode === "savings" ? this._L.savings_name : this._L.cost_name(grid_name),
      ...config, grid_name,
    };
    this._mode = mode;
    this._base = undefined; this._shown = undefined; this._extra = 0;
    this._built = false;
  }

  static getConfigElement() { return document.createElement("energy-money-card-editor"); }
  getCardSize() { return 2; }
  getGridOptions() { return { columns: "full", rows: "auto" }; }

  connectedCallback() { this._last = Date.now(); this._timer = setInterval(() => this._tick(), 1000); }
  disconnectedCallback() { clearInterval(this._timer); }

  set hass(h) { this._h = h; if (!this._built) this._build(); if (this._nf()) return; this._sync(); }

  _nf() { // main entity missing: say so inside the card, recover by itself when it appears
    const id = this._c.power, miss = !(this._h && this._h.states && this._h.states[id]);
    const card = this.shadowRoot.getElementById("card"), inn = card.querySelector(".in");
    let m = this.shadowRoot.getElementById("nf");
    if (miss) {
      if (!m) {
        m = document.createElement("div"); m.id = "nf";
        m.style.cssText = "position:relative;z-index:2;padding:2.9cqw 3.7cqw;color:#ffb3c1;font:600 2.9cqw var(--primary-font-family, Roboto, sans-serif);overflow-wrap:anywhere";
        card.insertBefore(m, inn);
      }
      m.textContent = `${this._L.not_found}: ${id}`;
      inn.style.display = "none"; card.classList.add("red");
    } else if (m) { m.remove(); inn.style.display = ""; card.classList.remove("red"); }
    return miss;
  }

  _n(id) { const s = id && this._h && this._h.states[id]; if (!s) return null; const v = parseFloat(s.state); return isNaN(v) ? null : v; }
  _price() { const e = this._c.price_entity ? this._n(this._c.price_entity) : null; return Math.max(0, e !== null ? e : (parseFloat(this._c.price) || 0)); }
  _pw() { return Math.max(0, this._n(this._c.power) || 0); }
  _onGrid() { return !!this._c.grid_power && (this._n(this._c.grid_power) || 0) >= this._c.threshold_w; }
  _active() { return this._mode === "savings" ? (!this._onGrid() && this._pw() >= this._c.threshold_w) : this._pw() >= this._c.threshold_w; }
  _rate() { // money per second right now
    if (this._mode === "savings" && this._onGrid()) return 0;
    return this._pw() / 1000 * this._price() / 3600;
  }
  _cap() { return this._c.step_kwh * this._price(); }
  _source() { // [money value, entity it comes from]
    const c = this._c;
    if (c.total) return [this._n(c.total), c.total];
    if (c.energy) { const e = this._n(c.energy); return [e === null ? null : e * this._price(), c.energy]; }
    return [0, null];
  }

  _sync() {
    const [base, src] = this._source();
    if (base === null) return;
    if (this._base === undefined) {
      this._base = base;
      const s = src && this._h.states[src];
      const sec = s ? Math.max(0, (Date.now() - Date.parse(s.last_changed)) / 1000) : 0;
      this._extra = Math.min(this._cap(), this._rate() * sec);
      this._shown = base + this._extra;
    } else if (Math.abs(base - this._base) > 1e-9) {
      this._extra = 0;
      if (base < this._base) this._shown = base; // daily reset or manual reset
      this._base = base;
    }
    this._render();
  }

  _tick() {
    if (!this._built || this._base === undefined || this.shadowRoot.getElementById("nf")) return;
    const now = Date.now(), dt = Math.min(5, (now - this._last) / 1000);
    this._last = now;
    this._extra = Math.min(this._cap(), this._extra + this._rate() * dt);
    this._render();
  }

  _fmt(v, d) { const t = v.toFixed(d); return this._L === EMC_I18N.it ? t.replace(".", ",") : t; }
  _money(v) { return `${this._fmt(v, 2)} ${this._c.currency}`; }

  _render() {
    if (!this._built || this._base === undefined) return;
    const c = this._c, L = this._L, $ = (id) => this.shadowRoot.getElementById(id);
    const val = Math.max(this._shown || 0, this._base + this._extra);
    this._shown = val;
    const txt = this._fmt(val, 5), i = txt.length - 3;
    $("big").textContent = txt.slice(0, i); $("small").textContent = txt.slice(i); $("cur").textContent = c.currency;
    const p = this._price(), act = this._active();
    let st, red;
    if (this._mode === "savings") {
      const g = this._onGrid();
      red = g;
      st = g ? L.house_on(c.grid_name, this._money((this._n(c.grid_power) || 0) / 1000 * p))
        : (act ? L.on_solar(this._money(this._pw() / 1000 * p)) : L.waiting);
    } else {
      red = !act; // green only while the grid is the source in use
      st = act ? L.grid_spending(this._money(this._pw() / 1000 * p)) : L.grid_idle(c.grid_name);
    }
    $("st").textContent = st;
    $("card").classList.toggle("red", red);
    const kwh = c.energy ? this._n(c.energy) : null;
    const per = c.period ? ` ${c.period}` : "";
    $("kwh").textContent = kwh === null ? "" : `${this._fmt(kwh, 1)} kWh${per} · `;
    $("pr").textContent = `${this._fmt(p, 4)} ${c.currency}/kWh`;
    const det = Array.isArray(c.details) ? c.details : [];
    const box = $("det");
    box.classList.toggle("on", det.length > 0);
    if (box.childElementCount !== det.length) {
      box.innerHTML = det.map((d, k) => `<div class="d"><span class="dl">${emcEsc(d.name)}</span><span class="dv" id="d${k}"></span></div>`).join("");
    }
    det.forEach((d, k) => {
      const v = this._n(d.entity), el = $(`d${k}`);
      if (el) el.textContent = v === null ? "—" : this._money(v + (d.live === false ? 0 : this._extra));
    });
  }

  _build() {
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    const c = this._c;
    this.shadowRoot.innerHTML = `
<style>
  :host { display:block; container-type:inline-size; --g:#2EE86C; --g2:#9df5bd; --r:#ff3b5c; --r2:#ffb3c1; }
  @keyframes ruota { from { transform: translate(-50%,-50%) rotate(0deg); } to { transform: translate(-50%,-50%) rotate(360deg); } }
  .frame { position:relative; overflow:hidden; border-radius:4.5cqw; box-shadow:0 0 4cqw #2EE86C88; cursor:pointer; isolation:isolate; }
  .frame.red { box-shadow:0 0 4cqw #ff3b5c88; }
  .frame::before { content:''; position:absolute; z-index:0; top:50%; left:50%; width:340%; aspect-ratio:1;
    background:conic-gradient(from 0deg, transparent 0deg, #2EE86C44 15deg, var(--g) 45deg, #ffffff 60deg, var(--g) 75deg, #2EE86C44 105deg, transparent 140deg, transparent 360deg);
    filter:blur(2px); animation:ruota 4s linear infinite; }
  .frame.red::before { background:conic-gradient(from 0deg, transparent 0deg, #ff3b5c44 15deg, var(--r) 45deg, #ffffff 60deg, var(--r) 75deg, #ff3b5c44 105deg, transparent 140deg, transparent 360deg); }
  .frame::after { content:''; position:absolute; z-index:1; inset:0.82cqw; border-radius:3.7cqw; background:rgba(12,14,34,0.94); }
  .in { position:relative; z-index:2; display:flex; align-items:center; gap:2.9cqw; padding:2.9cqw 3.7cqw; color:#fff; font-family:var(--primary-font-family, Roboto, sans-serif); line-height:1.2; }
  .ic { flex:none; width:9cqw; height:9cqw; border-radius:50%; display:flex; align-items:center; justify-content:center; background:#2EE86C26; color:var(--g); --mdc-icon-size:5.3cqw; }
  .red .ic { background:#ff3b5c26; color:var(--r); }
  .tx { flex:1; min-width:0; }
  .nm { font-weight:600; font-size:2.9cqw; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .st { font-size:2.45cqw; color:var(--g2); margin-top:.4cqw; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .red .st { color:var(--r2); }
  .vv { text-align:right; white-space:nowrap; color:var(--g2); font-weight:600; font-variant-numeric:tabular-nums; }
  .red .vv { color:#ffffff; }
  #big { font-size:5.3cqw; } #small { font-size:3.06cqw; opacity:.7; } #cur { font-size:3.7cqw; margin-left:.6cqw; }
  .sb { font-size:2.25cqw; opacity:.7; margin-top:.4cqw; }
  .det { position:relative; z-index:2; display:none; grid-auto-flow:column; grid-auto-columns:1fr; gap:1.6cqw; padding:0 3.7cqw 2.8cqw 15.6cqw; margin-top:-.8cqw; }
  .det.on { display:grid; }
  .d { display:flex; justify-content:space-between; align-items:baseline; gap:1cqw; padding:1cqw 1.8cqw; border-radius:2.2cqw; background:rgba(255,255,255,.06); white-space:nowrap; min-width:0; }
  .dl { font-size:2cqw; letter-spacing:.06em; text-transform:uppercase; opacity:.7; color:#fff; }
  .dv { font-size:2.6cqw; font-weight:600; color:var(--g2); font-variant-numeric:tabular-nums; }
  .red .dv { color:#ffffff; }
</style>
<div class="frame" id="card"><div class="in">
  <div class="ic"><ha-icon icon="${emcEsc(c.icon)}"></ha-icon></div>
  <div class="tx"><div class="nm">${emcEsc(c.name)}</div><div class="st" id="st"></div></div>
  <div><div class="vv"><span id="big">—</span><span id="small"></span><span id="cur"></span></div>
  <div class="sb vv"><span id="kwh"></span><span id="pr"></span></div></div>
</div><div class="det" id="det"></div></div>`;
    this.shadowRoot.getElementById("card").addEventListener("click", () => {
      const id = this._c.more_info || this._c.total || this._c.energy || this._c.power;
      const ev = new Event("hass-more-info", { bubbles: true, composed: true });
      ev.detail = { entityId: id };
      this.dispatchEvent(ev);
    });
    this._built = true;
  }
}

const emcFirstW = (h) => Object.keys((h && h.states) || {}).find((id) => id.startsWith("sensor.") && h.states[id].attributes.unit_of_measurement === "W") || "";

class SolarSavingsCard extends EnergyMoneyCard {
  static _mode = "savings";
  static getStubConfig(h) { return { power: emcFirstW(h) }; }
}
class GridCostCard extends EnergyMoneyCard {
  static _mode = "cost";
  static getStubConfig(h) { return { power: emcFirstW(h) }; }
}

// Visual editor: everything (entities, price from your bill, supplier name, currency) is set from the card settings
class EnergyMoneyCardEditor extends HTMLElement {
  setConfig(config) { this._config = { ...config }; this._render(); }
  set hass(h) { this._hass = h; if (this._form) this._form.hass = h; }
  _render() {
    const lg = this._config.language || this._config.lang, L = emcOwn(EMC_I18N, lg) ? EMC_I18N[lg] : EMC_I18N.en, f = L.f;
    const ent = (d) => ({ entity: d ? { domain: d } : {} });
    const schema = [
      { name: "name", selector: { text: {} } },
      { name: "power", required: true, selector: ent("sensor") },
      { name: "grid_power", selector: ent("sensor") },
      { name: "price", selector: { number: { min: 0, max: 5, step: 0.0001, mode: "box" } } },
      { name: "price_entity", selector: ent() },
      { name: "total", selector: ent() },
      { name: "energy", selector: ent("sensor") },
      { name: "grid_name", selector: { text: {} } },
      { name: "currency", selector: { text: {} } },
      { name: "period", selector: { text: {} } },
      { name: "language", selector: { select: { mode: "dropdown", options: [{ value: "en", label: "English" }, { value: "it", label: "Italiano" }] } } },
      { name: "threshold_w", selector: { number: { min: 0, max: 1000, step: 1, mode: "box" } } },
      { name: "icon", selector: { icon: {} } },
      { name: "details", selector: { object: {} } },
    ];
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.addEventListener("value-changed", (ev) => {
        this._config = ev.detail.value;
        this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: this._config }, bubbles: true, composed: true }));
        this._render();
      });
      this.appendChild(this._form);
    }
    this._form.schema = schema;
    this._form.data = this._config;
    this._form.computeLabel = (s) => f[s.name] || s.name;
    if (this._hass) this._form.hass = this._hass;
  }
}

if (!customElements.get("energy-money-card-editor")) customElements.define("energy-money-card-editor", EnergyMoneyCardEditor);
window.customCards = window.customCards || [];
for (const [tag, cls, name, desc] of [
  ["solar-savings-card", SolarSavingsCard, "Solar Savings Card", "Live solar savings in money, ticking every second"],
  ["grid-cost-card", GridCostCard, "Grid Cost Card", "Live grid cost in money (any supplier), ticking every second"],
]) {
  if (!customElements.get(tag)) { customElements.define(tag, cls); window.customCards.push({ type: tag, name, description: desc, preview: true }); }
}
console.info(`%c ENERGY-MONEY-CARDS %c ${EMC_VERSION} `, "background:#2EE86C;color:#000", "background:#ff3b5c;color:#fff");
