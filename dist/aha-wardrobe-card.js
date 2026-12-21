/**
 * aha-wardrobe-card — szafa z paskami LED sterowanymi kontaktronami (Shelly RGBW PM, 3 × biały)
 * Rejestracja: aha-wardrobe-card (alias: wardrobe-card)
 *
 * Kontaktrony zapalają/gaszą paski lokalnie na Shelly; HA ustawia tylko jasność.
 * Karta pokazuje front szafy: skrzydła, otwarte sekcje ze świecącymi paskami,
 * ustawiony % i powód (atrybut „powod” sensora jasności) oraz alarm „otwarta za długo”.
 *
 *   - type: custom:aha-wardrobe-card
 *     name: Szafa                               # opcjonalnie
 *     brightness_entity: sensor.szafa_jasnosc   # opcjonalnie (state = %, attr: powod, lux, faza, limit, krzywa)
 *     alarm_minutes: 15                         # opcjonalnie
 *     variant: full | slim                      # opcjonalnie, domyślnie full
 *     sections:                                 # opcjonalnie — domyślnie Shelly „sypialnia”
 *       - { light: light.pietro_sypialnia_0, door: binary_sensor.pietro_shelly_sypialnia_input_0, doors: 1, strips: 1, label: I1 }
 *       - { light: light.pietro_sypialnia_1, door: binary_sensor.pietro_shelly_sypialnia_input_1, doors: 2, strips: 2, label: I2 }
 *       - { light: light.pietro_sypialnia_2, door: binary_sensor.pietro_shelly_sypialnia_input_2, doors: 2, strips: 2, label: I3 }
 *
 * Tap w sekcję → more-info paska, tap w nagłówek → more-info sensora jasności.
 */
(function () {
  'use strict';
  if (customElements.get('aha-wardrobe-card')) return;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const FONT = '-apple-system, system-ui, sans-serif';
  const WARM = '255,214,150';
  const ERR = '226,75,74';

  const DEFAULT_SECTIONS = [
    { light: 'light.pietro_sypialnia_0', door: 'binary_sensor.pietro_shelly_sypialnia_input_0', doors: 1, strips: 1, label: 'I1' },
    { light: 'light.pietro_sypialnia_1', door: 'binary_sensor.pietro_shelly_sypialnia_input_1', doors: 2, strips: 2, label: 'I2' },
    { light: 'light.pietro_sypialnia_2', door: 'binary_sensor.pietro_shelly_sypialnia_input_2', doors: 2, strips: 2, label: 'I3' },
  ];

  const STYLE = `
    :host { display:block; }
    * { box-sizing:border-box; }
    .card { position:relative; overflow:hidden; border-radius:20px; padding:12px 14px 12px; font-family:${FONT};
      background:linear-gradient(150deg,#0b1120 0%,#0d1828 100%); border:1px solid rgba(255,255,255,0.07);
      color:#e8edf5; transition:border-color .4s ease, background .4s ease; }
    .card.on { border-color:rgba(${WARM},0.38); animation:aha-wardrobe-pulse-on 3s ease-in-out infinite; }
    .card.alarm { border-color:rgba(${ERR},0.55); animation:aha-wardrobe-pulse-alarm 2.2s ease-in-out infinite; }
    @keyframes aha-wardrobe-pulse-on { 0%,100% { box-shadow:0 0 0 0 rgba(${WARM},0); } 50% { box-shadow:0 0 0 5px rgba(${WARM},0.18); } }
    @keyframes aha-wardrobe-pulse-alarm { 0%,100% { box-shadow:0 0 0 0 rgba(${ERR},0); } 50% { box-shadow:0 0 0 5px rgba(${ERR},0.18); } }

    .head { display:flex; justify-content:space-between; align-items:flex-start; gap:10px; cursor:pointer; }
    .ttl { font-size:13px; font-weight:600; color:rgba(255,255,255,0.85); }
    .why { font-size:11px; color:rgba(255,255,255,0.55); margin-top:3px; line-height:1.4; }
    .why b { color:#FFD9A0; font-weight:600; }
    .card.alarm .why b.al { color:#FF8A80; }
    .big { font-size:26px; font-weight:600; line-height:1; text-align:right; white-space:nowrap; }
    .big small { font-size:12px; color:rgba(255,255,255,0.45); font-weight:500; }
    .bigl { font-size:9.5px; color:rgba(255,255,255,0.4); text-align:right; margin-top:3px; text-transform:uppercase; letter-spacing:.06em; }

    .front { display:flex; gap:4px; margin-top:12px; height:128px; padding:5px; border-radius:8px;
      background:rgba(255,255,255,0.035); border:1px solid rgba(255,255,255,0.09); }
    .sec { position:relative; display:flex; gap:3px; border-radius:5px; cursor:pointer; transition:transform .15s ease; border:1px solid transparent; }
    .sec:active { transform:scale(0.97); }
    .door { flex:1; border-radius:4px; background:linear-gradient(180deg,#172238,#121b2d); border:1px solid rgba(255,255,255,0.08); position:relative; }
    .door::after { content:''; position:absolute; top:46%; width:2px; height:16px; border-radius:2px; background:rgba(255,255,255,0.22); }
    .door.l::after { right:5px; } .door.r::after { left:5px; }
    .door .led { position:absolute; top:6px; left:50%; transform:translateX(-50%); width:5px; height:5px; border-radius:50%;
      background:rgba(255,217,160,var(--dot,0.35)); }
    .sec.lit-closed .door { background:linear-gradient(180deg,rgba(${WARM},0.16),#121b2d); border-color:rgba(${WARM},0.3); }
    .sec.open { justify-content:space-evenly; padding:6px 0; border-color:rgba(${WARM},0.35);
      background:radial-gradient(ellipse at 50% 50%,rgba(255,206,140,var(--g,0.2)),rgba(255,206,140,0.03) 75%); }
    .sec.open.dark { border-color:rgba(${ERR},0.55); background:rgba(${ERR},0.06); }
    .strip { width:5px; height:100%; border-radius:5px; background:rgba(255,255,255,0.07); transition:opacity .4s ease; }
    .strip.on { background:linear-gradient(180deg,#fff6e6,#ffd9a0); opacity:var(--o);
      box-shadow:0 0 calc(var(--o)*7px) rgba(255,210,140,0.95), 0 0 calc(var(--o)*20px) rgba(255,190,110,0.55); }
    .lbl { position:absolute; bottom:-18px; left:-6px; right:-6px; text-align:center; font-size:9px; font-weight:700; letter-spacing:.06em;
      color:rgba(255,255,255,0.35); white-space:nowrap; text-transform:uppercase; }
    .sec.open .lbl { color:#FFD9A0; }
    .sec.open.dark .lbl, .sec.late .lbl { color:#FF8A80; }

    .chips { display:flex; gap:4px; flex-wrap:wrap; margin-top:26px; }
    .chip { font-size:10px; padding:2px 7px; border-radius:6px; background:rgba(255,255,255,0.05); color:rgba(255,255,255,0.55); }
    .chip.a { background:rgba(${WARM},0.12); color:#FFE2B8; }
    .chip.n { background:rgba(125,140,255,0.14); color:#AEB8FF; }
    .chip.e { background:rgba(${ERR},0.14); color:#FF8A80; }

    /* slim */
    .slim { display:flex; gap:12px; align-items:center; border-radius:16px; padding:14px 16px; font-family:${FONT}; color:#e8edf5;
      background:linear-gradient(150deg,#0b1120 0%,#0d1828 100%); border:0.5px solid rgba(255,255,255,0.08); cursor:pointer;
      transition:border-color .4s ease, transform .15s ease; }
    .slim:active { transform:scale(0.97); }
    .slim.on { border-color:rgba(${WARM},0.45); animation:aha-wardrobe-pulse-on 3s ease-in-out infinite; }
    .slim.alarm { border-color:rgba(${ERR},0.55); animation:aha-wardrobe-pulse-alarm 2.2s ease-in-out infinite; }
    .bar { width:4px; align-self:stretch; border-radius:4px; background:#5F5E5A; transition:background .4s ease; }
    .slim.on .bar { background:#FFD9A0; } .slim.alarm .bar { background:#E24B4A; }
    .sb { flex:1; min-width:0; }
    .sn { font-size:13px; font-weight:600; }
    .badge { display:inline-flex; align-items:center; gap:4px; font-size:10px; font-weight:600; padding:2px 7px; border-radius:99px;
      margin-left:6px; background:rgba(255,255,255,0.06); color:rgba(255,255,255,0.5); vertical-align:2px; }
    .badge i { width:5px; height:5px; border-radius:50%; background:currentColor; }
    .slim.on .badge { background:rgba(${WARM},0.14); color:#FFD9A0; }
    .slim.on .badge i, .slim.alarm .badge i { animation:aha-wardrobe-blink 1.6s ease-in-out infinite; }
    .slim.alarm .badge { background:rgba(${ERR},0.16); color:#FF8A80; }
    @keyframes aha-wardrobe-blink { 0%,100% { opacity:1; } 50% { opacity:.3; } }
    .slim .chips { margin-top:6px; }
    .ms { display:flex; gap:4px; height:34px; align-items:stretch; }
    .ms .strip { width:3px; }
    .ms .gap { width:5px; }
    .right { text-align:right; min-width:46px; }
    .rv { font-size:20px; font-weight:600; }
    .rl { font-size:10px; color:rgba(255,255,255,0.45); }

    @media (prefers-reduced-motion: reduce) { .card, .slim, .badge i { animation:none !important; } }
  `;

  class AhaWardrobeCard extends HTMLElement {
    setConfig(config) {
      const c = config || {};
      const sections = (c.sections && c.sections.length ? c.sections : DEFAULT_SECTIONS).map((s, i) => ({
        light: s.light, door: s.door || null,
        doors: Math.max(1, +s.doors || 1), strips: Math.max(1, +s.strips || 1),
        label: s.label || `I${i + 1}`,
      }));
      if (sections.some(s => !s.light)) throw new Error('aha-wardrobe-card: każda sekcja wymaga „light”');
      this._config = {
        name: c.name || 'Szafa',
        brightness_entity: c.brightness_entity || 'sensor.szafa_jasnosc',
        alarm_minutes: +c.alarm_minutes || 15,
        variant: c.variant === 'slim' ? 'slim' : 'full',
        sections,
      };
      this._sig = null;
      if (!this.shadowRoot) {
        this.attachShadow({ mode: 'open' });
        this.shadowRoot.addEventListener('click', e => {
          const el = e.composedPath().find(n => n.dataset && n.dataset.e);
          if (el) this.dispatchEvent(new CustomEvent('hass-more-info', { bubbles: true, composed: true, detail: { entityId: el.dataset.e } }));
        });
      }
      this._render();
    }

    set hass(h) { this._hass = h; this._render(); }
    getCardSize() { return this._config && this._config.variant === 'slim' ? 1 : 4; }
    getGridOptions() { return this._config && this._config.variant === 'slim' ? { columns: 12, rows: 1 } : { columns: 'full' }; }
    static getStubConfig() { return { name: 'Szafa' }; }

    connectedCallback() { this._tick = setInterval(() => { this._sig = null; this._render(); }, 30000); }
    disconnectedCallback() { clearInterval(this._tick); }

    _state() {
      const h = this._hass, c = this._config;
      const now = Date.now();
      const secs = c.sections.map(s => {
        const l = h.states[s.light], d = s.door ? h.states[s.door] : null;
        const lightOn = l && l.state === 'on';
        const bri = lightOn ? Math.round(((l.attributes.brightness ?? 255) / 255) * 100) : 0;
        const open = d ? d.state === 'on' : lightOn;
        const openMin = open && d ? Math.floor((now - new Date(d.last_changed).getTime()) / 60000) : 0;
        const late = open && openMin >= c.alarm_minutes;
        return { ...s, lightOn, bri, open, openMin, late, dark: open && !lightOn, missing: !l };
      });
      const b = h.states[c.brightness_entity];
      const pct = b && !isNaN(parseFloat(b.state)) ? Math.round(parseFloat(b.state)) : null;
      const a = (b && b.attributes) || {};
      return { secs, pct, attr: a, hasB: !!b };
    }

    _render() {
      if (!this._config || !this._hass || !this.shadowRoot) return;
      const st = this._state();
      const sig = JSON.stringify(st);
      if (sig === this._sig) return;
      this._sig = sig;
      const html = this._config.variant === 'slim' ? this._slim(st) : this._full(st);
      this.shadowRoot.innerHTML = `<style>${STYLE}</style>${html}`;
    }

    _why(st) {
      const a = st.attr, late = st.secs.filter(s => s.late || s.dark);
      if (late.length) {
        const s = late[0];
        return `<b class="al">${esc(s.label)}: otwarta ${s.openMin} min</b> — ${s.dark ? 'paski zgaszone, zamknij drzwi' : 'zamknij drzwi'}`;
      }
      if (!st.hasB) return 'brak sensora jasności — HA nie ustawia %';
      const lux = a.lux != null ? `<b>${esc(a.lux)} lx</b>` : '—';
      const faza = esc(a.faza || '');
      const lim = a.limit != null && a.krzywa != null && +a.limit < +a.krzywa;
      return `Biuro ${lux}${a.lux_zamrozony === true || a.lux_zamrozony === 'True' ? ' (sprzed otwarcia)' : ''}, ${faza}` +
        (lim ? ` → limit <b>${esc(a.limit)}%</b>` : ` → <b>${st.pct ?? '—'}%</b>`);
    }

    _chips(st) {
      const a = st.attr, out = [];
      const f = String(a.faza || '');
      if (f) out.push(`<span class="chip ${/noc|nocny/.test(f) ? 'n' : 'a'}">${esc(f)}</span>`);
      if (a.lux != null) out.push(`<span class="chip">biuro ${esc(a.lux)} lx</span>`);
      const total = st.secs.reduce((n, s) => n + s.strips, 0);
      const lit = st.secs.reduce((n, s) => n + (s.lightOn ? s.strips : 0), 0);
      out.push(`<span class="chip${lit ? ' a' : ''}">świeci: ${lit} z ${total}</span>`);
      if (st.secs.some(s => s.late || s.dark)) out.push(`<span class="chip e">otwarta za długo</span>`);
      if (st.secs.some(s => s.missing)) out.push(`<span class="chip e">brak encji</span>`);
      return out.join('');
    }

    _strips(n, on, bri) {
      const o = Math.max(0.28, bri / 100).toFixed(2);
      return Array.from({ length: n }, () => `<div class="strip${on ? ' on' : ''}" style="--o:${o}"></div>`).join('');
    }

    _full(st) {
      const c = this._config;
      const any = st.secs.some(s => s.lightOn), alarm = st.secs.some(s => s.late || s.dark);
      const dot = st.pct == null ? 0.35 : (0.2 + 0.6 * st.pct / 100).toFixed(2);
      const front = st.secs.map(s => {
        let body, cls = '', lbl = esc(s.label);
        if (s.open) {
          cls = 'open' + (s.dark ? ' dark' : '') + (s.late ? ' late' : '');
          body = this._strips(s.strips, s.lightOn, s.bri);
          lbl += s.dark ? ' · zgaszona' : (s.openMin >= 1 ? ` · ${s.openMin} min` : ' · otwarta');
        } else {
          if (s.lightOn) { cls = 'lit-closed'; lbl += ' · świeci'; }
          body = Array.from({ length: s.doors }, (_, i) =>
            `<div class="door ${s.doors === 2 && i === 1 ? 'r' : 'l'}"><div class="led"></div></div>`).join('');
        }
        const g = s.lightOn ? (0.08 + 0.17 * s.bri / 100).toFixed(2) : 0;
        return `<div class="sec ${cls}" style="flex:${s.doors};--g:${g}" data-e="${esc(s.light)}">${body}<div class="lbl">${lbl}</div></div>`;
      }).join('');
      return `<div class="card${alarm ? ' alarm' : (any ? ' on' : '')}" style="--dot:${dot}">
        <div class="head" data-e="${esc(c.brightness_entity)}">
          <div><div class="ttl">${esc(c.name)}</div><div class="why">${this._why(st)}</div></div>
          <div><div class="big">${st.pct ?? '—'}<small>%</small></div><div class="bigl">ustawione</div></div>
        </div>
        <div class="front">${front}</div>
        <div class="chips">${this._chips(st)}</div>
      </div>`;
    }

    _slim(st) {
      const c = this._config;
      const openS = st.secs.filter(s => s.open);
      const alarm = st.secs.some(s => s.late || s.dark), any = st.secs.some(s => s.lightOn);
      const badge = alarm ? 'otwarta za długo'
        : openS.length ? (openS.length === 1 ? `sekcja ${openS[0].label.replace(/^I/, '')} otwarta` : `${openS.length} sekcje otwarte`)
        : 'zamknięta';
      const mini = st.secs.map((s, i) => (i ? '<div class="gap"></div>' : '') + this._strips(s.strips, s.lightOn, s.bri)).join('');
      const a = st.attr, f = String(a.faza || '');
      const chips = [
        f ? `<span class="chip ${/noc|nocny/.test(f) ? 'n' : 'a'}">${esc(f)}</span>` : '',
        a.lux != null ? `<span class="chip">biuro ${esc(a.lux)} lx</span>` : '',
        a.limit != null && a.krzywa != null && +a.limit < +a.krzywa ? `<span class="chip n">limit ${esc(a.limit)}%</span>` : '',
      ].join('');
      return `<div class="slim${alarm ? ' alarm' : (any ? ' on' : '')}" data-e="${esc(c.brightness_entity)}">
        <div class="bar"></div>
        <div class="sb"><div class="sn">${esc(c.name)}<span class="badge"><i></i>${esc(badge)}</span></div><div class="chips">${chips}</div></div>
        <div class="ms">${mini}</div>
        <div class="right"><div class="rv">${st.pct ?? '—'}%</div><div class="rl">ustawione</div></div>
      </div>`;
    }
  }

  customElements.define('aha-wardrobe-card', AhaWardrobeCard);
  if (!customElements.get('wardrobe-card')) customElements.define('wardrobe-card', class extends AhaWardrobeCard {});
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'aha-wardrobe-card', name: 'AHA Wardrobe', description: 'Szafa z paskami LED na kontaktronach — jasność z HA' });
})();
