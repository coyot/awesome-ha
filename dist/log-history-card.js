/**
 * aha-log-history-card.js
 * Log History Card — Timeline · Ikony · Avatary · Paginacja
 *
 * Czyta wpisy JSON z input_text.log_h1 … input_text.log_hN
 * Obsługiwane typy: porecz | szambo | wjazd | kontaktrony_22 | kontaktrony_deszcz | kwiaty | wiatrak_biuro | biuro_prad | nawodnienie_ogrod2 | garden_ambient | lampka_wejscie | sople | choinka
 *
 * Config:
 *   slots:     (optional) liczba slotów do odczytu, default: 50
 *   page_size: (optional) wpisy na stronę, default: 10
 *   person_tk: (optional) entity_id osoby TK, default: person.tk
 *   person_mk: (optional) entity_id osoby MK, default: person.mk
 *
 * Usage:
 *   type: custom:aha-log-history-card
 *
 * Registration: aha-log-history-card + alias log-history-card
 */

const LH_STYLES = `
  :host { display: block; width: 100%; }
  * { box-sizing: border-box; }

  .card {
    background: linear-gradient(150deg, #0b1120 0%, #0d1828 100%);
    border-radius: 20px;
    padding: 16px;
    font-family: -apple-system, system-ui, sans-serif;
    -webkit-tap-highlight-color: transparent;
    user-select: none;
  }

  /* ── Range tabs ── */
  .range-row {
    display: flex;
    gap: 5px;
    margin-bottom: 14px;
  }
  .range-btn {
    padding: 4px 11px;
    border-radius: 20px;
    cursor: pointer;
    border: 0.5px solid rgba(255,255,255,0.10);
    background: rgba(255,255,255,0.04);
    font-size: 11px;
    font-weight: 500;
    color: rgba(255,255,255,0.48);
    transition: background .2s ease, color .2s ease, border-color .2s ease;
  }
  .range-btn.active {
    border-color: rgba(255,255,255,0.22);
    background: rgba(255,255,255,0.11);
    font-weight: 600;
    color: rgba(255,255,255,0.72);
  }

  /* ── Timeline container ── */
  .timeline {
    position: relative;
    padding-left: 36px;
  }
  .timeline-line {
    position: absolute;
    left: 13px;
    top: 6px;
    bottom: 6px;
    width: 1px;
    background: rgba(255,255,255,0.07);
  }

  /* ── Day separator ── */
  .day-sep {
    font-size: 10px;
    font-weight: 600;
    letter-spacing: .05em;
    text-transform: uppercase;
    color: rgba(255,255,255,0.48);
    padding: 10px 0 8px;
    margin-left: -36px;
  }
  .day-sep.first { padding-top: 0; }

  /* ── Entry row ── */
  .entry {
    position: relative;
    padding-bottom: 12px;
  }
  .entry-node {
    position: absolute;
    left: -36px;
    top: 0;
    width: 26px;
    height: 26px;
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    outline: 1px solid transparent;
  }
  .entry-body {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
    padding-top: 3px;
  }
  .entry-main { flex: 1; min-width: 0; }
  .entry-title {
    font-size: 12px;
    font-weight: 600;
    line-height: 1.25;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .entry-detail {
    font-size: 11px;
    color: rgba(255,255,255,0.48);
    margin-top: 2px;
    line-height: 1.3;
    white-space: normal;
  }
  .entry-right {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
    flex-shrink: 0;
  }
  .entry-time {
    font-size: 10px;
    color: rgba(255,255,255,0.48);
    font-weight: 500;
    white-space: nowrap;
  }

  /* ── Avatars ── */
  .avatars { display: flex; align-items: center; }
  .avatar {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    border: 1.5px solid #1c1c1e;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .avatar img { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; }
  .avatar span { font-size: 7px; font-weight: 700; }

  /* ── Empty state ── */
  .empty {
    text-align: center;
    padding: 28px 0;
    font-size: 12px;
    color: rgba(255,255,255,0.48);
  }

  /* ── Load more ── */
  .load-more {
    margin-top: 12px;
    width: 100%;
    padding: 8px;
    border-radius: 10px;
    cursor: pointer;
    border: 0.5px solid rgba(255,255,255,0.08);
    background: rgba(255,255,255,0.04);
    font-size: 11px;
    font-weight: 500;
    color: rgba(255,255,255,0.48);
    text-align: center;
    transition: background .15s ease;
  }
  .load-more:active { background: rgba(255,255,255,0.08); }
`;

// ── IIFE — żeby helper functions nie wyciekały do globalnego scope w bundlu ──
(function () {

// ── SVG ICONS ────────────────────────────────────────────────────────────────

function iconSvg(e) {
  const s = (color, path) =>
    `<svg viewBox="0 0 24 24" fill="none" width="13" height="13">${path(color)}</svg>`;

  if (e.typ === 'porecz') {
    if (e.akcja === 'ON') return s('rgba(255,214,10,0.9)', c => `
      <circle cx="12" cy="12" r="4" fill="${c}"/>
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
        stroke="${c.replace('0.9','0.7')}" stroke-width="2" stroke-linecap="round"/>`);
    if (e.akcja === 'KEEP') return s('rgba(255,159,10,0.80)', c => `
      <circle cx="12" cy="12" r="4" fill="${c}" opacity=".5"/>
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2"
        stroke="${c}" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M12 7v5l3 3" stroke="${c}" stroke-width="1.8" stroke-linecap="round"/>`);
    return s('rgba(150,150,155,0.50)', c => `
      <circle cx="12" cy="12" r="5" stroke="${c}" stroke-width="1.8"/>
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2"
        stroke="${c.replace('0.50','0.25')}" stroke-width="1.5" stroke-linecap="round"/>`);
  }

  if (e.typ === 'szambo') { const sc = e.akcja === 'ALERT_KRYTYCZNY' ? 'rgba(255,69,58,0.85)' : 'rgba(255,159,10,0.85)'; return s(sc, c => `
    <rect x="3" y="11" width="18" height="8" rx="2" fill="${c.replace('0.85','0.45')}"/>
    <path d="M7 11V8a5 5 0 0110 0v3" stroke="${c}" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="8" cy="15" r="1" fill="${c}"/>
    <circle cx="16" cy="15" r="1" fill="${c}"/>`) }

  if (e.typ === 'wjazd') {
    const people = Array.isArray(e.kto) ? e.kto : [e.kto];
    const col = people.length > 1 || people[0] === 'mk'
      ? 'rgba(191,90,242,0.85)' : 'rgba(10,132,255,0.85)';
    return s(col, c => `
      <path d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
        stroke="${c}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`);
  }

  if (e.typ === 'kontaktrony_22') {
    const col = e.otwarte > 0 ? 'rgba(255,69,58,0.85)' : 'rgba(52,199,89,0.85)';
    return s(col, c => `
      <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"
        fill="${c.replace('0.85','0.25')}" stroke="${c}" stroke-width="1.6"/>
      <circle cx="12" cy="9" r="2.5" fill="${c}"/>`);
  }

  if (e.typ === 'garden_ambient') {
    const col = e.akcja === 'ON' ? 'rgba(255,179,71,0.85)' : 'rgba(99,99,102,0.75)';
    return s(col, c => `
      <circle cx="12" cy="12" r="4" stroke="${c}" stroke-width="1.7" fill="none"/>
      <path d="M12 2v2M12 20v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M2 12h2M20 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"
        stroke="${c}" stroke-width="1.7" stroke-linecap="round"/>`);
  }

  if (e.typ === 'kontaktrony_deszcz') {
    const col = 'rgba(90,170,255,0.85)';
    return s(col, c => `
      <path d="M20 17.58A5 5 0 0018 8h-1.26A8 8 0 104 15.25" stroke="${c}" stroke-width="1.7"
        stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <line x1="8" y1="19" x2="8" y2="21" stroke="${c}" stroke-width="1.7" stroke-linecap="round"/>
      <line x1="8" y1="13" x2="8" y2="15" stroke="${c}" stroke-width="1.7" stroke-linecap="round"/>
      <line x1="12" y1="21" x2="12" y2="23" stroke="${c}" stroke-width="1.7" stroke-linecap="round"/>
      <line x1="12" y1="15" x2="12" y2="17" stroke="${c}" stroke-width="1.7" stroke-linecap="round"/>
      <line x1="16" y1="19" x2="16" y2="21" stroke="${c}" stroke-width="1.7" stroke-linecap="round"/>`);
  }

  if (e.typ === 'kwiaty') {
    const col = e.akcja === 'OPEN' ? 'rgba(52,199,89,0.88)' : 'rgba(142,142,147,0.55)';
    return s(col, c => `
      <path d="M12 21v-8" stroke="${c}" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M12 13c0 0-3-2-3-5a3 3 0 016 0c0 3-3 5-3 5z"
        fill="${c.replace(/[\d.]+\)$/, '0.28)')}" stroke="${c}" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M12 15c0 0 2.5-1.5 4-4" stroke="${c.replace(/[\d.]+\)$/, '0.55)')}" stroke-width="1.3" stroke-linecap="round"/>
      <path d="M12 17c0 0-2.5-1-3.5-3.5" stroke="${c.replace(/[\d.]+\)$/, '0.55)')}" stroke-width="1.3" stroke-linecap="round"/>
    `);
  }

  if (e.typ === 'wiatrak_biuro') {
    const col = e.akcja === 'ON' ? 'rgba(255,59,48,0.90)' : 'rgba(150,150,155,0.50)';
    const hub = e.akcja === 'ON' ? 'rgba(255,59,48,1.00)' : 'rgba(150,150,155,0.65)';
    return `<svg viewBox="0 0 24 24" width="13" height="13">
      <ellipse cx="12" cy="7.5" rx="2.8" ry="4.5" fill="${col}" transform="rotate(0 12 12)"/>
      <ellipse cx="12" cy="7.5" rx="2.8" ry="4.5" fill="${col}" transform="rotate(120 12 12)"/>
      <ellipse cx="12" cy="7.5" rx="2.8" ry="4.5" fill="${col}" transform="rotate(240 12 12)"/>
      <circle cx="12" cy="12" r="2" fill="${hub}"/>
    </svg>`;
  }

  if (e.typ === 'biuro_prad') {
    const col = e.akcja === 'WARN' ? 'rgba(255,159,10,0.90)' : e.akcja === 'ON' ? 'rgba(48,209,88,0.80)' : 'rgba(150,150,155,0.50)';
    return s(col, c => `
      <rect x="7" y="11" width="10" height="8" rx="2"
        fill="${c.replace(/[\d.]+\)$/, '0.22)')}" stroke="${c}" stroke-width="1.6"/>
      <path d="M9 11V8a3 3 0 016 0v3" stroke="${c}" stroke-width="1.6" stroke-linecap="round"/>
      <line x1="10" y1="15" x2="14" y2="15" stroke="${c}" stroke-width="1.4" stroke-linecap="round"/>
    `);
  }

  if (e.typ === 'nawodnienie_ogrod2') {
    return s('rgba(48,176,255,0.88)', c => `
      <path d="M12 3C12 3 7 10 7 14a5 5 0 0010 0C17 10 12 3 12 3z"
        fill="${c.replace(/[\d.]+\)$/, '0.25)')}" stroke="${c}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M10 15.5 Q9.5 13.5 11 12.5"
        stroke="rgba(255,255,255,0.30)" stroke-width="1.2" stroke-linecap="round" fill="none"/>
    `);
  }

  if (e.typ === 'teleco_pergola') {
    const open = e.akcja?.startsWith('OPEN');
    const rain = e.akcja === 'CLOSE_DESZCZ';
    const col  = open                    ? 'rgba(255,100,10,0.90)'
               : rain && e.override      ? 'rgba(255,69,58,0.90)'
               : rain                    ? 'rgba(10,132,255,0.85)'
               :                           'rgba(150,150,155,0.50)';
    return open
      ? s(col, c => `
          <line x1="6"  y1="3" x2="6"  y2="21" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>
          <line x1="12" y1="3" x2="12" y2="21" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>
          <line x1="18" y1="3" x2="18" y2="21" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>
        `)
      : s(col, c => `
          <line x1="3" y1="8"  x2="21" y2="8"  stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>
          <line x1="3" y1="12" x2="21" y2="12" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>
          <line x1="3" y1="16" x2="21" y2="16" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>
        `);
  }

  if (e.typ === 'ac_pokoj_dzieci') {
    const col = e.akcja === 'ON' ? 'rgba(90,200,250,0.90)' : 'rgba(150,150,155,0.50)';
    return s(col, c => `
      <path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1"
        stroke="${c}" stroke-width="1.6" stroke-linecap="round"/>
      <circle cx="12" cy="12" r="2.5" fill="${c.replace(/[\d.]+\)$/, '0.30)')}" stroke="${c}" stroke-width="1.3"/>
    `);
  }

  if (e.typ === 'strychowy_roleta') {
    return s('rgba(255,100,10,0.90)', c => `
      <path d="M12 3v10.27" stroke="${c}" stroke-width="1.6" stroke-linecap="round"/>
      <circle cx="12" cy="16" r="3" fill="${c.replace(/[\d.]+\)$/, '0.30)')}" stroke="${c}" stroke-width="1.5"/>
      <path d="M9 3h6M9 6h6M9 9h4" stroke="${c.replace(/[\d.]+\)$/, '0.40)')}" stroke-width="1.2" stroke-linecap="round"/>
    `);
  }

  if (e.typ === 'tryb_noc') {
    const on = e.akcja === 'ON';
    const col = on ? 'rgba(94,92,230,0.90)' : 'rgba(150,150,155,0.50)';
    return s(col, c => `
      <path d="M21 12.79A9 9 0 1111.21 3a7 7 0 009.79 9.79z"
        fill="${c.replace(/[\d.]+\)$/, '0.25)')}" stroke="${c}" stroke-width="1.6"
        stroke-linecap="round" stroke-linejoin="round"/>
    `);
  }

  if (e.typ === 'choinka') {
    const on  = e.akcja === 'ON';
    const col = on ? 'rgba(120,200,120,0.92)' : 'rgba(150,150,155,0.55)';
    const lamp = on ? 'rgba(255,210,122,0.95)' : 'rgba(150,150,155,0.45)';
    return s(col, c => `
      <path d="M12 3 L16.5 9 H7.5 Z M12 6.5 L18 13.5 H6 Z M12 10 L20 18.5 H4 Z"
        fill="${c.replace(/[\d.]+\)$/, '0.25)')}" stroke="${c}" stroke-width="1.3" stroke-linejoin="round"/>
      <rect x="10.8" y="18.5" width="2.4" height="3" rx=".6" fill="${c}"/>
      ${[[12,7.5],[9.5,11.5],[14.5,12],[8,16.5],[12,15.5],[16,16.5]].map(([x,y]) =>
        `<circle cx="${x}" cy="${y}" r="1.05" fill="${lamp}"/>`).join('')}
    `);
  }

  if (e.typ === 'sople') {
    const on  = e.akcja === 'ON';
    const col = on ? 'rgba(255,200,110,0.92)' : 'rgba(150,150,155,0.55)';
    return s(col, c => `
      <path d="M2.5 8 L12 2.5 L21.5 8" fill="none" stroke="${c}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
      ${[[5,6.8,6],[8.5,4.8,10],[12,3.8,7],[15.5,4.8,12],[19,6.8,7]].map(([x,y,l]) =>
        `<line x1="${x}" y1="${y}" x2="${x}" y2="${y+l}" stroke="${c.replace(/[\d.]+\)$/, '0.35)')}" stroke-width="0.8"/>` +
        Array.from({length: Math.floor(l/3)+1}, (_, j) =>
          `<circle cx="${x}" cy="${y+1.5+j*3}" r="1.1" fill="${c.replace(/[\d.]+\)$/, on ? '0.95)' : '0.45)')}"/>`).join('')
      ).join('')}
    `);
  }

  if (e.typ === 'lampka_wejscie') {
    const col = e.akcja === 'ON' ? 'rgba(255,160,80,0.90)' : 'rgba(150,150,155,0.50)';
    return s(col, c => `
      <rect x="9" y="2" width="6" height="3" rx="1.5" fill="${c.replace(/[\d.]+\)$/, '0.40)')}" stroke="${c}" stroke-width="1.2"/>
      <path d="M8 5 L7 15 L17 15 L16 5 Q12 3.5 8 5Z" fill="${c.replace(/[\d.]+\)$/, '0.22)')}" stroke="${c}" stroke-width="1.3" stroke-linejoin="round"/>
      <ellipse cx="12" cy="15" rx="5" ry="2" fill="${c.replace(/[\d.]+\)$/, '0.70')}" stroke="${c}" stroke-width="1.0"/>
      <path d="M9 17 L7.5 22 L16.5 22 L15 17" fill="${c.replace(/[\d.]+\)$/, e.akcja === 'ON' ? '0.20)' : '0.06)')}" stroke="none"/>
      <ellipse cx="12" cy="22" rx="4.5" ry="1.5" fill="${c.replace(/[\d.]+\)$/, e.akcja === 'ON' ? '0.30)' : '0.05)')}"/>
    `);
  }

  return `<svg viewBox="0 0 24 24" fill="none" width="13" height="13">
    <circle cx="12" cy="12" r="5" stroke="rgba(255,255,255,0.3)" stroke-width="1.5"/>
  </svg>`;
}

// ── NODE STYLE ────────────────────────────────────────────────────────────────

function nodeStyle(e) {
  if (e.typ === 'porecz')
    return e.akcja === 'ON'  ? { bg: 'rgba(255,214,10,0.14)', outline: 'rgba(255,214,10,0.25)' }
         : e.akcja === 'KEEP'? { bg: 'rgba(255,159,10,0.12)', outline: 'rgba(255,159,10,0.22)' }
         :                     { bg: 'rgba(99,99,102,0.18)',  outline: 'rgba(99,99,102,0.20)' };
  if (e.typ === 'szambo' && e.akcja === 'ZIGNOROWANO') return { bg: 'rgba(255,255,255,0.06)', outline: 'rgba(255,255,255,0.14)' };
  if (e.typ === 'szambo') return e.akcja === 'ALERT_KRYTYCZNY'
    ? { bg: 'rgba(255,69,58,0.14)', outline: 'rgba(255,69,58,0.25)' }
    : { bg: 'rgba(255,159,10,0.14)', outline: 'rgba(255,159,10,0.25)' };
  if (e.typ === 'wjazd') {
    const people = Array.isArray(e.kto) ? e.kto : [e.kto];
    return people.length > 1 || people[0] === 'mk'
      ? { bg: 'rgba(191,90,242,0.14)', outline: 'rgba(191,90,242,0.22)' }
      : { bg: 'rgba(10,132,255,0.14)', outline: 'rgba(10,132,255,0.22)' };
  }
  if (e.typ === 'kontaktrony_22')
    return e.otwarte > 0
      ? { bg: 'rgba(255,69,58,0.14)',  outline: 'rgba(255,69,58,0.25)' }
      : { bg: 'rgba(52,199,89,0.14)',  outline: 'rgba(52,199,89,0.22)' };
  if (e.typ === 'garden_ambient')
    return e.akcja === 'ON'
      ? { bg: 'rgba(255,179,71,0.13)', outline: 'rgba(255,179,71,0.25)' }
      : { bg: 'rgba(99,99,102,0.14)',  outline: 'rgba(99,99,102,0.20)' };
  if (e.typ === 'kontaktrony_deszcz')
    return { bg: 'rgba(90,170,255,0.13)', outline: 'rgba(90,170,255,0.25)' };
  if (e.typ === 'kwiaty')
    return e.akcja === 'OPEN'
      ? { bg: 'rgba(52,199,89,0.13)',  outline: 'rgba(52,199,89,0.22)' }
      : { bg: 'rgba(99,99,102,0.14)',  outline: 'rgba(99,99,102,0.20)' };
  if (e.typ === 'wiatrak_biuro')
    return e.akcja === 'ON'
      ? { bg: 'rgba(255,59,48,0.14)', outline: 'rgba(255,59,48,0.25)' }
      : { bg: 'rgba(99,99,102,0.18)', outline: 'rgba(99,99,102,0.20)' };
  if (e.typ === 'biuro_prad')
    return e.akcja === 'WARN' ? { bg: 'rgba(255,159,10,0.14)', outline: 'rgba(255,159,10,0.25)' }
         : e.akcja === 'ON'   ? { bg: 'rgba(48,209,88,0.13)',  outline: 'rgba(48,209,88,0.25)'  }
         :                      { bg: 'rgba(99,99,102,0.18)',  outline: 'rgba(99,99,102,0.20)'  };
  if (e.typ === 'nawodnienie_ogrod2')
    return { bg: 'rgba(48,176,255,0.13)', outline: 'rgba(48,176,255,0.25)' };
  if (e.typ === 'teleco_pergola') {
    const open = e.akcja?.startsWith('OPEN');
    const rain = e.akcja === 'CLOSE_DESZCZ';
    return open             ? { bg: 'rgba(255,100,10,0.13)',  outline: 'rgba(255,100,10,0.28)' }
         : rain && e.override ? { bg: 'rgba(255,69,58,0.12)',   outline: 'rgba(255,69,58,0.28)'  }
         : rain               ? { bg: 'rgba(10,132,255,0.12)',  outline: 'rgba(10,132,255,0.22)' }
         :                      { bg: 'rgba(99,99,102,0.14)',   outline: 'rgba(99,99,102,0.20)'  };
  }
  if (e.typ === 'ac_pokoj_dzieci')
    return e.akcja === 'ON'
      ? { bg: 'rgba(90,200,250,0.13)', outline: 'rgba(90,200,250,0.25)' }
      : { bg: 'rgba(99,99,102,0.14)',  outline: 'rgba(99,99,102,0.20)' };
  if (e.typ === 'strychowy_roleta')
    return { bg: 'rgba(255,100,10,0.13)', outline: 'rgba(255,100,10,0.28)' };
  if (e.typ === 'tryb_noc')
    return e.akcja === 'ON'
      ? { bg: 'rgba(94,92,230,0.14)',  outline: 'rgba(94,92,230,0.28)' }
      : { bg: 'rgba(99,99,102,0.14)',  outline: 'rgba(99,99,102,0.20)' };
  if (e.typ === 'choinka')
    return e.akcja === 'ON'
      ? { bg: 'rgba(120,200,120,0.13)', outline: 'rgba(120,200,120,0.25)' }
      : { bg: 'rgba(99,99,102,0.14)',  outline: 'rgba(99,99,102,0.20)' };
  if (e.typ === 'sople')
    return e.akcja === 'ON'
      ? { bg: 'rgba(255,200,110,0.13)', outline: 'rgba(255,200,110,0.25)' }
      : { bg: 'rgba(99,99,102,0.14)',  outline: 'rgba(99,99,102,0.20)' };
  if (e.typ === 'lampka_wejscie')
    return e.akcja === 'ON'
      ? { bg: 'rgba(255,160,80,0.13)', outline: 'rgba(255,160,80,0.25)' }
      : { bg: 'rgba(99,99,102,0.14)',  outline: 'rgba(99,99,102,0.20)' };
  return { bg: 'rgba(255,255,255,0.07)', outline: 'rgba(255,255,255,0.10)' };
}

// ── TITLE + DETAIL ────────────────────────────────────────────────────────────

const FIRE_SVG = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none">
  <path d="M12 2C12 2 9 7 9 10.5c0 .8.2 1.5.5 2-.3-.1-.5-.4-.5-.8C9 10 10 8 10 8s-3 3-3 6a5 5 0 0010 0c0-3-2-5-2-5s0 2-1.5 2.5C12.5 9 12 2 12 2z"
    fill="rgba(255,100,10,0.90)"/>
  <path d="M12 17c0 1-.7 1.8-1.5 1.5" stroke="rgba(255,200,80,0.55)" stroke-width="1.2" stroke-linecap="round"/>
</svg>`;

function titleAndDetail(e, PEOPLE) {
  if (e.typ === 'porecz') {
    const col = e.akcja === 'ON'   ? 'rgba(255,214,10,0.90)'
              : e.akcja === 'KEEP' ? 'rgba(255,159,10,0.85)'
              :                      'rgba(150,150,155,0.55)';
    const title = e.akcja === 'ON'   ? 'Poręcz — włączono'
                : e.akcja === 'KEEP' ? 'Poręcz — przesunięto'
                :                      'Poręcz — wyłączono';
    return { titleColor: col, titleText: title, detail: e.info ?? '', avatarPeople: null };
  }
  if (e.typ === 'szambo' && e.akcja === 'ZIGNOROWANO')
    return { titleColor: 'rgba(255,255,255,0.65)', titleText: 'Wywóz szamba — zignorowano', detail: `${e.info || 'bezpiecznik'} · poziom ${e.lm}m³`, avatarPeople: null };
  if (e.typ === 'szambo') return e.akcja === 'ALERT_KRYTYCZNY'
    ? { titleColor: 'rgba(255,69,58,0.90)', titleText: 'Szambo — alert krytyczny', detail: `Poziom: ${e.lm}m³`, avatarPeople: null }
    : { titleColor: 'rgba(255,159,10,0.90)', titleText: 'Wywóz szamba', detail: `Dom1: ${e.d1m}m³ = ${e.d1z}zł · Dom2: ${e.d2m}m³ = ${e.d2z}zł · Razem: ${e.lm}m³`, avatarPeople: null };
  if (e.typ === 'wjazd') {
    const people = Array.isArray(e.kto) ? e.kto : [e.kto];
    const names  = people.map(p => PEOPLE[p]?.name ?? p).join(' & ');
    const both   = people.length > 1;
    const col    = both || people[0] === 'mk' ? 'rgba(191,90,242,0.90)' : 'rgba(10,132,255,0.90)';
    return {
      titleColor: col,
      titleText: `Wjazd — ${names}`,
      detail: 'brama otwarta automatycznie',
      avatarPeople: people,
    };
  }
  if (e.typ === 'kontaktrony_22') {
    const n   = e.otwarte ?? 0;
    const col = n > 0 ? 'rgba(255,69,58,0.90)' : 'rgba(52,199,89,0.90)';
    const txt = n > 0 ? `Otwarte czujniki (${n})` : 'Wszystkie czujniki zamknięte';
    const lista = e.lista ? e.lista.split(' | ').join('\n') : '';
    return {
      titleColor: col,
      titleText: txt,
      detail: lista,
      avatarPeople: null,
    };
  }
  if (e.typ === 'garden_ambient') {
    const on = e.akcja === 'ON';
    return {
      titleColor: on ? 'rgba(255,179,71,0.90)' : 'rgba(142,142,147,0.70)',
      titleText:  on ? 'Ogród — ambient włączony' : 'Ogród — ambient wyłączony',
      detail:     e.info ?? '',
      avatarPeople: null,
    };
  }
  if (e.typ === 'kontaktrony_deszcz') {
    const n     = e.otwarte ?? 0;
    const lista = e.lista ? e.lista.split(' | ').join('\n') : '';
    const src   = e.trigger === 'deszcz_start' ? 'start deszczu' : 'otwarcie czujnika';
    return {
      titleColor: 'rgba(90,170,255,0.90)',
      titleText:  `Deszcz — otwarte czujniki (${n})`,
      detail:     `${lista}\n${src}`.trim(),
      avatarPeople: null,
    };
  }
  if (e.typ === 'kwiaty') {
    const open = e.akcja === 'OPEN';
    return {
      titleColor: open ? 'rgba(52,199,89,0.90)' : 'rgba(142,142,147,0.70)',
      titleText:  open ? 'Kwiaty — rolety otwarte' : 'Kwiaty — rolety zamknięte',
      detail:     e.info ?? '',
      avatarPeople: null,
    };
  }
  if (e.typ === 'wiatrak_biuro') {
    const on = e.akcja === 'ON';
    return {
      titleColor: on ? 'rgba(255,59,48,0.90)' : 'rgba(150,150,155,0.60)',
      titleText:  `Wiatrak biuro — ${on ? 'włączono' : 'wyłączono'}`,
      detail:     e.info ?? '',
      avatarPeople: null,
    };
  }
  if (e.typ === 'biuro_prad') {
    const warn = e.akcja === 'WARN';
    const on   = e.akcja === 'ON';
    return {
      titleColor: warn ? 'rgba(255,159,10,0.90)' : on ? 'rgba(48,209,88,0.80)' : 'rgba(150,150,155,0.60)',
      titleText:  warn ? 'Biuro prąd — wyłączenie za 1h' : on ? 'Biuro prąd — włączono' : 'Biuro prąd — wyłączono',
      detail:     e.info ?? '',
      avatarPeople: null,
    };
  }
  if (e.typ === 'nawodnienie_ogrod2') {
    const delta = typeof e.delta === 'number' ? e.delta.toFixed(3) : e.delta;
    const ogrod = typeof e.ogrod2 === 'number' ? e.ogrod2.toFixed(3) : e.ogrod2;
    return {
      titleColor: 'rgba(48,176,255,0.90)',
      titleText:  `Nawodnienie ogród 2 — +${delta} m³`,
      detail:     `licznik ogrodu: ${ogrod} m³`,
      avatarPeople: null,
    };
  }
  if (e.typ === 'ac_pokoj_dzieci') {
    const on = e.akcja === 'ON';
    return {
      titleColor: on ? 'rgba(90,200,250,0.90)' : 'rgba(150,150,155,0.60)',
      titleText:  `Pokój dzieci — chłodzenie ${on ? 'włączone' : 'wyłączone'}`,
      detail:     e.info ?? '',
      avatarPeople: null,
    };
  }
  if (e.typ === 'teleco_pergola') {
    const stats = [
      e.temp != null ? `${e.temp}°C` : null,
      e.hum  != null ? `${e.hum}%`   : null,
    ].filter(Boolean).join(' · ');
    const open = e.akcja?.startsWith('OPEN');
    const titles = {
      OPEN_DOM:     { col: 'rgba(255,100,10,0.90)', txt: 'Pergola — lamele otwarte (upał)' },
      OPEN_POZA:    { col: 'rgba(255,100,10,0.80)', txt: 'Pergola — przewietrzenie 30 min (upał)' },
      CLOSE_DESZCZ: e.override
        ? { col: 'rgba(255,69,58,0.90)',  txt: 'Pergola — deszcz ⚠ auto wyłączone' }
        : { col: 'rgba(10,132,255,0.90)', txt: 'Pergola — zamknięto (deszcz)' },
      CLOSE_TEMP:   { col: 'rgba(150,150,155,0.65)', txt: 'Pergola — zamknięto (norma)' },
      CLOSE_30MIN:  { col: 'rgba(150,150,155,0.65)', txt: 'Pergola — koniec przewietrzenia' },
      CLOSE_NOC:    { col: 'rgba(150,150,155,0.65)', txt: 'Pergola — zamknięto (22:00)' },
    };
    const t = titles[e.akcja] ?? { col: 'rgba(150,150,155,0.65)', txt: 'Pergola — lamele' };
    return {
      titleColor:   t.col,
      titleText:    t.txt,
      detail:       stats || (e.info ?? ''),
      avatarPeople: null,
      rightSvg:     open ? FIRE_SVG : null,
    };
  }
  if (e.typ === 'strychowy_roleta') {
    const open = e.akcja === 'OPEN';
    const temp = e.temp != null ? `${e.temp}°C` : null;
    const hum  = e.hum  != null ? `${e.hum}%`   : null;
    const parts = [temp, hum].filter(Boolean);
    return {
      titleColor:   open ? 'rgba(255,100,10,0.90)' : 'rgba(150,150,155,0.65)',
      titleText:    open ? 'Strychowy — roleta otwarta (upał)' : 'Strychowy — roleta zamknięta',
      detail:       parts.length ? parts.join(' · ') : (e.info ?? ''),
      avatarPeople: null,
      rightSvg:     open ? FIRE_SVG : null,
    };
  }
  if (e.typ === 'tryb_noc') {
    const on = e.akcja === 'ON';
    const details = [];
    if (on && e.otwarte != null && e.otwarte > 0) details.push(`otwarte czujniki: ${e.otwarte}`);
    if (!on) details.push('reset o wschodzie słońca');
    return {
      titleColor:   on ? 'rgba(94,92,230,0.90)' : 'rgba(150,150,155,0.60)',
      titleText:    on ? 'Tryb nocny — aktywowany' : 'Tryb nocny — wyłączony',
      detail:       details.join(' · ') || (e.info ?? ''),
      avatarPeople: null,
    };
  }
  if (e.typ === 'choinka') {
    const on = e.akcja === 'ON';
    return {
      titleColor:   on ? 'rgba(120,200,120,0.92)' : 'rgba(150,150,155,0.60)',
      titleText:    on ? 'Choinka — włączono' : 'Choinka — wyłączono',
      detail:       e.info ?? '',
      avatarPeople: null,
    };
  }
  if (e.typ === 'sople') {
    const on = e.akcja === 'ON';
    return {
      titleColor:   on ? 'rgba(255,200,110,0.92)' : 'rgba(150,150,155,0.60)',
      titleText:    on ? 'Sople — włączono' : 'Sople — wyłączono',
      detail:       e.info ?? '',
      avatarPeople: null,
    };
  }
  if (e.typ === 'lampka_wejscie') {
    const on = e.akcja === 'ON';
    return {
      titleColor:   on ? 'rgba(255,160,80,0.90)' : 'rgba(150,150,155,0.60)',
      titleText:    on ? 'Lampka wejście — włączono' : 'Lampka wejście — wyłączono',
      detail:       e.info ?? '',
      avatarPeople: null,
    };
  }
  return {
    titleColor: 'rgba(255,255,255,0.60)',
    titleText: e.typ ?? '—',
    detail: '',
    avatarPeople: null,
  };
}

// ── DATE HELPERS ──────────────────────────────────────────────────────────────

function lhcFmtTime(ts) {
  return new Date(ts).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
}

function fmtDate(ts) {
  const d     = new Date(ts);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const yest  = new Date(today); yest.setDate(yest.getDate() - 1);
  if (d >= today) return 'Dziś';
  if (d >= yest)  return 'Wczoraj';
  return d.toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' });
}

function dateKey(ts) { return new Date(ts).toDateString(); }

// ── CARD ELEMENT ──────────────────────────────────────────────────────────────

class AhaLogHistoryCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._hass   = null;
    this._config = {};
    this._range  = 'week';
    this._page   = 1;
  }

  setConfig(config) {
    this._config = config;
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  // ── READ ENTRIES ───────────────────────────────────────────────────────────

  _readEntries() {
    const slots = this._config.slots ?? 100;
    const entries = [];
    for (let i = 1; i <= slots; i++) {
      const raw = this._hass?.states[`input_text.log_h${i}`]?.state ?? '';
      if (!raw || raw === 'unknown' || raw === 'unavailable' || !raw.startsWith('{')) continue;
      try {
        const e = JSON.parse(raw);
        if (e.ts) entries.push(e);
      } catch (_) {}
    }
    // sort newest first (slots may not be perfectly ordered)
    entries.sort((a, b) => new Date(b.ts) - new Date(a.ts));
    return entries;
  }

  // ── RENDER ─────────────────────────────────────────────────────────────────

  _render() {
    if (!this._hass) return;

    const PAGE_SIZE = this._config.page_size ?? 10;
    const personTkId = this._config.person_tk ?? 'person.tk';
    const personMkId = this._config.person_mk ?? 'person.mk';

    const imgTK = this._hass.states[personTkId]?.attributes?.entity_picture ?? null;
    const imgMK = this._hass.states[personMkId]?.attributes?.entity_picture ?? null;

    const PEOPLE = {
      tk: { name: 'Tomek',  initials: 'TK', bg: '#1a3a5c', text: '#5ac8fa', img: imgTK },
      mk: { name: 'Monika', initials: 'MK', bg: '#3a1a5c', text: '#bf5af2', img: imgMK },
    };

    const allEntries = this._readEntries();

    const rangeStart = (() => {
      const d = new Date(); d.setHours(0, 0, 0, 0);   // midnight today
      if (this._range === 'today') return d;
      if (this._range === 'week')  { d.setDate(d.getDate() - 6); return d; }
      /* month */                    d.setDate(d.getDate() - 29); return d;
    })();
    const visible = allEntries.filter(e => new Date(e.ts) >= rangeStart);
    const shown   = visible.slice(0, this._page * PAGE_SIZE);
    const hasMore = visible.length > shown.length;
    const remaining = visible.length - shown.length;

    // ── build DOM ────────────────────────────────────────────────────────────

    const shadow = this.shadowRoot;
    shadow.innerHTML = '';

    const style = document.createElement('style');
    style.textContent = LH_STYLES;
    shadow.appendChild(style);

    const card = document.createElement('div');
    card.className = 'card';

    // Range row
    const rangeRow = document.createElement('div');
    rangeRow.className = 'range-row';
    [['today', 'Dziś'], ['week', 'Tydzień'], ['month', 'Miesiąc']].forEach(([key, label]) => {
      const btn = document.createElement('div');
      btn.className = 'range-btn' + (this._range === key ? ' active' : '');
      btn.textContent = label;
      btn.addEventListener('click', () => {
        this._range = key;
        this._page  = 1;
        this._render();
      });
      rangeRow.appendChild(btn);
    });
    card.appendChild(rangeRow);

    // Timeline
    const timeline = document.createElement('div');
    timeline.className = 'timeline';

    const line = document.createElement('div');
    line.className = 'timeline-line';
    timeline.appendChild(line);

    if (visible.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'Brak zdarzeń w tym zakresie';
      timeline.appendChild(empty);
    } else {
      let lastDate = null;
      let firstSep = true;

      shown.forEach(e => {
        const dk = dateKey(e.ts);
        if (dk !== lastDate) {
          const sep = document.createElement('div');
          sep.className = 'day-sep' + (firstSep ? ' first' : '');
          sep.textContent = fmtDate(e.ts);
          timeline.appendChild(sep);
          lastDate = dk;
          firstSep = false;
        }

        const ns  = nodeStyle(e);
        const td  = titleAndDetail(e, PEOPLE);

        // entry wrapper
        const entry = document.createElement('div');
        entry.className = 'entry';

        // node
        const node = document.createElement('div');
        node.className = 'entry-node';
        node.style.background  = ns.bg;
        node.style.outlineColor = ns.outline;
        node.innerHTML = iconSvg(e);
        entry.appendChild(node);

        // body
        const body = document.createElement('div');
        body.className = 'entry-body';

        // main (title + detail)
        const main = document.createElement('div');
        main.className = 'entry-main';

        const titleEl = document.createElement('div');
        titleEl.className = 'entry-title';
        titleEl.style.color = td.titleColor;
        titleEl.textContent = td.titleText;
        main.appendChild(titleEl);

        if (td.detail) {
          const detailEl = document.createElement('div');
          detailEl.className = 'entry-detail';
          detailEl.style.whiteSpace = 'pre-line';
          detailEl.textContent = td.detail;
          main.appendChild(detailEl);
        }

        body.appendChild(main);

        // right (avatars + time)
        const right = document.createElement('div');
        right.className = 'entry-right';

        if (td.avatarPeople && td.avatarPeople.length > 0) {
          const avatarsEl = document.createElement('div');
          avatarsEl.className = 'avatars';
          td.avatarPeople.forEach((pk, i) => {
            const p = PEOPLE[pk];
            if (!p) return;
            const av = document.createElement('div');
            av.className = 'avatar';
            av.style.background  = p.bg;
            av.style.marginLeft  = i === 0 ? '0' : '-5px';
            if (p.img) {
              const img = document.createElement('img');
              img.src = p.img;
              av.appendChild(img);
            } else {
              const sp = document.createElement('span');
              sp.textContent = p.initials;
              sp.style.color = p.text;
              av.appendChild(sp);
            }
            avatarsEl.appendChild(av);
          });
          right.appendChild(avatarsEl);
        }

        if (td.rightSvg) {
          const iconWrap = document.createElement('div');
          iconWrap.innerHTML = td.rightSvg;
          right.appendChild(iconWrap);
        }

        const timeEl = document.createElement('div');
        timeEl.className = 'entry-time';
        timeEl.textContent = lhcFmtTime(e.ts);
        right.appendChild(timeEl);

        body.appendChild(right);
        entry.appendChild(body);
        timeline.appendChild(entry);
      });
    }

    card.appendChild(timeline);

    // Load more
    if (hasMore) {
      const more = document.createElement('div');
      more.className = 'load-more';
      more.textContent = `Pokaż więcej (${remaining})`;
      more.addEventListener('click', () => {
        this._page++;
        this._render();
      });
      card.appendChild(more);
    }

    shadow.appendChild(card);
  }

  getCardSize() { return 4; }
}

customElements.define('aha-log-history-card', AhaLogHistoryCard);
customElements.define('log-history-card', class extends AhaLogHistoryCard {});

})(); // end IIFE
