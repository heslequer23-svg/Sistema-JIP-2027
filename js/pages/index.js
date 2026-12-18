/**
 * Tela 1: Página Inicial / Hub de Acesso (index.html)
 */
(async function () {
  'use strict';

  const boot = await window.JIPAuth.bootPage({ pageFile: 'index.html', requiredPerm: 'view_hub' });
  if (!boot.allowed) return;

  const { escapeHtml, can, canManageAllMatches, isMatchAssignedToUser } = window.JIPAuth;
  const { renderTeamInlineHtml } = window.JIPRules;

  function buildTiles(compsCount) {
    return [
      { href: 'score.html', icon: 'target', name: 'Score & Premiações', desc: 'Artilheiros e cestinhas, Troféu Fair Play (menos cartões), ranking Destaque da Partida (MVP), defesa menos vazada e premiações individuais A4.', perm: 'view_hub', tag: 'Artilharia & Fair Play' },
      { href: 'sumulas.html', icon: 'file', name: 'Súmulas Oficiais', desc: 'Arquivo de partidas finalizadas, visualizador em 7 abas, retificação auditada e impressão A4 em folha única.', perm: 'view_sumulas', tag: 'Impressão A4' },
      { href: 'regulamento.html', icon: 'book', name: 'Regulamento Oficial', desc: 'Texto completo dos 158 artigos do JIP 2027 com filtro por modalidade, ficha rápida de quadra e busca offline.', perm: 'view_hub', tag: 'Arts. 1º–158º' },
      { href: 'painel.html', icon: 'clock', name: 'Painel do Árbitro', desc: 'Súmula digital Touch-First, checklist pré-jogo, cronômetro com prorrogação, cartões (Azul 2 min / Vermelho 3 min), regras rápidas e assinaturas.', perm: 'view_painel', tag: 'Operação de Quadra', featured: true },
      { href: 'calendario.html', icon: 'calendar', name: 'Calendário Semanal', desc: 'Grade horária travada (modo consulta) de 14 a 17/Set com horários fracionados (07:00–19:00) e filtro por arena/modalidade.', perm: 'view_calendario', tag: 'Modo Consulta' },
      { href: 'times.html', icon: 'shirt', name: 'Central de Times, Camisas & Inscrições', desc: 'Elencos das turmas cadastradas, Convocação por modalidade, Identidade & Camisas e Inscrições (Manual ou Excel/CSV).', perm: 'view_times', tag: 'Times & Planilha' },
      { href: 'chaveamento.html', icon: 'bracket', name: 'Chaveamento Automático', desc: `${compsCount} competições, fase de grupos, cruzamento olímpico por categoria (Art. 13º) e 3º/4º automático (Art. 21º).`, perm: 'view_chaveamento', tag: 'Arts. 13º & 21º' },
      { href: 'classificacao.html', icon: 'trophy', name: 'Classificação Geral', desc: 'Quadro geral de pontos, medalhas (5/3/2/1) e Gincana Solidária por categoria (Art. 157º).', perm: 'view_classificacao', tag: 'Ranking + Gincana' },
      { href: 'gincana.html', icon: 'gincana', name: 'Gincana Solidária', desc: 'Controle incremental de entregas (Arroz, Feijão e Macarrão), histórico cronológico de lançamentos, estornos e exportação CSV.', perm: 'view_classificacao', tag: 'Entradas & Histórico' },
      { href: 'sala-de-vidro.html', icon: 'arena', name: 'Sala de Vidro', desc: 'Grade Rápida (arrastar/soltar jogos com alerta de conflito), W.O. Oficial, Convocar Arbitragem, remanejar locais em contingência e gerenciar esportes/arenas.', perm: 'view_sala_vidro', tag: 'Grade & Contingência' },
      { href: 'admin.html#analytics', icon: 'chart', name: 'Analytics & Relatório do Dia', desc: 'Dashboard em tempo real com progresso por dia/arena/modalidade, feed de todos os acontecimentos e relatório executivo A4 / WhatsApp / CSV.', perm: 'view_analytics', tag: 'Tempo Real' },
      { href: 'admin.html', icon: 'shield', name: 'Área Administrativa', desc: 'Painel Master em 4 abas: Operação (suspensões, usuários e permissões), Analytics, Logs de Auditoria e Backup/Manutenção JSON.', perm: 'view_admin', tag: 'Master' },
      { href: 'telao.html', icon: 'tv', name: 'Modo Telão', desc: 'Placar em tela cheia para projetores e arenas com temas por esporte, sets do Vôlei, timers de cartão e alertas Web Audio.', perm: 'view_telao', tag: 'Tempo Real', target: '_blank', featured: true }
    ];
  }

  function render() {
    const state = window.JIPDB.getState();
    const user = window.JIPAuth.getSession();
    const matches = state.matches || [];
    const liveCount = matches.filter((m) => m.status === 'ao_vivo').length;
    const doneCount = matches.filter((m) => m.status === 'finalizada').length;
    const athletesCount = (state.athletes || []).length;
    const classesCount = (window.JIPRules.TURMAS || []).length;
    const sportsCount = (window.JIPRules.MODALIDADES || []).length;
    const compsCount = (window.JIPRules.COMPETICOES_16 || []).length;
    const venuesCount = (window.JIPRules.VENUES || []).length;

    document.getElementById('rbacWelcome').textContent = user
      ? `Logado como ${user.name} (${user.roleLabel})`
      : '';

    document.getElementById('hubKpis').innerHTML = `
      <div class="kpi-card navy">
        <div class="kpi-label">Turmas Participantes</div>
        <div class="kpi-value">${classesCount} ${classesCount === 1 ? 'Turma' : 'Turmas'}</div>
        <div class="kpi-foot">${classesCount > 0 ? 'Equipes cadastradas no torneio' : 'Base zerada • cadastre em Times'} (${athletesCount} atletas)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Esportes &amp; Modalidades</div>
        <div class="kpi-value">${sportsCount} Esportes</div>
        <div class="kpi-foot">${compsCount} modalidades ativas + Gincana Solidária</div>
      </div>
      <div class="kpi-card gold">
        <div class="kpi-label">Período Oficial do Evento</div>
        <div class="kpi-value" style="font-size:1.5rem;">14 a 17 de Setembro</div>
        <div class="kpi-foot">Terça a Sexta • 07:00 às 19:00 (fracionados) • ${venuesCount} Arenas</div>
      </div>
      <div class="kpi-card ${liveCount > 0 ? 'crimson' : 'emerald'}">
        <div class="kpi-label">Status das Partidas</div>
        <div class="kpi-value">${liveCount} Ao Vivo</div>
        <div class="kpi-foot">${doneCount} finalizadas de ${matches.length} programadas</div>
      </div>
    `;

    document.getElementById('hubQuickGrid').innerHTML = buildTiles(compsCount)
      .filter((t) => can(t.perm) || (t.href === 'admin.html' && can('view_analytics')))
      .map((t) => {
        const isAnalyticsOnly = t.href === 'admin.html' && !can('view_admin') && can('view_analytics');
        const href = isAnalyticsOnly ? 'admin.html#analytics' : t.href;
        const name = isAnalyticsOnly ? 'Analytics' : t.name;
        return `
          <a class="hub-tile ${t.featured ? 'featured' : ''}" href="${href}" ${t.target ? `target="${t.target}"` : ''}>
            <div class="flex-between">
              <div class="hub-icon">${window.JIPIcons ? JIPIcons.svg(t.icon, 24) : ''}</div>
              <span class="hub-tag" style="${t.featured ? 'background:rgba(255,255,255,0.18);color:#fff;' : ''}">${t.tag}</span>
            </div>
            <div class="hub-name">${escapeHtml(name)}</div>
            <div class="hub-desc">${escapeHtml(t.desc)}</div>
          </a>
        `;
      }).join('');

    renderFeed();
  }

  function renderFeed() {
    const state = window.JIPDB.getState();
    const dayFilter = document.getElementById('feedDayFilter').value;
    const statusFilter = document.getElementById('feedStatusFilter').value;

    let list = [...(state.matches || [])];
    if (dayFilter !== 'all') list = list.filter((m) => m.day === dayFilter);
    if (statusFilter !== 'all') list = list.filter((m) => m.status === statusFilter);

    // Prioriza Ao Vivo -> Agendadas -> Finalizadas
    const order = { ao_vivo: 0, agendada: 1, finalizada: 2 };
    list.sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9) || `${a.day}${a.time}`.localeCompare(`${b.day}${b.time}`));

    const container = document.getElementById('hubMatchFeed');
    if (!list.length) {
      container.innerHTML = `<div class="alert alert-info" style="grid-column:1/-1;">Nenhuma partida encontrada para os filtros selecionados.</div>`;
      return;
    }

    container.innerHTML = list.slice(0, 12).map((m) => {
      const badge = m.status === 'ao_vivo'
        ? '<span class="chip chip-live">● AO VIVO</span>'
        : m.status === 'finalizada'
          ? '<span class="chip chip-done"> Finalizada</span>'
          : '<span class="chip chip-sched"> Agendada</span>';

      const dayObj = window.JIPRules.EVENT_DAYS.find((d) => d.key === m.day);
      const dayLbl = dayObj ? dayObj.label : m.day;
      const curUser = window.JIPAuth.getSession();
      const canRefThisMatch = canManageAllMatches(curUser) || isMatchAssignedToUser(m, curUser);

      return `
        <article class="match-card ${m.status === 'ao_vivo' ? 'live' : ''}">
          <div class="match-card-top">
            <span><strong>${escapeHtml(m.modality)}</strong> • ${escapeHtml(m.phase)}</span>
            ${badge}
          </div>
          <div class="match-versus">
            <div class="team-side">${renderTeamInlineHtml(state, m.teamA, { size: 'xs', stack: true })}</div>
            <div class="score-pill">${m.scoreA} × ${m.scoreB}</div>
            <div class="team-side right">${renderTeamInlineHtml(state, m.teamB, { size: 'xs', stack: true })}</div>
          </div>
          <div class="match-card-top">
            <span>${window.JIPIcons?JIPIcons.svg('pin',15):''} ${escapeHtml(m.venue)} • ${escapeHtml(dayLbl)} ${escapeHtml(m.time)}</span>
            <span class="text-mono">${escapeHtml(m.id)}</span>
          </div>
          <div class="flex-row" style="margin-top:0.2rem;">
            ${m.status !== 'finalizada'
              ? (canRefThisMatch
                ? `<a href="painel.html?match=${encodeURIComponent(m.id)}" class="btn btn-sm btn-primary" style="flex:1;"> Arbitrar Jogo</a>`
                : `<span class="chip" style="flex:1;justify-content:center;" title="Somente o árbitro convocado pela Sala de Vidro pode abrir esta partida"> Árbitro: ${escapeHtml(m.referee || 'A definir')}</span>`)
              : `<a href="sumulas.html?match=${encodeURIComponent(m.id)}" class="btn btn-sm btn-outline" style="flex:1;"> Ver Súmula</a>`}
            ${m.status === 'ao_vivo'
              ? `<a href="telao.html?match=${encodeURIComponent(m.id)}" target="_blank" class="btn btn-sm btn-cyan"> Telão</a>`
              : ''}
          </div>
        </article>
      `;
    }).join('');
  }

  document.getElementById('feedDayFilter').addEventListener('change', renderFeed);
  document.getElementById('feedStatusFilter').addEventListener('change', renderFeed);

  window.JIPDB.subscribe(() => render());
  render();
})();
