/**
 * aha-briefing-card  — Daily briefing: greeting, weather summary,
 *                       presence, and upcoming reminders.
 *
 * Config:
 *   weather_entity    weather.forecast_home
 *   temp_entity       sensor.*
 *   feels_entity      sensor.*  (optional)
 *   wind_entity       sensor.*  (optional, km/h)
 *   forecast_entity   sensor.*  (attributes.forecast = hourly JSON)
 *   rain_entity       sensor.*  (optional, daily accumulating mm)
 *   people:
 *     - name: Tomek
 *       entity: device_tracker.iphone_tk
 *       battery_entity: sensor.iphone_tk_battery_level  (optional)
 *   fertilizations:
 *     - date: 'YYYY-MM-DD'
 *       name: 'Nawóz wiosenny'
 *   waste:
 *     - entity: sensor.harmonogram_bio   ← reads date from HA state/attributes
 *       name: Bio
 *       color: '#4CAF50'
 *     - date: '2026-05-22'              ← or hardcoded date
 *       name: Plastik
 *       color: '#FF9800'
 *   calendars:
 *     - entity: calendar.rodzinne        ← Google Calendar entity (shared/family)
 *       name: Rodzinne                    (optional label)
 *       color: '#9C27B0'                  (match the calendar's real Google color)
 *   days_fertilization: 14   (show fertil reminders up to N days ahead, default 14)
 *   days_waste: 3            (show waste reminders up to N days ahead, default 3)
 *   ai_task:
 *     agent_id: conversation.google_generative_ai  (optional, uses HA default if omitted)
 *     refresh_interval: 3600                        (seconds between auto-refresh, default 3600)
 *     prompt: |
 *       Dzisiaj jest {{day_name}}, {{date}}.
 *       Pogoda: {{weather_label}}, {{temperature}}°C, wiatr {{wind}} km/h.
 *       W domu: {{people_home}}.
 *       ...
 *
 *   night:                       tryb „Dom śpi” — włącza się TYLKO flagą entity
 *     entity: input_boolean.tryb_noc
 *     style: card | band, doors: [{entity,name}], warn: [{entity,name,where,icon,power_entity}],
 *     temps: [{entity,name}], reset_offset_minutes: 30, morning_summary_minutes: 90, ask_from: '23:00'
 *
 *   Available {{variables}} in prompt: date, day_name, time, weather_condition,
 *   weather_label, temperature, feels_like, wind, people_home, people_away, reminders
 *
 * Registers as: aha-briefing-card  (legacy: briefing-card)
 */
(function () {
  'use strict';

  // ── i18n helpers ─────────────────────────────────────────────────────────────

  const MONTHS_PL = ['stycznia','lutego','marca','kwietnia','maja','czerwca',
    'lipca','sierpnia','września','października','listopada','grudnia'];
  const DAYS_PL = ['Niedziela','Poniedziałek','Wtorek','Środa','Czwartek','Piątek','Sobota'];

  const WX_LABEL = {
    'sunny':'Słonecznie','clear-night':'Bezchmurnie',
    'partlycloudy':'Zm. zachmurzenie','cloudy':'Zachmurzenie',
    'rainy':'Deszcz','pouring':'Ulewa','snowy':'Śnieg',
    'snowy-rainy':'Deszcz ze śniegiem','hail':'Grad',
    'lightning':'Burza','lightning-rainy':'Burza z deszczem',
    'fog':'Mgła','windy':'Wietrzno','windy-variant':'Wietrzno',
    'exceptional':'Wyjątkowo',
  };

  // ── Small utilities ───────────────────────────────────────────────────────────

  function pad(n) { return String(n).padStart(2, '0'); }

  function escHtml(s) {
    return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  function toDateStr(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function daysUntil(dateStr) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const target = new Date(dateStr + 'T00:00:00');
    return Math.round((target - today) / 86400000);
  }

  function tempColor(t) {
    if (t === null || t === undefined) return '#aaaaaa';
    if (t <= -10) return '#6C5CE7';
    if (t <=   0) return '#4A90D9';
    if (t <=   5) return '#5DADE2';
    if (t <=  10) return '#48C9B0';
    if (t <=  15) return '#52BE80';
    if (t <=  18) return '#A9DFBF';
    if (t <=  22) return '#F9E79F';
    if (t <=  25) return '#F5CBA7';
    if (t <=  28) return '#F0A500';
    if (t <=  32) return '#E74C3C';
    return '#C0392B';
  }

  function greeting(h) {
    if (h >= 5  && h < 12) return 'Dzień dobry';
    if (h >= 12 && h < 19) return 'Dzień dobry';
    if (h >= 19 && h < 23) return 'Dobry wieczór';
    return 'Dobranoc';
  }

  // Time-of-day gradient accent (subtle overlay tint)
  function todTint(h) {
    if (h >= 5  && h < 9)  return 'rgba(255,180,60,0.06)';   // sunrise — warm
    if (h >= 9  && h < 18) return 'rgba(80,160,255,0.04)';   // day — neutral cool
    if (h >= 18 && h < 22) return 'rgba(160,80,200,0.06)';   // evening — violet
    return 'rgba(30,40,100,0.10)';                             // night — deep
  }

  // ── Weather icon (SVG, scalable) ──────────────────────────────────────────────

  function wxIconSVG(st, px) {
    const s = '#F5A623', cl = '#6a7a9a', r = '#5ab0ff', sn = '#aee4f8', b = '#FFD060', m = '#c8d8f0';
    const rays = [0,60,120,180,240,300].map(d => {
      const a = d * Math.PI / 180;
      return `<line x1="${(Math.cos(a)*5.5).toFixed(1)}" y1="${(Math.sin(a)*5.5).toFixed(1)}" x2="${(Math.cos(a)*7.8).toFixed(1)}" y2="${(Math.sin(a)*7.8).toFixed(1)}" stroke="${s}" stroke-width="1.5" stroke-linecap="round"/>`;
    }).join('');

    let inner;
    if (st === 'sunny')
      inner = `<circle r="4" fill="${s}"/>${rays}`;
    else if (st === 'clear-night')
      inner = `<path d="M0-7.5a7.5 7.5 0 000 15 5.5 5.5 0 010-15z" fill="${m}"/>`;
    else if (st === 'partlycloudy')
      inner = `<circle cx="-2" cy="-2" r="3.5" fill="${s}" opacity=".9"/><path d="M-5.5 4a4.5 4.5 0 019 0H-5.5z" fill="${cl}"/><circle cx="-0.5" cy="1" r="3" fill="${cl}"/>`;
    else if (st === 'rainy' || st === 'pouring')
      inner = `<path d="M-6 0a5 5 0 0110 0H-6z" fill="${cl}"/><circle cx="-1" cy="-2.5" r="3" fill="${cl}"/><line x1="-4" y1="5" x2="-5" y2="9" stroke="${r}" stroke-width="1.5" stroke-linecap="round"/><line x1="0" y1="5" x2="-1" y2="9" stroke="${r}" stroke-width="1.5" stroke-linecap="round"/><line x1="4" y1="5" x2="3" y2="9" stroke="${r}" stroke-width="1.5" stroke-linecap="round"/>`;
    else if (st === 'snowy' || st === 'snowy-rainy')
      inner = `<circle r="1.8" fill="${sn}"/><line x1="0" y1="-7" x2="0" y2="7" stroke="${sn}" stroke-width="1.4" stroke-linecap="round"/><line x1="-6.1" y1="-3.5" x2="6.1" y2="3.5" stroke="${sn}" stroke-width="1.4" stroke-linecap="round"/><line x1="-6.1" y1="3.5" x2="6.1" y2="-3.5" stroke="${sn}" stroke-width="1.4" stroke-linecap="round"/>`;
    else if (st === 'lightning' || st === 'lightning-rainy')
      inner = `<path d="M-6-1a5 5 0 0110 0H-6z" fill="${cl}"/><polygon points="1,-1 -3,6 0,6 -2,11" fill="${b}"/>`;
    else if (st === 'fog')
      inner = `<line x1="-7" y1="-4" x2="7" y2="-4" stroke="${cl}" stroke-width="2" stroke-linecap="round" opacity=".7"/><line x1="-5" y1="0" x2="5" y2="0" stroke="${cl}" stroke-width="2" stroke-linecap="round" opacity=".55"/><line x1="-7" y1="4" x2="4" y2="4" stroke="${cl}" stroke-width="2" stroke-linecap="round" opacity=".4"/>`;
    else if (st === 'windy' || st === 'windy-variant')
      inner = `<path d="M-7-4 Q0-8 7-4" stroke="${r}" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M-7 0 Q0-4 7 0" stroke="${r}" stroke-width="1.8" fill="none" stroke-linecap="round" opacity=".7"/><path d="M-7 4 Q0 1 5 4" stroke="${r}" stroke-width="1.5" fill="none" stroke-linecap="round" opacity=".45"/>`;
    else
      inner = `<path d="M-6 3a5 5 0 0110 0H-6z" fill="${cl}"/><circle cx="-1" cy="0" r="3.5" fill="${cl}"/><circle cx="4" cy="1" r="2.5" fill="${cl}"/>`;

    return `<svg width="${px}" height="${px}" viewBox="-12 -12 24 24" style="display:block">${inner}</svg>`;
  }

  // ── Smart forecast summary — returns [{label, text}, ...] per day ────────────

  function buildSummaryParts(fcAll, now) {
    if (!Array.isArray(fcAll) || !fcAll.length) return [];

    const todayStr    = toDateStr(now);
    const tomorrowStr = toDateStr(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));

    function analyzeSlots(slots) {
      if (!slots.length) return null;
      const temps  = slots.map(f => f.temperature).filter(t => typeof t === 'number');
      const maxT   = temps.length ? Math.max(...temps) : null;
      const minT   = temps.length ? Math.min(...temps) : null;
      const precip = slots.reduce((s, f) => s + (f.precipitation || 0), 0);

      const counts = {};
      for (const f of slots) { const c = f.condition || 'cloudy'; counts[c] = (counts[c] || 0) + 1; }
      const cond = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'cloudy';

      let rainTime = null;
      if (precip >= 0.5) {
        const firstRainy = slots.find(f => (f.precipitation || 0) >= 0.3);
        if (firstRainy) {
          const h = new Date(firstRainy.datetime).getHours();
          rainTime = h < 6 ? 'w nocy' : h < 12 ? 'rano' : h < 17 ? 'po południu' : 'wieczorem';
        }
      }
      return { cond, maxT, minT, precip, rainTime };
    }

    const byDay = {};
    for (const f of fcAll) {
      const ds = toDateStr(new Date(f.datetime));
      (byDay[ds] = byDay[ds] || []).push(f);
    }

    const parts = [];
    for (const [label, ds] of [['Dziś', todayStr], ['Jutro', tomorrowStr]]) {
      const allSlots = byDay[ds] || [];
      const slots = ds === todayStr
        ? allSlots.filter(f => new Date(f.datetime) >= now)
        : allSlots;
      if (!slots.length) continue;
      const a = analyzeSlots(slots);
      if (!a) continue;

      let text = (WX_LABEL[a.cond] || a.cond).toLowerCase();
      if (a.rainTime && a.precip >= 0.5) text += `, deszcz ${a.precip.toFixed(1)} mm ${a.rainTime}`;
      if (a.maxT !== null) text += ` · max ${Math.round(a.maxT)}°`;
      parts.push({ label, text });
    }
    return parts;
  }

  // ── Waste date extraction from HA entity ─────────────────────────────────────

  function wasteEntityDate(haState) {
    if (!haState) return null;
    const attrs = haState.attributes || {};
    // Try common attribute names
    const raw = attrs.next_date || attrs.date || attrs.next_pickup || attrs.next_collection || haState.state;
    if (!raw) return null;
    // If it's a number (days until) → compute date
    const num = parseFloat(raw);
    if (!isNaN(num) && num >= 0 && num < 365 && String(raw).trim() === String(Math.round(num))) {
      const d = new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate() + Math.round(num));
      return toDateStr(d);
    }
    // If it's ISO date string
    if (/^\d{4}-\d{2}-\d{2}/.test(String(raw))) return String(raw).slice(0, 10);
    return null;
  }

  // ── Card ──────────────────────────────────────────────────────────────────────

  class BriefingCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this._hass        = null;
      this._config      = {};
      this._tick        = null;
      this._aiMessage   = null;
      this._aiLoading   = false;
      this._aiError     = null;
      this._aiLastFetch = 0;
      this._calEvents    = {};
      this._calLoading   = {};
      this._calLastFetch = {};
      this._painted       = false;
    }

    static getStubConfig() {
      return {
        weather_entity:   'weather.forecast_home',
        temp_entity:      'sensor.stacja_pogodowa_outdoor_temperature',
        feels_entity:     'sensor.stacja_pogodowa_feels_like_temperature',
        wind_entity:      'sensor.stacja_pogodowa_wind_speed',
        forecast_entity:  'sensor.forecast_hourly_json',
        rain_entity:      'sensor.stacja_pogodowa_daily_rain_piezo',
        people: [
          { name: 'Tomek',  entity: 'device_tracker.iphone_tk' },
          { name: 'Monika', entity: 'device_tracker.iphone_monika' },
        ],
        fertilizations: [
          { date: '2026-05-20', name: 'Nawóz wiosenny', description: 'Florovit Trawnik, 30g/m²' },
        ],
        waste: [
          { entity: 'sensor.harmonogram_bio',    name: 'Bio',     color: '#4CAF50' },
          { entity: 'sensor.harmonogram_papier',  name: 'Papier',  color: '#2196F3' },
          { entity: 'sensor.harmonogram_plastik', name: 'Plastik', color: '#FF9800' },
          { entity: 'sensor.harmonogram_szklo',   name: 'Szkło',   color: '#9C27B0' },
        ],
        calendars: [
          { entity: 'calendar.rodzinne', name: 'Rodzinne', color: '#9C27B0' },
        ],
        days_fertilization: 14,
        days_waste: 3,
        szambo: { entity: 'sensor.szambo_zuzycie', capacity: 10, warn_pct: 75 },
        ai_task: {
          agent_id: 'conversation.google_ai_conversation',
          refresh_interval: 3600,
          prompt: 'Dzisiaj jest {{day_name}}, {{date}}. Pogoda: {{weather_label}}, {{temperature}}°C. Napisz krótkie poranne podsumowanie po polsku.',
        },
      };
    }

    setConfig(config) {
      this._config = {
        people: [], fertilizations: [], waste: [], calendars: [],
        days_fertilization: 14, days_waste: 3,
        szambo: null,    // { entity, capacity, warn_pct }
        ai_task: null,   // { agent_id, prompt, refresh_interval }
        ...config,
      };
    }

    set hass(hass) {
      const first = !this._hass;
      this._hass = hass;
      this._render();
      if (first) {
        // Re-render every minute so clock/greeting stays fresh; also poll AI refresh
        this._tick = setInterval(() => {
          this._render();
          this._maybeRefreshAI();
          this._maybeRefreshCalendars();
        }, 60000);
        this._maybeRefreshAI();
        this._maybeRefreshCalendars();
      }
    }

    disconnectedCallback() {
      if (this._tick) { clearInterval(this._tick); this._tick = null; }
    }

    // ── Reminder list ─────────────────────────────────────────────────────────

    _reminders() {
      const items = [];
      const fertDays  = this._config.days_fertilization || 14;
      const wasteDays = this._config.days_waste || 3;

      // Fertilizations (respect done state from weather-card localStorage)
      for (const f of (this._config.fertilizations || [])) {
        const days = daysUntil(f.date);
        if (days < 0 || days > fertDays) continue;
        let done = false;
        try { done = localStorage.getItem('aha-fertil-done:' + f.date) !== null; } catch (_) {}
        if (done) continue;
        items.push({ days, name: f.name, color: '#50C85A', icon: 'leaf' });
      }

      // Waste — supports both entity (read from HA) and hardcoded date
      for (const w of (this._config.waste || [])) {
        let dateStr = w.date || null;
        if (!dateStr && w.entity && this._hass) {
          dateStr = wasteEntityDate(this._hass.states[w.entity]);
        }
        if (!dateStr) continue;
        const days = daysUntil(dateStr);
        if (days < 0 || days > wasteDays) continue;
        items.push({ days, name: w.name, color: w.color || '#FF9800', icon: 'waste' });
      }

      // Szambo — show when fill % exceeds threshold (no date, priority by urgency)
      const sz = this._config.szambo;
      if (sz && sz.entity && this._hass) {
        const szVal  = parseFloat(this._hass.states[sz.entity]?.state);
        const szCap  = sz.capacity || 10;
        const szWarn = sz.warn_pct || 75;
        if (!isNaN(szVal)) {
          const pct = Math.round((szVal / szCap) * 100);
          if (pct >= szWarn) {
            const color = pct >= 90 ? '#E24B4A' : '#EF9F27';
            const left  = (szCap - szVal).toFixed(1);
            items.push({
              days: -1,  // not date-based — sort to front when critical, after urgent dates
              pct, name: `Szambo ${pct}%`,
              sub: `zostało ~${left} m³`,
              color, icon: 'szambo',
              urgent: pct >= 90,
            });
          }
        }
      }

      // Sort: date-based by days asc, szambo by urgency at end (or front if critical)
      items.sort((a, b) => {
        if (a.days === -1 && b.days === -1) return b.pct - a.pct;
        if (a.days === -1) return a.urgent ? -1 : 1;
        if (b.days === -1) return b.urgent ? 1 : -1;
        return a.days - b.days;
      });
      return items;
    }

    // ── AI Briefing ───────────────────────────────────────────────────────────

    async _maybeRefreshAI() {
      const cfg = this._config.ai_task;
      if (!cfg?.prompt || this._aiLoading) return;
      const interval = (cfg.refresh_interval || 3600) * 1000;
      if (this._aiMessage && (Date.now() - this._aiLastFetch) < interval) return;

      this._aiLoading = true;
      this._render();

      try {
        const now = new Date();
        const reminders = this._reminders();
        const vars = {
          date:              toDateStr(now),
          day_name:          DAYS_PL[now.getDay()],
          time:              `${pad(now.getHours())}:${pad(now.getMinutes())}`,
          weather_condition: this._hass.states[this._config.weather_entity]?.state || '',
          weather_label:     WX_LABEL[this._hass.states[this._config.weather_entity]?.state] || '',
          temperature:       this._hass.states[this._config.temp_entity]?.state || '',
          feels_like:        this._hass.states[this._config.feels_entity]?.state || '',
          wind:              this._hass.states[this._config.wind_entity]?.state || '',
          people_home:       (this._config.people || [])
            .filter(p => this._hass.states[p.entity]?.state === 'home')
            .map(p => p.name).join(', ') || 'nikt',
          people_away:       (this._config.people || [])
            .filter(p => this._hass.states[p.entity]?.state !== 'home')
            .map(p => p.name).join(', ') || 'nikt',
          reminders:         reminders.length
            ? reminders.map(r => r.name + (r.days >= 0 ? ` (za ${r.days} dni)` : '')).join(', ')
            : 'brak',
        };

        // Substitute {{variable}} placeholders in prompt
        const prompt = cfg.prompt.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? '');

        const serviceData = { text: prompt };
        if (cfg.agent_id) serviceData.agent_id = cfg.agent_id;

        const resp = await this._hass.callService(
          'conversation', 'process',
          serviceData,
          undefined, false, true
        );

        this._aiMessage = resp?.response?.speech?.plain?.speech
          ?? resp?.response?.response?.speech?.plain?.speech
          ?? '';
        this._aiLastFetch = Date.now();
        this._aiError = null;
      } catch (e) {
        console.error('[briefing-card] AI error:', e);
        this._aiError = e?.message || 'Błąd AI';
      } finally {
        this._aiLoading = false;
        this._render();
      }
    }

    // ── Calendar events (today) ─────────────────────────────────────────────

    async _maybeRefreshCalendars() {
      const cals = this._config.calendars || [];
      if (!cals.length || !this._hass) return;
      const interval = 5 * 60 * 1000; // 5 min between refetches per calendar
      const now = Date.now();

      for (const cal of cals) {
        if (!cal.entity) continue;
        if (this._calLoading[cal.entity]) continue;
        const hasData = this._calEvents[cal.entity] !== undefined;
        if (hasData && (now - (this._calLastFetch[cal.entity] || 0)) < interval) continue;

        this._calLoading[cal.entity] = true;
        try {
          const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
          const dayEnd   = new Date(dayStart); dayEnd.setDate(dayEnd.getDate() + 1);
          const url = `calendars/${cal.entity}?start=${encodeURIComponent(dayStart.toISOString())}&end=${encodeURIComponent(dayEnd.toISOString())}`;
          const events = await this._hass.callApi('GET', url);
          this._calEvents[cal.entity]    = Array.isArray(events) ? events : [];
          this._calLastFetch[cal.entity] = Date.now();
        } catch (e) {
          console.error('[briefing-card] Calendar fetch error:', cal.entity, e);
          this._calEvents[cal.entity] = this._calEvents[cal.entity] || [];
        } finally {
          this._calLoading[cal.entity] = false;
        }
      }
      this._render();
    }

    _calendarItems() {
      const items = [];
      const now = new Date();
      for (const cal of (this._config.calendars || [])) {
        const events = this._calEvents[cal.entity] || [];
        for (const ev of events) {
          const startRaw = ev.start?.dateTime || ev.start?.date || null;
          if (!startRaw) continue;
          const allDay  = !ev.start?.dateTime;
          /* Pomiń minione wydarzenia z konkretną godziną */
          if (!allDay) {
            const endRaw = ev.end?.dateTime || null;
            if (endRaw && new Date(endRaw) < now) continue;
          }
          const start   = new Date(startRaw);
          const timeStr = allDay ? 'cały dzień' : `${pad(start.getHours())}:${pad(start.getMinutes())}`;
          const location = (ev.location || '').replace(/,?\s*Poland\s*$/i, '');
          items.push({
            sortKey:  allDay ? -1 : start.getTime(),
            time:     timeStr,
            summary:  ev.summary || '(bez tytułu)',
            location,
            color:    cal.color || '#9C27B0',
          });
        }
      }
      items.sort((a, b) => a.sortKey - b.sortKey);
      return items;
    }

    // ── Main render ───────────────────────────────────────────────────────────

    _render() {
      if (!this._hass) return;
      const cfg  = this._config;
      const hass = this._hass;
      const now  = new Date();
      const h    = now.getHours();

      // Tryb nocny — przełącza go WYŁĄCZNIE flaga (np. input_boolean.tryb_noc), nie pora dnia
      const nc   = this._nCfg();
      const flag = nc && hass.states[nc.entity];
      if (flag && flag.state === 'on') { this._renderNight(flag, nc); return; }
      const nx   = nc ? this._nDayExtras(nc, now) : { pill: '', ask: '', morning: '' };

      // Time & date
      const greetText = greeting(h);
      const dateText  = `${DAYS_PL[now.getDay()]}, ${now.getDate()} ${MONTHS_PL[now.getMonth()]}`;
      const timeText  = `${pad(h)}:${pad(now.getMinutes())}`;
      const tint      = todTint(h);

      // Weather
      const wxState = hass.states[cfg.weather_entity];
      const wxCond  = wxState?.state || 'cloudy';
      const wxLabel = WX_LABEL[wxCond] || wxCond;

      const tempRaw  = parseFloat(hass.states[cfg.temp_entity]?.state);
      const feelsRaw = parseFloat(hass.states[cfg.feels_entity]?.state);
      const windRaw  = parseFloat(hass.states[cfg.wind_entity]?.state);
      const rainRaw  = parseFloat(hass.states[cfg.rain_entity]?.state);

      const temp  = !isNaN(tempRaw)  ? tempRaw  : null;
      const feels = !isNaN(feelsRaw) ? feelsRaw : null;
      const wind  = !isNaN(windRaw)  ? windRaw  : null;
      const rain  = !isNaN(rainRaw)  ? rainRaw  : null;

      const tempC   = tempColor(temp);
      const tempStr = temp !== null ? Math.round(temp) + '°' : '—';

      // Forecast summary (array of {label, text})
      const fcAll        = hass.states[cfg.forecast_entity]?.attributes?.forecast || [];
      const summaryParts = buildSummaryParts(fcAll, now);
      // Carousel keeps re-rendering every hass update (full innerHTML rebuild),
      // which would restart the CSS animation from 0 each time and look like
      // flicker. Anchor animation-delay to wall-clock phase instead of render
      // time, so a fresh element always resumes at the correct point in the
      // 10s loop and looks continuous across re-renders.
      const SUM_CYCLE_SEC = 10;
      const nowSec        = now.getTime() / 1000;
      // Every hass update fully rebuilds the DOM (innerHTML), which would replay
      // any "on-mount" CSS animation (e.g. the summary fade-in) on every single
      // re-render and look like flicker. Only allow it on this element's actual
      // first paint.
      const firstPaint = !this._painted;
      this._painted    = true;

      // Sun: sunset from sun.sun
      const sun = hass.states['sun.sun'];
      let sunsetStr = null;
      if (sun?.attributes?.next_setting) {
        const ss = new Date(sun.attributes.next_setting);
        if (ss > now) sunsetStr = `${pad(ss.getHours())}:${pad(ss.getMinutes())}`;
      }

      // Stats chips
      const chips = [];
      if (feels !== null && temp !== null && Math.abs(feels - temp) >= 1)
        chips.push({ svg: _chipSVG('feels'), label: `odcz. ${Math.round(feels)}°` });
      if (wind !== null)
        chips.push({ svg: _chipSVG('wind'), label: `${Math.round(wind)} km/h` });
      if (rain !== null && rain > 0)
        chips.push({ svg: _chipSVG('rain'), label: `${rain.toFixed(1)} mm` });
      if (sunsetStr)
        chips.push({ svg: _chipSVG('sunset'), label: sunsetStr });

      // People
      const people = (cfg.people || []).map(p => {
        const s      = hass.states[p.entity];
        const isHome = s?.state === 'home';
        let sinceStr = '';
        if (!isHome && s?.last_changed) {
          const mins = Math.round((now - new Date(s.last_changed)) / 60000);
          sinceStr = mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h`;
        }
        const batRaw = p.battery_entity ? parseFloat(hass.states[p.battery_entity]?.state) : NaN;
        const bat    = !isNaN(batRaw) ? Math.round(batRaw) : null;
        // Avatar: try picture_entity → person_entity → auto-find person.* → tracker entity_picture
        let picSrc = null;
        if (p.picture_entity) {
          picSrc = hass.states[p.picture_entity]?.attributes?.entity_picture || null;
        } else if (p.person_entity) {
          picSrc = hass.states[p.person_entity]?.attributes?.entity_picture || null;
        } else {
          // auto-discover: find person.* whose user_id or source_list includes this tracker
          const personEntry = Object.values(hass.states).find(st =>
            st.entity_id.startsWith('person.') &&
            (st.attributes?.source === p.entity ||
             (Array.isArray(st.attributes?.source_list) && st.attributes.source_list.includes(p.entity)))
          );
          picSrc = personEntry?.attributes?.entity_picture
            || s?.attributes?.entity_picture
            || null;
        }
        const initial = (p.name || '?')[0].toUpperCase();
        const isWorking = p.working_entity
          ? hass.states[p.working_entity]?.state === 'on'
          : false;
        return { name: p.name, isHome, sinceStr, bat, img: picSrc, initial, isWorking };
      });

      // Reminders
      const reminders = this._reminders();

      // Calendar events (today)
      const calendarItems = this._calendarItems();

      // ── HTML ──────────────────────────────────────────────────────────────────

      const chipsHtml = chips.map(c =>
        `<div class="chip">${c.svg}<span class="chip-lbl">${c.label}</span></div>`
      ).join('');

      const peopleHtml = people.map(p => {
        const homeLabel   = p.isHome ? 'w domu' : (p.sinceStr ? `poza · ${p.sinceStr}` : 'poza');
        const avatarInner = p.img
          ? `<img src="${p.img}" alt="${p.name}">`
          : `<span class="person-initial">${p.initial}</span>`;
        const batHtml = p.bat !== null
          ? `<span class="person-bat" style="color:${p.bat < 20 ? '#E24B4A' : 'rgba(255,255,255,0.25)'}">${p.bat}%</span>`
          : '';
        return `<div class="person">
          <div class="person-avatar">
            ${avatarInner}
            <div class="person-presence ${p.isHome ? 'dot-home' : 'dot-away'}"></div>
            ${p.isWorking ? `<div class="person-work-dot"></div>` : ''}
          </div>
          <span class="person-name">${p.name}</span>
          <span class="person-status">${homeLabel}</span>
          ${batHtml}
        </div>`;
      }).join('');

      const calendarHtml = calendarItems.map(ev => {
        const metaParts = [ev.time, ev.location].filter(Boolean);
        return `<div class="reminder" style="--rc:${ev.color}">
          ${_remIconCalendar(ev.color)}
          <div class="rem-body">
            <span class="rem-name">${escHtml(ev.summary)}</span>
            ${metaParts.length ? `<span class="rem-sub">${escHtml(metaParts.join(', '))}</span>` : ''}
          </div>
        </div>`;
      }).join('');

      const remindersHtml = reminders.map(r => {
        const isUrgent = r.days <= 1 || r.urgent;
        const urgency  = r.days === -1 ? ''
          : r.days === 0 ? 'dziś!' : r.days === 1 ? 'jutro' : `za ${r.days} dni`;
        const iconHtml = r.icon === 'leaf' ? _remIconLeaf(r.color)
          : r.icon === 'szambo' ? _remIconSzambo(r.color)
          : _remIconWaste(r.color);
        return `<div class="reminder${isUrgent ? ' urgent' : ''}" style="--rc:${r.color}">
          ${iconHtml}
          <div class="rem-body">
            <span class="rem-name">${r.name}</span>
            ${r.sub ? `<span class="rem-sub">${r.sub}</span>` : ''}
          </div>
          ${urgency ? `<span class="rem-when">${urgency}</span>` : ''}
        </div>`;
      }).join('');

      this.shadowRoot.innerHTML = `
        <style>${this._css()}${nc ? this._nCss() : ''}</style>
        <div class="card" style="--tint:${tint}">
          <div class="tint-overlay"></div>

          <!-- Header -->
          <div class="header">
            <div>
              <div class="greeting">${greetText}</div>
              <div class="date">${dateText}</div>
              ${nx.pill}
            </div>
            <div class="time">${timeText}</div>
          </div>
          ${nx.ask}${nx.morning}

          <!-- Weather + People side by side -->
          <div class="wx-people-row">
            <div class="wx-col">
              <div class="wx-left">
                ${wxIconSVG(wxCond, 46)}
                <div class="wx-text">
                  <div class="wx-cond">${wxLabel}</div>
                  <div class="wx-temp" style="color:${tempC}">${tempStr}</div>
                </div>
              </div>
              ${chips.length ? `<div class="chips">${chipsHtml}</div>` : ''}
            </div>
            ${people.length ? `
            <div class="people-col">
              <div class="people">${peopleHtml}</div>
            </div>` : ''}
          </div>

          <!-- Forecast summary (animated carousel when 2 parts) -->
          ${summaryParts.length ? `
          <div class="summary-wrap${summaryParts.length > 1 ? ' animated' : ''}${firstPaint ? ' first-paint' : ''}">
            ${summaryParts.map((p, i) => {
              const delay = -(((nowSec + i * 5) % SUM_CYCLE_SEC));
              return `<div class="sum-slide" style="${summaryParts.length > 1 ? `animation-delay:${delay.toFixed(2)}s` : ''}">
                <span class="sum-label">${p.label}</span> ${p.text}
              </div>`;
            }).join('')}
          </div>` : ''}

          <!-- AI Briefing (in weather area, after forecast) -->
          ${cfg.ai_task?.prompt ? `
          <div class="ai-box">
            <div class="ai-box-top">
              <span class="ai-box-label">✦ briefing</span>
              <button class="ai-refresh" title="Odśwież">↻</button>
            </div>
            <div class="ai-text${this._aiLoading ? ' ai-loading' : this._aiError ? ' ai-error' : ''}">
              ${this._aiLoading
                ? 'Generuję…'
                : this._aiError
                  ? escHtml(this._aiError)
                  : this._aiMessage
                    ? escHtml(this._aiMessage)
                    : 'Oczekiwanie…'}
            </div>
          </div>` : ''}


          <!-- Calendar (today) -->
          ${calendarHtml ? `
            <div class="sep"></div>
            <div class="sect-label">Dziś w kalendarzu</div>
            <div class="reminders">${calendarHtml}</div>` : ''}

          <!-- Reminders -->
          ${remindersHtml ? `
            <div class="sep"></div>
            <div class="sect-label">Przypomnienia</div>
            <div class="reminders">${remindersHtml}</div>` : ''}
        </div>`;

      if (nc) this._nBind(nc);
      // Re-attach refresh button listener (innerHTML replaces DOM each render)
      const refreshBtn = this.shadowRoot.querySelector('.ai-refresh');
      if (refreshBtn) {
        refreshBtn.addEventListener('click', () => {
          this._aiLastFetch = 0;
          this._aiMessage   = null;
          this._maybeRefreshAI();
        });
      }
    }

    // ── CSS ───────────────────────────────────────────────────────────────────

    _css() {
      return `
      :host { display: block; font-family: -apple-system, system-ui, sans-serif; }

      .card {
        position: relative;
        background: linear-gradient(150deg, #0b1120 0%, #0d1828 100%);
        border-radius: 20px;
        border: 1px solid rgba(255,255,255,0.08);
        overflow: hidden;
        padding: 18px 18px 16px;
        color: rgba(255,255,255,0.88);
      }
      .tint-overlay {
        position: absolute; inset: 0; pointer-events: none; z-index: 0;
        background: var(--tint, transparent);
      }
      .card > * { position: relative; z-index: 1; }

      /* Header */
      .header {
        display: flex; justify-content: space-between; align-items: flex-start;
        margin-bottom: 16px;
      }
      .greeting {
        font-size: 23px; font-weight: 700; letter-spacing: -.4px;
        line-height: 1; margin-bottom: 5px;
        color: rgba(255,255,255,0.92);
      }
      .date {
        font-size: 11px; font-weight: 500;
        color: rgba(255,255,255,0.48); letter-spacing: .02em;
      }
      .time {
        font-size: 26px; font-weight: 200;
        color: rgba(255,255,255,0.48); letter-spacing: -1px;
        padding-top: 2px;
      }

      /* Weather + People two-column row */
      .wx-people-row {
        display: flex; align-items: stretch; gap: 0;
        margin-bottom: 10px;
      }
      .wx-col {
        flex: 1; min-width: 0;
        display: flex; flex-direction: column; gap: 8px;
      }
      .people-col {
        flex: 1; min-width: 0;
        display: flex; align-items: center; justify-content: center;
        border-left: .5px solid rgba(255,255,255,.07);
        padding-left: 14px;
      }
      .wx-left { display: flex; align-items: center; gap: 10px; }
      .wx-text {}
      .wx-cond {
        font-size: 11px; color: rgba(255,255,255,0.48);
        margin-bottom: 2px; font-weight: 500;
      }
      .wx-temp {
        font-size: 30px; font-weight: 700; letter-spacing: -.8px; line-height: 1;
      }

      /* Chips (below temp in wx-col) */
      .chips { display: flex; flex-wrap: wrap; gap: 4px; align-items: flex-start; }
      .chip {
        display: flex; align-items: center; gap: 5px;
        background: rgba(255,255,255,0.06);
        border-radius: 9px; padding: 4px 9px 4px 6px;
      }
      .chip svg { flex-shrink: 0; }
      .chip-lbl { font-size: 10.5px; color: rgba(255,255,255,0.52); font-weight: 500; }

      /* Forecast summary — animated carousel */
      @keyframes sum-cycle {
        /* Seamless: each slide covers its half, 0.2s crossfade overlap */
        0%   { opacity: 0; }
        2%   { opacity: 1; }
        50%  { opacity: 1; }
        52%  { opacity: 0; }
        100% { opacity: 0; }
      }
      @keyframes sum-fadein {
        from { opacity: 0; }
        to   { opacity: 1; }
      }
      .summary-wrap {
        font-size: 11.5px; color: rgba(255,255,255,0.48);
        background: rgba(255,255,255,0.045);
        border-radius: 11px; padding: 8px 11px;
        line-height: 1.5; letter-spacing: .01em;
      }
      /* Static (1 part): simple fade-in, only on this card's first paint —
         re-renders (hass updates) must not replay it or the text flickers. */
      .summary-wrap.first-paint:not(.animated) .sum-slide {
        animation: sum-fadein .4s ease both;
      }
      /* Animated (2 parts): cross-fade carousel, fixed height, centered text */
      .summary-wrap.animated {
        position: relative;
        height: 36px;   /* fixed px — no box-model surprises */
        overflow: hidden;
        padding: 0;     /* slides handle their own padding */
      }
      .summary-wrap.animated .sum-slide {
        position: absolute; inset: 0;
        display: flex; align-items: center;
        padding: 0 11px;
        opacity: 0;
        animation: sum-cycle 10s linear infinite;
      }
      .sum-label {
        font-weight: 600; color: rgba(255,255,255,0.60);
        margin-right: 3px;
      }

      /* Separator */
      .sep { height: 1px; background: rgba(255,255,255,0.07); margin: 12px 0 10px; }

      /* Section label */
      .sect-label {
        font-size: 9px; font-weight: 700; letter-spacing: .10em;
        color: rgba(255,255,255,0.48); text-transform: uppercase;
        margin-bottom: 7px;
      }

      /* People — grid w prawej kolumnie */
      .people { display: flex; flex-direction: row; flex-wrap: wrap; gap: 14px; justify-content: center; }
      .person {
        display: flex; flex-direction: column; align-items: center; gap: 3px;
      }
      /* Avatar */
      .person-avatar {
        width: 36px; height: 36px; border-radius: 50%;
        position: relative; flex-shrink: 0;
        background: rgba(255,255,255,0.10);
        overflow: visible;
        display: flex; align-items: center; justify-content: center;
      }
      .person-avatar img {
        width: 36px; height: 36px; border-radius: 50%;
        object-fit: cover; display: block;
      }
      .person-initial {
        font-size: 14px; font-weight: 700;
        color: rgba(255,255,255,0.65);
      }
      /* Presence dot — bottom-right of avatar */
      .person-presence {
        position: absolute; bottom: 0; right: 0;
        width: 10px; height: 10px; border-radius: 50%;
        border: 2px solid #0d1828;
      }
      .dot-home {
        background: #97C459;
      }
      .dot-away { background: rgba(255,255,255,0.22); }
      .person-name {
        font-size: 11px; font-weight: 600; color: rgba(255,255,255,0.72);
        text-align: center;
      }
      .person-status {
        font-size: 10px; color: rgba(255,255,255,0.48);
        text-align: center;
      }
      .person-bat { font-size: 9.5px; font-weight: 600; }
      .person-work-dot {
        position: absolute; bottom: 0; left: 0;
        width: 10px; height: 10px; border-radius: 50%;
        border: 2px solid #0d1828;
        background: #ffd65a;
      }

      /* Reminders */
      .reminders { display: flex; flex-direction: column; gap: 5px; }
      .reminder {
        display: flex; align-items: center; gap: 9px;
        border-left: 2.5px solid var(--rc);
        border-radius: 0 10px 10px 0;
        background: rgba(255,255,255,0.04);
        padding: 6px 10px 6px 9px;
        transition: background .12s;
      }
      .reminder.urgent {
        background: rgba(255,255,255,0.07);
      }
      .rem-icon { flex-shrink: 0; }
      .rem-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
      .rem-name {
        font-size: 11.5px; font-weight: 500;
        color: rgba(255,255,255,0.72);
      }
      .rem-sub {
        font-size: 10px; color: rgba(255,255,255,0.48);
      }
      .rem-when {
        font-size: 10.5px; font-weight: 700;
        color: var(--rc); opacity: .90; flex-shrink: 0;
      }

      /* AI Briefing box — styled like summary-wrap */
      .ai-box {
        background: rgba(255,255,255,0.045);
        border-radius: 11px;
        padding: 8px 11px 10px;
        margin-top: 8px;
      }
      .ai-box-top {
        display: flex; justify-content: space-between; align-items: center;
        margin-bottom: 5px;
      }
      .ai-box-label {
        font-size: 9px; font-weight: 700; letter-spacing: .10em;
        color: rgba(255,255,255,0.48); text-transform: uppercase;
      }
      .ai-refresh {
        background: none; border: none; cursor: pointer;
        color: rgba(255,255,255,0.48); font-size: 13px;
        padding: 0; line-height: 1;
        transition: color .2s;
      }
      .ai-refresh:hover { color: rgba(255,255,255,0.50); }
      .ai-refresh:active { transform: scale(0.88) rotate(-30deg); }
      .ai-text {
        font-size: 12px; line-height: 1.6;
        color: rgba(255,255,255,0.60);
        white-space: pre-wrap;
      }
      .ai-text.ai-loading {
        color: rgba(255,255,255,0.48);
        font-style: italic;
        animation: ai-blink 1.4s ease-in-out infinite;
      }
      .ai-text.ai-error { color: #E24B4A; font-size: 11px; }
      @keyframes ai-blink {
        0%, 100% { opacity: 1; }
        50%       { opacity: 0.4; }
      }
      `;
    }

    getCardSize() { return 5; }
  }

  // ══ Tryb nocny („Dom śpi”) ══════════════════════════════════════════════════
  // Karta przechodzi w widok nocny WYŁĄCZNIE gdy flaga `night.entity`
  // (np. input_boolean.tryb_noc) jest włączona — pora dnia niczego nie przełącza.
  //
  //   night:
  //     entity: input_boolean.tryb_noc
  //     style: card | band                 (pełna karta albo pasek slim)
  //     reset_offset_minutes: 30           (tryb gaśnie sam o wschodzie + N min)
  //     morning_summary_minutes: 90        („Twoja noc” przez N min po wyłączeniu)
  //     ask_from: '23:00'                  (od kiedy proponować włączenie trybu)
  //     doors:  [{ entity, name }]         (nocny strażnik)
  //     warn:   [{ entity, name, where, icon: tv|light|plug, power_entity }]
  //     temps:  [{ entity, name }]         (do 2 kafelków obok temperatury zewn.)

  const N_ICON = {
    tv:    '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M21 3H3a2 2 0 00-2 2v12a2 2 0 002 2h5v2h8v-2h5a2 2 0 002-2V5a2 2 0 00-2-2zm0 14H3V5h18z"/></svg>',
    light: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M9 21h6v-1H9v1zm3-19a7 7 0 00-4 12.7V17h8v-2.3A7 7 0 0012 2z"/></svg>',
    plug:  '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M16 7V3h-2v4h-4V3H8v4a1 1 0 00-1 1v4a5 5 0 004 4.9V21h2v-4.1a5 5 0 004-4.9V8a1 1 0 00-1-1z"/></svg>',
    door:  '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M6 2h12a1 1 0 011 1v18h2v1H3v-1h2V3a1 1 0 011-1zm9 11a1 1 0 100-2 1 1 0 000 2z"/></svg>',
    ok:    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v6c0 4.5-3 7.7-7 9-4-1.3-7-4.5-7-9V6z"/><path d="M8.5 12l2.4 2.4 4.6-4.8"/></svg>',
  };
  const N_ACC = { heat: '239,159,39', err: '226,75,74', info: '133,183,235', work: '151,196,89' };
  const N_OFF_STATES = ['off', 'unavailable', 'unknown', 'standby', 'closed', ''];
  const DAYS_SHORT = ['Nd', 'Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb'];
  const DAYS_ACC = ['w niedzielę', 'w poniedziałek', 'we wtorek', 'w środę', 'w czwartek', 'w piątek', 'w sobotę'];

  const nClamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const nLerp = (a, b, k) => a + (b - a) * k;
  const nFmt = ms => { const d = new Date(ms); return `${d.getHours()}:${pad(d.getMinutes())}`; };
  const nDur = ms => { const m = Math.max(0, Math.round(ms / 60000)); const h = Math.floor(m / 60); return h ? `${h} h ${m % 60} min` : `${m} min`; };
  const nDeg = v => (v < 0 ? '−' : '') + Math.abs(v).toFixed(1).replace('.', ',') + '°';
  const nMm = v => String(Math.round(v * 10) / 10).replace('.', ',');
  const nHHMM = s => { const m = /^(\d{1,2}):(\d{2})/.exec(String(s || '')); return m ? (+m[1]) * 60 + (+m[2]) : null; };
  const nActive = st => !!st && !N_OFF_STATES.includes(String(st.state));

  function nMoonPhase(ms) {
    const syn = 29.530588853, ref = Date.UTC(2000, 0, 6, 18, 14);
    return (((ms - ref) / 864e5) % syn + syn) % syn / syn;
  }
  function nMoonSVG(p, r) {
    p = p < .04 || p > .96 ? .12 : p;
    const k = Math.cos(2 * Math.PI * p), rx = (Math.abs(k) * r).toFixed(2), wax = p < .5;
    const s1 = wax ? 1 : 0, s2 = wax ? (k > 0 ? 0 : 1) : (k > 0 ? 1 : 0);
    return `<svg width="${2 * r + 2}" height="${2 * r + 2}" viewBox="${-r - 1} ${-r - 1} ${2 * r + 2} ${2 * r + 2}" aria-hidden="true">
      <circle r="${r}" fill="rgba(255,255,255,.12)"/>
      <path d="M0,${-r} A${r},${r} 0 0 ${s1} 0,${r} A${rx},${r} 0 0 ${s2} 0,${-r}Z" fill="rgba(255,255,255,.75)"/></svg>`;
  }

  // Lekki „oddech” i puls alarmu nie mogą startować od zera przy każdym
  // przebudowaniu DOM — kotwiczymy fazę do zegara (jak karuzela prognozy).
  const nPhase = sec => `animation-delay:${(-((Date.now() / 1000) % sec)).toFixed(2)}s`;

  Object.assign(BriefingCard.prototype, {

    // ── dane nocy ─────────────────────────────────────────────────────────────
    _nCfg() {
      const n = this._config.night;
      if (!n || !n.entity) return null;
      return { style: 'card', reset_offset_minutes: 30, morning_summary_minutes: 90, ask_from: '23:00',
               doors: [], warn: [], temps: [], ...n };
    },

    _nWho(st) {
      const uid = st?.context?.user_id;
      if (!uid) return 'automatycznie';
      const person = Object.values(this._hass.states).find(s => s.entity_id.startsWith('person.') && s.attributes?.user_id === uid);
      if (!person) return null;
      const src = person.attributes.source;
      const p = (this._config.people || []).find(x => x.entity === src || x.person_entity === person.entity_id);
      return p?.name || person.attributes.friendly_name || null;
    },

    // wschód: sun.sun next_rising; po wschodzie (tryb jeszcze trwa) — dzisiejszy ≈ jutrzejszy − 24 h
    _nSunrise(since) {
      const nr = this._hass.states['sun.sun']?.attributes?.next_rising;
      let sr = nr ? new Date(nr).getTime() : since + 10 * 3600e3;
      if (sr - since > 20 * 3600e3) sr -= 86400e3;
      if (sr <= since) sr = since + 3600e3;
      return sr;
    },

    async _nEnsureHistory(start, n) {
      const key = Math.round(start / 60000);
      const fresh = this._nHist && this._nHist.key === key && Date.now() - this._nHist.at < 5 * 60e3;
      if (fresh || this._nHistLoading) return;
      this._nHistLoading = true;
      const ids = [n.entity, this._config.temp_entity, ...n.doors.map(d => d.entity), ...n.warn.map(w => w.entity)].filter(Boolean);
      try {
        const r = await this._hass.callWS({
          type: 'history/history_during_period',
          start_time: new Date(start).toISOString(),
          entity_ids: [...new Set(ids)],
          minimal_response: true, no_attributes: true, significant_changes_only: false,
        });
        const out = {};
        for (const [eid, arr] of Object.entries(r || {}))
          out[eid] = (arr || []).map(e => ({ s: e.s, t: ((e.lc ?? e.lu) || 0) * 1000 }));
        this._nHist = { key, at: Date.now(), data: out };
      } catch (e) {
        console.warn('[briefing-card] night history:', e);
        this._nHist = { key, at: Date.now() - 4 * 60e3, data: (this._nHist && this._nHist.data) || {} };
      } finally {
        this._nHistLoading = false;
        this._render();
      }
    },

    // prognoza nocy zapamiętana lokalnie, żeby minione godziny (np. śnieg o 1:00) nie znikały z wykresu
    _nForecastMemory(from, to) {
      let mem = {};
      try { mem = JSON.parse(localStorage.getItem('aha-night-fc') || '{}'); } catch (_) {}
      const fc = this._hass.states[this._config.forecast_entity]?.attributes?.forecast || [];
      for (const f of fc) {
        const t = new Date(f.datetime).getTime();
        if (t < Date.now() - 3600e3 || t > Date.now() + 36 * 3600e3) continue;
        mem[t] = { v: f.temperature, mm: f.precipitation || 0, c: f.condition || '' };
      }
      for (const k of Object.keys(mem)) if (+k < Date.now() - 36 * 3600e3) delete mem[k];
      try { localStorage.setItem('aha-night-fc', JSON.stringify(mem)); } catch (_) {}
      return Object.entries(mem).map(([t, x]) => ({ t: +t, ...x }))
        .filter(x => x.t >= from - 3600e3 && x.t <= to + 3600e3).sort((a, b) => a.t - b.t);
    },

    _nDoorOpenings(since, n) {
      const hist = this._nHist?.data || {};
      const ev = [];
      for (const d of n.doors) {
        for (const e of (hist[d.entity] || [])) if (e.s === 'on' && e.t > since) ev.push({ ...d, t: e.t });
        const st = this._hass.states[d.entity];
        const lc = st ? new Date(st.last_changed).getTime() : 0;
        if (st?.state === 'on' && lc > since && !ev.find(x => x.entity === d.entity && Math.abs(x.t - lc) < 5000))
          ev.push({ ...d, t: lc });
      }
      return ev.sort((a, b) => a.t - b.t);
    },

    _nAcked(eid, t) {
      try { return localStorage.getItem(`aha-night-ack:${eid}:${Math.round(t / 1000)}`) !== null; } catch (_) { return false; }
    },

    _nMinTemp(since, until) {
      const arr = (this._nHist?.data || {})[this._config.temp_entity] || [];
      let best = null;
      for (const e of arr) {
        const v = parseFloat(e.s);
        if (isNaN(v) || e.t < since - 60e3 || e.t > until) continue;
        if (!best || v < best.v) best = { v, t: Math.max(e.t, since) };
      }
      return best;
    },

    _nLook(now, since, sunrise) {
      const MIN = .76;
      const d23 = new Date(since); d23.setHours(23, 0, 0, 0);
      const settle = Math.max(60 * 60e3, d23 - since);
      const dawnStart = sunrise - 60 * 60e3;
      let dim;
      if (now < dawnStart) dim = nLerp(.94, MIN, nClamp((now - since) / settle));
      else dim = nLerp(MIN, 1, nClamp((now - dawnStart) / (60 * 60e3)));
      const warm = nLerp(0, .12, nClamp((now - dawnStart) / (75 * 60e3)));
      const veil = nLerp(.12, .38, nClamp((now - since) / (120 * 60e3))) * (1 - nClamp((now - dawnStart) / (60 * 60e3)) * .7);
      return { dim, warm, veil };
    },

    // ── kafelek „Ta noc” ──────────────────────────────────────────────────────
    _nTile(now, since, sunrise, n, opens, alarmDoor) {
      const span = Math.max(1, sunrise - since);
      const pct = t => nClamp((t - since) / span) * 100;
      const fc = this._nForecastMemory(since, sunrise);
      const chips = [];

      if (!n.doors.length) {/* bez strażnika */}
      else if (!opens.length) chips.push(`<span class="n-chip work">✓ Nikt nie otwierał drzwi</span>`);
      else for (const o of opens.slice(-2)) {
        const isAlarm = alarmDoor && alarmDoor.entity === o.entity && Math.abs(alarmDoor.t - o.t) < 5000;
        chips.push(isAlarm
          ? `<span class="n-chip err">${escHtml(o.name || 'drzwi')} otwarte ${nFmt(o.t)}</span>`
          : `<span class="n-chip">${escHtml((o.name || 'drzwi').toLowerCase())} ${nFmt(o.t)}${this._nAcked(o.entity, o.t) ? ' · to Ty' : ''}</span>`);
      }

      const mn = this._nMinTemp(since, now);
      if (mn) chips.push(`<span class="n-chip info">min ${nDeg(mn.v)} o ${nFmt(mn.t)}</span>`);

      const wet = fc.filter(f => f.mm > 0 && f.t >= since - 1800e3 && f.t <= sunrise);
      if (wet.length) {
        const first = wet[0], snow = wet.some(f => /snow/.test(f.c)), mm = wet.reduce((s, f) => s + f.mm, 0);
        const what = snow ? '❄︎ śnieg' : '💧 deszcz';
        chips.push(first.t > now
          ? `<span class="n-chip ghost">${what} ok. ${nFmt(first.t)}</span>`
          : `<span class="n-chip info">${what} · ${nMm(mm)} mm</span>`);
      }
      for (const w of (this._nDone || [])) if (w.t > since) chips.push(`<span class="n-chip work">✓ ${escHtml(w.name)} wyłączone ${nFmt(w.t)}</span>`);

      const p = pct(now);
      const fillBg = `background-size:${(100 / Math.max(p, .1) * 100).toFixed(0)}% 100%`;
      const ticks = [];
      for (const hh of [0, 3]) {
        const d = new Date(since); d.setHours(hh, 0, 0, 0);
        if (d <= since) d.setDate(d.getDate() + 1);
        const x = pct(d.getTime());
        if (x > 12 && x < 80) ticks.push(`<span style="left:${x.toFixed(1)}%">${hh}:00</span>`);
      }
      const marks = [
        ...wet.filter(f => f.t <= now).slice(0, 1).map(f => `<i class="mk info" style="left:${pct(f.t)}%"></i>`),
        ...opens.map(o => `<i class="mk err" style="left:${pct(o.t)}%;${alarmDoor && o.t === alarmDoor.t ? '' : 'opacity:.45'}"></i>`),
      ];

      return `<div class="n-tile">
        <div class="n-lbl">${nMoonSVG(nMoonPhase(now), 6)} Ta noc<span class="r">${now >= sunrise ? 'po wschodzie' : nDur(sunrise - now) + ' do wschodu'}</span></div>
        <div class="n-big">${nFmt(since)}<span class="arrow"> → </span><span class="now">teraz</span><span class="sep">·</span>${nDur(now - since)}</div>
        ${this._nChart(now, since, sunrise, fc, pct)}
        <div class="n-bar">
          <div class="fill" style="width:${p.toFixed(2)}%;${fillBg}"></div>
          ${marks.join('')}
          <i class="knob" style="left:${p.toFixed(2)}%"></i>
        </div>
        <div class="n-ticks"><span class="l">${nFmt(since)}</span>${ticks.join('')}<span class="rr">wschód ${nFmt(sunrise)}</span></div>
        ${chips.length ? `<div class="n-chips">${chips.join('')}</div>` : ''}
      </div>`;
    },

    // temperatura: zmierzona (linia ciągła) do „teraz”, prognoza (przerywana) dalej; opady jako słupki
    _nChart(now, since, sunrise, fc, pct) {
      const pts = [];
      const hist = ((this._nHist?.data || {})[this._config.temp_entity] || [])
        .map(e => ({ t: Math.max(e.t, since), v: parseFloat(e.s) })).filter(e => !isNaN(e.v) && e.t <= now);
      // zmierzone: średnie 20-minutowe
      const bins = {};
      for (const e of hist) { const k = Math.floor((e.t - since) / 1200e3); (bins[k] = bins[k] || []).push(e.v); }
      for (const [k, vs] of Object.entries(bins))
        pts.push({ t: since + (+k + .5) * 1200e3, v: vs.reduce((a, b) => a + b, 0) / vs.length });
      const cur = parseFloat(this._hass.states[this._config.temp_entity]?.state);
      if (!isNaN(cur)) pts.push({ t: now, v: cur });
      for (const f of fc) if (f.t > now && f.t <= sunrise + 1800e3 && typeof f.v === 'number') pts.push({ t: Math.min(f.t, sunrise), v: f.v });
      if (!hist.length) for (const f of fc) if (f.t >= since && f.t <= now && typeof f.v === 'number') pts.push({ t: f.t, v: f.v });
      pts.sort((a, b) => a.t - b.t);
      if (pts.length < 2) return '';

      const P = pts.map(q => ({ x: pct(q.t), v: q.v }));
      const lo = Math.min(...P.map(q => q.v)), hi = Math.max(...P.map(q => q.v));
      const y = v => 8 + (1 - (v - lo) / ((hi - lo) || 1)) * 22;
      const path = P.map((q, i) => `${i ? 'L' : 'M'}${q.x.toFixed(2)},${y(q.v).toFixed(2)}`).join(' ');
      const area = `${path} L${P[P.length - 1].x.toFixed(2)},44 L${P[0].x.toFixed(2)},44Z`;
      const nowX = pct(now).toFixed(2);
      const wet = fc.filter(f => f.mm > 0 && f.t >= since - 1800e3 && f.t <= sunrise);
      const maxMm = Math.max(.5, ...wet.map(f => f.mm));
      const bars = wet.map(f => {
        const x = pct(f.t + 1800e3), bh = Math.max(4, f.mm / maxMm * 14);
        return `<rect x="${(x - 1.6).toFixed(2)}" y="${(44 - bh).toFixed(2)}" width="3.2" height="${bh.toFixed(2)}" rx="1" fill="rgba(133,183,235,${f.t <= now ? .75 : .35})"/>`;
      }).join('');
      const lbls = wet.slice(0, 2).map(f => {
        const x = pct(f.t + 1800e3), bh = Math.max(4, f.mm / maxMm * 14);
        return `<span class="lb pr" style="left:${nClamp(x, 8, 92)}%;top:${(44 - bh - 13).toFixed(0)}px">${/snow/.test(f.c) ? '❄︎' : '💧'} ${nMm(f.mm)} mm</span>`;
      }).join('');
      // etykieta minimum: zmierzone minimum (to samo co w chipie), pod linią, żeby jej nie przecinać
      const meas = this._nMinTemp(since, now);
      const mn = meas ? { x: pct(meas.t), v: meas.v } : P.reduce((a, b) => b.v < a.v ? b : a);
      const uid = 'f' + Math.random().toString(36).slice(2, 7);
      return `<div class="n-fc">
        <svg viewBox="0 0 100 46" preserveAspectRatio="none">
          <defs>
            <linearGradient id="${uid}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(133,183,235,.22)"/><stop offset="1" stop-color="rgba(133,183,235,0)"/></linearGradient>
            <clipPath id="${uid}p"><rect x="0" y="0" width="${nowX}" height="46"/></clipPath>
            <clipPath id="${uid}f"><rect x="${nowX}" y="0" width="${(100 - nowX).toFixed(2)}" height="46"/></clipPath>
          </defs>
          <path d="${area}" fill="url(#${uid}a)" clip-path="url(#${uid}p)"/>
          <path d="${area}" fill="url(#${uid}a)" opacity=".45" clip-path="url(#${uid}f)"/>
          <path d="${path}" fill="none" stroke="rgba(133,183,235,.9)" stroke-width="1.5" vector-effect="non-scaling-stroke" stroke-linejoin="round" clip-path="url(#${uid}p)"/>
          <path d="${path}" fill="none" stroke="rgba(133,183,235,.5)" stroke-width="1.5" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" stroke-linejoin="round" clip-path="url(#${uid}f)"/>
          <line x1="${nowX}" x2="${nowX}" y1="2" y2="44" stroke="rgba(255,255,255,.18)" stroke-width="1" vector-effect="non-scaling-stroke"/>
          ${bars}
        </svg>
        <span class="lb min" style="left:${nClamp(mn.x, 8, 92)}%;top:${(nClamp(y(mn.v), 8, 30) + 3).toFixed(0)}px">min ${nDeg(mn.v)}</span>
        ${lbls}
      </div>`;
    },

    // ── „Wymaga uwagi” ────────────────────────────────────────────────────────
    _nRow(key, acc, icon, title, sub, action, cls = '') {
      return `<div class="n-row ${cls}" style="--acc:rgb(${N_ACC[acc]});--acc-rgb:${N_ACC[acc]}">
        <div class="ic">${icon}</div>
        <div class="tx"><b>${title}</b><small>${sub}</small></div>
        <button class="act" data-n="${escHtml(key)}">${action}</button>
      </div>`;
    },

    _nWarnActive(n) {
      return n.warn.filter(w => nActive(this._hass.states[w.entity]));
    },

    _nMorningLines(now, sunrise) {
      const lines = [];
      const fc = this._hass.states[this._config.forecast_entity]?.attributes?.forecast || [];
      const morn = fc.filter(f => { const t = new Date(f.datetime).getTime(); return t >= sunrise - 1800e3 && t <= sunrise + 3 * 3600e3; });
      if (morn.length) {
        const v = morn[0].temperature, mm = morn.reduce((s, f) => s + (f.precipitation || 0), 0);
        const cond = (WX_LABEL[morn[0].condition] || morn[0].condition || '').toLowerCase();
        const nightWet = fc.some(f => { const t = new Date(f.datetime).getTime(); return t < sunrise && (f.precipitation || 0) > 0; })
          || this._nForecastMemory(now - 12 * 3600e3, sunrise).some(f => f.mm > 0 && f.t <= sunrise);
        let txt = `${nDeg(v)}, ${cond}, ${mm > .2 ? `opady ${nMm(mm)} mm` : 'bez opadów'}`;
        if (v <= .5 && nightWet) txt += ' — ślisko po nocnych opadach';
        lines.push(['Rano', txt]);
      }
      const today = new Date(); today.setHours(0, 0, 0, 0);
      for (const r of this._reminders()) {
        if (r.icon !== 'waste' || r.days < 1 || r.days > 3) continue;
        const d = new Date(today); d.setDate(d.getDate() + r.days);
        const prev = new Date(d); prev.setDate(prev.getDate() - 1);
        const when = r.days === 1 ? 'dziś wieczorem' : `${DAYS_ACC[prev.getDay()]} wieczorem`;
        lines.push([`${DAYS_SHORT[d.getDay()]} ${d.getDate()}.${pad(d.getMonth() + 1)}`, `${escHtml(r.name.toLowerCase())} — wystaw ${when}`]);
        if (lines.length >= 3) break;
      }
      return lines;
    },

    // ── render: noc ───────────────────────────────────────────────────────────
    _renderNight(flag, n) {
      const hass = this._hass;
      const now = Date.now();
      const since = new Date(flag.last_changed).getTime();
      const sunrise = this._nSunrise(since);
      const reset = sunrise + n.reset_offset_minutes * 60e3;
      this._nEnsureHistory(since, n);

      const opens = this._nDoorOpenings(since, n);
      const alarmDoor = [...opens].reverse().find(o => hass.states[o.entity]?.state === 'on' && !this._nAcked(o.entity, o.t));
      const warn = this._nWarnActive(n);
      const who = this._nWho(flag);
      const modeBtn = (cls = '') => `<button class="n-mode ${cls}" data-n="__mode" title="${escHtml(n.entity)}">
          <span class="sw"></span><span class="mt">${this._nArmed ? 'Wyłączyć? tapnij jeszcze raz' : 'Tryb nocny'}</span>${!this._nArmed && who ? `<span class="who">· ${escHtml(who)}, ${nFmt(since)}</span>` : ''}
        </button>`;

      if (n.style === 'band') {
        const out = parseFloat(hass.states[this._config.temp_entity]?.state);
        const fc = this._nForecastMemory(since, sunrise).filter(f => f.mm > 0 && f.t > now && f.t <= sunrise);
        const chips = [];
        if (!isNaN(out)) chips.push(`<span class="n-chip info">${nDeg(out)}</span>`);
        if (fc.length) chips.push(`<span class="n-chip ghost">${/snow/.test(fc[0].c) ? '❄︎' : '💧'} ok. ${nFmt(fc[0].t)}</span>`);
        if (alarmDoor) chips.push(`<span class="n-chip err">${escHtml(alarmDoor.name || 'drzwi')} otwarte ${nFmt(alarmDoor.t)}</span>`);
        if (warn.length) chips.push(`<span class="n-chip heat">${warn.length} włączone</span>`);
        this.shadowRoot.innerHTML = `<style>${this._nCss()}</style>
          <div class="n-slim ${alarmDoor ? 'alarm' : ''}" style="${alarmDoor ? nPhase(2.4) : ''}">
            <div class="b">
              <div class="n">${alarmDoor ? 'Dom czuwa' : 'Dom śpi'} <button class="n-badge" data-n="__mode" title="${escHtml(n.entity)}"><i></i>${this._nArmed ? 'Wyłączyć?' : `Tryb nocny · od ${nFmt(since)}`}</button></div>
              ${chips.length ? `<div class="n-chips">${chips.join('')}</div>` : ''}
            </div>
            <div class="m"><div class="v">${nFmt(sunrise)}</div><div class="k">wschód</div></div>
          </div>`;
        this._nBind(n);
        return;
      }

      const look = alarmDoor ? { dim: 1, warm: 0, veil: .05 } : this._nLook(now, since, sunrise);
      const d = new Date(now);
      const dateText = `${DAYS_PL[d.getDay()]}, ${d.getDate()} ${MONTHS_PL[d.getMonth()]}`;

      const rows = [];
      if (alarmDoor) rows.push(this._nRow(`__ack:${alarmDoor.entity}:${alarmDoor.t}`, 'err', N_ICON.door,
        `${escHtml(alarmDoor.name || 'Drzwi')} otwarte`, `<i class="bdot blink"></i>${nFmt(alarmDoor.t)} · tryb nocny włączony`, 'To ja', 'alarm'));
      for (const w of warn) {
        const st = hass.states[w.entity];
        const pw = w.power_entity ? parseFloat(hass.states[w.power_entity]?.state) : NaN;
        const sub = [w.where, !isNaN(pw) ? `~${Math.round(pw)} W` : `od ${nFmt(new Date(st.last_changed).getTime())}`].filter(Boolean).join(' · ');
        const icon = N_ICON[w.icon] || (w.entity.startsWith('media_player.') ? N_ICON.tv : w.entity.startsWith('light.') ? N_ICON.light : N_ICON.plug);
        rows.push(this._nRow(w.entity, 'heat', icon, escHtml(w.name || st.attributes?.friendly_name || w.entity), escHtml(sub), 'Wyłącz'));
      }
      const doorsOpenNow = n.doors.filter(x => hass.states[x.entity]?.state === 'on');

      const tiles = [];
      const out = parseFloat(hass.states[this._config.temp_entity]?.state);
      if (!isNaN(out)) tiles.push(['Na zewnątrz', out, out < 0]);
      for (const t of n.temps.slice(0, 3 - tiles.length)) {
        const v = parseFloat(hass.states[t.entity]?.state);
        if (!isNaN(v)) tiles.push([t.name, v, false]);
      }
      const lines = this._nMorningLines(now, sunrise);
      const illum = Math.round((1 - Math.cos(2 * Math.PI * nMoonPhase(now))) / 2 * 100);
      const cardCls = alarmDoor ? 'alarm' : rows.length ? '' : 'breathe';

      this.shadowRoot.innerHTML = `<style>${this._nCss()}</style>
        <div class="n-card ${cardCls}" style="${cardCls ? nPhase(alarmDoor ? 2.4 : 7) : ''}">
          <div class="veil" style="background:rgba(2,5,12,${look.veil.toFixed(3)})"></div>
          <div class="dawn" style="--warm:${look.warm.toFixed(3)}"></div>
          <div class="content" style="opacity:${look.dim.toFixed(3)}">
            <div class="n-head">
              <div>
                <div class="title">${alarmDoor ? 'Dom czuwa' : 'Dom śpi'}</div>
                ${modeBtn(this._nArmed ? 'armed' : '')}
              </div>
              <div class="right"><div class="clock">${nFmt(now)}</div><div class="date">${dateText}</div></div>
            </div>
            ${this._nTile(now, since, sunrise, n, opens, alarmDoor)}
            <div class="n-sect">
              ${rows.length
                ? `<div class="n-lbl">Wymaga uwagi</div><div class="n-rows">${rows.join('')}</div>`
                : `<div class="n-calm">${N_ICON.ok}Wszystko wyłączone${n.doors.length ? (doorsOpenNow.length ? '' : ' · drzwi zamknięte') : ''}</div>`}
            </div>
            ${tiles.length ? `<div class="n-temps">${tiles.map(([k, v, cold]) =>
              `<div class="t"><div class="k">${escHtml(k)}</div><div class="v ${cold ? 'cold' : ''}">${nDeg(v)}</div></div>`).join('')}</div>` : ''}
            ${lines.length ? `<div class="n-hr"></div><div class="n-mo">${lines.map(([b, s]) => `<div><b>${b}</b><span>${s}</span></div>`).join('')}</div>` : ''}
            <div class="n-foot"><span>tryb zgaśnie sam o ${nFmt(reset)}</span><span>${nMoonSVG(nMoonPhase(now), 6)} Księżyc ${illum}%</span></div>
          </div>
        </div>`;
      this._nBind(n);
    },

    _nBind(n) {
      this.shadowRoot.querySelectorAll('[data-n]').forEach(b => b.addEventListener('click', ev => {
        ev.stopPropagation();
        const k = b.dataset.n;
        if (k === '__mode') {
          if (!this._nArmed) {
            this._nArmed = true; this._render();
            clearTimeout(this._nArmT);
            this._nArmT = setTimeout(() => { this._nArmed = false; this._render(); }, 4000);
          } else {
            this._nArmed = false; clearTimeout(this._nArmT);
            this._hass.callService('input_boolean', 'turn_off', { entity_id: n.entity });
          }
        } else if (k === '__on') {
          this._hass.callService('input_boolean', 'turn_on', { entity_id: n.entity });
        } else if (k.startsWith('__ack:')) {
          const [, eid, t] = k.split(':');
          try { localStorage.setItem(`aha-night-ack:${eid}:${Math.round(+t / 1000)}`, '1'); } catch (_) {}
          this._render();
        } else {
          const w = n.warn.find(x => x.entity === k);
          this._nDone = [...(this._nDone || []), { name: w?.name || k, t: Date.now() }];
          this._hass.callService('homeassistant', 'turn_off', { entity_id: k });
        }
      }));
    },

    // ── dodatki do zwykłego briefingu (flaga wyłączona) ────────────────────────
    // zwraca { pill, ask, morning } jako HTML
    _nDayExtras(n, now) {
      const hass = this._hass;
      const flag = hass.states[n.entity];
      if (!flag) return { pill: '', ask: '', morning: '' };
      const sunDown = hass.states['sun.sun']?.state === 'below_horizon';
      const offAt = new Date(flag.last_changed).getTime();
      const res = { pill: '', ask: '', morning: '' };

      if (sunDown) res.pill = `<button class="n-mode off" data-n="__on" title="${escHtml(n.entity)}"><span class="sw"></span><span class="mt">Tryb nocny wyłączony</span></button>`;

      // propozycja włączenia: od ask_from do 4:00, ktoś w domu
      const askFrom = nHHMM(n.ask_from) ?? 23 * 60;
      const mins = now.getHours() * 60 + now.getMinutes();
      const late = askFrom <= mins || mins < 4 * 60;
      const home = (this._config.people || []).filter(p => hass.states[p.entity]?.state === 'home').map(p => p.name);
      if (n.ask_from !== false && late && home.length && Date.now() - offAt > 30 * 60e3) {
        const warn = this._nWarnActive(n).map(w => w.name || w.entity);
        const sub = [`Jest ${nFmt(Date.now())}`, `w domu: ${home.join(', ')}`, warn.length ? `włączone: ${warn.join(', ').toLowerCase()}` : ''].filter(Boolean).join(' · ');
        res.ask = `<div class="n-ask"><div class="tx">Pora spać?<small>${escHtml(sub)}</small></div><button data-n="__on">Włącz tryb nocny</button></div>`;
      }

      // „Twoja noc”: przez N min po wyłączeniu trybu (rano)
      const offH = new Date(offAt).getHours();
      if (Date.now() - offAt < n.morning_summary_minutes * 60e3 && offH >= 4 && offH < 13) {
        this._nEnsureHistory(offAt - 16 * 3600e3, n);
        const fl = (this._nHist?.data || {})[n.entity] || [];
        const onEv = [...fl].reverse().find(e => e.s === 'on' && e.t < offAt);
        if (onEv) {
          const since = onEv.t;
          const chips = [];
          if (n.doors.length) {
            const opens = this._nDoorOpenings(since, n).filter(o => o.t < offAt);
            chips.push(opens.length
              ? `<span class="n-chip">drzwi ${opens.map(o => nFmt(o.t)).slice(0, 3).join(', ')}</span>`
              : `<span class="n-chip work">✓ Nikt nie otwierał drzwi</span>`);
          }
          const mn = this._nMinTemp(since, offAt);
          if (mn) chips.push(`<span class="n-chip info">min ${nDeg(mn.v)} o ${nFmt(mn.t)}</span>`);
          const wet = this._nForecastMemory(since, offAt).filter(f => f.mm > 0 && f.t >= since && f.t <= offAt);
          if (wet.length) chips.push(`<span class="n-chip info">${wet.some(f => /snow/.test(f.c)) ? '❄︎ śnieg' : '💧 deszcz'} ok. ${nFmt(wet[0].t)}</span>`);
          const hist = this._nHist?.data || {};
          for (const w of n.warn) {
            const arr = hist[w.entity] || [];
            const atStart = [...arr].reverse().find(e => e.t <= since);
            const allNight = atStart && !N_OFF_STATES.includes(atStart.s) && !arr.some(e => e.t > since && e.t < offAt && N_OFF_STATES.includes(e.s));
            if (allNight) chips.push(`<span class="n-chip heat">${escHtml((w.name || w.entity).toLowerCase())} — całą noc</span>`);
          }
          res.morning = `<div class="n-tile n-morning">
            <div class="n-lbl">${nMoonSVG(nMoonPhase(since), 6)} Twoja noc</div>
            <div class="n-big">${nFmt(since)}<span class="arrow"> → </span>${nFmt(offAt)}<span class="sep">·</span>${nDur(offAt - since)}</div>
            ${chips.length ? `<div class="n-chips">${chips.join('')}</div>` : ''}
          </div>`;
        }
      }
      return res;
    },

    _nCss() {
      return `
      :host { display: block; font-family: -apple-system, system-ui, sans-serif; }
      .n-card { position: relative; overflow: hidden; isolation: isolate; color: rgba(255,255,255,.94);
        background: linear-gradient(150deg, #0b1120 0%, #0d1828 100%); border-radius: 20px;
        border: 1px solid rgba(255,255,255,0.08); padding: 16px; transition: border-color .4s ease, box-shadow .4s ease; }
      .veil, .dawn { position: absolute; inset: 0; z-index: -1; pointer-events: none; transition: background .4s ease; }
      .dawn { background: radial-gradient(130% 70% at 50% 120%, rgba(239,159,39,var(--warm,0)) 0%, rgba(239,159,39,0) 70%); }
      .content { transition: opacity .4s ease; }
      .n-card.breathe { animation: night-breathe 7s ease-in-out infinite; }
      @keyframes night-breathe { 0%,100% { box-shadow: 0 0 0 0 rgba(133,183,235,0); border-color: rgba(255,255,255,.06); }
                                 50% { box-shadow: 0 0 0 4px rgba(133,183,235,.06); border-color: rgba(133,183,235,.14); } }
      .n-card.alarm, .n-slim.alarm { border-color: rgba(226,75,74,.5); animation: night-pulse-alarm 2.4s ease-in-out infinite; }
      @keyframes night-pulse-alarm { 0%,100% { box-shadow: 0 0 0 0 rgba(226,75,74,0); } 50% { box-shadow: 0 0 0 5px rgba(226,75,74,.18); } }

      .n-head { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 16px; }
      .n-head .title { font-size: 22px; font-weight: 700; letter-spacing: -.4px; line-height: 1; }
      .n-head .right { text-align: right; }
      .n-head .clock { font-size: 34px; font-weight: 200; letter-spacing: -1.2px; line-height: .8; color: rgba(255,255,255,.62); font-variant-numeric: tabular-nums; padding-top: 2px; }
      .n-head .date { margin-top: 8px; font-size: 11px; font-weight: 500; letter-spacing: .02em; color: rgba(255,255,255,.48); }

      .n-mode { all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; margin-top: 8px;
        font-size: 11px; font-weight: 600; padding: 4px 10px 4px 8px; border-radius: 99px; font-variant-numeric: tabular-nums;
        background: rgba(133,183,235,.14); color: #a9cdf2; border: .5px solid rgba(133,183,235,.28);
        transition: transform .15s ease, background .4s ease; -webkit-tap-highlight-color: transparent; }
      .n-mode:active { transform: scale(.96); }
      .n-mode .sw { width: 22px; height: 13px; border-radius: 99px; background: rgba(133,183,235,.55); position: relative; flex-shrink: 0; }
      .n-mode .sw::after { content: ''; position: absolute; top: 2px; right: 2px; width: 9px; height: 9px; border-radius: 50%; background: #fff; }
      .n-mode .who { font-weight: 500; color: rgba(169,205,242,.7); }
      .n-mode.armed { background: rgba(239,159,39,.16); color: #f3bd6b; border-color: rgba(239,159,39,.35); }
      .n-mode.armed .sw { background: rgba(239,159,39,.55); }
      .n-mode.off { background: rgba(255,255,255,.06); color: rgba(255,255,255,.62); border-color: rgba(255,255,255,.12); }
      .n-mode.off .sw { background: rgba(255,255,255,.18); }
      .n-mode.off .sw::after { right: auto; left: 2px; background: rgba(255,255,255,.75); }

      .n-tile { background: rgba(255,255,255,0.05); border-radius: 12px; padding: 12px; }
      .n-morning { margin: 0 0 12px; }
      .n-lbl { display: flex; align-items: center; gap: 8px; font-size: 10px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: rgba(255,255,255,.48); }
      .n-lbl .r { margin-left: auto; letter-spacing: .02em; text-transform: none; font-weight: 500; font-variant-numeric: tabular-nums; }
      .n-big { margin-top: 8px; font-size: 16px; font-weight: 600; letter-spacing: -.2px; color: rgba(255,255,255,.94); font-variant-numeric: tabular-nums; }
      .n-big .arrow { color: rgba(255,255,255,.5); font-weight: 400; margin: 0 2px; }
      .n-big .now { color: #85B7EB; }
      .n-big .sep { color: rgba(255,255,255,.48); font-weight: 400; margin: 0 4px; }

      .n-fc { position: relative; height: 46px; margin-top: 12px; }
      .n-fc svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
      .n-fc .lb { position: absolute; font-size: 10px; font-variant-numeric: tabular-nums; white-space: nowrap; transform: translateX(-50%); }
      .n-fc .lb.min { color: rgba(133,183,235,.85); }
      .n-fc .lb.pr { color: rgba(133,183,235,.7); }
      .n-bar { position: relative; margin-top: 12px; height: 3px; border-radius: 99px; background: rgba(255,255,255,.08); }
      .n-fc + .n-bar { margin-top: 6px; }
      .n-bar .fill { position: absolute; inset: 0 auto 0 0; border-radius: 99px; background-repeat: no-repeat;
        background-image: linear-gradient(90deg, rgba(133,183,235,.45) 0%, rgba(133,183,235,.9) 82%, #EF9F27 100%); }
      .n-bar .knob { position: absolute; top: 50%; width: 9px; height: 9px; margin: -4.5px 0 0 -4.5px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 3px rgba(133,183,235,.22); }
      .n-bar .mk { position: absolute; top: 50%; width: 5px; height: 5px; margin: -2.5px 0 0 -2.5px; border-radius: 50%; }
      .n-bar .mk.info { background: rgba(133,183,235,.9); }
      .n-bar .mk.err { width: 7px; height: 7px; margin: -3.5px 0 0 -3.5px; background: #E24B4A; }
      .n-ticks { position: relative; height: 16px; margin-top: 4px; font-size: 10px; color: rgba(255,255,255,.48); font-variant-numeric: tabular-nums; }
      .n-ticks span { position: absolute; top: 0; transform: translateX(-50%); white-space: nowrap; }
      .n-ticks span.l { transform: none; left: 0; }
      .n-ticks span.rr { transform: none; right: 0; }

      .n-chips { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 8px; }
      .n-chip { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; font-weight: 500; line-height: 1; padding: 5px 8px; border-radius: 6px;
        background: rgba(255,255,255,.07); color: rgba(255,255,255,.7); font-variant-numeric: tabular-nums; }
      .n-chip.work { background: rgba(151,196,89,.14); color: #b9dd8a; }
      .n-chip.info { background: rgba(133,183,235,.14); color: #a9cdf2; }
      .n-chip.heat { background: rgba(239,159,39,.14); color: #f3bd6b; }
      .n-chip.err  { background: rgba(226,75,74,.18); color: #f39a99; }
      .n-chip.ghost { background: transparent; box-shadow: inset 0 0 0 1px rgba(255,255,255,.10); color: rgba(255,255,255,.5); }

      .n-sect { margin-top: 16px; }
      .n-sect > .n-lbl { margin-bottom: 8px; }
      .n-rows { display: flex; flex-direction: column; gap: 8px; }
      .n-row { position: relative; display: flex; align-items: center; gap: 12px; background: rgba(255,255,255,0.05); border-radius: 12px; padding: 8px 8px 8px 16px; overflow: hidden; }
      .n-row::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 4px; background: var(--acc); }
      .n-row .ic { width: 28px; height: 28px; border-radius: 8px; display: grid; place-items: center; flex-shrink: 0; background: rgba(var(--acc-rgb),.14); color: var(--acc); }
      .n-row .tx { flex: 1; min-width: 0; }
      .n-row .tx b { display: block; font-size: 13px; font-weight: 600; color: rgba(255,255,255,.94); }
      .n-row .tx small { display: flex; align-items: center; gap: 4px; margin-top: 2px; font-size: 11px; color: rgba(255,255,255,.5); font-variant-numeric: tabular-nums; }
      .n-row .act { all: unset; cursor: pointer; font-size: 12px; font-weight: 600; padding: 8px 12px; border-radius: 99px;
        background: rgba(var(--acc-rgb),.16); color: var(--acc); transition: transform .15s ease; }
      .n-row .act:active { transform: scale(.96); }
      .n-row.alarm { background: rgba(226,75,74,.10); }
      .n-row.alarm .act { background: #E24B4A; color: #fff; }
      .bdot { width: 6px; height: 6px; border-radius: 50%; background: var(--acc); }
      .bdot.blink { animation: n-blink 1.6s ease-in-out infinite; }
      @keyframes n-blink { 50% { opacity: .25; } }
      .n-calm { display: flex; align-items: center; gap: 8px; font-size: 12px; color: rgba(255,255,255,.5); padding: 0 4px; }
      .n-calm svg { color: #97C459; flex-shrink: 0; }

      .n-temps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 16px; }
      .n-temps .t { background: rgba(255,255,255,0.05); border-radius: 12px; padding: 8px 12px; }
      .n-temps .k { font-size: 10px; font-weight: 600; color: rgba(255,255,255,.48); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .n-temps .v { margin-top: 4px; font-size: 18px; font-weight: 600; letter-spacing: -.3px; color: rgba(255,255,255,.94); font-variant-numeric: tabular-nums; }
      .n-temps .v.cold { color: #85B7EB; }
      .n-hr { height: 1px; background: rgba(255,255,255,0.07); margin: 16px 0 12px; }
      .n-mo { display: flex; flex-direction: column; gap: 8px; font-size: 12px; line-height: 1.4; color: rgba(255,255,255,.5); }
      .n-mo div { display: flex; gap: 8px; }
      .n-mo b { font-weight: 600; color: rgba(255,255,255,.62); min-width: 48px; white-space: nowrap; flex-shrink: 0; font-variant-numeric: tabular-nums; }
      .n-foot { display: flex; justify-content: space-between; margin-top: 12px; font-size: 10px; color: rgba(255,255,255,.48); font-variant-numeric: tabular-nums; }
      .n-foot span { display: inline-flex; align-items: center; gap: 4px; }

      .n-ask { margin: 0 0 12px; display: flex; align-items: center; gap: 12px; padding: 12px; border-radius: 14px;
        background: rgba(133,183,235,.08); border: .5px solid rgba(133,183,235,.2); }
      .n-ask .tx { flex: 1; font-size: 12.5px; color: rgba(255,255,255,.82); line-height: 1.4; }
      .n-ask .tx small { display: block; font-size: 11px; color: rgba(255,255,255,.48); margin-top: 2px; }
      .n-ask button { all: unset; cursor: pointer; font-size: 12px; font-weight: 600; padding: 6px 14px; border-radius: 99px; background: rgba(133,183,235,.9); color: #0b1120; white-space: nowrap; transition: transform .15s ease; }
      .n-ask button:active { transform: scale(.96); }

      .n-slim { position: relative; display: flex; align-items: stretch; gap: 12px; overflow: hidden; color: rgba(255,255,255,.94);
        background: linear-gradient(150deg, #0b1120 0%, #0d1828 100%); border-radius: 16px; border: .5px solid rgba(255,255,255,.08); padding: 14px 16px 14px 20px; }
      .n-slim::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 4px; background: #85B7EB; opacity: .7; }
      .n-slim.alarm::before { background: #E24B4A; opacity: 1; }
      .n-slim .b { flex: 1; min-width: 0; }
      .n-slim .n { display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 600; }
      .n-badge { all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; font-size: 10px; font-weight: 600; padding: 3px 8px; border-radius: 99px;
        background: rgba(133,183,235,.14); color: #a9cdf2; font-variant-numeric: tabular-nums; }
      .n-badge i { width: 5px; height: 5px; border-radius: 50%; background: currentColor; }
      .n-slim .m { text-align: right; align-self: center; }
      .n-slim .m .v { font-size: 20px; font-weight: 600; font-variant-numeric: tabular-nums; letter-spacing: -.3px; }
      .n-slim .m .k { font-size: 10px; color: rgba(255,255,255,.48); margin-top: 2px; }

      @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } }
      `;
    },
  });

  // ── Chip SVG icons ────────────────────────────────────────────────────────────

  function _chipSVG(type) {
    const col = 'rgba(255,255,255,0.45)';
    const s   = `<svg width="13" height="13" viewBox="0 0 13 13" fill="none">`;
    if (type === 'feels')
      return s + `<circle cx="6.5" cy="5" r="2" stroke="${col}" stroke-width="1.2"/><line x1="6.5" y1="7" x2="6.5" y2="11" stroke="${col}" stroke-width="1.2" stroke-linecap="round"/><circle cx="6.5" cy="11" r="1.8" fill="${col}"/></svg>`;
    if (type === 'wind')
      return s + `<path d="M2 5h7a2 2 0 000-4" stroke="${col}" stroke-width="1.2" stroke-linecap="round" fill="none"/><path d="M2 8h5a2 2 0 010 4" stroke="${col}" stroke-width="1.2" stroke-linecap="round" fill="none"/></svg>`;
    if (type === 'rain')
      return s + `<path d="M3 7a3.5 3.5 0 017 0H3z" fill="${col}" opacity=".7"/><circle cx="5.5" cy="5" r="2" fill="${col}" opacity=".7"/><line x1="3.5" y1="10" x2="3" y2="12" stroke="${col}" stroke-width="1.3" stroke-linecap="round"/><line x1="6.5" y1="10" x2="6" y2="12" stroke="${col}" stroke-width="1.3" stroke-linecap="round"/><line x1="9.5" y1="10" x2="9" y2="12" stroke="${col}" stroke-width="1.3" stroke-linecap="round"/></svg>`;
    if (type === 'sunset')
      return s + `<circle cx="6.5" cy="5.5" r="2.5" fill="${col}" opacity=".75"/><line x1="6.5" y1="1" x2="6.5" y2="0" stroke="${col}" stroke-width="1.2" stroke-linecap="round"/><line x1="6.5" y1="11" x2="6.5" y2="10" stroke="${col}" stroke-width="1.2" stroke-linecap="round"/><line x1="11" y1="5.5" x2="10" y2="5.5" stroke="${col}" stroke-width="1.2" stroke-linecap="round"/><line x1="3" y1="5.5" x2="2" y2="5.5" stroke="${col}" stroke-width="1.2" stroke-linecap="round"/><line x1="9.5" y1="2" x2="9" y2="3" stroke="${col}" stroke-width="1.2" stroke-linecap="round"/><line x1="4" y1="8" x2="3.5" y2="9" stroke="${col}" stroke-width="1.2" stroke-linecap="round"/><path d="M2 9h9" stroke="${col}" stroke-width="1.2" stroke-linecap="round"/></svg>`;
    return '';
  }

  // ── Reminder icons ────────────────────────────────────────────────────────────

  function _remIconLeaf(col) {
    return `<svg class="rem-icon" width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M3 13c1-3 3-6 9-9-3 6-5 8-9 9z" fill="${col}" opacity=".85"/>
      <path d="M3 13c0-2 1-4 3-5" stroke="${col}" stroke-width="1" stroke-linecap="round" fill="none" opacity=".6"/>
    </svg>`;
  }

  function _remIconWaste(col) {
    return `<svg class="rem-icon" width="16" height="16" viewBox="0 0 16 16" fill="none">
      <rect x="4" y="5" width="8" height="9" rx="1.5" stroke="${col}" stroke-width="1.2" opacity=".85"/>
      <path d="M2 5h12M6 5V3h4v2" stroke="${col}" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/>
      <line x1="6.5" y1="7" x2="6.5" y2="12" stroke="${col}" stroke-width="1" stroke-linecap="round" opacity=".6"/>
      <line x1="9.5" y1="7" x2="9.5" y2="12" stroke="${col}" stroke-width="1" stroke-linecap="round" opacity=".6"/>
    </svg>`;
  }

  function _remIconSzambo(col) {
    // Stylised underground tank with fill level indicator
    return `<svg class="rem-icon" width="16" height="16" viewBox="0 0 16 16" fill="none">
      <rect x="2" y="5" width="12" height="8" rx="2" stroke="${col}" stroke-width="1.2" opacity=".85"/>
      <rect x="2" y="9" width="12" height="4" rx="0" fill="${col}" opacity=".22"
        style="clip-path:inset(0 0 0 0 round 0 0 2px 2px)"/>
      <path d="M6 5V3.5a2 2 0 014 0V5" stroke="${col}" stroke-width="1.2" stroke-linecap="round" opacity=".70"/>
      <line x1="5" y1="9" x2="11" y2="9" stroke="${col}" stroke-width="1" stroke-linecap="round" opacity=".55"/>
    </svg>`;
  }

  function _remIconCalendar(col) {
    return `<svg class="rem-icon" width="16" height="16" viewBox="0 0 16 16" fill="none">
      <rect x="2.5" y="3.5" width="11" height="10" rx="1.5" stroke="${col}" stroke-width="1.2" opacity=".85"/>
      <path d="M2.5 6.5h11" stroke="${col}" stroke-width="1.2" opacity=".85"/>
      <path d="M5.5 2.5v2.5M10.5 2.5v2.5" stroke="${col}" stroke-width="1.2" stroke-linecap="round" opacity=".70"/>
      <rect x="4.7" y="8.3" width="2.3" height="2.3" rx=".5" fill="${col}" opacity=".70"/>
    </svg>`;
  }

  // ── Register ───────────────────────────────────────────────────────────────────

  if (!customElements.get('aha-briefing-card')) {
    customElements.define('aha-briefing-card', BriefingCard);
  }
  if (!customElements.get('briefing-card')) {
    customElements.define('briefing-card', class extends BriefingCard {});
  }

  window.customCards = window.customCards || [];
  if (!window.customCards.find(c => c.type === 'aha-briefing-card')) {
    window.customCards.push({
      type: 'aha-briefing-card',
      name: 'AHA Briefing Card',
      description: 'Daily briefing: weather summary, smart forecast, presence & reminders',
    });
  }
})();
