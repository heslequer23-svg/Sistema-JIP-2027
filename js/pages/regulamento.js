/**
 * Tela 12: Regulamento Oficial Completo (regulamento.html)
 * Consulta integral dos 158 artigos com filtro por modalidade, busca com destaque e resumo rápido.
 */
(async function () {
  'use strict';

  const boot = await window.JIPAuth.bootPage({ pageFile: 'regulamento.html', requiredPerm: 'view_hub' });
  if (!boot.allowed) return;

  const { escapeHtml } = window.JIPAuth;
  const { MODALIDADES } = window.JIPRules;
  const BASE_SECTIONS = (window.JIPRegulamento && window.JIPRegulamento.SECTIONS) || [];

  let activeFilter = 'all';
  let searchQuery = '';

  function normalizeText(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function highlightMatch(text, rawQuery) {
    const str = String(text || '');
    const qNorm = normalizeText(rawQuery).trim();
    if (!qNorm || qNorm.length < 2) return escapeHtml(str);

    // Mapeia cada caractere normalizado para seu índice original na string (permite destaque sem acento)
    const normChars = [];
    const origIdxMap = [];
    for (let i = 0; i < str.length; i++) {
      const base = str[i].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      for (let k = 0; k < base.length; k++) {
        normChars.push(base[k]);
        origIdxMap.push(i);
      }
    }
    const normStr = normChars.join('');
    const ranges = [];
    let from = 0;
    while (from < normStr.length) {
      const pos = normStr.indexOf(qNorm, from);
      if (pos === -1) break;
      const startOrig = origIdxMap[pos];
      const endOrig = origIdxMap[pos + qNorm.length - 1] + 1;
      ranges.push([startOrig, endOrig]);
      from = pos + qNorm.length;
    }
    if (!ranges.length) return escapeHtml(str);

    let out = '';
    let cursor = 0;
    ranges.forEach(([s, e]) => {
      if (s < cursor) return;
      out += escapeHtml(str.slice(cursor, s));
      out += `<mark class="reg-hl">${escapeHtml(str.slice(s, e))}</mark>`;
      cursor = e;
    });
    out += escapeHtml(str.slice(cursor));
    return out;
  }

  /**
   * Mescla as seções oficiais do Regulamento com eventuais esportes novos criados na Sala de Vidro.
   */
  function getAllSections() {
    const sections = [...BASE_SECTIONS];
    const coveredModIds = new Set(BASE_SECTIONS.filter((s) => s.modalityId).map((s) => s.modalityId.toLowerCase()));

    (MODALIDADES || []).forEach((sp) => {
      if (coveredModIds.has(String(sp.id || '').toLowerCase())) return;
      const mins = Math.max(1, Math.round((sp.periodSeconds || 600) / 60));
      const scoreDesc = (sp.scoreButtons || []).map((b) => b.label).join(' / ') || '+1 PT';
      sections.push({
        id: `custom:${sp.id}`,
        code: 'Extra',
        title: `${sp.name} (Cadastrado na Sala de Vidro)`,
        shortLabel: sp.name,
        icon: '',
        group: sp.type || 'Coletiva',
        modalityId: sp.id,
        isCustom: true,
        articles: [
          {
            num: 'Regra Operacional',
            text: sp.ruleNote || `Esporte da categoria ${sp.type} cadastrado pela Comissão na Sala de Vidro.`,
            list: [
              `Duração: ${sp.periods || 1} tempo(s)/set(s) de ${mins} minuto(s).`,
              `Quórum mínimo: ${sp.minPlayers || 1} atleta(s) por equipe.`,
              `Empate: ${sp.allowDraw ? 'Permitido na fase de grupos' : 'Não permitido (deve haver vencedor)'}.`,
              `Cartão Azul (2 min): ${sp.hasBlueCard ? 'Ativo' : 'Não aplicado'}.`,
              `Pontuação no Painel do Árbitro: ${scoreDesc}.`,
              `Local padrão: ${sp.defaultVenue || 'Definido no calendário'}.`
            ]
          }
        ]
      });
    });

    return sections;
  }

  function populateFilterControls(sections) {
    const sel = document.getElementById('regFilterSelect');
    const pillsHost = document.getElementById('regPills');

    const groupLabels = {
      Coletiva: 'Modalidades Coletivas',
      Individual: 'Modalidades Individuais',
      'E-sports': 'E-sports',
      Cultural: 'Modalidades Culturais',
      Social: 'Modalidade Social'
    };

    const grouped = { Coletiva: [], Individual: [], 'E-sports': [], Cultural: [], Social: [] };
    sections.forEach((s) => {
      if (s.group !== 'geral') {
        if (!grouped[s.group]) grouped[s.group] = [];
        grouped[s.group].push(s);
      }
    });

    let optionsHtml = `
      <option value="all"> Regulamento Completo (Todos os 158 Artigos)</option>
      <option value="geral"> Apenas Normas Gerais, Disciplina &amp; Pontuação</option>
    `;

    Object.keys(grouped).forEach((g) => {
      if (!grouped[g].length) return;
      optionsHtml += `<optgroup label="${escapeHtml(groupLabels[g] || g)}">` +
        grouped[g].map((s) => `<option value="${escapeHtml(s.id)}">${s.icon} ${escapeHtml(s.shortLabel)}</option>`).join('') +
        `</optgroup>`;
    });

    sel.innerHTML = optionsHtml;
    sel.value = activeFilter;

    // Pills rápidas
    const pillItems = [
      { id: 'all', label: ' Tudo' },
      { id: 'geral', label: ' Normas Gerais' },
      ...sections.filter((s) => s.group !== 'geral').map((s) => ({
        id: s.id,
        label: `${s.icon} ${s.shortLabel}`
      }))
    ];

    pillsHost.innerHTML = pillItems.map((p) => `
      <button type="button" class="reg-pill ${activeFilter === p.id ? 'active' : ''}" data-reg-pill="${escapeHtml(p.id)}">
        ${escapeHtml(p.label)}
      </button>
    `).join('');

    pillsHost.querySelectorAll('[data-reg-pill]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeFilter = btn.getAttribute('data-reg-pill');
        document.getElementById('regFilterSelect').value = activeFilter;
        syncUrlParams();
        render();
      });
    });
  }

  function articleMatchesQuery(art, section, qNorm) {
    if (!qNorm) return true;
    const blob = [
      section.title,
      section.shortLabel,
      section.intro || '',
      art.subSection || '',
      art.num || '',
      art.text || '',
      ...(art.paragraphs || []),
      ...(art.list || []),
      ...(art.orderedList || []),
      ...(art.table ? art.table.rows.flat() : [])
    ].join(' ');
    return normalizeText(blob).includes(qNorm);
  }

  function renderQuickSummary(section) {
    const host = document.getElementById('regQuickSummaryHost');
    if (!section || !section.modalityId) {
      host.innerHTML = '';
      return;
    }

    const cfg = (MODALIDADES || []).find((m) => m.id === section.modalityId || m.name === section.modalityId);
    if (!cfg) {
      host.innerHTML = '';
      return;
    }

    const mins = Math.max(1, Math.round((cfg.periodSeconds || 600) / 60));
    const scoreLbl = (cfg.scoreButtons || []).map((b) => b.label).join(' / ') || '+1 PT';

    host.innerHTML = `
      <div class="reg-quick-summary">
        <div class="flex-between" style="margin-bottom:0.65rem;">
          <div style="font-weight:900;font-size:1rem;color:var(--navy-900);">
            ${section.icon} Ficha Rápida de Quadra — ${escapeHtml(cfg.name)}
          </div>
          <span class="chip chip-sport">${escapeHtml(cfg.type)}</span>
        </div>
        <div class="reg-quick-grid">
          <div class="reg-quick-item">
            <small>Tempo de Jogo</small>
            <strong>${cfg.periods || 1}× ${mins} min${cfg.tieBreakSeconds ? ` (+${Math.round(cfg.tieBreakSeconds / 60)}m tie)` : ''}</strong>
          </div>
          <div class="reg-quick-item">
            <small>Quórum Mínimo</small>
            <strong>${cfg.minPlayers || 1} atleta(s)${cfg.minBoys ? ` (${cfg.minBoys}M + ${cfg.minGirls}F)` : ''}</strong>
          </div>
          <div class="reg-quick-item">
            <small>Empate / Cartão Azul</small>
            <strong>${cfg.allowDraw ? 'Permite empate' : 'Sem empate'}${cfg.hasBlueCard ? ' • Azul 2m' : ''}</strong>
          </div>
          <div class="reg-quick-item">
            <small>Local Padrão</small>
            <strong>${escapeHtml(cfg.defaultVenue || 'Calendário')}</strong>
          </div>
          <div class="reg-quick-item">
            <small>Placar (Painel)</small>
            <strong class="text-mono" style="font-size:0.84rem;">${escapeHtml(scoreLbl)}</strong>
          </div>
        </div>
        ${cfg.ruleNote ? `<div class="text-muted" style="font-size:0.8rem;margin-top:0.6rem;"><strong>Resumo:</strong> ${escapeHtml(cfg.ruleNote)}</div>` : ''}
      </div>
    `;
  }

  function renderArticle(art, qRaw) {
    let html = '';
    if (art.subSection) {
      html += `<h3 class="reg-subsection">${highlightMatch(art.subSection, qRaw)}</h3>`;
    }

    html += `<div class="reg-article">`;
    html += `<p class="reg-article-text"><span class="reg-art-badge">${highlightMatch(art.num, qRaw)}</span> ${highlightMatch(art.text, qRaw)}</p>`;

    if (art.list && art.list.length) {
      html += `<ul class="reg-list">${art.list.map((li) => `<li>${highlightMatch(li, qRaw)}</li>`).join('')}</ul>`;
    }

    if (art.orderedList && art.orderedList.length) {
      html += `<ol class="reg-list">${art.orderedList.map((li) => `<li>${highlightMatch(li, qRaw)}</li>`).join('')}</ol>`;
    }

    if (art.paragraphs && art.paragraphs.length) {
      html += art.paragraphs.map((p) => `<div class="reg-paragraph">${highlightMatch(p, qRaw)}</div>`).join('');
    }

    if (art.table) {
      html += `
        <div class="table-wrap mt-1">
          <table class="table-compact">
            <thead>
              <tr>${art.table.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr>
            </thead>
            <tbody>
              ${art.table.rows.map((r) => `<tr>${r.map((c, idx) => `<td>${idx === 0 ? `<strong>${highlightMatch(c, qRaw)}</strong>` : highlightMatch(c, qRaw)}</td>`).join('')}</tr>`).join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    html += `</div>`;
    return html;
  }

  function syncUrlParams() {
    if (!window.history || !window.history.replaceState) return;
    const params = new URLSearchParams();
    if (activeFilter && activeFilter !== 'all') params.set('mod', activeFilter);
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    const qs = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? '?' + qs : ''}`);
  }

  function render() {
    const sections = getAllSections();
    populateFilterControls(sections);

    const includeGeneral = document.getElementById('regIncludeGeneral').checked;
    const isSpecificModality = activeFilter !== 'all' && activeFilter !== 'geral';
    document.getElementById('regIncludeGeneralWrap').style.opacity = isSpecificModality ? '1' : '0.45';
    document.getElementById('regIncludeGeneral').disabled = !isSpecificModality;

    const clearBtn = document.getElementById('btnRegClearSearch');
    clearBtn.style.display = searchQuery.trim() ? 'inline-flex' : 'none';

    const qRaw = searchQuery.trim();
    const qNorm = normalizeText(qRaw);

    let visibleSections = sections.filter((s) => {
      if (activeFilter === 'all') return true;
      if (activeFilter === 'geral') return s.group === 'geral';
      if (s.id === activeFilter) return true;
      if (includeGeneral && s.group === 'geral') return true;
      return false;
    });

    const selectedExact = isSpecificModality ? sections.find((s) => s.id === activeFilter) : null;
    renderQuickSummary(selectedExact);

    // Atualiza subtítulo da impressão A4
    const printSub = document.getElementById('regPrintSubtitle');
    if (printSub) {
      printSub.textContent = selectedExact
        ? `Extrato Oficial: ${selectedExact.title}${includeGeneral ? ' + Normas Gerais' : ''} • Colégio Poliedro (JIP 2027)`
        : activeFilter === 'geral'
          ? 'Normas Gerais, Disciplina e Tabela de Pontos • Colégio Poliedro (JIP 2027)'
          : 'Regulamento Geral e Modalidades Completo (Arts. 1º ao 158º) • Colégio Poliedro (JIP 2027)';
    }

    let totalArticlesShown = 0;
    const renderedBlocks = [];

    visibleSections.forEach((sec) => {
      const matchedArts = sec.articles.filter((a) => articleMatchesQuery(a, sec, qNorm));
      if (!matchedArts.length) return;
      totalArticlesShown += matchedArts.length;

      renderedBlocks.push(`
        <section class="card reg-section-card mb-2" id="sec-${escapeHtml(sec.id)}">
          <div class="reg-section-head">
            <div>
              <span class="chip chip-sport">${escapeHtml(sec.group === 'geral' ? 'Regulamento Geral' : sec.group)}</span>
              <h2 class="reg-section-title">${sec.icon} ${highlightMatch(sec.title, qRaw)}</h2>
            </div>
            <span class="chip">${matchedArts.length} artigo${matchedArts.length === 1 ? '' : 's'}</span>
          </div>
          ${sec.intro ? `<p class="text-muted" style="margin:0 0 0.85rem;font-size:0.86rem;font-style:italic;">${highlightMatch(sec.intro, qRaw)}</p>` : ''}
          ${matchedArts.map((a) => renderArticle(a, qRaw)).join('')}
        </section>
      `);
    });

    document.getElementById('regResultsCounter').textContent =
      `${totalArticlesShown} artigo${totalArticlesShown === 1 ? '' : 's'} em ${renderedBlocks.length} seç${renderedBlocks.length === 1 ? 'ão' : 'ões'}`;

    const host = document.getElementById('regContentHost');
    if (!renderedBlocks.length) {
      host.innerHTML = `
        <div class="card" style="text-align:center;padding:2.2rem;">
          <div style="font-size:2rem;margin-bottom:0.4rem;">${window.JIPIcons?JIPIcons.svg('search',15):''}</div>
          <h3 style="margin:0 0 0.4rem;color:var(--navy-900);">Nenhum artigo encontrado</h3>
          <p class="text-muted" style="margin:0 0 1rem;font-size:0.86rem;">
            Não encontramos ocorrências de <strong>"${escapeHtml(qRaw)}"</strong> no filtro atual.
          </p>
          <button type="button" class="btn btn-sm btn-primary" id="btnSearchInAll">Buscar em todo o Regulamento</button>
        </div>
      `;
      const btnAll = document.getElementById('btnSearchInAll');
      if (btnAll) {
        btnAll.addEventListener('click', () => {
          activeFilter = 'all';
          syncUrlParams();
          render();
        });
      }
      return;
    }

    host.innerHTML = renderedBlocks.join('');
  }

  // ---- Inicialização via Query String (?mod=Handebol&q=azul) ----
  const params = new URLSearchParams(window.location.search);
  const initialMod = params.get('mod');
  const initialQ = params.get('q');
  if (initialMod) {
    const allSecs = getAllSections();
    const matchSec = allSecs.find(
      (s) => s.id.toLowerCase() === initialMod.toLowerCase() ||
        (s.modalityId && s.modalityId.toLowerCase() === initialMod.toLowerCase()) ||
        s.shortLabel.toLowerCase() === initialMod.toLowerCase()
    );
    if (matchSec) activeFilter = matchSec.id;
    else if (initialMod === 'geral') activeFilter = 'geral';
  }
  if (initialQ) {
    searchQuery = initialQ;
    document.getElementById('regSearch').value = initialQ;
  }

  // ---- Listeners ----
  document.getElementById('regFilterSelect').addEventListener('change', (e) => {
    activeFilter = e.target.value;
    syncUrlParams();
    render();
  });

  document.getElementById('regSearch').addEventListener('input', (e) => {
    searchQuery = e.target.value;
    syncUrlParams();
    render();
  });

  document.getElementById('btnRegClearSearch').addEventListener('click', () => {
    searchQuery = '';
    document.getElementById('regSearch').value = '';
    syncUrlParams();
    render();
    document.getElementById('regSearch').focus();
  });

  document.getElementById('regIncludeGeneral').addEventListener('change', render);

  document.getElementById('btnRegReset').addEventListener('click', () => {
    activeFilter = 'all';
    searchQuery = '';
    document.getElementById('regSearch').value = '';
    document.getElementById('regIncludeGeneral').checked = false;
    syncUrlParams();
    render();
  });

  document.getElementById('btnRegPrint').addEventListener('click', () => window.print());

  window.JIPDB.subscribe(() => render());
  render();
})();
