/**
 * aha-daily-mood-card — prognoza 5 dni jako „nastroje dni” (D5), siostra aha-hourly-sky-card
 *
 * Dziś i jutro duże, kolejne dni mniejsze. Tło kafla = niebo w południe danego dnia (gradient po przekątnej),
 * kapsuła min–max na wspólnej skali (jak w Apple Health), „zaspa” opadu, jedno wyróżnienie na kartę,
 * zdanie podsumowania. Tap w dzień → aha-hourly-sky-card przewija się do tego dnia.
 *
 * Konfiguracja:
 *   type: custom:aha-daily-mood-card
 *   entity: weather.forecast_home          # wymagane — weather/subscribe_forecast (daily)
 *   forecast_entity: sensor.prognoza_pogody_5_dni   # opcjonalny fallback (atrybut forecast)
 *   temp_entity: sensor.stacja_...         # opcjonalnie — kropka „teraz” na kapsule dzisiejszego dnia
 *   days: 5                                # domyślnie 5
 *
 * Rejestracja: aha-daily-mood-card (alias: daily-mood-card)
 */
(function () {
  'use strict';
  const W = () => window.AHA.WX;

  class AhaDailyMoodCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
    }

    static getStubConfig() { return { entity: 'weather.forecast_home', days: 5 }; }

    setConfig(config) {
      if (!config || !config.entity) throw new Error('aha-daily-mood-card: podaj entity (weather.*)');
      this._config = { days: 5, ...config };
      this._sig = null;
    }

    set hass(hass) {
      this._hass = hass;
      W().subscribe(this, 'daily');
      this._render();
    }

    connectedCallback() { if (this._hass) W().subscribe(this, 'daily'); }
    disconnectedCallback() { W().unsubscribe(this); }
    getCardSize() { return 5; }
    getGridOptions() { return { columns: 12, min_columns: 6, rows: 'auto' }; }

    _days() {
      const X = W(), cfg = this._config;
      const today = new Date(); today.setHours(0, 0, 0, 0);
      return X.forecastOf(this)
        .map(f => ({
          datetime: new Date(f.datetime),
          condition: f.condition || 'cloudy',
          hi: X.num(f.temperature),
          lo: X.num(f.templow),
          precipitation: Math.max(0, X.num(f.precipitation) || 0),
          prob: X.num(f.precipitation_probability),
          wind: X.num(f.wind_speed),
          gust: X.num(f.wind_gust_speed),
          bearing: X.num(f.wind_bearing),
        }))
        .filter(d => { const x = new Date(d.datetime); x.setHours(0, 0, 0, 0); return x >= today; })
        .slice(0, cfg.days)
        .map(d => ({ ...d, lo: d.lo ?? d.hi, hi: d.hi ?? d.lo }));
    }

    _render() {
      if (!this._hass || !this._config || !window.AHA || !window.AHA.WX) return;
      const X = W(), hass = this._hass, cfg = this._config;
      const D = this._days();
      const nowT = cfg.temp_entity ? X.num((hass.states[cfg.temp_entity] || {}).state) : null;
      const sig = JSON.stringify([D, nowT, this._subErr, new Date().toDateString()]);
      if (sig === this._sig) return;
      this._sig = sig;

      if (!D.length) {
        this.shadowRoot.innerHTML = `<style>${X.CSS}</style><ha-card><div class="empty">Brak prognozy dziennej.<br>${this._subErr || 'Sprawdź encję ' + cfg.entity}</div></ha-card>`;
        return;
      }

      const unit = ((hass.states[cfg.entity] || {}).attributes || {}).wind_speed_unit || 'km/h';
      // Kropka „teraz” poszerza skalę, żeby nie wypadała poza kapsułę
      const isToday0 = X.dayDiff(D[0].datetime) === 0;
      const scale = D.flatMap(d => [d.lo, d.hi]).concat(isToday0 && nowT != null ? [nowT] : []).filter(v => v != null);
      const gLo = Math.min(...scale), gHi = Math.max(...scale);
      const pos = t => ((t - gLo) / ((gHi - gLo) || 1)) * 100;
      const daySky = c => X.isSnow(c) ? 'daySnow' : X.isRain(c) ? 'rain' : c === 'sunny' || c === 'clear-night' ? 'dayClear' : c === 'partlycloudy' ? 'dayPartly' : 'dayCloud';
      const strong = d => (d.gust != null ? d.gust >= 50 : (d.wind || 0) > 30);

      const idx = f => D.reduce((m, d, i) => f(d, D[m]) ? i : m, 0);
      const coldest = idx((a, b) => a.lo < b.lo);
      const warmest = idx((a, b) => a.hi > b.hi);
      const wettest = idx((a, b) => a.precipitation > b.precipitation);
      const windiest = idx((a, b) => (a.gust ?? a.wind ?? 0) > (b.gust ?? b.wind ?? 0));

      // Jedno wyróżnienie na kartę
      let badgeI = -1, badgeTxt = '';
      if (D[coldest].lo != null && D[coldest].lo <= 0) { badgeI = coldest; badgeTxt = 'Najzimniej'; }
      else if (D[wettest].precipitation >= 5) { badgeI = wettest; badgeTxt = 'Najmokrzej'; }
      else if (D[warmest].hi != null && D[warmest].hi >= 25) { badgeI = warmest; badgeTxt = 'Najcieplej'; }

      const tile = (d, i, big) => {
        const drift = d.precipitation > 0 ? Math.min(d.precipitation, 8) / 8 * 18 : 0;
        const meta = [];
        if (i === badgeI) meta.push(`<span class="badge">${badgeTxt}</span>`);
        if (d.precipitation > 0.05) meta.push(`<span style="color:${X.T.PREC}">${X.isSnow(d.condition) ? '❄' : '💧'} ${d.precipitation.toFixed(1).replace('.0', '')} mm${d.prob != null ? ' · ' + Math.round(d.prob) + '%' : ''}</span>`);
        if (strong(d)) meta.push(`<span style="color:${X.T.WIND}">${X.arrow(d.bearing, X.T.WIND, 9)} ${Math.round(d.gust ?? d.wind)} ${unit}</span>`);
        else if (big && d.wind != null) meta.push(`<span style="color:${X.T.LBL}">${X.arrow(d.bearing, 'rgba(255,255,255,.55)', 9)} ${Math.round(d.wind)} ${unit}</span>`);
        const shown = meta.slice(0, big ? 2 : 1);
        const l = pos(d.lo), r = pos(d.hi);
        const texture = X.isRain(d.condition) ? '<div class="rain"></div>' : '';
        const glow = d.condition === 'sunny' ? '<div class="glow"></div>' : '';
        const fx = i === 0 && isToday0 && X.isSnow(d.condition) ? X.flakeFx(3, 170) : '';
        const nowDot = i === 0 && isToday0 && nowT != null ? `<div class="now" style="left:${pos(nowT)}%"></div>` : '';
        return `<div class="d ${big ? 'big' : 'small'}" data-i="${i}" style="background:linear-gradient(rgba(0,0,0,.12),rgba(0,0,0,.12)),${X.grad(daySky(d.condition), 160)}">
          ${texture}${glow}${fx}
          ${drift ? `<div class="drift" style="height:${drift}px;background:${X.isSnow(d.condition) ? X.T.SNOW_FILL : X.T.RAIN_FILL}"></div>` : ''}
          <div class="in">
            <div class="top">
              <div class="shadow"><div class="dn">${X.dayLabel(d.datetime)}</div>${big ? `<div class="dc">${X.LABEL[d.condition] || d.condition}</div>` : ''}</div>
              ${X.icon(d.condition, big ? 30 : 22)}
            </div>
            <div class="temps shadow"><span class="hi">${X.fmtT(d.hi)}</span><span class="lo"> ${X.fmtT(d.lo)}</span></div>
            <div class="cap"><div class="fill" style="left:${l}%;right:${100 - r}%;background:linear-gradient(90deg,${X.tc(d.lo)},${X.tc(d.hi)})"></div>${nowDot}</div>
            <div class="meta shadow">${shown.join('')}</div>
          </div></div>`;
      };

      // Podsumowanie
      const parts = [];
      if (D[coldest].lo != null) parts.push(`Najzimniej ${X.dayWhen(D[coldest].datetime)} rano (${X.fmtT(D[coldest].lo)})`);
      const wet = D[wettest];
      if (wet.precipitation >= 1) {
        const kind = X.isSnow(wet.condition) ? 'śnieg' : 'deszcz';
        const thaw = D[coldest].lo != null && D[coldest].lo < 0 && wet.lo != null && wet.lo > 0 && !X.isSnow(wet.condition);
        parts.push(`${X.dayWhen(wet.datetime)} ${thaw ? 'odwilż i ' : ''}${wet.precipitation.toFixed(1).replace('.0', '')} mm ${thaw ? 'deszczu' : kind === 'śnieg' ? 'śniegu' : 'deszczu'}`);
      } else {
        parts.push('bez większych opadów');
      }
      const sum = parts.join(', ').replace(/^./, c => c.toUpperCase()) + '.';
      const wetDays = D.filter(d => d.precipitation > 0.05).length;
      const wd = D[windiest], wv = wd.gust ?? wd.wind;
      const met = [
        `Zakres ${X.fmtT(gLo)}…${X.fmtT(gHi)}`,
        `opady w ${wetDays} z ${D.length} dni`,
        wv != null && wv >= 20 ? `najmocniej wieje ${X.dayWhen(wd.datetime)}` : null,
      ].filter(Boolean).join(' · ');

      this.shadowRoot.innerHTML = `<style>${X.CSS}${CSS}</style>
        <ha-card>
          <div class="sum">${sum}</div><div class="met">${met}</div>
          <div class="grid">${D.map((d, i) => tile(d, i, i < 2)).join('')}</div>
        </ha-card>`;

      this.shadowRoot.querySelectorAll('.d').forEach(el => el.addEventListener('click', () => {
        const d = D[+el.dataset.i];
        window.dispatchEvent(new CustomEvent('aha-forecast-day', { detail: { date: d.datetime.toISOString() } }));
      }));
    }
  }

  const CSS = `
    .grid { display:grid; grid-template-columns:repeat(6,minmax(0,1fr)); gap:8px; }
    .d { position:relative; overflow:hidden; border-radius:14px; border:1px solid rgba(255,255,255,.08); cursor:pointer;
      transition:transform .15s ease, filter .4s ease, box-shadow .4s ease; }
    .d:active { transform:scale(.97); }
    @media (hover:hover) { .d:hover { transform:translateY(-2px); filter:brightness(1.08); box-shadow:0 6px 18px rgba(0,0,0,.35); } }
    .d.big { grid-column:span 3; height:136px; padding:11px 12px; }
    .d.small { grid-column:span 2; height:112px; padding:9px 10px; }
    .in { position:relative; height:100%; display:flex; flex-direction:column; }
    .top { display:flex; justify-content:space-between; align-items:flex-start; }
    .dn { font-weight:700; }
    .big .dn { font-size:15px; } .small .dn { font-size:13px; }
    .dc { font-size:12px; font-weight:500; color:rgba(255,255,255,.6); }
    .temps { margin-top:auto; }
    .hi { font-weight:600; letter-spacing:-.5px; }
    .big .hi { font-size:34px; } .small .hi { font-size:22px; }
    .lo { font-weight:500; color:rgba(255,255,255,.55); }
    .big .lo { font-size:17px; } .small .lo { font-size:13px; }
    .cap { position:relative; border-radius:99px; background:rgba(255,255,255,.14); }
    .big .cap { height:5px; margin-top:7px; } .small .cap { height:4px; margin-top:5px; }
    .fill { position:absolute; top:0; bottom:0; border-radius:99px; }
    .now { position:absolute; top:50%; width:6px; height:6px; margin:-3px 0 0 -3px; border-radius:50%; background:#fff; box-shadow:0 0 0 1.5px rgba(0,0,0,.35); }
    .meta { font-size:11px; font-weight:500; display:flex; gap:8px; white-space:nowrap; overflow:hidden; min-height:13px; }
    .big .meta { margin-top:7px; } .small .meta { margin-top:5px; }
    .badge { font-size:10px; font-weight:700; color:#fff; background:rgba(124,140,248,.35); border:1px solid rgba(160,175,255,.45); border-radius:6px; padding:0 5px; }
    .drift { position:absolute; left:0; right:0; bottom:0; border-radius:4px 4px 0 0; opacity:.8; }
    .rain { position:absolute; inset:0; background:repeating-linear-gradient(115deg,rgba(160,200,255,.10) 0 1px,transparent 1px 7px); }
    .glow { position:absolute; top:-36px; right:-36px; width:120px; height:120px; border-radius:50%; background:radial-gradient(rgba(255,201,64,.40),transparent 65%); }
  `;

  if (!customElements.get('aha-daily-mood-card')) customElements.define('aha-daily-mood-card', AhaDailyMoodCard);
  if (!customElements.get('daily-mood-card')) customElements.define('daily-mood-card', class extends AhaDailyMoodCard {});

  window.customCards = window.customCards || [];
  if (!window.customCards.find(c => c.type === 'aha-daily-mood-card')) {
    window.customCards.push({
      type: 'aha-daily-mood-card',
      name: 'AHA Daily Mood Card',
      description: 'Prognoza 5 dni: kafle-nastroje z kapsułą temperatury, siostra aha-hourly-sky-card',
    });
  }
})();
