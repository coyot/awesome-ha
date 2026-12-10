/**
 * aha-hourly-sky-card — prognoza godzinowa jako panorama nieba (H5)
 *
 * Kafel na godzinę w kolorze nieba (dzień / świt / zachód / noc), linia temperatury przez całą panoramę,
 * „zaspa” opadu u dołu, wschód/zachód jako wąskie kafle, separator dni, zdanie podsumowania.
 * Scrub: przytrzymaj palec ~0,2 s i przesuwaj (mysz: najechanie) → dymek ze szczegółami godziny.
 * Słucha zdarzenia `aha-forecast-day` (z aha-daily-mood-card) i przewija do wskazanego dnia.
 *
 * Konfiguracja:
 *   type: custom:aha-hourly-sky-card
 *   entity: weather.forecast_home          # wymagane — weather/subscribe_forecast (hourly)
 *   forecast_entity: sensor.forecast_hourly_json   # opcjonalny fallback (atrybut forecast)
 *   temp_entity: sensor.stacja_...         # opcjonalnie — temperatura „Teraz” ze stacji
 *   sun_entity: sun.sun                    # domyślnie sun.sun
 *   hours: 30                              # ile godzin pokazać (domyślnie 30)
 *
 * Rejestracja: aha-hourly-sky-card (alias: hourly-sky-card)
 */
(function () {
  'use strict';
  const W = () => window.AHA.WX;

  const TW = 46, SW = 30, GAP = 2, DGAP = 10, TH = 164, TOP = 18;

  class AhaHourlySkyCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this._onDay = e => this._scrollToDay(e.detail && e.detail.date);
    }

    static getStubConfig() {
      return { entity: 'weather.forecast_home', hours: 30 };
    }

    setConfig(config) {
      if (!config || !config.entity) throw new Error('aha-hourly-sky-card: podaj entity (weather.*)');
      this._config = { sun_entity: 'sun.sun', hours: 30, ...config };
      this._sig = null;
    }

    set hass(hass) {
      this._hass = hass;
      W().subscribe(this, 'hourly');
      this._render();
    }

    connectedCallback() {
      window.addEventListener('aha-forecast-day', this._onDay);
      if (this._hass) W().subscribe(this, 'hourly');
    }

    disconnectedCallback() {
      window.removeEventListener('aha-forecast-day', this._onDay);
      W().unsubscribe(this);
    }

    getCardSize() { return 5; }
    getGridOptions() { return { columns: 12, min_columns: 6, rows: 'auto' }; }

    // ── Dane ────────────────────────────────────────────────────────────────
    _hours() {
      const X = W(), hass = this._hass, cfg = this._config;
      const start = new Date(); start.setMinutes(0, 0, 0);
      const fc = X.forecastOf(this)
        .map(f => ({
          datetime: new Date(f.datetime),
          condition: f.condition || 'cloudy',
          temperature: X.num(f.temperature),
          apparent: X.num(f.apparent_temperature),
          precipitation: Math.max(0, X.num(f.precipitation) || 0),
          prob: X.num(f.precipitation_probability),
          wind: X.num(f.wind_speed),
          gust: X.num(f.wind_gust_speed),
          bearing: X.num(f.wind_bearing),
        }))
        .filter(h => h.datetime >= start)
        .slice(0, cfg.hours);
      if (fc.length) {
        const w = hass.states[cfg.entity];
        if (w && w.state && w.state !== 'unavailable') fc[0].condition = w.state;
        const t = cfg.temp_entity && X.num((hass.states[cfg.temp_entity] || {}).state);
        if (t != null) fc[0].temperature = t;
      }
      return fc;
    }

    // ── Render ──────────────────────────────────────────────────────────────
    _render() {
      if (!this._hass || !this._config || !window.AHA || !window.AHA.WX) return;
      const X = W(), hass = this._hass, cfg = this._config;
      const H = this._hours();
      const sun = X.sunTimes(hass, cfg.sun_entity);
      const sig = JSON.stringify([H.map(h => [h.datetime.getTime(), h.condition, h.temperature, h.precipitation, h.gust, h.wind]), sun, this._subErr]);
      if (sig === this._sig) return;
      if (this._scrubbing) { this._pending = true; return; }
      this._sig = sig;

      const prevScroll = this.shadowRoot.querySelector('.scroll');
      const keepLeft = prevScroll ? prevScroll.scrollLeft : 0;

      if (!H.length) {
        this.shadowRoot.innerHTML = `<style>${X.CSS}</style><ha-card><div class="empty">Brak prognozy godzinowej.<br>${this._subErr ? this._subErr : 'Sprawdź encję ' + cfg.entity}</div></ha-card>`;
        return;
      }

      const unit = ((hass.states[cfg.entity] || {}).attributes || {}).wind_speed_unit || 'km/h';
      const ts = H.map(h => h.temperature).filter(t => t != null);
      const tMin = Math.min(...ts), tMax = Math.max(...ts);
      const iMin = H.findIndex(h => h.temperature === tMin), iMax = H.findIndex(h => h.temperature === tMax);
      const ty = t => 72 + (1 - ((t ?? tMin) - tMin) / ((tMax - tMin) || 1)) * 40;
      const strong = h => (h.gust != null ? h.gust >= 40 : (h.wind || 0) >= 30);

      const skyOf = (h) => {
        const x = h.datetime.getHours() + .5;
        if (Math.abs(x - sun.rise) <= .75) return 'dawn';
        if (Math.abs(x - sun.set) <= .75) return 'dusk';
        if (X.isNightAt(h.datetime, sun)) return h.condition === 'clear-night' || h.condition === 'sunny' ? 'nightClear' : 'nightCloud';
        if (X.isSnow(h.condition)) return 'daySnow';
        if (X.isRain(h.condition)) return 'rain';
        if (h.condition === 'sunny' || h.condition === 'clear-night') return 'dayClear';
        if (h.condition === 'partlycloudy') return 'dayPartly';
        return 'dayCloud';
      };

      // Układ
      const items = []; let x = 0;
      const fmtDec = dec => `${String(Math.floor(dec)).padStart(2, '0')}:${String(Math.round((dec % 1) * 60)).padStart(2, '0')}`;
      H.forEach((h, i) => {
        if (i > 0 && h.datetime.getHours() === 0) { x += DGAP - GAP; items.push({ kind: 'daybreak', x, date: h.datetime }); }
        items.push({ kind: 'hour', h, i, x }); x += TW + GAP;
        const hr = h.datetime.getHours();
        if (hr === Math.floor(sun.rise)) { items.push({ kind: 'rise', x, label: fmtDec(sun.rise) }); x += SW + GAP; }
        if (hr === Math.floor(sun.set)) { items.push({ kind: 'set', x, label: fmtDec(sun.set) }); x += SW + GAP; }
      });
      const totalW = x - GAP;
      const tiles = items.filter(it => it.kind !== 'daybreak');
      tiles.forEach(it => {
        const idx = items.indexOf(it);
        const s = idx === 0 || items[idx - 1].kind === 'daybreak';
        const e = idx === items.length - 1 || items[idx + 1].kind === 'daybreak';
        it.r = `${s ? 14 : 6}px ${e ? 14 : 6}px ${e ? 14 : 6}px ${s ? 14 : 6}px`;
      });

      let html = '';
      tiles.forEach(it => {
        if (it.kind !== 'hour') {
          const rise = it.kind === 'rise';
          html += `<div class="t" style="left:${it.x}px;width:${SW}px;border-radius:${it.r};background:${X.grad(rise ? 'dawn' : 'dusk')};text-align:center">
            <div class="vt">${rise ? 'wschód' : 'zachód'} ${it.label}</div>
            <div style="position:absolute;left:0;right:0;bottom:8px;font-size:13px;line-height:1.1;color:#FFD27A">☀︎<br>${rise ? '↑' : '↓'}</div></div>`;
          return;
        }
        const { h, i } = it, now = i === 0, night = X.isNightAt(h.datetime, sun);
        const midnight = h.datetime.getHours() === 0;
        const label = now ? 'Teraz' : midnight ? X.DAYS[h.datetime.getDay()] : X.hh(h.datetime);
        const drift = h.precipitation > 0 ? Math.min(h.precipitation, 2.5) / 2.5 * 36 : 0;
        const big = i === iMin || i === iMax;
        const showT = h.temperature != null && (now || big || i % 2 === 0);
        const yT = ty(h.temperature);
        const snowFx = X.isSnow(h.condition) && h.precipitation > 0 && i < 12;
        const stars = (h.condition === 'clear-night' || (night && h.condition === 'sunny'))
          ? [[9, 14], [30, 24], [18, 40]].map(([a, b]) => `<span class="star" style="left:${a}px;top:${b}px"></span>`).join('') : '';
        html += `<div class="t hour" data-i="${i}" style="left:${it.x}px;width:${TW}px;border-radius:${it.r};background:${X.grad(skyOf(h))};${now ? 'box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.55);' : ''}">
          ${stars}${snowFx ? X.flakeFx(3, TW) : ''}
          <div class="hl shadow" style="font-weight:${now || midnight ? 800 : 600};color:${now || midnight ? '#fff' : 'rgba(255,255,255,.7)'}">${label}</div>
          <div class="ic">${X.icon(h.condition, 22, night)}</div>
          ${h.prob != null && h.prob >= 30 ? `<div class="pp shadow">${Math.round(h.prob)}%</div>` : ''}
          ${showT ? `<div class="tv shadow" style="top:${yT - (big ? 25 : 23)}px;font-size:${big ? 16 : 15}px;font-weight:${big ? 700 : 600}">${X.fmtT(h.temperature)}</div>` : ''}
          ${drift ? `<div class="drift" style="height:${drift}px;background:${X.isSnow(h.condition) ? X.T.SNOW_FILL : X.T.RAIN_FILL}"></div>
            <div class="mm shadow" style="bottom:${drift + 2}px">${h.precipitation.toFixed(1)}</div>` : ''}
          ${strong(h) ? `<div class="gust" style="bottom:${drift ? drift + 16 : 6}px">${X.arrow(h.bearing, X.T.WIND, 8)}${Math.round(h.gust ?? h.wind)}</div>` : ''}
        </div>`;
      });

      // Linia temperatury
      const hourTiles = tiles.filter(t => t.kind === 'hour' && t.h.temperature != null);
      const pts = hourTiles.map(t => [t.x + TW / 2, ty(t.h.temperature)]);
      let svg = `<svg class="line" width="${totalW}" height="${TH}">`;
      if (tMin < 0 && tMax > 0) svg += `<line x1="0" x2="${totalW}" y1="${ty(0)}" y2="${ty(0)}" stroke="rgba(255,255,255,.25)" stroke-dasharray="2 3"/><text x="${totalW - 4}" y="${ty(0) - 3}" text-anchor="end" font-size="9" fill="rgba(255,255,255,.4)">0°</text>`;
      if (pts.length > 1) svg += `<path class="tline" pathLength="1" d="${X.smooth(pts)}" stroke="rgba(255,255,255,.9)" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`;
      pts.forEach(([px, py], k) => { svg += `<circle cx="${px}" cy="${py}" r="${k === 0 ? 4 : 2.5}" fill="#fff"${k === 0 ? ' stroke="rgba(0,0,0,.35)" stroke-width="2"' : ''}/>`; });
      svg += '</svg>';

      // Etykiety dni
      const dayStarts = [{ x: 0, date: H[0].datetime }, ...items.filter(it => it.kind === 'daybreak').map(it => ({ x: it.x + GAP, date: it.date }))];
      this._dayStarts = dayStarts;
      const labels = dayStarts.map((d, k) => {
        const end = k + 1 < dayStarts.length ? dayStarts[k + 1].x - DGAP : totalW;
        const dl = X.dayLabel(d.date);
        const name = dl === 'Dziś' ? 'Dziś' : dl === 'Jutro' ? `Jutro · ${X.DAYS_L[d.date.getDay()]}` : X.DAYS_L[d.date.getDay()];
        return `<div class="dl" style="left:${d.x}px;width:${end - d.x}px"><span>${name}</span></div>`;
      }).join('');

      // Podsumowanie
      const { sum, met } = this._summary(H, tMin, iMin, unit, sun);

      this._H = H; this._hourTiles = hourTiles; this._ty = ty;
      this.shadowRoot.innerHTML = `<style>${X.CSS}${CSS}</style>
        <ha-card>
          <div class="sum">${sum}</div><div class="met">${met}</div>
          <div class="scroll"><div class="content" style="width:${totalW}px;height:${TH + TOP}px">
            ${labels}
            <div class="track" style="width:${totalW}px">${html}${svg}
              <div class="sc-line"></div><div class="sc-dot"></div><div class="sc-tip"></div>
            </div>
          </div></div>
        </ha-card>`;
      const sc = this.shadowRoot.querySelector('.scroll');
      if (keepLeft) { sc.scrollLeft = keepLeft; this.shadowRoot.querySelector('.tline')?.classList.add('static'); }
      this._bindScrub();
    }

    _summary(H, tMin, iMin, unit, sun) {
      const X = W();
      const parts = [];
      // Opady: pierwsza seria
      const p0 = H.findIndex(h => h.precipitation > 0.05);
      if (p0 >= 0) {
        let p1 = p0; while (p1 + 1 < H.length && H[p1 + 1].precipitation > 0.05) p1++;
        const c = H[p0].condition;
        const kind = X.isSnow(c) ? 'Śnieg' : c === 'lightning-rainy' || c === 'lightning' ? 'Burza' : 'Deszcz';
        const endH = H[p1 + 1] ? X.hh(H[p1 + 1].datetime) : null;
        parts.push(p0 === 0
          ? `${kind === 'Śnieg' ? 'Pada śnieg' : kind === 'Burza' ? 'Burza' : 'Pada deszcz'}${endH ? ` do ${endH}` : ''}`
          : `${kind} ${X.hh(H[p0].datetime)}${endH ? `–${endH}` : ''}`);
      } else {
        parts.push(`Bez opadów przez ${H.length} h`);
      }
      // Noc
      const nightH = H.filter(h => X.isNightAt(h.datetime, sun) && h.temperature != null);
      if (nightH.length) {
        const nMin = Math.min(...nightH.map(h => h.temperature));
        parts.push(nMin < 0 ? `w nocy mróz do ${X.fmtT(nMin)}` : `w nocy ${X.fmtT(nMin)}`);
      }
      const sum = parts.join(', ').replace(/^./, c => c.toUpperCase()) + '.';
      const tot = H.reduce((a, h) => a + h.precipitation, 0);
      const gusts = H.map(h => h.gust).filter(v => v != null);
      const met = [
        `Teraz ${X.fmtT(H[0].temperature)}`,
        `min ${X.fmtT(tMin)} o ${X.hh(H[iMin].datetime)}:00`,
        tot > 0.05 ? `≈${tot.toFixed(1)} mm` : null,
        gusts.length ? `porywy do ${Math.round(Math.max(...gusts))} ${unit}` : null,
      ].filter(Boolean).join(' · ');
      return { sum, met };
    }

    // ── Przewijanie do dnia (z karty 5 dni) ────────────────────────────────
    _scrollToDay(date) {
      if (!date || !this._dayStarts) return;
      const d = new Date(date), sc = this.shadowRoot.querySelector('.scroll');
      if (!sc) return;
      const hit = this._dayStarts.find(s => s.date.toDateString() === d.toDateString());
      sc.scrollTo({ left: hit ? hit.x : (d > this._dayStarts[this._dayStarts.length - 1].date ? sc.scrollWidth : 0), behavior: 'smooth' });
      this.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    // ── Scrub ───────────────────────────────────────────────────────────────
    _bindScrub() {
      const X = W(), root = this.shadowRoot;
      const S = root.querySelector('.scroll'), C = root.querySelector('.track');
      const line = root.querySelector('.sc-line'), dot = root.querySelector('.sc-dot'), tip = root.querySelector('.sc-tip');
      const unit = ((this._hass.states[this._config.entity] || {}).attributes || {}).wind_speed_unit || 'km/h';
      const sun = X.sunTimes(this._hass, this._config.sun_entity);
      const els = {}; root.querySelectorAll('.t.hour').forEach(el => { els[el.dataset.i] = el; });
      let active = -1;

      const show = clientX => {
        const x = clientX - C.getBoundingClientRect().left;
        let best = 1e9, t = null;
        this._hourTiles.forEach(ht => { const d = Math.abs(ht.x + TW / 2 - x); if (d < best) { best = d; t = ht; } });
        if (!t) return;
        const h = t.h, cx = t.x + TW / 2;
        if (t.i !== active) {
          if (active >= 0 && els[active]) els[active].style.filter = '';
          if (els[t.i]) els[t.i].style.filter = 'brightness(1.22) saturate(1.1)';
          if (active >= 0 && navigator.vibrate) navigator.vibrate(4);
          active = t.i;
          const f = h.apparent ?? X.feels(h.temperature, h.wind);
          const when = t.i === 0 ? 'Teraz' : `${X.dayLabel(h.datetime)} · ${X.hh(h.datetime)}:00`;
          const rows = [
            f != null ? ['Odczuwalna', X.fmtT(f), '#fff'] : null,
            ['Opad', `${h.precipitation ? h.precipitation.toFixed(1) + ' mm' : '0 mm'}${h.prob != null ? ' · ' + Math.round(h.prob) + '%' : ''}`, h.precipitation ? X.T.PREC : '#fff'],
            h.wind != null ? ['Wiatr', `${X.arrow(h.bearing, 'rgba(255,255,255,.7)', 9)} ${Math.round(h.wind)} ${X.compass(h.bearing)}`, '#fff'] : null,
            h.gust != null ? ['Porywy', `${Math.round(h.gust)} ${unit}`, h.gust >= 40 ? X.T.WIND : '#fff'] : null,
          ].filter(Boolean);
          tip.innerHTML = `<div class="tw">${when}</div>
            <div class="tt">${X.icon(h.condition, 24, X.isNightAt(h.datetime, sun))}
              <div><div class="tb">${X.fmtT(h.temperature)}</div><div class="td">${X.LABEL[h.condition] || h.condition}</div></div></div>
            <div class="tg">${rows.map(r => `<span>${r[0]}</span><b style="color:${r[2]}">${r[1]}</b>`).join('')}</div>`;
        }
        line.style.left = cx + 'px';
        dot.style.left = cx + 'px'; dot.style.top = this._ty(h.temperature) + 'px';
        const viewL = S.scrollLeft + 4, viewR = S.scrollLeft + S.clientWidth - 176;
        const tx = cx > S.scrollLeft + S.clientWidth / 2 ? cx - 184 : cx + 12;
        tip.style.left = Math.max(viewL, Math.min(viewR, tx)) + 'px';
        root.querySelector('.track').classList.add('scrub');
      };
      const hide = () => {
        root.querySelector('.track')?.classList.remove('scrub');
        if (active >= 0 && els[active]) els[active].style.filter = '';
        active = -1;
        if (this._pending) { this._pending = false; this._sig = null; this._render(); }
      };

      C.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { this._scrubbing = true; show(e.clientX); } });
      C.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { this._scrubbing = false; hide(); } });

      let timer = null, sx = 0, sy = 0, touching = false;
      C.addEventListener('touchstart', e => {
        const p = e.touches[0]; sx = p.clientX; sy = p.clientY;
        timer = setTimeout(() => { touching = true; this._scrubbing = true; show(sx); if (navigator.vibrate) navigator.vibrate(8); }, 220);
      }, { passive: true });
      C.addEventListener('touchmove', e => {
        const p = e.touches[0];
        if (touching) { e.preventDefault(); show(p.clientX); return; }
        if (Math.hypot(p.clientX - sx, p.clientY - sy) > 8) { clearTimeout(timer); timer = null; }
      }, { passive: false });
      const end = () => {
        clearTimeout(timer); timer = null;
        if (touching) { touching = false; setTimeout(() => { this._scrubbing = false; hide(); }, 900); }
      };
      C.addEventListener('touchend', end);
      C.addEventListener('touchcancel', end);
      C.addEventListener('contextmenu', e => e.preventDefault());
    }
  }

  const CSS = `
    .scroll { overflow-x:auto; -webkit-overflow-scrolling:touch; scroll-snap-type:x proximity; scrollbar-width:none; }
    .scroll::-webkit-scrollbar { display:none; }
    .content { position:relative; }
    .dl { position:absolute; top:0; height:14px; }
    .dl span { position:sticky; left:0; display:inline-block; font-size:10px; font-weight:700; letter-spacing:.06em; text-transform:uppercase; color:rgba(255,255,255,.55); padding-right:8px; }
    .track { position:absolute; top:${TOP}px; left:0; height:${TH}px; -webkit-user-select:none; user-select:none; -webkit-touch-callout:none; }
    .t { position:absolute; top:0; height:${TH}px; overflow:hidden; scroll-snap-align:start; transition:filter .15s ease; }
    .vt { margin-top:8px; font-size:10px; font-weight:600; color:rgba(255,255,255,.8); writing-mode:vertical-rl; transform:rotate(180deg); display:inline-block; height:64px; }
    .hl { position:absolute; top:6px; left:0; right:0; text-align:center; font-size:11px; }
    .ic { position:absolute; top:22px; left:0; right:0; display:flex; justify-content:center; }
    .pp { position:absolute; top:46px; left:0; right:0; text-align:center; font-size:10px; font-weight:600; color:#9FD3FF; }
    .tv { position:absolute; left:0; right:0; text-align:center; color:#fff; }
    .drift { position:absolute; left:0; right:0; bottom:0; border-radius:4px 4px 0 0; }
    .mm { position:absolute; left:0; right:0; text-align:center; font-size:10px; font-weight:600; color:#fff; }
    .gust { position:absolute; left:3px; right:3px; text-align:center; font-size:9px; font-weight:700; color:#FFB340; background:rgba(0,0,0,.45); border-radius:5px; padding:2px 0; }
    .star { position:absolute; width:1.5px; height:1.5px; border-radius:50%; background:#fff; opacity:.4; }
    svg.line { position:absolute; left:0; top:0; pointer-events:none; overflow:visible; }
    .tline { stroke-dasharray:1; animation:aha-draw .6s ease-out both; }
    .tline.static { animation:none; }
    @keyframes aha-draw { from { stroke-dashoffset:1 } to { stroke-dashoffset:0 } }
    .sc-line { position:absolute; top:0; height:${TH}px; width:1.5px; margin-left:-.75px; background:rgba(255,255,255,.85); }
    .sc-dot { position:absolute; width:12px; height:12px; margin:-6px 0 0 -6px; border-radius:50%; background:#fff; box-shadow:0 0 0 3px rgba(255,255,255,.25),0 2px 6px rgba(0,0,0,.4); }
    .sc-tip { position:absolute; top:4px; width:172px; padding:9px 11px; border-radius:14px; background:rgba(14,22,40,.92);
      backdrop-filter:blur(14px); -webkit-backdrop-filter:blur(14px); border:1px solid rgba(255,255,255,.12);
      box-shadow:0 8px 24px rgba(0,0,0,.45); font-size:11px; line-height:1.5; transform:translateY(4px); }
    .sc-line, .sc-dot, .sc-tip { opacity:0; pointer-events:none; transition:opacity .15s, transform .15s; z-index:3; }
    .track.scrub .sc-line, .track.scrub .sc-dot, .track.scrub .sc-tip { opacity:1; }
    .track.scrub .sc-tip { transform:none; }
    .tw { font-size:10px; font-weight:700; letter-spacing:.06em; text-transform:uppercase; color:rgba(255,255,255,.55); }
    .tt { display:flex; align-items:center; gap:8px; margin:2px 0 4px; }
    .tb { font-size:20px; font-weight:700; line-height:1.1; }
    .td { color:rgba(255,255,255,.6); }
    .tg { display:grid; grid-template-columns:auto 1fr; column-gap:8px; color:rgba(255,255,255,.55); }
    .tg b { font-weight:600; text-align:right; }
    @media (prefers-reduced-motion: reduce) { .tline { animation:none } }
  `;

  if (!customElements.get('aha-hourly-sky-card')) customElements.define('aha-hourly-sky-card', AhaHourlySkyCard);
  if (!customElements.get('hourly-sky-card')) customElements.define('hourly-sky-card', class extends AhaHourlySkyCard {});

  window.customCards = window.customCards || [];
  if (!window.customCards.find(c => c.type === 'aha-hourly-sky-card')) {
    window.customCards.push({
      type: 'aha-hourly-sky-card',
      name: 'AHA Hourly Sky Card',
      description: 'Prognoza godzinowa jako panorama nieba: linia temperatury, opad, wschód/zachód, scrub ze szczegółami',
    });
  }
})();
