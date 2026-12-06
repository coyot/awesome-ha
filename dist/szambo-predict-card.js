/**
 * szambo-predict-card.js — predykcja wywozu szamba, styl Apple Home
 *
 * INSTALACJA:
 *   1. Skopiuj do /config/www/szambo-predict-card.js
 *   2. Lovelace → Manage Resources → /local/szambo-predict-card.js (JavaScript Module)
 *
 * UŻYCIE:
 *   type: custom:szambo-predict-card
 *   entity_current:  sensor.szambo_zuzycie
 *   entity_rate:     sensor.szambo_przyrost_dzienny
 *   capacity:        10       # m³, domyślnie 10
 *   suppress_when_plan: true # opcjonalnie: w stanie planu/alarmu karta zwija się do jednej linii
 *                            # (alarm pokazuje już karta zbiornika — bez dublowania czerwieni)
 *   tap_action:              # opcjonalnie
 *     action: more-info
 */

const DEFAULTS = {
  CAPACITY: 10,
  WARN_OBSERVE: 7,
  WARN_PLAN: 9,
};

const COLORS = {
  GREEN:  window.AHA.THEME.SUCCESS,
  ORANGE: window.AHA.THEME.WARNING,
  RED:    window.AHA.THEME.ERROR,
  BLUE:   window.AHA.THEME.INFO,
};

class SzamboPredictCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._initialized = false;
  }

  setConfig(config) {
    if (!config.entity_current) {
      throw new Error('[szambo-predict-card] Wymagane: entity_current');
    }
    if (!config.entity_rate) {
      throw new Error('[szambo-predict-card] Wymagane: entity_rate');
    }

    this._config = {
      entity_current: config.entity_current,
      entity_rate: config.entity_rate,
      capacity: config.capacity ?? DEFAULTS.CAPACITY,
      warn_observe: config.warn_observe ?? DEFAULTS.WARN_OBSERVE,
      warn_plan: config.warn_plan ?? DEFAULTS.WARN_PLAN,
      tap_action: config.tap_action ?? { action: 'more-info' },
      slim: config.slim ?? false,
      suppress_when_plan: config.suppress_when_plan ?? false,
    };
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._initialized) {
      this._initialized = true;
      this._setupCard();
    }
    this._render();
  }

  getCardSize() {
    return this._config?.slim ? 1 : 2;
  }

  _val(entityId) {
    const entity = this._hass?.states?.[entityId];
    if (!entity) return null;
    const v = parseFloat(entity.state);
    return isNaN(v) ? null : v;
  }

  _handleTap(e) {
    e.stopPropagation();
    const action = this._config.tap_action?.action ?? 'more-info';

    if (action === 'none') return;

    const event = new Event('hass-action', {
      bubbles: true,
      composed: true,
    });
    event.detail = {
      config: {
        ...this._config.tap_action,
        entity: this._config.entity_current,
      },
      action: action,
    };
    this.dispatchEvent(event);
  }

  _setupCard() {
    const style = document.createElement('style');
    style.textContent = (this._config.slim ? this._getSlimStyles() : this._getStyles()) + this._getCollapsedStyles();
    this.shadowRoot.appendChild(style);

    const card = document.createElement('div');
    card.className = 'card';
    card.addEventListener('click', (e) => this._handleTap(e));
    this.shadowRoot.appendChild(card);
  }

  _getPolishPluralDays(num) {
    if (num === 1) return 'dzień';
    const mod10 = num % 10;
    const mod100 = num % 100;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
      return 'dni';
    }
    return 'dni';
  }

  _formatDate(daysToAdd) {
    const d = new Date();
    d.setDate(d.getDate() + daysToAdd);

    const dayName = new Intl.DateTimeFormat('pl-PL', { weekday: 'long' }).format(d);
    const dateStr = new Intl.DateTimeFormat('pl-PL', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(d);

    return { dayName, dateStr };
  }

  _render() {
    if (!this._hass || !this._initialized) return;

    const card = this.shadowRoot.querySelector('.card');
    if (!card) return;

    const cap = this._config.capacity;
    const current = this._val(this._config.entity_current);
    const rate = this._val(this._config.entity_rate);

    // Handle missing data
    if (current === null || rate === null) {
      card.innerHTML = this._renderError('Brak danych z czujników', 'Sprawdź konfigurację encji');
      return;
    }

    const remaining = Math.max(cap - current, 0);
    const days = rate > 0 ? remaining / rate : null;
    const weekly = rate * 7;
    const fillPct = Math.min(Math.max(Math.round((current / cap) * 100), 0), 100);

    // Date calculation
    let dateStr = null;
    let dayName = null;
    let daysInt = null;
    let daysLabel = '';

    if (days !== null && days > 0) {
      daysInt = Math.round(days);
      const formatted = this._formatDate(daysInt);
      dayName = formatted.dayName;
      dateStr = formatted.dateStr;
      daysLabel = this._getPolishPluralDays(daysInt);
    }

    // State determination
    const noData = rate <= 0 || days === null;
    const isFull = days !== null && days <= 0;

    const isPlan = current >= this._config.warn_plan;
    const isObserve = !isPlan && current >= this._config.warn_observe;

    const barColor = isPlan ? COLORS.RED : isObserve ? COLORS.ORANGE : COLORS.GREEN;
    const accentClr = noData || isFull ? COLORS.RED
                    : isPlan ? COLORS.RED
                    : isObserve ? COLORS.ORANGE
                    : COLORS.BLUE;

    const fmt = v => v.toFixed(3).replace('.', ',');
    const fmt2 = v => v.toFixed(2).replace('.', ',');

    // Tryb zwinięty: alarm/plan sygnalizuje karta zbiornika, tu tylko jedna cicha linia
    if (this._config.suppress_when_plan && (isFull || isPlan)) {
      card.classList.add('collapsed');
      card.innerHTML = this._renderCollapsed({ isFull, dateStr });
      return;
    }
    card.classList.remove('collapsed');

    const args = { noData, isFull, daysInt, daysLabel, dayName, dateStr, accentClr, barColor, fillPct, current, cap, rate, weekly, remaining, fmt, fmt2 };
    card.innerHTML = this._config.slim
      ? this._renderSlimContent(args)
      : this._renderContent(args);
  }

  _renderCollapsed({ isFull, dateStr }) {
    const right = isFull ? 'przekroczona' : (dateStr || '\u2014');
    return `
      <div class="collapsed-row">
        <span class="collapsed-lbl">Prognoza pełnego zbiornika</span>
        <span class="collapsed-val">${right}</span>
      </div>
    `;
  }

  _getCollapsedStyles() {
    return `
      .card.collapsed {
        display: block;
        padding: 12px 16px;
        border: 0.5px solid rgba(255,255,255,0.08);
        animation: none;
        box-shadow: none;
      }
      .collapsed-row {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 10px;
        font-size: 13px;
        line-height: 1.3;
      }
      .collapsed-lbl {
        color: rgba(255,255,255,0.62);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .collapsed-val {
        color: rgba(255,255,255,0.94);
        font-weight: 500;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
    `;
  }

  _renderError(title, subtitle) {
    return `
      <div class="top">
        <div class="top-left">
          <div class="eyebrow">następny wywóz szamba</div>
          <div class="no-data">${title}</div>
          <div style="font-size:12px;color:rgba(255,255,255,0.48);margin-top:4px;">${subtitle}</div>
        </div>
        <div class="icon-box">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="${COLORS.RED}">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/>
          </svg>
        </div>
      </div>
    `;
  }

  _renderContent({ noData, isFull, daysInt, daysLabel, dayName, dateStr, accentClr, barColor, fillPct, current, cap, rate, weekly, remaining, fmt, fmt2 }) {
    return `
      <div class="top">
        <div class="top-left">
          <div class="eyebrow">następny wywóz szamba</div>
          ${noData ? `
            <div class="no-data">Brak danych</div>
            <div class="subtitle">Za mało historii zużycia</div>
          ` : isFull ? `
            <div class="no-data">Szambo pełne!</div>
            <div class="subtitle alert">Wywóz natychmiast</div>
          ` : `
            <div class="countdown">
              <span class="days-num">${daysInt}</span>
              <span class="days-lbl">${daysLabel}</span>
            </div>
            <div class="date-row">
              <span class="date-dayname" style="color: ${accentClr};">📅 ${dayName}</span>
              <span class="date-str">${dateStr}</span>
            </div>
          `}
        </div>
        <div class="icon-box">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="${accentClr}">
            <path d="M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2V6a2 2 0 00-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2zM7 12h5v5H7z"/>
          </svg>
        </div>
      </div>

      <div class="progress-section">
        <div class="progress-labels">
          <span>ostatni wywóz · 0 m³</span>
          <span class="today" style="color: ${barColor};">dziś · ${fmt2(current)} m³</span>
          <span>${cap} m³</span>
        </div>
        <div class="track">
          <div class="track-fill" style="width: ${fillPct}%; background: linear-gradient(to right, ${COLORS.GREEN}, ${barColor});"></div>
          <div class="track-dot" style="left: ${fillPct}%; border-color: ${barColor};"></div>
        </div>
      </div>

      <div class="metrics">
        <div class="metric">
          <div class="metric-label">dziennie</div>
          <div class="metric-val">${fmt(rate)}<span class="metric-unit"> m³</span></div>
        </div>
        <div class="metric">
          <div class="metric-label">tygodniowo</div>
          <div class="metric-val">${fmt2(weekly)}<span class="metric-unit"> m³</span></div>
        </div>
        <div class="metric">
          <div class="metric-label">pozostało</div>
          <div class="metric-val">${fmt2(remaining)}<span class="metric-unit"> m³</span></div>
        </div>
      </div>
    `;
  }

  _renderSlimContent({ noData, isFull, daysInt, daysLabel, dayName, dateStr, accentClr, barColor, fillPct, current, cap, rate, remaining, fmt, fmt2 }) {
    const alertBgRgb = accentClr === COLORS.RED ? '255,59,48' : accentClr === COLORS.ORANGE ? '255,149,0' : accentClr === COLORS.BLUE ? '10,132,255' : '52,199,89';

    if (noData || isFull) {
      return `
        <div class="color-bar" style="background:${COLORS.RED}"></div>
        <div class="body">
          <div class="content">
            <div class="title-row">
              <span class="title">Wywóz szamba</span>
              <span class="badge" style="color:${COLORS.RED};background:rgba(255,59,48,0.16);">
                <span class="badge-dot" style="background:${COLORS.RED}"></span>
                ${isFull ? 'Szambo pełne!' : 'Brak danych'}
              </span>
            </div>
            <div class="sub">${isFull ? 'Wywóz natychmiast' : 'Za mało historii zużycia'}</div>
          </div>
          <div class="metric"><div class="metric-val" style="color:${COLORS.RED}">!</div></div>
        </div>
      `;
    }

    return `
      <div class="color-bar" style="background:${accentClr}"></div>
      <div class="body">
        <div class="content">
          <div class="title-row">
            <span class="title">Wywóz szamba</span>
            <span class="badge" style="color:${accentClr};background:rgba(${alertBgRgb},0.16);">
              <span class="badge-dot" style="background:${accentClr}"></span>
              ${accentClr === COLORS.RED ? 'Zaplanuj!' : accentClr === COLORS.ORANGE ? 'Obserwuj' : 'W terminie'}
            </span>
          </div>
          <div class="date-row">
            <span class="date-icon">📅</span>
            <span class="date-name" style="color:${accentClr}">${dayName}</span>
            <span class="date-str">${dateStr}</span>
          </div>
        </div>
        <div class="metric">
          <div class="metric-val" style="color:${accentClr}">${daysInt}</div>
          <div class="metric-lbl">${daysLabel}</div>
        </div>
      </div>
    `;
  }

  _getSlimStyles() {
    return `
      :host { display: block; }
      .card {
        background: linear-gradient(150deg, #0b1120 0%, #0d1828 100%);
        border-radius: 16px;
        padding: 14px 16px;
        box-sizing: border-box;
        font-family: -apple-system, system-ui, sans-serif;
        -webkit-font-smoothing: antialiased;
        border: 0.5px solid rgba(255,255,255,0.08);
        cursor: pointer;
        display: flex;
        gap: 12px;
        align-items: stretch;
      }
      .card:active { transform: scale(0.97); transition: transform 0.15s ease; }

      .color-bar {
        width: 4px;
        border-radius: 3px;
        flex-shrink: 0;
        align-self: stretch;
        transition: background 0.4s ease;
      }

      .body {
        flex: 1;
        display: flex;
        gap: 10px;
        align-items: center;
        min-width: 0;
      }

      .content {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 5px;
      }

      .title-row {
        display: flex;
        align-items: center;
        gap: 7px;
      }
      .title {
        font-size: 13px;
        font-weight: 600;
        color: rgba(255,255,255,0.90);
        letter-spacing: -0.2px;
      }
      .badge {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 10px;
        font-weight: 500;
        border-radius: 6px;
        padding: 2px 6px;
      }
      .badge-dot {
        width: 5px;
        height: 5px;
        border-radius: 50%;
        flex-shrink: 0;
      }

      .date-row {
        display: flex;
        align-items: baseline;
        gap: 5px;
      }
      .date-icon { font-size: 11px; }
      .date-name {
        font-size: 12px;
        font-weight: 600;
        letter-spacing: -0.2px;
        text-transform: capitalize;
        transition: color 0.3s ease;
      }
      .date-str {
        font-size: 11px;
        color: rgba(255,255,255,0.50);
      }

      .stats-row {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
      }
      .stat {
        display: inline-flex;
        align-items: baseline;
        gap: 3px;
      }
      .stat-lbl {
        font-size: 10px;
        color: rgba(255,255,255,0.48);
        text-transform: uppercase;
        letter-spacing: 0.2px;
      }
      .stat-val {
        font-size: 11px;
        font-weight: 600;
        color: rgba(255,255,255,0.80);
        font-variant-numeric: tabular-nums;
        letter-spacing: -0.2px;
      }
      .stat-sep {
        font-size: 10px;
        color: rgba(255,255,255,0.48);
      }

      .sub {
        font-size: 11px;
        color: rgba(255,255,255,0.50);
      }

      /* right countdown */
      .metric {
        flex-shrink: 0;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        justify-content: center;
        gap: 2px;
      }
      .metric-val {
        font-size: 28px;
        font-weight: 600;
        letter-spacing: -1.5px;
        line-height: 1;
        font-variant-numeric: tabular-nums;
        transition: color 0.3s ease;
      }
      .metric-lbl {
        font-size: 11px;
        font-weight: 400;
        color: rgba(255,255,255,0.50);
        text-align: right;
      }
    `;
  }

  _getStyles() {
    return `
      :host {
        display: block;
      }
      .card {
        background: linear-gradient(150deg, #0b1120 0%, #0d1828 100%);
        border-radius: 20px;
        padding: 16px 18px;
        box-sizing: border-box;
        font-family: -apple-system, system-ui, sans-serif;
        -webkit-font-smoothing: antialiased;
        cursor: pointer;
        transition: transform 0.15s ease, opacity 0.15s ease;
      }
      .card:active {
        transform: scale(0.98);
        opacity: 0.9;
      }

      .top {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        margin-bottom: 16px;
      }
      .eyebrow {
        font-size: 11px;
        color: rgba(255,255,255,0.48);
        margin-bottom: 4px;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }
      .countdown {
        display: flex;
        align-items: baseline;
        gap: 5px;
        line-height: 1;
      }
      .days-num {
        font-size: 46px;
        font-weight: 600;
        color: #fff;
        letter-spacing: -2px;
        transition: all 0.3s ease;
      }
      .days-lbl {
        font-size: 18px;
        color: rgba(255,255,255,0.48);
      }
      .date-row {
        display: flex;
        align-items: baseline;
        gap: 6px;
        margin-top: 5px;
      }
      .date-dayname {
        font-size: 14px;
        font-weight: 600;
        text-transform: capitalize;
        transition: color 0.3s ease;
      }
      .date-str {
        font-size: 12px;
        color: rgba(255,255,255,0.62);
      }
      .no-data {
        font-size: 20px;
        font-weight: 600;
        color: ${COLORS.RED};
        margin-top: 6px;
      }
      .subtitle {
        font-size: 12px;
        color: rgba(255,255,255,0.48);
        margin-top: 4px;
      }
      .subtitle.alert {
        color: #FF6B6B;
      }
      .icon-box {
        width: 52px;
        height: 52px;
        border-radius: 16px;
        background: rgba(255,255,255,0.05);
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        transition: transform 0.2s ease;
      }

      /* pasek postępu */
      .progress-section {
        margin-bottom: 14px;
      }
      .progress-labels {
        display: flex;
        justify-content: space-between;
        margin-bottom: 5px;
      }
      .progress-labels span {
        font-size: 10px;
        color: rgba(255,255,255,0.48);
      }
      .progress-labels .today {
        font-weight: 500;
        transition: color 0.3s ease;
      }
      .track {
        height: 5px;
        background: rgba(255,255,255,0.08);
        border-radius: 3px;
        position: relative;
        margin-bottom: 4px;
        overflow: hidden;
      }
      .track-fill {
        height: 100%;
        border-radius: 3px;
        transition: width 0.5s ease, background 0.3s ease;
      }
      .track-dot {
        position: absolute;
        top: 50%;
        transform: translate(-50%, -50%);
        width: 13px;
        height: 13px;
        border-radius: 50%;
        background: #fff;
        border: 2.5px solid;
        box-shadow: 0 2px 4px rgba(0,0,0,0.2);
        transition: left 0.5s ease, border-color 0.3s ease;
      }

      /* metryki */
      .metrics {
        display: flex;
        gap: 8px;
      }
      .metric {
        flex: 1;
        background: rgba(255,255,255,0.05);
        border-radius: 12px;
        padding: 9px 11px;
        transition: transform 0.2s ease;
      }
      .metric:hover {
        transform: translateY(-1px);
      }
      .metric-label {
        font-size: 10px;
        color: rgba(255,255,255,0.48);
        margin-bottom: 3px;
        text-transform: uppercase;
        letter-spacing: 0.3px;
      }
      .metric-val {
        font-size: 15px;
        font-weight: 500;
        color: #fff;
      }
      .metric-unit {
        font-size: 10px;
        color: rgba(255,255,255,0.48);
        margin-left: 1px;
      }
    `;
  }
}

customElements.define('aha-szambo-predict-card', SzamboPredictCard);
// legacy alias (dashboardy z czasów osobnych plików w /www)
if (!customElements.get('szambo-predict-card')) customElements.define('szambo-predict-card', class extends SzamboPredictCard {});

window.customCards = window.customCards || [];
window.customCards.push({
  type:        'aha-szambo-predict-card',
  name:        'Szambo Predict Card',
  preview:     false,
  description: 'Predykcja wywozu szamba z countdown i paskiem postępu.',
});