/**
 * aha-history-24h-card — ostatnie 24 h stacji: kapsuły godzinowe temperatury + porównanie z wczoraj.
 * Rejestracja: aha-history-24h-card (alias: history-24h-card)
 *
 *   - type: custom:aha-history-24h-card
 *     temp_entity: sensor.stacja_pogodowa_outdoor_temperature
 *     humidity_entity: sensor.stacja_pogodowa_humidity
 *     pressure_entity: sensor.stacja_pogodowa_relative_pressure
 *     sun_entity: sun.sun          # noc na osi
 *     compare: true                # obrys „doba wcześniej” + odznaki zmian
 *
 * Każda godzina to kapsuła min–max w skali AHA.tempColor; za nią obrys tej samej godziny dobę wcześniej.
 * Dane z API historii HA (48 h), odświeżane co 10 min. Tap → more-info.
 */
(function () {
  'use strict';
  if (customElements.get('aha-history-24h-card')) return;

  const num = v => (v == null || v === '' || isNaN(+v)) ? null : +v;
  const tc = (t, m = 0) => window.AHA?.tempColor ? window.AHA.tempColor(t, m) : '#5AC8FA';
  const fT = v => v == null ? '—' : `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(1).replace('.', ',')}`;
  const sgn = (v, d = 1) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v).toFixed(d).replace('.', ',')}`;
  const hm = t => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const H = 36e5, W = 372;

  class AhaHistory24hCard extends HTMLElement {
    setConfig(config) {
      const p = 'sensor.stacja_pogodowa_';
      this._config = {
        temp_entity: p + 'outdoor_temperature', humidity_entity: p + 'humidity', pressure_entity: p + 'relative_pressure',
        sun_entity: 'sun.sun', compare: true, ...config,
      };
      this._data = null; this._sig = null;
      if (this._hass) this._fetch();
    }
    getCardSize() { return 6; }
    getGridOptions() { return { columns: 'full' }; }

    set hass(h) {
      this._hass = h;
      const now = Date.now();
      if (!this._at || now - this._at > 6e5) { this._at = now; this._fetch(); }
      this._render();
    }

    async _fetch() {
      const h = this._hass, c = this._config;
      if (!h?.callApi) return;
      const end = new Date(), start = new Date(end.getTime() - 49 * H);
      const ids = [c.temp_entity, c.humidity_entity, c.pressure_entity];
      try {
        const res = await h.callApi('GET', `history/period/${start.toISOString()}?filter_entity_id=${ids.join(',')}&end_time=${end.toISOString()}&minimal_response&no_attributes`);
        const by = {};
        (res || []).forEach(a => { if (a?.length) by[a[0].entity_id] = a; });
        const pts = a => (a || []).map(x => ({ t: new Date(x.last_changed || (x.lu * 1000)).getTime(), v: num(x.state ?? x.s) }))
          .filter(p => p.v != null && !isNaN(p.t)).sort((a, b) => a.t - b.t);
        this._data = { t: pts(by[ids[0]]), h: pts(by[ids[1]]), p: pts(by[ids[2]]) };
        this._sig = null;
        this._render();
      } catch (e) { this._err = true; this._render(); }
    }

    // Wartość w chwili t (funkcja schodkowa)
    _at_(P, t) { let v = null; for (const p of P) { if (p.t <= t) v = p.v; else break; } return v; }
    // Kubełki godzinowe [start, start+1h): min, max, średnia
    _buckets(P, from) {
      const out = [];
      for (let k = 0; k < 24; k++) {
        const a = from + k * H, b = a + H;
        const vs = [this._at_(P, a), ...P.filter(p => p.t > a && p.t < b).map(p => p.v)].filter(v => v != null);
        out.push(vs.length ? { a, lo: Math.min(...vs), hi: Math.max(...vs), avg: vs.reduce((s, v) => s + v, 0) / vs.length } : { a, lo: null, hi: null, avg: null });
      }
      return out;
    }

    _render() {
      if (!this._hass || !this._config) return;
      if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
      const c = this._config, st = this._hass.states;
      const nowT = num(st[c.temp_entity]?.state), nowH = num(st[c.humidity_entity]?.state), nowP = num(st[c.pressure_entity]?.state);
      const sig = JSON.stringify([nowT, nowH, nowP, this._data?.t?.length, this._data?.t?.at?.(-1)?.t, this._err]);
      if (sig === this._sig) return;
      this._sig = sig;

      const css = `<style>
        :host { display:block; }
        ha-card { display:block; background:linear-gradient(150deg,#0b1120 0%,#0d1828 100%); border:1px solid rgba(255,255,255,.08);
          border-radius:20px; padding:12px; overflow:hidden; color:#fff; font-family:-apple-system,system-ui,sans-serif; font-variant-numeric:tabular-nums; box-shadow:none; }
        .sum { font-size:15px; font-weight:600; line-height:1.3; padding:2px 4px 0; }
        .met { font-size:12px; font-weight:500; color:rgba(255,255,255,.55); padding:3px 4px 8px; }
        .badges { display:flex; gap:6px; flex-wrap:wrap; padding:0 4px 6px; }
        .badge { display:inline-flex; align-items:center; gap:4px; font-size:11.5px; font-weight:600; padding:3px 9px; border-radius:99px; }
        svg { display:block; width:100%; overflow:visible; }
        .chart { cursor:pointer; }
        .g2 { display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:8px; }
        .tile { background:rgba(255,255,255,.05); border-radius:14px; padding:10px 11px; cursor:pointer; transition:transform .15s ease, background .4s ease; }
        .tile:active, .chart:active { transform:scale(.98); }
        @media (hover:hover) { .tile:hover { background:rgba(255,255,255,.08); } }
        .n { font-size:11px; font-weight:600; letter-spacing:.04em; text-transform:uppercase; color:rgba(255,255,255,.55); }
        .v { font-size:24px; font-weight:600; margin-top:4px; letter-spacing:-.02em; }
        .v small { font-size:13px; color:rgba(255,255,255,.55); font-weight:500; margin-left:2px; }
        .d { font-size:12px; color:rgba(255,255,255,.7); margin-top:2px; }
        .empty { font-size:13px; color:rgba(255,255,255,.55); padding:24px 4px; text-align:center; }
      </style>`;

      const D = this._data;
      if (!D || D.t.length < 2) {
        this.shadowRoot.innerHTML = `${css}<ha-card><div class="sum">Historia 24 h</div><div class="empty">${this._err ? 'Brak dostępu do historii' : 'Ładuję historię…'}</div></ha-card>`;
        return;
      }

      const now = Date.now();
      const from = Math.floor(now / H) * H - 23 * H;           // ostatnie 24 pełne godziny łącznie z bieżącą
      const T = this._buckets(D.t, from), TY = this._buckets(D.t, from - 24 * H);
      const HU = this._buckets(D.h, from), HY = this._buckets(D.h, from - 24 * H);
      const curT = nowT ?? T[23].avg, curH = nowH ?? HU[23].avg, curP = nowP ?? this._at_(D.p, now);
      const ydT = this._at_(D.t, now - 24 * H), ydH = this._at_(D.h, now - 24 * H), ydP = this._at_(D.p, now - 24 * H);

      // Minimum / maksimum z dokładną godziną
      const win = D.t.filter(p => p.t >= from);
      const minP = win.reduce((m, p) => (!m || p.v < m.v ? p : m), null), maxP = win.reduce((m, p) => (!m || p.v > m.v ? p : m), null);
      const t2 = this._at_(D.t, now - 2 * H);
      const trend = curT != null && t2 != null ? curT - t2 : 0;
      const trendTxt = trend > .5 ? 'ciepleje' : trend < -.5 ? 'chłodnieje' : 'stabilnie';
      const minNight = minP && (new Date(minP.t).getHours() < 9 || new Date(minP.t).getHours() >= 18);
      const summary = minP ? `${minNight ? 'Noc do' : 'Minimum'} ${fT(minP.v)}° (${hm(minP.t)}), teraz ${fT(curT)}° i ${trendTxt}.` : `Teraz ${fT(curT)}°.`;
      const hVals = HU.flatMap(b => [b.lo, b.hi]).filter(v => v != null);
      const pStart = this._at_(D.p, from), dP24 = curP != null && pStart != null ? curP - pStart : null;
      const met = [minP && `min ${fT(minP.v)}°`, maxP && `max ${fT(maxP.v)}°`,
        hVals.length && `wilgotność ${Math.round(Math.min(...hVals))}–${Math.round(Math.max(...hVals))}%`,
        dP24 != null && `ciśnienie ${dP24 < 0 ? '↓' : '↑'}${Math.abs(dP24).toFixed(0)} hPa`].filter(Boolean).join(' · ');

      // Odznaki „vs wczoraj”
      let badges = '';
      if (c.compare) {
        const b = [];
        if (curT != null && ydT != null) {
          const d = curT - ydT, warm = d >= 0;
          b.push(`<span class="badge" style="background:${warm ? 'rgba(99,217,160,.16);color:#8FE3BC' : 'rgba(127,166,255,.16);color:#B4C9FF'}">${Math.abs(d) < .3 ? '≈ jak wczoraj' : `${warm ? '▲' : '▼'} ${fT(Math.abs(d))}° vs wczoraj`}</span>`);
        }
        if (curH != null && ydH != null) b.push(`<span class="badge" style="background:rgba(90,200,250,.14);color:#9FD3FF">wilgotność ${sgn(Math.round(curH - ydH), 0)} pp</span>`);
        if (curP != null && ydP != null) b.push(`<span class="badge" style="background:rgba(133,183,235,.14);color:#B9D6F5">ciśnienie ${sgn(curP - ydP, Math.abs(curP - ydP) < 10 ? 1 : 0)} hPa</span>`);
        badges = b.length ? `<div class="badges">${b.join('')}</div>` : '';
      }

      // ── Wykres kapsuł ──
      const CH = 150, top = 20, bot = 124;
      const all = [...T, ...(c.compare ? TY : [])].flatMap(b => [b.lo, b.hi]).filter(v => v != null);
      let lo = Math.min(...all), hi = Math.max(...all);
      if (hi - lo < 4) { const m = (hi + lo) / 2; lo = m - 2; hi = m + 2; }
      const y = v => bot - (v - lo) / (hi - lo) * (bot - top);
      const bw = W / 24;
      const sunA = st[c.sun_entity]?.attributes || {};
      const dec = s => { const d = s ? new Date(s) : null; return d ? d.getHours() + d.getMinutes() / 60 : null; };
      const rise = dec(sunA.next_rising) ?? 7.5, set = dec(sunA.next_setting) ?? 16;
      const night = a => { const h = new Date(a + H / 2).getHours() + .5; return h < rise || h >= set; };
      let svg = '';
      // noc
      let ns = null;
      for (let k = 0; k <= 24; k++) {
        const n = k < 24 && night(T[k].a);
        if (n && ns == null) ns = k;
        if (!n && ns != null) { svg += `<rect x="${ns * bw}" y="0" width="${(k - ns) * bw}" height="${bot + 10}" rx="6" fill="rgba(120,140,255,.08)"/>`; ns = null; }
      }
      if (lo < 0 && hi > 0) svg += `<line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" stroke="rgba(255,255,255,.22)" stroke-dasharray="2 4"/><text x="2" y="${y(0) - 4}" font-size="9.5" fill="rgba(255,255,255,.45)">0°</text>`;
      T.forEach((b, k) => {
        const x = k * bw + bw / 2;
        const yb = TY[k];
        if (c.compare && yb.lo != null) {
          const y1 = y(yb.hi) - 4, y2 = y(yb.lo) + 4;
          svg += `<rect x="${x - 6}" y="${y1}" width="12" height="${Math.max(8, y2 - y1)}" rx="6" fill="none" stroke="rgba(255,255,255,.30)" stroke-width="1.2" stroke-dasharray="2.5 2"/>`;
        }
        if (b.lo == null) return;
        const y1 = y(b.hi) - 3, y2 = y(b.lo) + 3;
        svg += `<defs><linearGradient id="c${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${tc(b.hi)}"/><stop offset="1" stop-color="${tc(b.lo)}"/></linearGradient></defs>
          <rect x="${x - 4.5}" y="${y1}" width="9" height="${Math.max(6, y2 - y1)}" rx="4.5" fill="url(#c${k})"/>`;
      });
      const last = T[23];
      if (last.hi != null && curT != null) svg += `<text x="${23 * bw + bw / 2}" y="${y(Math.max(last.hi, TY[23].hi ?? -99)) - 10}" font-size="11.5" font-weight="700" fill="${tc(curT, .4)}" text-anchor="middle">${fT(curT)}°</text>`;
      // oś
      T.forEach((b, k) => { const hh = new Date(b.a).getHours(); if (k < 22 && hh % 4 === 2) svg += `<text x="${k * bw + bw / 2}" y="${CH - 2}" font-size="10" fill="rgba(255,255,255,.45)" text-anchor="middle">${String(hh).padStart(2, '0')}</text>`; });
      svg += `<text x="${W}" y="${CH - 2}" font-size="10" fill="rgba(255,255,255,.75)" text-anchor="end" font-weight="600">teraz</text>`;
      if (c.compare) svg += `<g font-size="10.5"><rect x="4" y="2" width="7" height="12" rx="3.5" fill="${tc(curT ?? 5)}"/><text x="16" y="11" fill="rgba(255,255,255,.7)">ostatnie 24 h</text>
        <rect x="96" y="2" width="8" height="12" rx="4" fill="none" stroke="rgba(255,255,255,.45)" stroke-dasharray="2.5 2"/><text x="110" y="11" fill="rgba(255,255,255,.55)">doba wcześniej</text></g>`;

      // ── Kafel wilgotności ──
      const hvAll = [...HU, ...HY].map(b => b.avg).filter(v => v != null);
      const hLo = Math.min(...hvAll, 100), hHi = Math.max(...hvAll, 0), hs = v => 34 - (v - hLo) / Math.max(hHi - hLo, 5) * 30;
      const hb = 160 / 24;
      const hBars = HU.map((b, k) => {
        let s = '';
        if (b.avg != null) s += `<rect x="${k * hb + .8}" y="${hs(b.avg)}" width="${hb - 1.8}" height="${36 - hs(b.avg)}" rx="1.6" fill="rgba(90,200,250,${night(b.a) ? .45 : .8})"/>`;
        if (c.compare && HY[k].avg != null) s += `<line x1="${k * hb + .5}" x2="${(k + 1) * hb - .9}" y1="${hs(HY[k].avg)}" y2="${hs(HY[k].avg)}" stroke="rgba(255,255,255,.55)" stroke-width="1.2"/>`;
        return s;
      }).join('');
      const hMax = HU.reduce((m, b) => (b.hi != null && (!m || b.hi > m.hi) ? b : m), null);

      // ── Kafel ciśnienia ──
      const pLine = (off) => {
        const P = []; for (let k = 0; k <= 48; k++) { const t = from - off + k * H / 2; const v = this._at_(D.p, Math.min(t, now - off)); if (v != null) P.push([k / 48 * 160, v]); }
        return P;
      };
      const pp = pLine(0), py = c.compare ? pLine(24 * H) : [];
      const pv = [...pp, ...py].map(p => p[1]);
      const pLo = Math.min(...pv), pHi = Math.max(...pv), pR = Math.max(pHi - pLo, 2);
      const pys = v => 32 - (v - pLo) / pR * 28;
      const poly = P => P.map(([x, v]) => `${x.toFixed(1)},${pys(v).toFixed(1)}`).join(' ');

      this.shadowRoot.innerHTML = `${css}<ha-card>
        <div class="sum">${summary}</div>
        ${met ? `<div class="met">${met}</div>` : ''}
        ${badges}
        <svg class="chart" data-e="${c.temp_entity}" viewBox="0 0 ${W} ${CH}" height="${CH}">${svg}</svg>
        <div class="g2">
          <div class="tile" data-e="${c.humidity_entity}"><div class="n">💦 Wilgotność</div><div class="v">${curH != null ? Math.round(curH) : '—'}<small>%</small></div>
            <div class="d">${ydH != null && c.compare ? `Wczoraj o tej porze ${Math.round(ydH)}%` : hMax ? `Maks. ${Math.round(hMax.hi)}% o ${hm(hMax.a)}` : ''}</div>
            <svg viewBox="0 0 160 36" height="36" style="margin-top:6px">${hBars}</svg></div>
          <div class="tile" data-e="${c.pressure_entity}"><div class="n">◎ Ciśnienie</div><div class="v">${curP != null ? Math.round(curP) : '—'}<small>hPa</small></div>
            <div class="d" style="color:#85B7EB">${dP24 != null ? `${dP24 < -0.5 ? '↓' : dP24 > 0.5 ? '↑' : '→'} ${Math.abs(dP24).toFixed(0)} hPa / 24 h` : ''}</div>
            <svg viewBox="0 0 160 36" height="36" style="margin-top:6px">
              ${py.length > 1 ? `<polyline points="${poly(py)}" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="1.4" stroke-dasharray="3 3"/>` : ''}
              ${pp.length > 1 ? `<polyline points="${poly(pp)}" fill="none" stroke="#85B7EB" stroke-width="2" stroke-linejoin="round"/>` : ''}</svg></div>
        </div>
      </ha-card>`;

      this.shadowRoot.querySelectorAll('[data-e]').forEach(el => el.addEventListener('click', () => {
        this.dispatchEvent(new CustomEvent('hass-more-info', { bubbles: true, composed: true, detail: { entityId: el.dataset.e } }));
      }));
    }
  }

  customElements.define('aha-history-24h-card', AhaHistory24hCard);
  if (!customElements.get('history-24h-card')) customElements.define('history-24h-card', class extends AhaHistory24hCard {});
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'aha-history-24h-card', name: 'AHA History 24h', description: 'Kapsuły godzinowe temperatury, wilgotność i ciśnienie z porównaniem do wczoraj' });
})();
