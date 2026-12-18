/**
 * ============================================================================
 * SISTEMA JIP 2027 — PAINEL ANALYTICS & MONITORAMENTO EM TEMPO REAL
 * ============================================================================
 * Integrado em admin.html#analytics — liberado para Master e Coordenação.
 * - KPIs executivos em tempo real (progresso, gols/pontos, disciplina, arbitragem, MVPs, eventos)
 * - Gráficos 100% nativos (SVG/CSS offline-first) por Dia, Arena, Modalidade e Cartões
 * - Feed unificado cronológico de TODOS os acontecimentos do dia em tempo real
 * - Relatório Executivo do Dia: Impressão A4, Copiar Resumo (WhatsApp/Teams) e Exportar CSV
 */
(function (window) {
  'use strict';

  let initialized = false;
  let feedTypeFilter = 'all';

  function initAnalytics() {
    if (initialized) return;
    if (!document.getElementById('panelAnalytics')) return;
    initialized = true;

    const { escapeHtml, toast, downloadFile, can, buildExcelWorkbookXml } = window.JIPAuth;
    const {
      EVENT_DAYS, VENUES, MODALIDADES, TURMAS,
      formatTeamLabel, computeTopScorers, computeFairPlayRanking, computeMatchMvpRanking
    } = window.JIPRules;

    const isFullAdmin = can('view_admin');

    function populateFilters() {
      const daySel = document.getElementById('anDayFilter');
      const venSel = document.getElementById('anVenueFilter');
      const modSel = document.getElementById('anModFilter');
      if (daySel) {
        const pd = daySel.value || 'all';
        daySel.innerHTML =
          '<option value="all">Todos os Dias (14 a 17/Set)</option>' +
          EVENT_DAYS.map((d) => `<option value="${escapeHtml(d.key)}">${escapeHtml(d.label)} — ${escapeHtml(d.note)}</option>`).join('');
        daySel.value = (pd === 'all' || EVENT_DAYS.some((d) => d.key === pd)) ? pd : 'all';
      }
      if (venSel) {
        const pv = venSel.value || 'all';
        venSel.innerHTML =
          '<option value="all">Todas as Arenas</option>' +
          VENUES.map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
        venSel.value = (pv === 'all' || VENUES.includes(pv)) ? pv : 'all';
      }
      if (modSel) {
        const pm = modSel.value || 'all';
        modSel.innerHTML =
          '<option value="all">Todas as Modalidades</option>' +
          MODALIDADES.map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}</option>`).join('');
        modSel.value = (pm === 'all' || MODALIDADES.some((m) => m.id === pm)) ? pm : 'all';
      }
    }

    function getDayLabel(dayKey) {
      const found = EVENT_DAYS.find((d) => d.key === dayKey);
      return found ? found.label : (dayKey || '—');
    }

    function getFilters() {
      return {
        day: document.getElementById('anDayFilter')?.value || 'all',
        venue: document.getElementById('anVenueFilter')?.value || 'all',
        modality: document.getElementById('anModFilter')?.value || 'all',
        search: (document.getElementById('anFeedSearch')?.value || '').trim().toLowerCase()
      };
    }

    function computeAnalyticsSnapshot(state, filters) {
      const allMatches = state.matches || [];
      const matches = allMatches.filter((m) => {
        if (filters.day !== 'all' && m.day !== filters.day) return false;
        if (filters.venue !== 'all' && m.venue !== filters.venue) return false;
        if (filters.modality !== 'all' && m.modality !== filters.modality) return false;
        return true;
      });

      const done = matches.filter((m) => m.status === 'finalizada');
      const live = matches.filter((m) => m.status === 'ao_vivo');
      const sched = matches.filter((m) => m.status === 'agendada');
      const woMatches = matches.filter((m) => Boolean(m.woWinner));
      const noRefOpen = matches.filter((m) => m.status !== 'finalizada' && (!m.referee || m.referee === 'A definir'));
      const assignedMatches = matches.filter((m) => m.referee && m.referee !== 'A definir');
      const mvpMatches = matches.filter((m) => m.mvp && m.mvp.athleteId);

      let totalPoints = 0;
      let totalGoalsSports = 0;
      let yellow = 0;
      let blue = 0;
      let red = 0;
      let avJuntos = 0;
      let avSep = 0;
      let stoppageCount = 0;
      let penaltyShootouts = 0;

      const unifiedFeed = [];

      matches.forEach((m) => {
        const isVolley = m.modality === 'Voleibol';
        if ((m.status === 'finalizada' || m.status === 'ao_vivo') && !m.woWinner) {
          if (isVolley) {
            const pSum = (m.periodScores || []).reduce((s, p) => s + Number(p.scoreA || 0) + Number(p.scoreB || 0), 0);
            totalPoints += pSum;
          } else {
            totalPoints += Number(m.scoreA || 0) + Number(m.scoreB || 0);
          }
          if (m.modality === 'Futebol Society' || m.modality === 'Handebol') {
            totalGoalsSports += Number(m.scoreA || 0) + Number(m.scoreB || 0);
          }
        }
        if (m.penalties && m.penalties.active) penaltyShootouts++;

        const sortBase = `${m.day || '2027-09-14'}T${String(m.time || '00:00').padStart(5, '0')}`;

        // Acontecimentos dentro da partida
        (m.events || []).forEach((ev, idx) => {
          const evType = String(ev.type || '');
          let kind = 'score';
          let badge = ' Ponto';
          let badgeClass = 'chip-done';

          if (evType === 'cartao_amarelo') { yellow++; kind = 'card'; badge = ' Amarelo'; badgeClass = 'chip-sched'; }
          else if (evType === 'cartao_azul') { blue++; kind = 'card'; badge = ' Azul (2m)'; badgeClass = 'chip-sport'; }
          else if (evType === 'cartao_vermelho') { red++; kind = 'card'; badge = ' Vermelho'; badgeClass = 'chip-susp'; }
          else if (evType === 'cartao_av_juntos') { avJuntos++; kind = 'card'; badge = ' A+V'; badgeClass = 'chip-susp'; }
          else if (evType === 'cartao_av_separados') { avSep++; kind = 'card'; badge = '| A+V Susp.'; badgeClass = 'chip-susp'; }
          else if (evType === 'acrescimo') { stoppageCount++; kind = 'stoppage'; badge = ' Acréscimo'; badgeClass = 'chip'; }
          else if (evType === 'gol') { kind = 'score'; badge = ' Gol'; badgeClass = 'chip-done'; }
          else if (evType.startsWith('cesta')) { kind = 'score'; badge = ` Cesta +${ev.points || 2}`; badgeClass = 'chip-done'; }
          else if (evType === 'queimado') { kind = 'score'; badge = ' Queimado'; badgeClass = 'chip-done'; }
          else if (evType === 'ponto_volei') { kind = 'score'; badge = ' Ponto'; badgeClass = 'chip-done'; }

          unifiedFeed.push({
            sortKey: `${sortBase}:${String(idx).padStart(3, '0')}`,
            timeLabel: `${getDayLabel(m.day)} • ${m.time} (${ev.minute || '00:00'})`,
            kind,
            badge,
            badgeClass,
            matchId: m.id,
            modality: m.modality,
            venue: m.venue,
            title: `${ev.team || m.teamA} — ${ev.athleteName || 'Equipe'}`,
            detail: `${m.teamA} ${m.scoreA}×${m.scoreB} ${m.teamB}${ev.note ? ` • ${ev.note}` : ''}`
          });
        });

        // Evento de Finalização / W.O. / MVP
        if (m.woWinner) {
          const loser = m.woWinner === m.teamA ? m.teamB : m.teamA;
          unifiedFeed.push({
            sortKey: `${sortBase}:990`,
            timeLabel: `${getDayLabel(m.day)} • ${m.time}`,
            kind: 'final',
            badge: ' W.O.',
            badgeClass: 'chip-susp',
            matchId: m.id,
            modality: m.modality,
            venue: m.venue,
            title: `W.O. Oficial — Vitória ${m.woWinner}`,
            detail: `${loser} ausente (-3 pts na tabela da Fase de Grupos) • ${m.observations || 'Art. 17º/20º'}`
          });
        } else if (m.status === 'finalizada') {
          unifiedFeed.push({
            sortKey: `${sortBase}:995`,
            timeLabel: `${getDayLabel(m.day)} • ${m.time}`,
            kind: 'final',
            badge: ' Finalizada',
            badgeClass: 'chip-sport',
            matchId: m.id,
            modality: m.modality,
            venue: m.venue,
            title: `${formatTeamLabel(state, m.teamA, { short: true })} ${m.scoreA} × ${m.scoreB} ${formatTeamLabel(state, m.teamB, { short: true })}`,
            detail: `${m.phase}${m.mvp && m.mvp.athleteName ? ` • MVP: ${m.mvp.athleteName} (${m.mvp.team})` : ''}`
          });
        } else if (m.status === 'ao_vivo') {
          unifiedFeed.push({
            sortKey: `9999-99-99T99:99:${m.id}`,
            timeLabel: `AGORA • ${getDayLabel(m.day)} ${m.time}`,
            kind: 'final',
            badge: '● AO VIVO',
            badgeClass: 'chip-live',
            matchId: m.id,
            modality: m.modality,
            venue: m.venue,
            title: `${m.teamA} ${m.scoreA} × ${m.scoreB} ${m.teamB}`,
            detail: `${m.currentPeriod}º Período/Set • Árbitro: ${m.referee || 'A definir'}`
          });
        }
      });

      // Logs de auditoria / sistema (filtrando por dia se um dia específico for escolhido)
      const auditLogs = (state.auditLogs || []).filter((l) => {
        if (filters.day !== 'all' && l.timestamp && !String(l.timestamp).startsWith(filters.day)) return false;
        return true;
      });
      if (isFullAdmin) {
        auditLogs.slice(0, 60).forEach((l) => {
          const ts = l.timestamp ? new Date(l.timestamp).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
          unifiedFeed.push({
            sortKey: String(l.timestamp || ''),
            timeLabel: ts,
            kind: 'system',
            badge: ` ${l.action || 'LOG'}`,
            badgeClass: 'chip',
            matchId: 'Sistema',
            modality: l.role || 'sistema',
            venue: 'Painel',
            title: `${l.actor || 'Operador'}`,
            detail: l.details || ''
          });
        });
      }

      unifiedFeed.sort((a, b) => String(b.sortKey).localeCompare(String(a.sortKey)));

      // Quebra por dia (sempre sobre allMatches respeitando arena/modalidade para o gráfico de 4 dias)
      const byDay = EVENT_DAYS.map((d) => {
        const dm = allMatches.filter((m) =>
          m.day === d.key &&
          (filters.venue === 'all' || m.venue === filters.venue) &&
          (filters.modality === 'all' || m.modality === filters.modality)
        );
        const f = dm.filter((m) => m.status === 'finalizada').length;
        const lv = dm.filter((m) => m.status === 'ao_vivo').length;
        const sc = dm.filter((m) => m.status === 'agendada').length;
        return {
          key: d.key,
          label: d.label,
          note: d.note,
          total: dm.length,
          done: f,
          live: lv,
          sched: sc,
          pct: dm.length ? Math.round((f / dm.length) * 100) : 0
        };
      });

      // Quebra por arena
      const byVenue = VENUES.map((v) => {
        const vm = matches.filter((m) => m.venue === v);
        const f = vm.filter((m) => m.status === 'finalizada').length;
        const lv = vm.filter((m) => m.status === 'ao_vivo').length;
        return {
          venue: v,
          total: vm.length,
          done: f,
          live: lv,
          pct: vm.length ? Math.round((f / vm.length) * 100) : 0
        };
      }).filter((r) => r.total > 0 || filters.venue === r.venue).sort((a, b) => b.total - a.total);

      // Quebra por modalidade
      const bySportMap = new Map();
      matches.forEach((m) => {
        if (!bySportMap.has(m.modality)) {
          bySportMap.set(m.modality, { modality: m.modality, total: 0, done: 0, live: 0, points: 0, cards: 0, mvps: 0 });
        }
        const rec = bySportMap.get(m.modality);
        rec.total++;
        if (m.status === 'finalizada') rec.done++;
        if (m.status === 'ao_vivo') rec.live++;
        if (m.mvp && m.mvp.athleteId) rec.mvps++;
        if ((m.status === 'finalizada' || m.status === 'ao_vivo') && !m.woWinner) {
          rec.points += m.modality === 'Voleibol'
            ? (m.periodScores || []).reduce((s, p) => s + Number(p.scoreA || 0) + Number(p.scoreB || 0), 0)
            : Number(m.scoreA || 0) + Number(m.scoreB || 0);
        }
        rec.cards += (m.events || []).filter((e) => String(e.type || '').startsWith('cartao_')).length;
      });
      const bySport = Array.from(bySportMap.values()).sort((a, b) => b.total - a.total);

      const activeSusp = (state.suspensions || []).filter((s) => s.active !== false).length;
      const totalCards = yellow + blue + red + avJuntos + avSep;

      return {
        matches, done, live, sched, woMatches, noRefOpen, assignedMatches, mvpMatches,
        totalPoints, totalGoalsSports, yellow, blue, red, avJuntos, avSep, totalCards,
        stoppageCount, penaltyShootouts, activeSusp, auditLogs, unifiedFeed,
        byDay, byVenue, bySport,
        progressPct: matches.length ? Math.round((done.length / matches.length) * 100) : 0,
        refCoveragePct: matches.length ? Math.round((assignedMatches.length / matches.length) * 100) : 100
      };
    }

    function renderAnalytics() {
      const state = window.JIPDB.getState();
      if (!state) return;
      populateFilters();
      const filters = getFilters();
      const snap = computeAnalyticsSnapshot(state, filters);

      const clockEl = document.getElementById('anLastUpdated');
      if (clockEl) {
        clockEl.textContent = `Atualizado às ${new Date().toLocaleTimeString('pt-BR')}`;
      }

      // 1. 6 KPIs Executivos
      document.getElementById('anKpis').innerHTML = `
        <div class="kpi-card emerald">
          <div class="kpi-label">Progresso do Período</div>
          <div class="kpi-value">${snap.progressPct}%</div>
          <div style="height:6px;background:#E2E8F0;border-radius:999px;overflow:hidden;margin:0.35rem 0;">
            <div style="width:${snap.progressPct}%;height:100%;background:linear-gradient(90deg,#10B981,#059669);"></div>
          </div>
          <div class="kpi-foot"><strong>${snap.done.length}</strong>/${snap.matches.length} finalizadas • <strong>${snap.live.length}</strong> ao vivo • ${snap.sched.length} agendadas</div>
        </div>
        <div class="kpi-card gold">
          <div class="kpi-label">Produção Esportiva</div>
          <div class="kpi-value">${snap.totalPoints}</div>
          <div class="kpi-foot">Gols/pontos no filtro • ${snap.totalGoalsSports} gols (Society/Handebol) • ${snap.penaltyShootouts} disputa(s) pênaltis</div>
        </div>
        <div class="kpi-card ${snap.totalCards > 0 || snap.woMatches.length > 0 ? 'crimson' : 'navy'}">
          <div class="kpi-label">Termômetro Disciplinar</div>
          <div class="kpi-value">${snap.totalCards} Cartões</div>
          <div class="kpi-foot">${window.JIPIcons?JIPIcons.svg('card_yellow',15):''} ${snap.yellow} • ${window.JIPIcons?JIPIcons.svg('card_blue',15):''} ${snap.blue} • ${window.JIPIcons?JIPIcons.svg('card_red',15):''} ${snap.red + snap.avJuntos + snap.avSep} • ${window.JIPIcons?JIPIcons.svg('gincana',15):''} ${snap.woMatches.length} W.O. • ${window.JIPIcons?JIPIcons.svg('ban',15):''} ${snap.activeSusp} susp.</div>
        </div>
        <div class="kpi-card ${snap.noRefOpen.length > 0 ? 'crimson' : 'navy'}">
          <div class="kpi-label">Cobertura de Arbitragem</div>
          <div class="kpi-value">${snap.refCoveragePct}%</div>
          <div class="kpi-foot">${snap.noRefOpen.length > 0 ? ` <strong>${snap.noRefOpen.length}</strong> jogo(s) aberto(s) sem árbitro!` : ' Todos os jogos abertos com árbitro escalado'}</div>
        </div>
        <div class="kpi-card navy">
          <div class="kpi-label">Destaques &amp; Base</div>
          <div class="kpi-value">${snap.mvpMatches.length} MVPs</div>
          <div class="kpi-foot">${(state.athletes || []).length} atletas • ${TURMAS.length} turmas • ${(state.awards || []).length} premiações oficiais</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Acontecimentos Registrados</div>
          <div class="kpi-value">${snap.unifiedFeed.length}</div>
          <div class="kpi-foot">Lances, cartões, acréscimos (${snap.stoppageCount}), finais e auditoria</div>
        </div>
      `;

      // 2. Gráfico de Avanço por Dia (14-17/Set)
      document.getElementById('anChartByDay').innerHTML = snap.byDay.map((d) => {
        const wDone = d.total ? (d.done / d.total) * 100 : 0;
        const wLive = d.total ? (d.live / d.total) * 100 : 0;
        const isSelected = filters.day === d.key;
        return `
          <div style="margin-bottom:0.7rem;padding:${isSelected ? '0.45rem 0.55rem' : '0.15rem 0'};border-radius:10px;${isSelected ? 'background:#EFF6FF;border:1px solid #93C5FD;' : ''}">
            <div class="flex-between" style="font-size:0.8rem;margin-bottom:0.25rem;">
              <span><strong>${escapeHtml(d.label)}</strong> <small class="text-muted">(${escapeHtml(d.note)})</small></span>
              <span class="text-mono"><strong>${d.done}/${d.total}</strong> (${d.pct}%)${d.live ? ` • <strong style="color:#DC2626;">● ${d.live} ao vivo</strong>` : ''}</span>
            </div>
            <div style="height:12px;background:#E2E8F0;border-radius:999px;overflow:hidden;display:flex;">
              <div style="width:${wDone.toFixed(1)}%;background:#10B981;" title="Finalizadas: ${d.done}"></div>
              <div style="width:${wLive.toFixed(1)}%;background:#EF4444;" title="Ao Vivo: ${d.live}"></div>
            </div>
          </div>
        `;
      }).join('') || '<div class="text-muted">Sem dados por dia.</div>';

      // 3. Gráfico de Ocupação por Arena
      const maxVenueTotal = Math.max(1, ...snap.byVenue.map((v) => v.total));
      document.getElementById('anChartByVenue').innerHTML = snap.byVenue.length ? snap.byVenue.map((v) => {
        const barW = Math.round((v.total / maxVenueTotal) * 100);
        const doneInner = v.total ? Math.round((v.done / v.total) * 100) : 0;
        return `
          <div style="margin-bottom:0.65rem;">
            <div class="flex-between" style="font-size:0.8rem;margin-bottom:0.22rem;">
              <span><strong>${escapeHtml(v.venue)}</strong> ${v.live ? '<span class="chip chip-live" style="font-size:0.65rem;padding:0.1rem 0.4rem;">● AO VIVO</span>' : ''}</span>
              <span class="text-mono"><strong>${v.done}/${v.total}</strong> jogos (${v.pct}%)</span>
            </div>
            <div style="height:11px;background:#F1F5F9;border-radius:999px;overflow:hidden;">
              <div style="width:${barW}%;height:100%;background:#CBD5E1;border-radius:999px;overflow:hidden;">
                <div style="width:${doneInner}%;height:100%;background:linear-gradient(90deg,#0B2545,#00A8E8);"></div>
              </div>
            </div>
          </div>
        `;
      }).join('') : '<div class="text-muted">Nenhuma partida nas arenas para este filtro.</div>';

      // 4. Raio-X Disciplinar
      const discItems = [
        { label: ' Cartão Amarelo', count: snap.yellow, color: '#F59E0B' },
        { label: ' Cartão Azul (Handebol 2m)', count: snap.blue, color: '#2563EB' },
        { label: ' Cartão Vermelho', count: snap.red, color: '#DC2626' },
        { label: '| Vôlei A+V (Juntos/Sep.)', count: snap.avJuntos + snap.avSep, color: '#EA580C' },
        { label: ' Suspensões Manuais (Art. 33º)', count: snap.activeSusp, color: '#7C3AED' },
        { label: ' Partidas Encerradas por W.O.', count: snap.woMatches.length, color: '#991B1B' }
      ];
      const maxDisc = Math.max(1, ...discItems.map((x) => x.count));
      document.getElementById('anChartDiscipline').innerHTML = discItems.map((item) => {
        const w = item.count ? Math.max(6, Math.round((item.count / maxDisc) * 100)) : 0;
        return `
          <div style="margin-bottom:0.55rem;">
            <div class="flex-between" style="font-size:0.8rem;margin-bottom:0.18rem;">
              <span>${item.label}</span>
              <strong class="text-mono">${item.count}</strong>
            </div>
            <div style="height:9px;background:#F1F5F9;border-radius:999px;overflow:hidden;">
              <div style="width:${w}%;height:100%;background:${item.color};border-radius:999px;"></div>
            </div>
          </div>
        `;
      }).join('');

      // 5. Tabela Resumo por Modalidade
      document.getElementById('anSportTableBody').innerHTML = snap.bySport.length ? snap.bySport.map((s) => {
        const pct = s.total ? Math.round((s.done / s.total) * 100) : 0;
        return `
          <tr>
            <td><strong>${escapeHtml(s.modality)}</strong> ${s.live ? '<span class="chip chip-live" style="font-size:0.65rem;padding:0.08rem 0.35rem;">●</span>' : ''}</td>
            <td class="text-mono">${s.done}/${s.total}</td>
            <td style="min-width:110px;">
              <div style="display:flex;align-items:center;gap:0.4rem;">
                <div style="flex:1;height:8px;background:#E2E8F0;border-radius:999px;overflow:hidden;">
                  <div style="width:${pct}%;height:100%;background:#10B981;"></div>
                </div>
                <span class="text-mono" style="font-size:0.74rem;">${pct}%</span>
              </div>
            </td>
            <td class="text-mono"><strong>${s.points}</strong></td>
            <td class="text-mono">${s.cards}</td>
            <td class="text-mono">${s.mvps}</td>
          </tr>
        `;
      }).join('') : '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:0.85rem;">Nenhuma modalidade encontrada no filtro.</td></tr>';

      // 6. Feed Unificado de Acontecimentos em Tempo Real
      const filteredFeed = snap.unifiedFeed.filter((ev) => {
        if (feedTypeFilter !== 'all' && ev.kind !== feedTypeFilter) return false;
        if (filters.search) {
          const hay = `${ev.matchId} ${ev.modality} ${ev.venue} ${ev.title} ${ev.detail} ${ev.badge}`.toLowerCase();
          if (!hay.includes(filters.search)) return false;
        }
        return true;
      });

      const feedCnt = document.getElementById('anFeedCount');
      if (feedCnt) feedCnt.textContent = `${filteredFeed.length} acontecimento(s)`;

      document.getElementById('anUnifiedFeedBody').innerHTML = filteredFeed.length ? filteredFeed.slice(0, 120).map((ev) => `
        <tr>
          <td class="text-mono" style="font-size:0.74rem;white-space:nowrap;">${escapeHtml(ev.timeLabel)}</td>
          <td style="white-space:nowrap;"><span class="chip ${ev.badgeClass}" style="font-size:0.72rem;">${escapeHtml(ev.badge)}</span></td>
          <td class="text-mono" style="font-size:0.76rem;white-space:nowrap;"><strong>${escapeHtml(ev.matchId)}</strong></td>
          <td style="font-size:0.78rem;">${escapeHtml(ev.modality)}<br><small class="text-muted">${escapeHtml(ev.venue)}</small></td>
          <td style="font-size:0.82rem;"><strong>${escapeHtml(ev.title)}</strong><br><small class="text-muted">${escapeHtml(ev.detail)}</small></td>
        </tr>
      `).join('') : '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:1rem;">Nenhum acontecimento registrado para este filtro.</td></tr>';
    }

    function buildWhatsAppSummary() {
      const state = window.JIPDB.getState();
      const filters = getFilters();
      const snap = computeAnalyticsSnapshot(state, filters);
      const dayTitle = filters.day === 'all' ? 'Evento Completo (14–17/Set)' : getDayLabel(filters.day);
      const fp = computeFairPlayRanking(state, {});
      const topSoc = computeTopScorers(state, { modality: 'Futebol Society' })[0];
      const topBsk = computeTopScorers(state, { modality: 'Basquetebol' })[0];
      const topMvp = computeMatchMvpRanking(state, {})[0];

      const lines = [
        ` *RELATÓRIO ANALYTICS — JIP 2027*`,
        ` *Período:* ${dayTitle}${filters.venue !== 'all' ? ` • ${filters.venue}` : ''}${filters.modality !== 'all' ? ` • ${filters.modality}` : ''}`,
        ` *Emitido em:* ${new Date().toLocaleString('pt-BR')}`,
        ``,
        ` *Progresso:* ${snap.done.length}/${snap.matches.length} partidas finalizadas (${snap.progressPct}%)`,
        ` *Ao Vivo agora:* ${snap.live.length} | *Agendadas:* ${snap.sched.length}`,
        ` *Gols/Pontos registrados:* ${snap.totalPoints} (${snap.totalGoalsSports} gols em Society/Handebol)`,
        ` *Disciplina:* ${snap.totalCards} cartões (${snap.yellow} | ${snap.blue} | ${snap.red + snap.avJuntos + snap.avSep}) • ${snap.woMatches.length} W.O.`,
        ` *Arbitragem:* ${snap.refCoveragePct}% escalada${snap.noRefOpen.length ? ` ( ${snap.noRefOpen.length} sem árbitro)` : ' (100% coberta)'}`,
        ``
      ];

      if (snap.live.length) {
        lines.push(` *EM QUADRA AGORA:*`);
        snap.live.forEach((m) => {
          lines.push(`• ${m.id} (${m.modality} • ${m.venue}): ${m.teamA} ${m.scoreA}×${m.scoreB} ${m.teamB}`);
        });
        lines.push(``);
      }

      lines.push(` *DESTAQUES ATUAIS:*`);
      if (topSoc) lines.push(`• Artilharia Society: ${topSoc.fullName} (${topSoc.team}) — ${topSoc.points} gols`);
      if (topBsk) lines.push(`• Cestinha Basquete: ${topBsk.fullName} (${topBsk.team}) — ${topBsk.points} pts`);
      if (topMvp) lines.push(`• Líder MVP: ${topMvp.fullName} (${topMvp.team}) — ${topMvp.votes}x Destaque`);
      if (fp.best67) lines.push(`• Fair Play 6º/7º: ${formatTeamLabel(state, fp.best67.className, { short: true })} (${fp.best67.totalCards} cartões)`);
      if (fp.best89) lines.push(`• Fair Play 8º/9º: ${formatTeamLabel(state, fp.best89.className, { short: true })} (${fp.best89.totalCards} cartões)`);

      return lines.join('\n');
    }

    function printExecutiveReportA4() {
      const state = window.JIPDB.getState();
      const filters = getFilters();
      const snap = computeAnalyticsSnapshot(state, filters);
      const dayTitle = filters.day === 'all' ? 'Evento Completo (14 a 17/Set/2027)' : getDayLabel(filters.day);
      const sheet = document.getElementById('analyticsPrintSheet');
      if (!sheet) return;

      sheet.innerHTML = `
        <div style="font-family:'Segoe UI',Arial,sans-serif;color:#0F172A;padding:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2.5px solid #0B2545;padding-bottom:8px;margin-bottom:12px;">
            <div>
              <div style="font-size:15pt;font-weight:900;color:#0B2545;">RELATÓRIO EXECUTIVO &amp; ANALYTICS — JIP 2027</div>
              <div style="font-size:9pt;color:#475569;">Colégio Poliedro • Período: <strong>${escapeHtml(dayTitle)}</strong>${filters.venue !== 'all' ? ` • Arena: ${escapeHtml(filters.venue)}` : ''}${filters.modality !== 'all' ? ` • Esporte: ${escapeHtml(filters.modality)}` : ''}</div>
            </div>
            <div style="font-size:8.5pt;text-align:right;color:#475569;">Gerado em<br><strong>${new Date().toLocaleString('pt-BR')}</strong></div>
          </div>

          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:12px;">
            <div style="border:1px solid #CBD5E1;border-radius:8px;padding:8px;">
              <div style="font-size:8pt;color:#475569;font-weight:700;">PROGRESSO</div>
              <div style="font-size:13pt;font-weight:900;">${snap.done.length}/${snap.matches.length} (${snap.progressPct}%)</div>
              <div style="font-size:8pt;">${snap.live.length} ao vivo • ${snap.sched.length} agend.</div>
            </div>
            <div style="border:1px solid #CBD5E1;border-radius:8px;padding:8px;">
              <div style="font-size:8pt;color:#475569;font-weight:700;">GOLS / PONTOS</div>
              <div style="font-size:13pt;font-weight:900;">${snap.totalPoints}</div>
              <div style="font-size:8pt;">${snap.totalGoalsSports} gols Society/Handebol</div>
            </div>
            <div style="border:1px solid #CBD5E1;border-radius:8px;padding:8px;">
              <div style="font-size:8pt;color:#475569;font-weight:700;">DISCIPLINA</div>
              <div style="font-size:13pt;font-weight:900;">${snap.totalCards} cartões</div>
              <div style="font-size:8pt;">Am:${snap.yellow} Az:${snap.blue} Vm:${snap.red + snap.avJuntos + snap.avSep} • W.O.:${snap.woMatches.length}</div>
            </div>
            <div style="border:1px solid #CBD5E1;border-radius:8px;padding:8px;">
              <div style="font-size:8pt;color:#475569;font-weight:700;">ARBITRAGEM &amp; MVP</div>
              <div style="font-size:13pt;font-weight:900;">${snap.refCoveragePct}% escalada</div>
              <div style="font-size:8pt;">${snap.mvpMatches.length} MVPs • ${snap.noRefOpen.length} sem árbitro</div>
            </div>
          </div>

          <h3 style="margin:0 0 6px;font-size:10.5pt;color:#0B2545;">Resumo por Modalidade</h3>
          <table style="width:100%;border-collapse:collapse;font-size:8.5pt;margin-bottom:12px;">
            <thead><tr style="background:#F1F5F9;"><th style="border:1px solid #CBD5E1;padding:4px;text-align:left;">Modalidade</th><th style="border:1px solid #CBD5E1;padding:4px;">Final./Total</th><th style="border:1px solid #CBD5E1;padding:4px;">Gols/Pts</th><th style="border:1px solid #CBD5E1;padding:4px;">Cartões</th><th style="border:1px solid #CBD5E1;padding:4px;">MVPs</th></tr></thead>
            <tbody>
              ${snap.bySport.map((s) => `<tr><td style="border:1px solid #CBD5E1;padding:4px;"><strong>${escapeHtml(s.modality)}</strong></td><td style="border:1px solid #CBD5E1;padding:4px;text-align:center;">${s.done}/${s.total}</td><td style="border:1px solid #CBD5E1;padding:4px;text-align:center;">${s.points}</td><td style="border:1px solid #CBD5E1;padding:4px;text-align:center;">${s.cards}</td><td style="border:1px solid #CBD5E1;padding:4px;text-align:center;">${s.mvps}</td></tr>`).join('')}
            </tbody>
          </table>

          <h3 style="margin:0 0 6px;font-size:10.5pt;color:#0B2545;">Principais Acontecimentos &amp; Resultados do Período (${Math.min(40, snap.unifiedFeed.length)} mais recentes)</h3>
          <table style="width:100%;border-collapse:collapse;font-size:8pt;">
            <thead><tr style="background:#F1F5F9;"><th style="border:1px solid #CBD5E1;padding:3px;text-align:left;">Horário</th><th style="border:1px solid #CBD5E1;padding:3px;text-align:left;">Tipo</th><th style="border:1px solid #CBD5E1;padding:3px;text-align:left;">Jogo</th><th style="border:1px solid #CBD5E1;padding:3px;text-align:left;">Acontecimento</th></tr></thead>
            <tbody>
              ${snap.unifiedFeed.slice(0, 40).map((ev) => `<tr><td style="border:1px solid #CBD5E1;padding:3px;white-space:nowrap;">${escapeHtml(ev.timeLabel)}</td><td style="border:1px solid #CBD5E1;padding:3px;white-space:nowrap;">${escapeHtml(ev.badge)}</td><td style="border:1px solid #CBD5E1;padding:3px;white-space:nowrap;">${escapeHtml(ev.matchId)}</td><td style="border:1px solid #CBD5E1;padding:3px;"><strong>${escapeHtml(ev.title)}</strong> — ${escapeHtml(ev.detail)}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
      `;
      window.print();
    }

    function exportDayCsv() {
      const state = window.JIPDB.getState();
      const filters = getFilters();
      const snap = computeAnalyticsSnapshot(state, filters);
      const slug = filters.day === 'all' ? 'completo' : filters.day;
      const nowStr = new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

      const matchRows = snap.matches.map((m) => {
        const cardsCount = (m.events || []).filter((e) => String(e.type || '').startsWith('cartao_')).length;
        return [
          m.id, m.day, m.time, m.modality, m.phase, m.venue,
          m.teamA, Number(m.scoreA || 0), Number(m.scoreB || 0), m.teamB,
          m.status, m.woWinner || '—', cardsCount,
          (m.mvp && m.mvp.athleteName) || '—', m.referee || 'A definir'
        ];
      });

      const feedRows = (snap.unifiedFeed || []).slice(0, 250).map((ev) => [
        ev.timeLabel || '—',
        ev.badge || 'Evento',
        ev.matchId || '—',
        ev.meta || '—',
        ev.title || '',
        ev.detail || ''
      ]);

      const xmlContent = buildExcelWorkbookXml([
        {
          name: 'Partidas e Resultados',
          title: 'JIP 2027 — RELATÓRIO ANALYTICS: PARTIDAS & RESULTADOS (COLÉGIO POLIEDRO)',
          subtitle: `Emitido em ${nowStr} • Filtro: ${filters.day === 'all' ? 'Todos os dias' : filters.day} • ${matchRows.length} partida(s) • Use os filtros na linha 4.`,
          blocks: [
            { title: 'BLOCO 1 — IDENTIFICAÇÃO & AGENDA', span: 6, style: 'blue' },
            { title: 'BLOCO 2 — PLACAR, DISCIPLINA & ARBITRAGEM', span: 9, style: 'green' }
          ],
          columns: [
            { header: 'Código', width: 72, align: 'center' },
            { header: 'Dia', width: 82, align: 'center' },
            { header: 'Horário', width: 64, align: 'center' },
            { header: 'Modalidade', width: 120, align: 'left' },
            { header: 'Fase', width: 105, align: 'center' },
            { header: 'Arena / Local', width: 145, align: 'left' },
            { header: 'Equipe A', width: 95, align: 'center' },
            { header: 'Placar A', width: 64, type: 'Number', align: 'center', bold: true },
            { header: 'Placar B', width: 64, type: 'Number', align: 'center', bold: true },
            { header: 'Equipe B', width: 95, align: 'center' },
            { header: 'Status', width: 82, align: 'center' },
            { header: 'W.O.', width: 78, align: 'center' },
            { header: 'Cartões', width: 64, type: 'Number', align: 'center' },
            { header: 'MVP', width: 135, align: 'left' },
            { header: 'Árbitro', width: 140, align: 'left' }
          ],
          rows: matchRows
        },
        {
          name: 'Acontecimentos do Dia',
          title: 'JIP 2027 — RELATÓRIO DE ACONTECIMENTOS & OCORRÊNCIAS',
          subtitle: `Emitido em ${nowStr} • ${feedRows.length} acontecimento(s) recente(s) • Use os filtros na linha 4.`,
          blocks: [
            { title: 'BLOCO 1 — CONTEXTO DO EVENTO', span: 4, style: 'blue' },
            { title: 'BLOCO 2 — DESCRIÇÃO DO ACONTECIMENTO', span: 2, style: 'green' }
          ],
          columns: [
            { header: 'Horário', width: 105, align: 'center' },
            { header: 'Tipo', width: 105, align: 'center' },
            { header: 'Jogo', width: 75, align: 'center' },
            { header: 'Modalidade / Arena', width: 165, align: 'left' },
            { header: 'Título', width: 195, align: 'left' },
            { header: 'Detalhes', width: 250, align: 'left' }
          ],
          rows: feedRows
        }
      ]);

      downloadFile(`relatorio-analytics-jip2027-${slug}.xls`, xmlContent, 'application/vnd.ms-excel;charset=utf-8');
      toast(`Relatório em blocos (.XLS) com ${snap.matches.length} partida(s) exportado!`, 'success');
    }

    // Bind listeners
    ['anDayFilter', 'anVenueFilter', 'anModFilter'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', renderAnalytics);
    });
    const searchEl = document.getElementById('anFeedSearch');
    if (searchEl) searchEl.addEventListener('input', renderAnalytics);

    document.querySelectorAll('[data-an-feed-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        feedTypeFilter = btn.getAttribute('data-an-feed-type');
        document.querySelectorAll('[data-an-feed-type]').forEach((b) => {
          const act = b === btn;
          b.className = act ? 'btn btn-xs btn-primary' : 'btn btn-xs btn-outline';
        });
        renderAnalytics();
      });
    });

    const btnRefresh = document.getElementById('btnAnRefresh');
    if (btnRefresh) btnRefresh.addEventListener('click', () => { renderAnalytics(); toast('Dashboard Analytics atualizado!', 'info'); });

    const btnPrint = document.getElementById('btnAnPrintA4');
    if (btnPrint) btnPrint.addEventListener('click', printExecutiveReportA4);

    const btnCopy = document.getElementById('btnAnCopySummary');
    if (btnCopy) {
      btnCopy.addEventListener('click', async () => {
        const txt = buildWhatsAppSummary();
        try {
          await navigator.clipboard.writeText(txt);
          toast('Resumo executivo do dia copiado! Pronto para colar no WhatsApp ou Teams.', 'success');
        } catch (_) {
          downloadFile(`resumo-dia-jip2027.txt`, txt, 'text/plain;charset=utf-8');
          toast('Resumo salvo em arquivo .txt (clipboard indisponível).', 'info');
        }
      });
    }

    const btnCsv = document.getElementById('btnAnExportCsv');
    if (btnCsv) btnCsv.addEventListener('click', exportDayCsv);

    window.JIPDB.subscribe(() => renderAnalytics());
    window.JIPAdminAnalytics = { render: renderAnalytics };
    renderAnalytics();
  }

  window.JIPInitAdminAnalytics = initAnalytics;
})(window);
