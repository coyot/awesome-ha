/**
 * aha-section-title-card — pigułka nagłówka sekcji (jeden styl dla całego dashboardu).
 * Rejestracja: aha-section-title-card (alias: section-title-card)
 *
 *   - type: custom:aha-section-title-card
 *     title: Prognoza godzinowa
 *     live: true        # opcjonalnie — zielona, mrugająca kropka „na żywo”
 *     color: '#5AC8FA'  # opcjonalnie — kolor kropki i tekstu
 */
(function () {
  'use strict';
  if (customElements.get('aha-section-title-card')) return;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  class AhaSectionTitleCard extends HTMLElement {
    setConfig(config) {
      if (!config || !config.title) throw new Error('aha-section-title-card: wymagane „title”');
      this._config = config;
      this._render();
    }
    set hass(_h) { /* statyczna — bez stanu */ }
    getCardSize() { return 1; }
    getGridOptions() { return { columns: 'full' }; }

    _render() {
      if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
      const c = this._config;
      const color = c.color || '#5AC8FA';
      const dot = c.live ? (window.AHA?.ACCENT?.WORK || '#97C459') : color;
      this.shadowRoot.innerHTML = `<style>
        :host { display:block; }
        .wrap { padding:8px 4px 4px; }
        .pill { display:inline-flex; align-items:center; gap:6px; background:#1A2540; border-radius:20px;
          padding:4px 12px 4px 8px; font-family:-apple-system,system-ui,sans-serif; }
        i { width:6px; height:6px; border-radius:50%; background:${dot}; flex-shrink:0; }
        i.live { animation: aha-sec-blink 2.4s ease-in-out infinite; }
        span { font-size:10px; font-weight:700; letter-spacing:.07em; text-transform:uppercase; color:${color}; }
        @keyframes aha-sec-blink { 0%,100% { opacity:1 } 50% { opacity:.35 } }
        @media (prefers-reduced-motion: reduce) { i.live { animation:none } }
      </style><div class="wrap"><div class="pill"><i class="${c.live ? 'live' : ''}"></i><span>${esc(c.title)}</span></div></div>`;
    }
  }

  customElements.define('aha-section-title-card', AhaSectionTitleCard);
  if (!customElements.get('section-title-card')) customElements.define('section-title-card', class extends AhaSectionTitleCard {});
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'aha-section-title-card', name: 'AHA Section Title', description: 'Pigułka nagłówka sekcji' });
})();
