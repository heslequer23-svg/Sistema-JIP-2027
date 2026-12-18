/**
 * ============================================================================
 * SISTEMA JIP 2027 — ICONOGRAFIA LINEAR OFICIAL (SEM EMOJIS)
 * ============================================================================
 * Padrão visual: traços lineares uniformes em amarelo/ouro (#F59E0B ou
 * currentColor) com detalhes pontuais em ciano (#00A8E8) para estados ativos,
 * conectores e controles.
 */
(function (window) {
  'use strict';

  const GOLD = '#F59E0B';
  const CYAN = '#00A8E8';

  const ICONS = {
    home: `<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M9.5 20v-6h5v6" stroke="${CYAN}"/>`,
    users: `<circle cx="9" cy="8" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9" r="2.5" stroke="${CYAN}"/><path d="M16.5 14.2a4.5 4.5 0 0 1 4 4.8" stroke="${CYAN}"/>`,
    user: `<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/><circle cx="18.5" cy="6.5" r="1.5" fill="${CYAN}" stroke="none"/>`,
    calendar: `<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18"/><path d="M8 3v4M16 3v4"/><rect x="7" y="13" width="3" height="3" rx="0.5" stroke="${CYAN}"/><rect x="13" y="13" width="4" height="3" rx="0.5"/>`,
    bracket: `<path d="M3 6h5v4H3M3 14h5v4H3M8 8h4v8H8"/><path d="M12 12h4v0M16 9h5v6h-5z" stroke="${CYAN}"/>`,
    trophy: `<path d="M8 4h8v5a4 4 0 0 1-8 0V4z"/><path d="M8 6H5a2 2 0 0 0 0 4h3M16 6h3a2 2 0 0 1 0 4h-3"/><path d="M12 13v4M8 20h8"/><circle cx="12" cy="7.5" r="1.2" fill="${CYAN}" stroke="none"/>`,
    medal: `<path d="M8 3h8l-2 5h-4L8 3z"/><circle cx="12" cy="14" r="5"/><circle cx="12" cy="14" r="2" stroke="${CYAN}"/>`,
    medal_gold: `<path d="M8 3h8l-2 5h-4L8 3z"/><circle cx="12" cy="14" r="5" fill="rgba(245,158,11,0.18)"/><circle cx="12" cy="14" r="2" fill="${GOLD}" stroke="none"/>`,
    medal_silver: `<path d="M8 3h8l-2 5h-4L8 3z" stroke="#94A3B8"/><circle cx="12" cy="14" r="5" stroke="#CBD5E1" fill="rgba(148,163,184,0.18)"/><circle cx="12" cy="14" r="2" fill="#CBD5E1" stroke="none"/>`,
    medal_bronze: `<path d="M8 3h8l-2 5h-4L8 3z" stroke="#D97706"/><circle cx="12" cy="14" r="5" stroke="#EA580C" fill="rgba(234,88,12,0.18)"/><circle cx="12" cy="14" r="2" fill="#EA580C" stroke="none"/>`,
    gincana: `<path d="M12 4v16M5 7h14"/><path d="M5 7l-2.5 6h5L5 7zM19 7l-2.5 6h5L19 7z"/><path d="M8 20h8" stroke="${CYAN}"/>`,
    target: `<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.5" stroke="${CYAN}"/><circle cx="12" cy="12" r="1.5" fill="${GOLD}" stroke="none"/>`,
    file: `<path d="M6 3h8l4 4v14H6V3z"/><path d="M14 3v4h4"/><path d="M9 12h6M9 16h4" stroke="${CYAN}"/>`,
    zap: `<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/><circle cx="18.5" cy="5.5" r="1.4" fill="${CYAN}" stroke="none"/>`,
    book: `<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v18H6.5A2.5 2.5 0 0 1 4 18.5v-13z"/><path d="M20 5.5A2.5 2.5 0 0 0 17.5 3H12v18h5.5a2.5 2.5 0 0 0 2.5-2.5v-13z"/><path d="M7 8h2M15 8h2" stroke="${CYAN}"/>`,
    shield: `<path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"/><path d="M9.5 12l1.8 1.8L15 10" stroke="${CYAN}"/>`,
    sliders: `<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="#0B2545" stroke="${CYAN}"/><circle cx="15" cy="12" r="2" fill="#0B2545"/><circle cx="8" cy="17" r="2" fill="#0B2545" stroke="${CYAN}"/>`,
    tv: `<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/><circle cx="8" cy="11" r="1.5" fill="${CYAN}" stroke="none"/><path d="M12 11h5" stroke="${CYAN}"/>`,
    lock: `<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15" r="1.3" fill="${CYAN}" stroke="none"/>`,
    unlock: `<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 7.6-1.7"/><circle cx="12" cy="15" r="1.3" fill="${CYAN}" stroke="none"/>`,
    key: `<circle cx="7.5" cy="12" r="3.5"/><path d="M11 12h9M17 12v3M20 12v2" stroke="${CYAN}"/>`,
    check: `<path d="M5 12.5l4.5 4.5L19 7" stroke="${CYAN}"/>`,
    close: `<path d="M6 6l12 12M18 6L6 18"/>`,
    alert: `<path d="M12 3L2.5 19.5h19L12 3z"/><path d="M12 9.5v4.5"/><circle cx="12" cy="16.8" r="1" fill="${CYAN}" stroke="none"/>`,
    ban: `<circle cx="12" cy="12" r="8"/><path d="M6.5 6.5l11 11"/>`,
    info: `<circle cx="12" cy="12" r="9"/><path d="M12 11v5" stroke="${CYAN}"/><circle cx="12" cy="7.5" r="1" fill="${CYAN}" stroke="none"/>`,
    clock: `<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2" stroke="${CYAN}"/>`,
    play: `<polygon points="7,5 19,12 7,19" stroke="${CYAN}"/>`,
    pause: `<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1" stroke="${CYAN}"/>`,
    refresh: `<path d="M20 11a8 8 0 0 0-14.5-4.5M4 4v4.5h4.5"/><path d="M4 13a8 8 0 0 0 14.5 4.5M20 20v-4.5h-4.5" stroke="${CYAN}"/>`,
    save: `<path d="M5 4h11l3 3v13H5V4z"/><path d="M8 4v5h7V4"/><rect x="8" y="13" width="8" height="7" stroke="${CYAN}"/>`,
    download: `<path d="M12 4v11m0 0l-4-4m4 4l4-4" stroke="${CYAN}"/><path d="M4 17v3h16v-3"/>`,
    upload: `<path d="M12 15V4m0 0l-4 4m4-4l4 4" stroke="${CYAN}"/><path d="M4 17v3h16v-3"/>`,
    trash: `<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6" stroke="${CYAN}"/>`,
    edit: `<path d="M4 20h4l10.5-10.5a2 2 0 0 0-4-4L4 16v4z"/><path d="M13 7l4 4" stroke="${CYAN}"/>`,
    search: `<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5" stroke="${CYAN}"/>`,
    printer: `<path d="M7 8V4h10v4M5 17H3v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6h-2"/><rect x="7" y="14" width="10" height="6" stroke="${CYAN}"/>`,
    copy: `<rect x="8" y="8" width="11" height="12" rx="1.5"/><path d="M5 16H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" stroke="${CYAN}"/>`,
    eye: `<path d="M2 12s3.8-6 10-6 10 6 10 6-3.8 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5" stroke="${CYAN}"/>`,
    sparkles: `<path d="M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8L12 3z"/><path d="M18.5 15l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1z" stroke="${CYAN}"/>`,
    megaphone: `<path d="M4 10v4h3l8 4V6l-8 4H4z"/><path d="M18 9a4 4 0 0 1 0 6" stroke="${CYAN}"/><path d="M7 14l1.5 5"/>`,
    chart: `<path d="M4 20h16"/><rect x="6" y="12" width="3" height="8"/><rect x="11" y="7" width="3" height="13" stroke="${CYAN}"/><rect x="16" y="10" width="3" height="10"/>`,
    shirt: `<path d="M8 4l4 2 4-2 4 3-2 4-2-1v10H8V10l-2 1-2-4 4-3z"/><path d="M10.5 11h3" stroke="${CYAN}"/>`,
    arena: `<ellipse cx="12" cy="8" rx="8" ry="3.5"/><path d="M4 8v8c0 1.9 3.6 3.5 8 3.5s8-1.6 8-3.5V8"/><path d="M8 12.5h8" stroke="${CYAN}"/>`,
    pin: `<path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10z"/><circle cx="12" cy="11" r="2" stroke="${CYAN}"/>`,
    wifi: `<path d="M4 9.5a12 12 0 0 1 16 0M7.5 13a7.5 7.5 0 0 1 9 0"/><circle cx="12" cy="17.5" r="1.4" fill="${CYAN}" stroke="none"/>`,
    cloud: `<path d="M7 18h10a4 4 0 0 0 .5-8A5.5 5.5 0 0 0 7 8.5 4.5 4.5 0 0 0 7 18z"/><path d="M12 11v5m0 0l-2-2m2 2l2-2" stroke="${CYAN}"/>`,
    camera: `<path d="M4 8h3l1.5-2.5h7L17 8h3v11H4V8z"/><circle cx="12" cy="13.5" r="3" stroke="${CYAN}"/>`,
    pen: `<path d="M4 18c2-2 4 0 6-2s4-5 6-5c1.5 0 2 1.5 4 1.5"/><path d="M4 21h16" stroke="${CYAN}"/>`,
    rain: `<path d="M6.5 14h11a3.5 3.5 0 0 0 .4-7A5 5 0 0 0 8 6.5 3.8 3.8 0 0 0 6.5 14z"/><path d="M9 17l-1 3M13 17l-1 3M17 17l-1 3" stroke="${CYAN}"/>`,
    futebol: `<circle cx="12" cy="12" r="8.5"/><polygon points="12,8 15.5,10.5 14.2,14.8 9.8,14.8 8.5,10.5"/><path d="M12 8V3.5M15.5 10.5l4-1.5M14.2 14.8l2.6 3.5M9.8 14.8l-2.6 3.5M8.5 10.5l-4-1.5"/>`,
    basquete: `<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5v17"/><path d="M6 6a8.5 8.5 0 0 1 0 12M18 6a8.5 8.5 0 0 0 0 12"/>`,
    esports: `<path d="M6.5 9h11a3.5 3.5 0 0 1 3.4 4.2l-.7 3.3a2 2 0 0 1-3.4.9L14.5 15h-5l-2.3 2.4a2 2 0 0 1-3.4-.9l-.7-3.3A3.5 3.5 0 0 1 6.5 9z"/><path d="M7.5 12h3M9 10.5v3" stroke="${CYAN}"/><circle cx="15.5" cy="11.5" r="0.9" fill="${CYAN}" stroke="none"/><circle cx="17.2" cy="13" r="0.9" fill="${CYAN}" stroke="none"/>`,
    fire: `<path d="M12 3c2 3 5 5.2 5 9a5 5 0 1 1-10 0c0-2.1 1-3.8 2.2-5.2.3 1.4 1.3 2.2 2.3 2.2-.2-2 .2-4 .5-6z"/><circle cx="12" cy="14" r="1.4" fill="${CYAN}" stroke="none"/>`,
    card_red: `<rect x="6" y="3" width="12" height="18" rx="2" fill="#DC2626" stroke="#FCA5A5"/>`,
    card_yellow: `<rect x="6" y="3" width="12" height="18" rx="2" fill="#FACC15" stroke="#FEF08A"/>`,
    card_blue: `<rect x="6" y="3" width="12" height="18" rx="2" fill="#0284C7" stroke="#7DD3FC"/>`,
    dot_live: `<circle cx="12" cy="12" r="5" fill="#EF4444" stroke="#FCA5A5"/>`,
    dot_ok: `<circle cx="12" cy="12" r="5" fill="#10B981" stroke="#6EE7B7"/>`
  };

  function svg(name, size = 16, extraClass = '') {
    const body = ICONS[name] || ICONS.info;
    const cls = extraClass ? `jip-ico ${extraClass}` : 'jip-ico';
    return `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${GOLD}" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  }

  function hydrate(root = document) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('[data-jip-icon]').forEach((el) => {
      const name = el.getAttribute('data-jip-icon');
      const size = Number(el.getAttribute('data-size') || 16);
      el.innerHTML = svg(name, size);
      el.removeAttribute('data-jip-icon');
    });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => hydrate(document));
    } else {
      hydrate(document);
    }
  }

  window.JIPIcons = {
    ICONS,
    svg,
    hydrate
  };
})(window);
