/**
 * switch-socket-card.js — AHA Switch / Socket Card
 *
 * OFF → identyczny styl z kontaktron-card (closed): ciemny, wyciszony, brak animacji
 * ON  → żółty glow, pulsowanie, ikona z drop-shadow — jak dotychczasowy switch_socket.yaml
 *
 * Tap: natywny popup HA (more-info z wbudowanym togglem)
 *
 * Config:
 *   entity:  (required) switch.* | input_boolean.*
 *   name:    (optional) override nazwy
 *   icon:    (optional) MDI icon string (np. 'mdi:power-socket-eu') zamiast domyślnego SVG
 *   variant: (optional) 'tree' — choinka z migoczącymi lampkami (ciepły zielono-złoty glow),
 *            etykieta stanu „świeci”
 */

const SW_STYLES = `
  :host { display: block; width: 100%; height: 100%; }

  @keyframes sw-pulse {
    0%,100% { box-shadow: 0 0 0 0   rgba(255,214,10,0); }
    50%     { box-shadow: 0 0 0 5px rgba(255,214,10,0.18); }
  }
  .card {
    width: 100%; aspect-ratio: 1 / 1;
    border-radius: 20px;
    padding: 10px 10px 8px;
    display: flex; flex-direction: column;
    position: relative; cursor: pointer;
    transition: transform .15s ease, border-color .4s ease, background .4s ease;
    border: 1px solid rgba(255,255,255,0.06);
    box-sizing: border-box;
    font-family: -apple-system, system-ui, sans-serif;
    -webkit-tap-highlight-color: transparent; user-select: none;
  }
  .card:active { transform: scale(0.96); }

  /* ── OFF — identyczny z kontaktron .closed ── */
  .card.off { background: linear-gradient(150deg, #0b1120 0%, #0d1828 100%); }
  .card.off .glow { background: none; }

  /* ── ON — żółty glow ── */
  .card.on {
    background: linear-gradient(145deg,#2a2508,#1a1a0e);
    border-color: rgba(255,214,10,0.25);
    animation: sw-pulse 2.8s ease-in-out infinite;
  }
  .card.on .glow {
    background: radial-gradient(ellipse at 30% 30%, rgba(255,214,10,0.11) 0%, transparent 68%);
  }

  .glow {
    position: absolute; inset: 0; border-radius: 19px;
    pointer-events: none; transition: background .4s ease;
  }

  /* ── Etykieta stanu — jak w kontaktronie: absolutna u góry, nie przesuwa ikony ── */
  .state-text {
    position: absolute; top: 10px; left: 0; right: 0; z-index: 5;
    text-align: center; pointer-events: none;
    font-size: 9px; font-weight: 600;
    letter-spacing: .06em; text-transform: uppercase;
    transition: color .4s ease, opacity .4s ease;
  }
  .off .state-text { opacity: 0; }
  .on  .state-text { opacity: 1; color: rgba(255,214,10,0.90); }

  /* ── Icon area — jak kontaktron ── */
  .icon-area {
    flex: 1; display: flex; align-items: center; justify-content: center;
    position: relative; z-index: 2;
  }
  .icon-bg {
    width: 42px; height: 42px; border-radius: 12px;
    display: flex; align-items: center; justify-content: center;
    transition: background .4s ease;
  }
  .off .icon-bg { background: rgba(142,142,147,0.12); }
  .on  .icon-bg { background: rgba(255,214,10,0.18); }

  /* ha-icon fallback gdy config.icon ustawiony */
  ha-icon {
    --mdc-icon-size: 24px;
    transition: color .4s ease, filter .4s ease;
  }
  .off ha-icon { color: #8e8e93; }
  .on  ha-icon { color: #FFD60A; filter: drop-shadow(0 0 5px rgba(255,214,10,0.5)); }

  /* ── Name — jak kontaktron .name ── */
  .name {
    text-align: center; font-size: 12px; font-weight: 600;
    color: rgba(255,255,255,0.65);
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    padding-bottom: 4px; position: relative; z-index: 2; flex-shrink: 0;
    transition: color .4s ease;
  }
  .on .name { color: rgba(255,255,255,0.90); }

  /* ── variant: tree (choinka) ── */
  @keyframes sw-tree-pulse {
    0%,100% { box-shadow: 0 0 0 0   rgba(255,196,92,0); }
    50%     { box-shadow: 0 0 0 5px rgba(255,196,92,0.18); }
  }
  @keyframes sw-twinkle {
    0%,100% { opacity: 1; }
    45%     { opacity: .2; }
    60%     { opacity: .4; }
  }
  @keyframes sw-star {
    0%,100% { opacity: 1;   transform: scale(1); }
    50%     { opacity: .75; transform: scale(.88); }
  }
  .tree.on {
    background: linear-gradient(145deg,#0f2216,#16180c);
    border-color: rgba(255,196,92,0.25);
    animation: sw-tree-pulse 3.0s ease-in-out infinite;
  }
  .tree.on .glow { background: radial-gradient(ellipse at 50% 45%, rgba(255,196,92,0.13) 0%, transparent 68%); }
  .tree.on .state-text { color: rgba(255,206,120,0.92); }
  .tree .icon-bg { width: 52px; height: 52px; border-radius: 14px; }
  .tree.on .icon-bg { background: rgba(120,190,110,0.14); }
  .tw   { animation: sw-twinkle var(--d,1.8s) ease-in-out var(--dl,0s) infinite; }
  .star { transform-box: fill-box; transform-origin: center; animation: sw-star 2.6s ease-in-out infinite; }

`;

/* ── Inline SVG icons ── */
const _svgOn = `<svg width="26" height="26" viewBox="0 0 24 24" fill="none"
    style="filter:drop-shadow(0 0 5px rgba(255,214,10,0.5));flex-shrink:0;">
  <circle cx="12" cy="10" r="5" stroke="#FFD60A" stroke-width="1.6"/>
  <path d="M9 15h6l-.5 3a1 1 0 01-1 .8h-3a1 1 0 01-1-.8L9 15z"
        stroke="#FFD60A" stroke-width="1.4" fill="rgba(255,214,10,0.15)"/>
  <line x1="9.5" y1="18.5" x2="14.5" y2="18.5"
        stroke="#FFD60A" stroke-width="1.4" stroke-linecap="round"/>
  <line x1="12" y1="5" x2="12" y2="3.5"
        stroke="#FFD60A" stroke-width="1.4" stroke-linecap="round"/>
  <line x1="16.5" y1="6.5" x2="17.5" y2="5.5"
        stroke="#FFD60A" stroke-width="1.4" stroke-linecap="round"/>
  <line x1="7.5" y1="6.5" x2="6.5" y2="5.5"
        stroke="#FFD60A" stroke-width="1.4" stroke-linecap="round"/>
</svg>`;

const _svgOff = `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;">
  <circle cx="12" cy="10" r="5" stroke="#8e8e93" stroke-width="1.6"/>
  <path d="M9 15h6l-.5 3a1 1 0 01-1 .8h-3a1 1 0 01-1-.8L9 15z"
        stroke="#8e8e93" stroke-width="1.4"/>
  <line x1="9.5" y1="18.5" x2="14.5" y2="18.5"
        stroke="#8e8e93" stroke-width="1.4" stroke-linecap="round"/>
</svg>`;

/* ── Choinka — sylwetka 3 kondygnacji, girlanda żarówek, gwiazda ── */
function _svgTree(on) {
  const g1 = on ? '#2f7d45' : '#2a3340', g2 = on ? '#3a9152' : '#313b49', g3 = on ? '#46a35e' : '#384353';
  const bulbs = [
    [16,9.5],[13.6,12.4],[18.6,12.6],
    [11.2,16.4],[15,17.2],[19,16.8],[21.4,15.6],
    [8.8,21.6],[12.6,22.4],[16.4,22.8],[20.2,22.2],[23.4,21.2],
  ];
  const cols = ['#ffd27a','#ff8a7a','#ffd27a','#8fd3ff','#ffd27a','#ff8a7a','#ffd27a','#8fd3ff','#ffd27a','#ff8a7a','#ffd27a','#8fd3ff'];
  const b = bulbs.map(([x,y],i) => on
    ? `<circle class="tw" cx="${x}" cy="${y}" r="1.15" fill="${cols[i]}" style="--dl:${((i*37)%17)/10}s;--d:${(1.3+((i*13)%9)/6).toFixed(2)}s"/>`
    : `<circle cx="${x}" cy="${y}" r="1" fill="#1d232d" stroke="rgba(255,255,255,.10)" stroke-width=".35"/>`).join('');
  const garland = `stroke="${on ? 'rgba(255,214,140,.45)' : 'rgba(255,255,255,.08)'}" stroke-width=".55" fill="none"`;
  const star = on
    ? `<path class="star" d="M16 2.2 L17.1 4.6 L19.6 4.8 L17.7 6.4 L18.3 8.9 L16 7.6 L13.7 8.9 L14.3 6.4 L12.4 4.8 L14.9 4.6 Z" fill="#ffd25a" style="filter:drop-shadow(0 0 2.5px rgba(255,210,90,.95))"/>`
    : `<path d="M16 2.2 L17.1 4.6 L19.6 4.8 L17.7 6.4 L18.3 8.9 L16 7.6 L13.7 8.9 L14.3 6.4 L12.4 4.8 L14.9 4.6 Z" fill="#3a4250"/>`;
  return `<svg width="34" height="34" viewBox="0 0 32 32" overflow="visible" style="flex-shrink:0">
    ${on ? '<ellipse cx="16" cy="18" rx="13" ry="12" fill="rgba(255,196,92,.12)" style="filter:blur(4px)"/>' : ''}
    <rect x="14.4" y="25.5" width="3.2" height="4" rx=".8" fill="${on ? '#6b4a2e' : '#2a2f38'}"/>
    <path d="M16 6.5 L21.5 13.5 H10.5 Z" fill="${g3}"/>
    <path d="M16 10 L24 19 H8 Z" fill="${g2}"/>
    <path d="M16 14.5 L26.5 25.5 H5.5 Z" fill="${g1}"/>
    <path d="M12.6 12.2 Q16 13.6 19.4 12.4" ${garland}/>
    <path d="M10.4 16.6 Q16 18.6 22 15.4" ${garland}/>
    <path d="M8.2 21.8 Q16 24 24 21" ${garland}/>
    <g style="filter:${on ? 'drop-shadow(0 0 1.4px rgba(255,200,110,.9))' : 'none'}">${b}</g>
    ${star}
  </svg>`;
}

class AhaSwitchSocketCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._built = false;
  }

  setConfig(config) {
    if (!config.entity) throw new Error('switch-socket-card: brak pola "entity"');
    this._config = config;
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._built) { this._build(); this._built = true; }
    this._update();
  }

  /* ── Build DOM once ── */
  _build() {
    const shadow = this.shadowRoot;

    const style = document.createElement('style');
    style.textContent = SW_STYLES;
    shadow.appendChild(style);

    this._card = document.createElement('div');
    this._card.className = 'card off';
    this._card.innerHTML = `
      <div class="glow"></div>
      <div class="state-text">wyłączone</div>
      <div class="icon-area">
        <div class="icon-bg">
          <div class="icon-inner"></div>
        </div>
      </div>
      <div class="name">—</div>
    `;

    this._card.addEventListener('click', () => this._moreInfo());

    shadow.appendChild(this._card);

    this._iconEl  = shadow.querySelector('.icon-inner');
    this._stateEl = shadow.querySelector('.state-text');
    this._nameEl  = shadow.querySelector('.name');

    /* ha-icon — tworzymy raz jeśli config.icon ustawiony */
    if (this._config?.icon) {
      this._haIcon = document.createElement('ha-icon');
      this._iconEl.appendChild(this._haIcon);
    }
  }

  /* ── Update on state change ── */
  _update() {
    if (!this._hass || !this._config) return;
    const stateObj = this._hass.states[this._config.entity];
    if (!stateObj) return;

    const on   = stateObj.state === 'on';
    const tree = this._config.variant === 'tree';
    const name = this._config.name
               || stateObj.attributes.friendly_name
               || this._config.entity;

    this._card.className      = `card ${on ? 'on' : 'off'}${tree ? ' tree' : ''}`;
    this._stateEl.textContent = on ? (tree ? 'świeci' : 'włączone') : 'wyłączone';
    this._nameEl.textContent  = name;

    if (tree) {
      // redraw only on state flip — keeps twinkle animation smooth
      if (this._lastOn !== on) this._iconEl.innerHTML = _svgTree(on);
    } else if (this._config.icon) {
      if (this._haIcon) this._haIcon.setAttribute('icon', this._config.icon);
    } else {
      this._iconEl.innerHTML = on ? _svgOn : _svgOff;
    }
    this._lastOn = on;
  }

  _moreInfo() {
    this.dispatchEvent(new CustomEvent('hass-more-info', {
      bubbles: true, composed: true,
      detail: { entityId: this._config.entity },
    }));
  }

  getCardSize() { return 2; }

  static getConfigElement() { return document.createElement('div'); }

  static getStubConfig() {
    return { entity: 'switch.example', name: 'Gniazdko' };
  }
}

customElements.define('aha-switch-socket-card', AhaSwitchSocketCard);
if (!customElements.get('switch-socket-card'))
  customElements.define('switch-socket-card', class extends AhaSwitchSocketCard {});

window.customCards = window.customCards || [];
window.customCards.push({
  type:        'aha-switch-socket-card',
  name:        'Switch / Socket Card',
  description: 'Karta przełącznika/gniazdka — OFF jak kontaktron, ON żółty glow. Tap: natywny popup HA.',
  preview:     true,
});
