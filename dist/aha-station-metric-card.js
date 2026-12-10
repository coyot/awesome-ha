/**
 * aha-station-metric-card — stacja pogodowa „na żywo” w języku kart prognozy.
 * Rejestracja: aha-station-metric-card (alias: station-metric-card)
 *
 *   - type: custom:aha-station-metric-card
 *     prefix: sensor.stacja_pogodowa          # domyślne nazwy encji Ecowitt
 *     metrics: [rain, wind, pressure, humidity, uv]
 *     entities:                                # opcjonalnie — nadpisanie pojedynczych encji
 *       pressure: sensor.inna_stacja_cisnienie
 *
 * Zdanie podsumowania + linia metryk, kafle z kapsułą zakresu i kropką „teraz”.
 * Historia (trend ciśnienia, szczyt UV) z API historii HA, odświeżana co 10 min.
 * Tap na kafel → more-info encji.
 */
(function () {
  'use strict';
  if (customElements.get('aha-station-metric-card')) return;

  const WX = () => window.AHA?.WX_TOKENS || { PRECIP: '#9FD3FF', WIND: '#FFB340' };
  const A = () => window.AHA?.ACCENT || { WORK: '#97C459', INFO: '#85B7EB', HEAT: '#EF9F27', ERROR: '#E24B4A' };

  const SUFFIX = {
    rain_day: 'daily_rain_piezo', rain_rate: 'rain_rate_piezo', rain_24h: '24h_rain_piezo',
    wind: 'wind_speed', gust: 'wind_gust', wind_dir: 'wind_direction', gust_max: 'max_daily_gust',
    pressure: 'relative_pressure', humidity: 'humidity', dewpoint: 'dewpoint', uv: 'uv_index',
  };
  const DIR_FROM = ['z północy', 'z północnego wschodu', 'ze wschodu', 'z południowego wschodu',
    'z południa', 'z południowego zachodu', 'z zachodu', 'z północnego zachodu'];
  const dirFrom = b => b == null ? '' : DIR_FROM[Math.round((((b % 360) + 360) % 360) / 45) % 8];
  const num = v => (v == null || v === '' || isNaN(+v)) ? null : +v;
  const f1 = v => v == null ? '—' : (Math.round(v * 10) / 10).toFixed(1);
  const f0 = v => v == null ? '—' : String(Math.round(v));
  const hm = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const UV_LVL = u => u < 3 ? 'Niski' : u < 6 ? 'Umiarkowany' : u < 8 ? 'Wysoki' : u < 11 ? 'Bardzo wysoki' : 'Ekstremalny';

  class AhaStationMetricCard extends HTMLElement {
    setConfig(config) {
      this._config = { prefix: 'sensor.stacja_pogodowa', metrics: ['rain', 'wind', 'pressure', 'humidity', 'uv'], ...config };
      this._sig = null;
      if (this._hass) this._render();
    }
    getCardSize() { return 6; }
    getGridOptions() { return { columns: 'full' }; }

    _eid(k) { return this._config.entities?.[k] || `${this._config.prefix}_${SUFFIX[k]}`; }
    _v(k) { return num(this._hass?.states[this._eid(k)]?.state); }

    set hass(h) {
      this._hass = h;
      const now = Date.now();
      if (!this._histAt || now - this._histAt > 6e5) { this._histAt = now; this._fetchHistory(); }
      this._render();
    }

    connectedCallback() { this._render(); }
    disconnectedCallback() { /* brak subskrypcji */ }

    async _fetchHistory() {
      const h = this._hass;
      if (!h?.callApi) return;
      const end = new Date(), start = new Date(end.getTime() - 24 * 36e5);
      const ids = [this._eid('pressure'), this._eid('uv')];
      try {
        const res = await h.callApi('GET', `history/period/${start.toISOString()}?filter_entity_id=${ids.join(',')}&end_time=${end.toISOString()}&minimal_response&no_attributes`);
        const by = {};
        (res || []).forEach(arr => { if (arr?.length) by[arr[0].entity_id] = arr; });
        const pts = arr => (arr || []).map(x => ({ t: new Date(x.last_changed || x.lu * 1000).getTime(), v: num(x.state ?? x.s) })).filter(p => p.v != null && !isNaN(p.t));
        this._hist = { pressure: pts(by[ids[0]]), uv: pts(by[ids[1]]) };
        this._sig = null;
        this._render();
      } catch (e) { /* bez historii karta działa dalej */ }
    }

    _pressureTrend() {
      const P = this._hist?.pressure, now = this._v('pressure');
      if (!P?.length || now == null) return null;
      const t3 = Date.now() - 3 * 36e5;
      let ref = null;
      for (const p of P) { if (p.t <= t3) ref = p.v; else break; }
      if (ref == null) ref = P[0].v;
      return now - ref;
    }
    _uvPeak() {
      const U = this._hist?.uv; if (!U?.length) return null;
      const mid = new Date(); mid.setHours(0, 0, 0, 0);
      let best = null;
      U.forEach(p => { if (p.t >= mid.getTime() && (!best || p.v > best.v)) best = p; });
      return best;
    }

    _summary(d) {
      const parts = [];
      if (d.rate > 0) parts.push(d.rate >= 4 ? `leje (${f1(d.rate)} mm/h)` : 'pada');
      if (d.hum != null && d.hum >= 85) parts.push('wilgotno');
      else if (d.hum != null && d.hum <= 35) parts.push('sucho');
      const g = d.gust ?? d.wind;
      if (g != null && g >= 40) parts.push(`wietrznie ${dirFrom(d.dir)}`.trim());
      else if (d.wind != null && d.wind >= 20) parts.push(`wieje ${dirFrom(d.dir)}`.trim());
      if (d.trend != null && d.trend <= -2) parts.push('ciśnienie spada');
      else if (d.trend != null && d.trend >= 2) parts.push('ciśnienie rośnie');
      if (d.uv != null && d.uv >= 6) parts.push('wysokie UV — ochrona');
      if (!parts.length) return 'Spokojnie: bez opadu, słaby wiatr.';
      const s = parts.length === 1 ? parts[0] : parts.slice(0, -1).join(', ') + ' i ' + parts[parts.length - 1];
      return s[0].toUpperCase() + s.slice(1) + '.';
    }

    _render() {
      if (!this._hass || !this._config) return;
      if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
      const d = {
        day: this._v('rain_day'), rate: this._v('rain_rate'), wind: this._v('wind'), gust: this._v('gust'),
        dir: this._v('wind_dir'), gmax: this._v('gust_max'), pres: this._v('pressure'), hum: this._v('humidity'),
        dew: this._v('dewpoint'), uv: this._v('uv'), trend: this._pressureTrend(), peak: this._uvPeak(),
      };
      const sig = JSON.stringify(d) + (this._hist?.pressure?.length || 0);
      if (sig === this._sig) return;
      this._sig = sig;

      const T = WX(), AC = A();
      const M = this._config.metrics;
      const unitW = this._hass.states[this._eid('wind')]?.attributes?.unit_of_measurement || 'km/h';
      const cap = (fill, dot, scale) => `<div class="cap">${fill}${dot != null ? `<div class="dot" style="left:${clamp(dot, 2, 98)}%"></div>` : ''}</div><div class="scale">${scale.map(s => `<span>${s}</span>`).join('')}</div>`;
      const tiles = {
        rain: () => {
          const mx = Math.max(15, Math.ceil((d.day || 0) / 5) * 5);
          const active = d.rate > 0;
          return `<div class="m${active ? ' active' : ''}" data-e="${this._eid('rain_day')}"><div class="n">💧 Opad dziś</div>
            <div class="v">${f1(d.day)}<small>mm</small></div>
            <div class="d">${active ? `Teraz ${f1(d.rate)} mm/h` : 'Teraz nie pada'}</div>
            ${cap(`<div class="f" style="left:0;width:${clamp((d.day || 0) / mx * 100, 0, 100)}%;background:linear-gradient(90deg,${T.PRECIP},#5AB0FF)"></div>`, null, ['0', `${mx} mm`])}</div>`;
        },
        wind: () => {
          const g = d.gust, strong = (g ?? d.wind ?? 0) >= 40;
          return `<div class="m" data-e="${this._eid('wind')}"><div class="n">🌬 Wiatr</div>
            <div class="v">${f0(d.wind)}<small>${unitW}</small></div>
            <div class="d" style="${strong ? `color:${T.WIND}` : ''}">${g != null ? `Porywy ${f0(g)}` : ''}${d.dir != null ? ` · ${dirFrom(d.dir)}` : ''}</div>
            ${cap(`<div class="f" style="left:0;width:${clamp((g ?? d.wind ?? 0), 0, 100)}%;background:linear-gradient(90deg,rgba(255,179,64,.4),${T.WIND})"></div>`, d.wind ?? 0, ['0', d.gmax != null ? `max dziś ${f0(d.gmax)}` : '', '100'])}</div>`;
        },
        pressure: () => {
          const tr = d.trend;
          const txt = tr == null ? 'Trend: brak historii'
            : tr <= -2 ? `↓ ${f0(-tr)} hPa w 3 h — zmiana pogody`
            : tr >= 2 ? `↑ ${f0(tr)} hPa w 3 h — poprawa`
            : `Stabilnie (${tr >= 0 ? '+' : '−'}${f1(Math.abs(tr))} hPa w 3 h)`;
          return `<div class="m" data-e="${this._eid('pressure')}"><div class="n">◎ Ciśnienie</div>
            <div class="v">${f0(d.pres)}<small>hPa</small></div><div class="d">${txt}</div>${this._spark()}</div>`;
        },
        humidity: () => `<div class="m" data-e="${this._eid('humidity')}"><div class="n">💦 Wilgotność</div>
            <div class="v">${f0(d.hum)}<small>%</small></div>
            <div class="d">${d.dew != null ? `Punkt rosy ${f1(d.dew)}°` : ''}</div>
            ${cap(`<div class="f" style="left:40%;width:20%;background:rgba(151,196,89,.45)"></div>`, d.hum, ['0', 'komfort 40–60', '100'])}</div>`,
        uv: () => {
          const u = d.uv ?? 0;
          const peak = d.peak && d.peak.v > u ? ` Szczyt dziś ${f1(d.peak.v)} o ${hm(new Date(d.peak.t))}.` : '';
          return `<div class="m wide" data-e="${this._eid('uv')}"><div><div class="n">☀︎ UV</div><div class="v">${f1(d.uv)}</div></div>
            <div style="flex:1;min-width:0"><div class="d">${UV_LVL(u)}.${u >= 3 ? ' Przyda się ochrona.' : ''}${peak}</div>
            ${cap(`<div class="f" style="left:0;width:100%;background:linear-gradient(90deg,#97C459,#FFD60A 30%,#FF9F0A 55%,#E24B4A 80%,#A86AC2)"></div>`, u / 11 * 100, ['0', '3', '6', '8', '11+'])}</div></div>`;
        },
      };
      const met = [
        d.dew != null ? `Punkt rosy ${f1(d.dew)}°` : null,
        d.gust != null ? `porywy ${f0(d.gust)} ${unitW}` : null,
        d.day != null ? `${f1(d.day)} mm dziś` : null,
      ].filter(Boolean).join(' · ');

      this.shadowRoot.innerHTML = `<style>
        :host { display:block; }
        ha-card, .card { display:block; background:linear-gradient(150deg,#0b1120 0%,#0d1828 100%); border:1px solid rgba(255,255,255,.08);
          border-radius:20px; padding:12px; overflow:hidden; color:#fff; font-family:-apple-system,system-ui,sans-serif; font-variant-numeric:tabular-nums; box-shadow:none; }
        .sum { font-size:15px; font-weight:600; line-height:1.3; padding:2px 4px 0; }
        .met { font-size:12px; font-weight:500; color:rgba(255,255,255,.55); padding:3px 4px 10px; }
        .grid { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
        .m { position:relative; border-radius:14px; padding:10px 11px; background:rgba(255,255,255,.05); min-height:118px; overflow:hidden; cursor:pointer;
          border:1px solid transparent; transition:transform .15s ease, background .4s ease, border-color .4s ease; }
        .m:active { transform:scale(.97); }
        @media (hover:hover) { .m:hover { background:rgba(255,255,255,.08); } }
        .m.active { border-color:rgba(159,211,255,.35); animation:aha-st-pulse-rain 3s ease-in-out infinite; }
        @keyframes aha-st-pulse-rain { 0%,100% { box-shadow:0 0 0 0 rgba(159,211,255,0) } 50% { box-shadow:0 0 0 5px rgba(159,211,255,.18) } }
        .n { font-size:11px; font-weight:600; letter-spacing:.04em; text-transform:uppercase; color:rgba(255,255,255,.55); }
        .v { font-size:30px; font-weight:600; letter-spacing:-.02em; margin-top:6px; line-height:1; }
        .v small { font-size:14px; font-weight:500; color:rgba(255,255,255,.55); margin-left:2px; letter-spacing:0; }
        .d { font-size:12px; color:rgba(255,255,255,.72); margin-top:5px; line-height:1.3; min-height:16px; }
        .cap { position:relative; height:5px; border-radius:99px; background:rgba(255,255,255,.10); margin-top:10px; }
        .cap .f { position:absolute; top:0; bottom:0; border-radius:99px; }
        .cap .dot { position:absolute; top:50%; width:9px; height:9px; border-radius:50%; background:#fff; border:2px solid #0d1828; transform:translate(-50%,-50%); }
        .scale { display:flex; justify-content:space-between; font-size:10px; color:rgba(255,255,255,.48); margin-top:4px; }
        .m.wide { grid-column:span 2; min-height:0; display:flex; gap:14px; align-items:center; }
        .grid > .m:last-child:nth-child(odd):not(.wide) { grid-column:span 2; }
        svg.spark { display:block; width:100%; height:30px; margin-top:6px; }
        @media (prefers-reduced-motion: reduce) { .m.active { animation:none; } }
      </style>
      <ha-card>
        <div class="sum">${this._summary(d)}</div>
        ${met ? `<div class="met">${met}</div>` : ''}
        <div class="grid">${M.map(k => tiles[k] ? tiles[k]() : '').join('')}</div>
      </ha-card>`;

      this.shadowRoot.querySelectorAll('.m[data-e]').forEach(el => el.addEventListener('click', () => {
        this.dispatchEvent(new CustomEvent('hass-more-info', { bubbles: true, composed: true, detail: { entityId: el.dataset.e } }));
      }));
    }

    _spark() {
      const P = this._hist?.pressure;
      if (!P || P.length < 2) return '';
      const vs = P.map(p => p.v), lo = Math.min(...vs), hi = Math.max(...vs), rng = Math.max(hi - lo, 2);
      const t0 = P[0].t, t1 = Date.now();
      const pts = P.map(p => `${((p.t - t0) / (t1 - t0) * 100).toFixed(1)},${(26 - (p.v - lo) / rng * 22).toFixed(1)}`);
      const last = pts[pts.length - 1].split(',');
      return `<svg class="spark" viewBox="0 0 100 30" preserveAspectRatio="none"><polyline points="${pts.join(' ')} 100,${last[1]}" fill="none" stroke="${A().INFO}" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
    }
  }

  customElements.define('aha-station-metric-card', AhaStationMetricCard);
  if (!customElements.get('station-metric-card')) customElements.define('station-metric-card', class extends AhaStationMetricCard {});
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'aha-station-metric-card', name: 'AHA Station Metrics', description: 'Stacja pogodowa na żywo — opad, wiatr, ciśnienie, wilgotność, UV' });
})();
