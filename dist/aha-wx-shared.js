/**
 * aha-wx-shared — wspólny język wizualny kart prognozy (niebo, ikony, kapsuły, teksty).
 * Używają go: aha-hourly-sky-card, aha-daily-mood-card.
 * W bundlu musi stać przed tymi kartami (zaraz po aha-shared.js).
 */
(function () {
  'use strict';
  window.AHA = window.AHA || {};
  if (window.AHA.WX) return;

  // ── Tokeny ───────────────────────────────────────────────────────────────
  const T = {
    PREC: (window.AHA.WX_TOKENS || {}).PRECIP || '#9FD3FF',
    WIND: (window.AHA.WX_TOKENS || {}).WIND || '#FFB340',
    LBL: 'rgba(255,255,255,.55)',
    SNOW_FILL: 'rgba(240,248,255,.6)',
    RAIN_FILL: 'rgba(110,170,255,.55)',
  };

  // Gradienty nieba (góra → dół)
  const SKY = {
    nightClear: ['#050A1C', '#0E1A3A'],
    nightCloud: ['#141C2E', '#263450'],
    dawn:       ['#2A3566 0%', '#8F6A8A 55%', '#E7A066 100%'],
    dayClear:   ['#2C78D0', '#7DB7EE'],
    dayPartly:  ['#3A6AA8', '#8FA9C6'],
    dayCloud:   ['#4A5A70', '#7A8799'],
    dusk:       ['#2C2550 0%', '#8A4A6A 55%', '#D9773F 100%'],
    daySnow:    ['#5B6B82', '#9AA9BD'],
    rain:       ['#2E3A4E', '#4F5D72'],
  };
  const grad = (k, deg = 180) => `linear-gradient(${deg}deg,${(SKY[k] || SKY.dayCloud).join(',')})`;

  const LABEL = {
    sunny: 'Słonecznie', 'clear-night': 'Bezchmurnie', partlycloudy: 'Przejaśnienia',
    cloudy: 'Pochmurno', rainy: 'Deszcz', pouring: 'Ulewa', snowy: 'Śnieg',
    'snowy-rainy': 'Deszcz ze śniegiem', hail: 'Grad', lightning: 'Burza',
    'lightning-rainy': 'Burza z deszczem', fog: 'Mgła', windy: 'Wietrznie',
    'windy-variant': 'Wietrznie', exceptional: 'Wyjątkowo',
  };
  const isSnow = c => c === 'snowy' || c === 'snowy-rainy';
  const isRain = c => c === 'rainy' || c === 'pouring' || c === 'lightning-rainy' || c === 'hail';

  const DAYS = ['Niedz', 'Pon', 'Wt', 'Śr', 'Czw', 'Pt', 'Sob'];
  const DAYS_L = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
  const DAYS_ACC = ['w niedzielę', 'w poniedziałek', 'we wtorek', 'w środę', 'w czwartek', 'w piątek', 'w sobotę'];

  const num = v => (typeof v === 'number' && !isNaN(v)) ? v : (v != null && v !== '' && !isNaN(+v) ? +v : null);
  const hh = d => String(d.getHours()).padStart(2, '0');
  const fmtT = t => t == null ? '—' : `${t < 0 ? '−' : ''}${Math.abs(Math.round(t))}°`;
  const dayDiff = d => {
    const a = new Date(); a.setHours(0, 0, 0, 0);
    const b = new Date(d); b.setHours(0, 0, 0, 0);
    return Math.round((b - a) / 864e5);
  };
  const dayLabel = d => { const x = dayDiff(d); return x === 0 ? 'Dziś' : x === 1 ? 'Jutro' : DAYS[new Date(d).getDay()]; };
  const dayWhen = d => { const x = dayDiff(d); return x === 0 ? 'dziś' : x === 1 ? 'jutro' : DAYS_ACC[new Date(d).getDay()]; };

  // Odczuwalna (wind chill) — gdy prognoza nie podaje apparent_temperature
  const feels = (t, v) => (t != null && v != null && t <= 10 && v > 4.8)
    ? 13.12 + .6215 * t - 11.37 * v ** .16 + .3965 * t * v ** .16 : t;

  const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const compass = b => b == null ? '' : COMPASS[Math.round((((b % 360) + 360) % 360) / 45) % 8];

  // Kolor temperatury — wspólna skala z aha-shared.js (AHA.tempColor)
  const tc = t => (window.AHA.tempColor ? window.AHA.tempColor(t) : '#FFFFFF');

  // ── Ikony SVG (viewBox -10..10) ─────────────────────────────────────────
  function icon(c, size = 22, night = false) {
    const S = '#FFC940', CL = '#8796B4', CLD = '#5E6B85', R = '#5AB0FF', SN = '#DDF2FF', M = '#D8E4FA', B = '#FFD060';
    const sun = (r = 4.2) => `<circle r="${r}" fill="${S}"/>` + [0, 45, 90, 135, 180, 225, 270, 315].map(a => {
      a *= Math.PI / 180;
      return `<line x1="${(Math.cos(a) * 6).toFixed(1)}" y1="${(Math.sin(a) * 6).toFixed(1)}" x2="${(Math.cos(a) * 8.3).toFixed(1)}" y2="${(Math.sin(a) * 8.3).toFixed(1)}" stroke="${S}" stroke-width="1.6" stroke-linecap="round"/>`;
    }).join('');
    const moon = `<path d="M1-7.5a7.5 7.5 0 1 0 6.5 10.5A6 6 0 0 1 1-7.5z" fill="${M}"/>`;
    const cloud = (col = CL, dy = 0) => `<g transform="translate(0 ${dy})"><circle cx="-3" cy="0" r="4" fill="${col}"/><circle cx="2" cy="-2" r="5" fill="${col}"/><rect x="-7" y="0" width="14" height="5" rx="2.5" fill="${col}"/></g>`;
    const drops = col => [-4, 0, 4].map(x => `<line x1="${x}" y1="5.5" x2="${x - 1.5}" y2="9.5" stroke="${col}" stroke-width="1.6" stroke-linecap="round"/>`).join('');
    const flakes = [-4, 0, 4].map((x, i) => `<circle cx="${x}" cy="${i === 1 ? 8.5 : 7}" r="1.4" fill="${SN}"/>`).join('');
    let g;
    switch (c) {
      case 'sunny': g = night ? moon : sun(); break;
      case 'clear-night': g = moon; break;
      case 'partlycloudy': g = `<g transform="translate(-3 -3) scale(.75)">${night ? moon : sun()}</g>` + cloud(CL, 3); break;
      case 'rainy': case 'pouring': g = cloud(CL, -2) + drops(R); break;
      case 'snowy': g = cloud(CL, -2) + flakes; break;
      case 'snowy-rainy': g = cloud(CL, -2) + `<circle cx="-4" cy="7" r="1.4" fill="${SN}"/><line x1="0" y1="5.5" x2="-1.5" y2="9.5" stroke="${R}" stroke-width="1.6" stroke-linecap="round"/><circle cx="4" cy="7" r="1.4" fill="${SN}"/>`; break;
      case 'hail': g = cloud(CL, -2) + [-4, 0, 4].map(x => `<circle cx="${x}" cy="7.5" r="1.6" fill="#E8F4FF" stroke="${R}" stroke-width=".6"/>`).join(''); break;
      case 'lightning': case 'lightning-rainy': g = cloud(CL, -3) + `<polygon points="1,0 -3,6 0,6 -2,10.5 4,3.5 1,3.5 3,0" fill="${B}"/>`; break;
      case 'fog': g = [-4, 0, 4].map((y, i) => `<line x1="${-7 + i}" y1="${y}" x2="${7 - i * 2}" y2="${y}" stroke="${CL}" stroke-width="2" stroke-linecap="round" opacity="${.8 - i * .15}"/>`).join(''); break;
      case 'windy': case 'windy-variant': g = `<path d="M-7-4h9a3 3 0 1 0-3-3M-7 0h12a3 3 0 1 1-3 3M-7 4h6" stroke="${M}" stroke-width="1.7" fill="none" stroke-linecap="round"/>`; break;
      case 'cloudy': default: g = `<g transform="translate(3 -3) scale(.7)">${cloud(CLD)}</g>` + cloud(CL, 2);
    }
    return `<svg width="${size}" height="${size}" viewBox="-10 -10 20 20" style="display:block;overflow:visible" aria-label="${LABEL[c] || c}">${g}</svg>`;
  }

  const arrow = (deg, col = 'rgba(255,255,255,.55)', s = 10) => deg == null ? '' :
    `<svg width="${s}" height="${s}" viewBox="0 0 16 16" style="transform:rotate(${deg + 180}deg);display:inline-block;vertical-align:-1px"><polygon points="8,1 4,13 8,10 12,13" fill="${col}"/></svg>`;

  const smooth = pts => pts.reduce((d, p, i) => {
    if (!i) return `M${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
    const q = pts[i - 1], mx = ((q[0] + p[0]) / 2).toFixed(1);
    return d + ` C${mx} ${q[1].toFixed(1)},${mx} ${p[1].toFixed(1)},${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  }, '');

  const flakeFx = (n, w) => Array.from({ length: n }, (_, k) =>
    `<span class="flake" style="left:${8 + k * (w - 16) / Math.max(1, n - 1)}px;animation-duration:${4 + k * .9}s;animation-delay:${k * 1.3}s"></span>`).join('');

  // Wschód/zachód dla dowolnego dnia — z sun.sun (godzina dnia przeniesiona na dzień d, ±2 min/dzień)
  function sunTimes(hass, sunEntity) {
    const a = (hass.states[sunEntity] || {}).attributes || {};
    const r = a.next_rising ? new Date(a.next_rising) : null;
    const s = a.next_setting ? new Date(a.next_setting) : null;
    const dec = d => d ? d.getHours() + d.getMinutes() / 60 : null;
    return { rise: dec(r) ?? 7.5, set: dec(s) ?? 16 };
  }
  const isNightAt = (d, sun) => { const h = d.getHours() + d.getMinutes() / 60; return h < sun.rise || h >= sun.set; };

  // Wspólny CSS kart prognozy
  const CSS = `
    :host { display:block; }
    ha-card, .card { display:block; background:${(window.AHA.THEME && window.AHA.THEME.SURFACE) || 'linear-gradient(150deg,#0b1120 0%,#0d1828 100%)'};
      border:1px solid rgba(255,255,255,.08); border-radius:20px; padding:12px; overflow:hidden; color:#fff;
      font-family:-apple-system,system-ui,sans-serif; font-variant-numeric:tabular-nums; box-shadow:none; }
    .sum { font-size:15px; font-weight:600; line-height:1.3; padding:2px 4px 0; }
    .met { font-size:12px; font-weight:500; color:${T.LBL}; padding:3px 4px 10px; }
    .shadow { text-shadow:0 1px 4px rgba(0,0,0,.35); }
    .empty { font-size:13px; color:rgba(255,255,255,.4); text-align:center; padding:18px 8px; line-height:1.6; }
    .flake { position:absolute; top:12px; width:3px; height:3px; border-radius:50%; background:#fff; opacity:.7; animation:aha-fall linear infinite; pointer-events:none; }
    @keyframes aha-fall { from { transform:translateY(-4px); opacity:0 } 15% { opacity:.7 } to { transform:translateY(120px); opacity:0 } }
    @media (prefers-reduced-motion: reduce) { .flake { display:none } }
  `;

  // Subskrypcja prognozy (weather/subscribe_forecast) z fallbackiem na sensor z atrybutem forecast
  function subscribe(card, type) {
    const cfg = card._config, hass = card._hass;
    if (!hass || card._unsub || card._subscribing || !cfg.entity || !hass.connection) return;
    card._subscribing = true;
    hass.connection.subscribeMessage(ev => { card._fc = Array.isArray(ev.forecast) ? ev.forecast : []; card._render(); },
      { type: 'weather/subscribe_forecast', forecast_type: type, entity_id: cfg.entity })
      .then(u => { card._unsub = u; card._subscribing = false; })
      .catch(err => { card._subscribing = false; card._subErr = err && err.message; card._render(); });
  }
  function unsubscribe(card) {
    if (card._unsub) { try { card._unsub(); } catch (e) { /* noop */ } }
    card._unsub = null;
  }
  function forecastOf(card) {
    if (Array.isArray(card._fc) && card._fc.length) return card._fc;
    const fe = card._config.forecast_entity && card._hass.states[card._config.forecast_entity];
    const f = fe && fe.attributes && fe.attributes.forecast;
    return Array.isArray(f) ? f : [];
  }

  window.AHA.WX = { T, SKY, grad, LABEL, isSnow, isRain, DAYS, DAYS_L, DAYS_ACC, num, hh, fmtT, dayDiff, dayLabel, dayWhen,
    feels, compass, tc, icon, arrow, smooth, flakeFx, sunTimes, isNightAt, CSS, subscribe, unsubscribe, forecastOf };
})();
