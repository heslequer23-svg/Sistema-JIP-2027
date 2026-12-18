/**
 * Tela 2: Central de Times & Alunos + Aba Convocação por Modalidade (times.html)
 */
(async function () {
  'use strict';

  const boot = await window.JIPAuth.bootPage({ pageFile: 'times.html', requiredPerm: 'view_times' });
  if (!boot.allowed) return;

  const { escapeHtml, can, toast } = window.JIPAuth;
  const {
    TURMAS, MODALIDADES, getAthleteSuspensionStatus, getModalityConfig, getTurmaInfo,
    getTeamProfile, formatTeamLabel, renderTeamInlineHtml, makeJerseySvgDataUrl, compressTeamImageFile
  } = window.JIPRules;

  const VALID_TABS = ['elencos', 'convocacao', 'identidade', 'inscricoes'];
  const canEdit = can('edit_times');
  const sessInit = window.JIPAuth.getSession();
  const canRequest = !canEdit && window.JIPAuth.isReadOnly() && sessInit && sessInit.role === 'orientador';
  const canInscricoes = can('view_inscricoes');

  const tabBtnInsc = document.getElementById('tabBtnInscricoes');
  const btnQuickInsc = document.getElementById('btnQuickGoInscricoes');
  if (tabBtnInsc) tabBtnInsc.style.display = canInscricoes ? '' : 'none';
  if (btnQuickInsc) {
    btnQuickInsc.style.display = 'none';
    btnQuickInsc.addEventListener('click', () => {
      setActiveTab('inscricoes');
      const nameInput = document.getElementById('mFullName');
      if (nameInput) {
        nameInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
        nameInput.focus();
      }
    });
  }
  if (canInscricoes && typeof window.JIPInitInscricoes === 'function') {
    window.JIPInitInscricoes();
  }

  // Estado da Aba Convocação
  let convDraftIds = new Set();
  let convDirty = false;
  let lastConvKey = '';

  // Estado do Modal Identidade & Camisa
  let draftCustomPhoto = '';
  let draftIsCustomPhoto = false;

  // ---- Navegação por Abas ----
  function setActiveTab(tabId, updateHash = true) {
    const requested = VALID_TABS.includes(tabId) ? tabId : 'elencos';
    const target = (requested === 'inscricoes' && !canInscricoes) ? 'elencos' : requested;
    document.querySelectorAll('#timesTabs [data-times-tab]').forEach((btn) => {
      const isActive = btn.getAttribute('data-times-tab') === target;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });
    document.querySelectorAll('[data-times-panel]').forEach((panel) => {
      panel.hidden = panel.getAttribute('data-times-panel') !== target;
    });
    if (btnQuickInsc) {
      btnQuickInsc.style.display = (canInscricoes && target === 'inscricoes') ? '' : 'none';
    }
    if (updateHash && window.history && window.history.replaceState) {
      const newHash = target === 'elencos' ? '' : `#${target}`;
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${newHash}`);
    }
    if (target === 'convocacao') {
      ensureConvDraftLoaded(false);
      renderConvocacao();
    } else if (target === 'identidade') {
      renderIdentidade();
    }
  }

  document.querySelectorAll('#timesTabs [data-times-tab]').forEach((btn) => {
    btn.addEventListener('click', () => setActiveTab(btn.getAttribute('data-times-tab')));
  });

  // ---- Popula filtros ----
  const fTurma = document.getElementById('fTurma');
  const convTurma = document.getElementById('convTurma');
  const editClassSel = document.getElementById('editClass');

  function refreshTurmaSelects() {
    const state = window.JIPDB.getState();
    const firstTurma = TURMAS[0] ? TURMAS[0].name : '';
    const prevFT = fTurma.value || 'all';
    const prevCT = convTurma.value || firstTurma;
    const prevEC = editClassSel.value || firstTurma;

    fTurma.innerHTML = `<option value="all">Todas as ${TURMAS.length} Turmas</option>` +
      TURMAS.map((t) => `<option value="${escapeHtml(t.name)}">${escapeHtml(formatTeamLabel(state, t.name))} (${escapeHtml(t.grade)})</option>`).join('');
    fTurma.value = (prevFT === 'all' || TURMAS.some((t) => t.name === prevFT)) ? prevFT : 'all';

    convTurma.innerHTML = TURMAS.length
      ? TURMAS.map((t) => `<option value="${escapeHtml(t.name)}">${escapeHtml(formatTeamLabel(state, t.name))} (${escapeHtml(t.grade)})</option>`).join('')
      : '<option value="">Nenhuma turma cadastrada</option>';
    convTurma.value = TURMAS.some((t) => t.name === prevCT) ? prevCT : firstTurma;

    editClassSel.innerHTML = TURMAS.length
      ? TURMAS.map((t) => `<option value="${escapeHtml(t.name)}">${escapeHtml(formatTeamLabel(state, t.name))}</option>`).join('')
      : '<option value="">Nenhuma turma cadastrada</option>';
    editClassSel.value = TURMAS.some((t) => t.name === prevEC) ? prevEC : firstTurma;
  }
  refreshTurmaSelects();

  const fMod = document.getElementById('fModalidade');
  const convMod = document.getElementById('convModalidade');

  function refreshModalitySelects() {
    const prev = fMod.value || 'all';
    fMod.innerHTML = `<option value="all">Todas as ${MODALIDADES.length} Modalidades</option>` +
      '<option value="__none__"> Sem modalidade definida</option>' +
      MODALIDADES.map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)} (${escapeHtml(m.type)})</option>`).join('');
    fMod.value = (prev === 'all' || prev === '__none__' || MODALIDADES.some((m) => m.id === prev)) ? prev : 'all';

    const prevConv = convMod.value;
    convMod.innerHTML = MODALIDADES.map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)} (${escapeHtml(m.type)})</option>`).join('');
    if (prevConv && MODALIDADES.some((m) => m.id === prevConv)) {
      convMod.value = prevConv;
    }
  }
  refreshModalitySelects();

  if (!canEdit && !canRequest) {
    document.getElementById('btnConvSelectVisible').style.display = 'none';
    document.getElementById('btnConvClearVisible').style.display = 'none';
    document.getElementById('btnConvSave').style.display = 'none';
  } else if (canRequest) {
    ['btnConvSelectVisible', 'btnConvClearVisible', 'btnConvSave', 'editAthleteModal', 'editTeamModal'].forEach((elId) => {
      const el = document.getElementById(elId);
      if (el) el.setAttribute('data-allow-request', '1');
    });
    const saveBtnEl = document.getElementById('btnConvSave');
    if (saveBtnEl) saveBtnEl.textContent = 'Solicitar Aprovação';
    const subAthBtn = document.querySelector('#editAthleteForm button[type="submit"]');
    if (subAthBtn) subAthBtn.textContent = 'Solicitar Edição';
    const subTeamBtn = document.querySelector('#editTeamForm button[type="submit"]');
    if (subTeamBtn) subTeamBtn.textContent = 'Solicitar Alteração';
  }

  // ============================================================================
  // ABA 1: ELENCOS & ALUNOS
  // ============================================================================
  function renderTable() {
    const state = window.JIPDB.getState();
    const q = document.getElementById('fSearch').value.trim().toLowerCase();
    const turma = fTurma.value;
    const gender = document.getElementById('fGenero').value;
    const mod = fMod.value;

    const list = (state.athletes || []).filter((a) => {
      if (turma !== 'all' && a.className !== turma) return false;
      if (gender !== 'all' && a.gender !== gender) return false;
      if (mod === '__none__') {
        if ((a.modalities || []).length > 0) return false;
      } else if (mod !== 'all' && !(a.modalities || []).includes(mod)) {
        return false;
      }
      if (q) {
        const tp = getTeamProfile(state, a.className);
        const hay = `${a.fullName} ${a.backName} ${a.number} ${a.className} ${tp ? tp.teamName : ''} ${tp ? tp.code : ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) =>
      a.className.localeCompare(b.className, 'pt-BR', { numeric: true }) ||
      Number(a.number) - Number(b.number)
    );

    document.getElementById('rosterSummary').textContent =
      `Exibindo ${list.length} de ${(state.athletes || []).length} atletas cadastrados`;

    const tbody = document.getElementById('rosterTableBody');
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:2rem;color:var(--text-muted);">Nenhum atleta encontrado com os filtros atuais.</td></tr>`;
      return;
    }

    const canDel = can('delete_records');

    tbody.innerHTML = list.map((a) => {
      const susp = getAthleteSuspensionStatus(a, state.matches, state.suspensions);
      const chips = (a.modalities || []).map((m) => `<span class="chip chip-sport">${escapeHtml(m)}</span>`).join('');
      const discHtml = susp.suspended
        ? `<span class="chip chip-susp" title="${escapeHtml(susp.reason)}"> Suspenso</span>`
        : susp.yellowCount > 0
          ? `<span class="chip chip-sched">${window.JIPIcons?JIPIcons.svg('card_yellow',15):''} ${susp.yellowCount} Amarelo</span>`
          : `<span class="chip chip-done">${window.JIPIcons?JIPIcons.svg('check',15):''} Regular</span>`;

      return `
        <tr>
          <td class="text-mono"><strong>#${escapeHtml(a.number)}</strong></td>
          <td><strong>${escapeHtml(a.fullName)}</strong></td>
          <td class="text-mono">${escapeHtml(a.backName)}</td>
          <td>${renderTeamInlineHtml(state, a.className, { size: 'xs' })}</td>
          <td>${escapeHtml(a.gender)}</td>
          <td>${chips || '<span class="text-muted">—</span>'}</td>
          <td>${discHtml}</td>
          <td style="text-align:right;white-space:nowrap;">
            ${(canEdit || canRequest) ? `<button type="button" class="btn btn-sm btn-outline" data-edit="${escapeHtml(a.id)}" ${canRequest ? 'data-allow-request="1"' : ''}>${window.JIPIcons?JIPIcons.svg('edit',15):''} ${canRequest ? 'Solicitar Edição' : 'Editar'}</button>` : ''}
            ${canDel ? `<button type="button" class="btn btn-sm btn-danger" data-del="${escapeHtml(a.id)}">${window.JIPIcons?JIPIcons.svg('trash',15):''}</button>` : ''}
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('[data-edit]').forEach((btn) => {
      btn.addEventListener('click', () => openEditModal(btn.getAttribute('data-edit')));
    });
    tbody.querySelectorAll('[data-del]').forEach((btn) => {
      btn.addEventListener('click', () => deleteAthlete(btn.getAttribute('data-del')));
    });
  }

  function openEditModal(id) {
    const state = window.JIPDB.getState();
    const ath = (state.athletes || []).find((a) => a.id === id);
    if (!ath) return;

    document.getElementById('editAthId').value = ath.id;
    document.getElementById('editFullName').value = ath.fullName;
    document.getElementById('editBackName').value = ath.backName;
    document.getElementById('editNumber').value = ath.number;
    document.getElementById('editClass').value = ath.className;
    document.getElementById('editGender').value = ath.gender;

    document.getElementById('editModsChecks').innerHTML = MODALIDADES.map((m) => {
      const checked = (ath.modalities || []).includes(m.id) ? 'checked' : '';
      return `
        <label class="chip" style="cursor:pointer;padding:0.35rem 0.65rem;">
          <input type="checkbox" value="${escapeHtml(m.id)}" ${checked}>
          ${escapeHtml(m.name)}
        </label>
      `;
    }).join('');

    document.getElementById('editAthleteModal').classList.add('open');
  }

  function closeModal() {
    document.getElementById('editAthleteModal').classList.remove('open');
  }

  document.getElementById('closeEditModal').addEventListener('click', closeModal);
  document.getElementById('cancelEditModal').addEventListener('click', closeModal);

  document.getElementById('editAthleteForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!can('edit_times') && !canRequest) return toast('Sem permissão para editar atletas.', 'error');

    const state = window.JIPDB.getState();
    const id = document.getElementById('editAthId').value;
    const ath = state.athletes.find((a) => a.id === id);
    if (!ath) return;

    const cls = document.getElementById('editClass').value;
    const info = getTurmaInfo(cls);
    const checkedMods = Array.from(document.querySelectorAll('#editModsChecks input:checked')).map((i) => i.value);
    const fullName = document.getElementById('editFullName').value.trim();
    const backName = document.getElementById('editBackName').value.trim().toUpperCase();
    const number = String(document.getElementById('editNumber').value).trim();
    const gender = document.getElementById('editGender').value;

    if (!canEdit && canRequest) {
      const reason = prompt(`Justificativa para alterar dados de ${ath.fullName} (${ath.className}):`, '');
      if (reason === null) return;
      await window.JIPDB.submitChangeRequest({
        kind: 'ATHLETE_UPDATE',
        summary: `${ath.className} • Alterar atleta #${ath.number} ${ath.fullName}`,
        reason: reason.trim() || 'Solicitação de ajuste cadastral pelo Orientador.',
        payload: { athleteId: ath.id, fullName, backName, number, gender, modalities: checkedMods }
      });
      closeModal();
      toast('Solicitação enviada para aprovação da Coordenação/Master!', 'success');
      return;
    }

    ath.fullName = fullName;
    ath.backName = backName;
    ath.number = number;
    ath.className = cls;
    ath.grade = info.grade;
    ath.category = info.category;
    ath.gender = gender;
    ath.modalities = checkedMods;

    const sess = window.JIPAuth.getSession();
    await window.JIPDB.addAuditLog(sess.name, sess.role, 'EDIT_ATHLETE', `Editou atleta ${ath.fullName} (${ath.className}).`);
    closeModal();
    toast('Cadastro atualizado com sucesso!', 'success');
    renderTable();
  });

  async function deleteAthlete(id) {
    if (!can('delete_records')) {
      return toast('Apenas o Administrador Master pode excluir cadastros.', 'error');
    }
    const state = window.JIPDB.getState();
    const ath = state.athletes.find((a) => a.id === id);
    if (!ath) return;
    if (!confirm(`Confirmar exclusão definitiva de ${ath.fullName} (${ath.className})?`)) return;

    state.athletes = state.athletes.filter((a) => a.id !== id);
    const sess = window.JIPAuth.getSession();
    await window.JIPDB.addAuditLog(sess.name, sess.role, 'DELETE_ATHLETE', `Excluiu atleta ${ath.fullName} (${ath.className}).`);
    toast('Atleta excluído da base.', 'warn');
    renderTable();
  }

  // ============================================================================
  // ABA 2: CONVOCAÇÃO POR MODALIDADE (REGRAS OFICIAIS DO REGULAMENTO JIP 2027)
  // ============================================================================
  function getModalityConvRules(modId) {
    const cfg = getModalityConfig(modId);
    const custom = {
      Queimada: {
        label: 'Mín. 8 (4M + 4F) • Ideal 10 (5M + 5F)',
        article: 'Art. 138º',
        evaluate: ({ total, boys, girls }) => {
          const alerts = [];
          if (total < 8) alerts.push(`Abaixo do quórum mínimo da Queimada: exige pelo menos 8 atletas (atual: ${total}).`);
          if (boys < 4) alerts.push(`Faltam meninos: mínimo obrigatório de 4 meninos (atual: ${boys}).`);
          if (girls < 4) alerts.push(`Faltam meninas: mínimo obrigatório de 4 meninas (atual: ${girls}).`);
          if (boys >= 4 && girls >= 4 && boys !== girls) {
            alerts.push(`Equilíbrio (Art. 138º): a quantidade de meninos e meninas em quadra deve ser equilibrada (convocados: ${boys}M × ${girls}F).`);
          }
          return {
            ok: alerts.length === 0,
            alerts,
            tip: 'Queimada: 10 jogadores titulares (5M + 5F). Mínimo obrigatório de 4 meninos e 4 meninas equilibrados.'
          };
        }
      },
      Voleibol: {
        label: 'Mín. 5 • Titulares 6 (Fem / Masc / Misto)',
        article: 'Arts. 36º–37º',
        evaluate: ({ total, boys, girls }) => {
          const alerts = [];
          if (total < 5) alerts.push(`Abaixo do quórum mínimo do Voleibol: mínimo 5 atletas (atual: ${total}).`);
          if (girls < 5) alerts.push(`1º Set Feminino (Art. 36º): recomenda-se pelo menos 5 meninas convocadas (atual: ${girls}).`);
          if (boys < 5) alerts.push(`2º Set Masculino (Art. 36º): recomenda-se pelo menos 5 meninos convocados (atual: ${boys}).`);
          return {
            ok: alerts.length === 0,
            alerts,
            tip: 'Voleibol: 1º set Feminino, 2º set Masculino e 3º set Misto (3M + 3F). Lembrete Art. 11º: todos em súmula devem jogar.'
          };
        }
      },
      Quizz: {
        label: '3 a 6 estudantes por rodada',
        article: 'Art. 131º',
        evaluate: ({ total }) => {
          const alerts = [];
          if (total < 3) alerts.push(`Quizz exige no mínimo 3 estudantes por rodada (atual: ${total}).`);
          if (total > 6) alerts.push(`Atenção (Art. 131º): limite de 6 estudantes por rodada (convocados: ${total}).`);
          return {
            ok: alerts.length === 0,
            alerts,
            tip: 'Quizz: mínimo 3 e máximo 6 estudantes por rodada (10 perguntas).'
          };
        }
      },
      FIFA: {
        label: 'Duplas (2 atletas por dupla)',
        article: 'Art. 105º',
        evaluate: ({ total }) => {
          const alerts = [];
          if (total < 2) alerts.push(`FIFA é disputado em duplas: convoque pelo menos 2 atletas (atual: ${total}).`);
          else if (total % 2 !== 0) alerts.push(`Número ímpar de convocados (${total}): no FIFA cada dupla tem 2 integrantes (1 tempo cada).`);
          return {
            ok: alerts.length === 0,
            alerts,
            tip: 'FIFA (FC 26): disputado em duplas — cada integrante joga 1 tempo de 4 minutos.'
          };
        }
      },
      'Dança': {
        label: 'Até 7 alunos / apresentação (máx. 3)',
        article: 'Art. 122º',
        evaluate: ({ total }) => {
          const alerts = [];
          if (total < 1) alerts.push('Nenhum aluno convocado para Dança.');
          if (total > 21) alerts.push(`Atenção (Art. 122º): máx. 3 apresentações de até 7 alunos por turma (21 no total; atual: ${total}).`);
          else if (total > 7) alerts.push(`Acima de 7 alunos (${total}): lembre-se que cada apresentação permite até 7 estudantes (máx. 3 apresentações, 1 por aluno).`);
          return {
            ok: total >= 1 && total <= 7,
            alerts,
            tip: 'Dança (Art. 122º): até 7 estudantes por apresentação, máximo 3 apresentações por turma (cada aluno em apenas 1).'
          };
        }
      },
      Canto: {
        label: 'Até 5 alunos / apresentação (máx. 3)',
        article: 'Art. 125º',
        evaluate: ({ total }) => {
          const alerts = [];
          if (total < 1) alerts.push('Nenhum aluno convocado para Canto.');
          if (total > 15) alerts.push(`Atenção (Art. 125º): máx. 3 apresentações de até 5 alunos por turma (15 no total; atual: ${total}).`);
          else if (total > 5) alerts.push(`Acima de 5 alunos (${total}): cada apresentação permite até 5 estudantes (máx. 3 apresentações, 1 por aluno).`);
          return {
            ok: total >= 1 && total <= 5,
            alerts,
            tip: 'Canto (Art. 125º): até 5 estudantes por apresentação, máximo 3 apresentações por turma (cada aluno em apenas 1).'
          };
        }
      },
      Instrumento: {
        label: 'Audição individual (1 por apresentação)',
        article: 'Art. 127º',
        evaluate: ({ total }) => ({
          ok: total >= 1,
          alerts: total < 1 ? ['Nenhum aluno convocado para Instrumento.'] : [],
          tip: 'Instrumento (Arts. 127º–129º): audição individual; estudante traz instrumento e equipamentos.'
        })
      }
    };

    if (custom[modId]) return custom[modId];

    // Regra genérica para demais Coletivas (Basquetebol, Society, Handebol e novos esportes coletivos da Sala de Vidro)
    if (cfg.type === 'Coletiva') {
      const minP = cfg.minPlayers || 5;
      const courtP = cfg.courtPlayers || (minP + 1);
      return {
        label: `Mín. ${minP} • Titular ${courtP} (+ reservas)`,
        article: 'Arts. 11º e 12º',
        evaluate: ({ total, boys, girls }) => {
          const alerts = [];
          if (total < minP) alerts.push(`Abaixo do quórum mínimo de ${cfg.name}: exige pelo menos ${minP} atletas (atual: ${total}).`);
          if (girls < minP) alerts.push(`1º Tempo Feminino (Art. 11º): apenas ${girls} menina(s) convocada(s) — quórum mínimo é ${minP}.`);
          if (boys < minP) alerts.push(`2º Tempo Masculino (Art. 11º): apenas ${boys} menino(s) convocado(s) — quórum mínimo é ${minP}.`);
          return {
            ok: alerts.length === 0,
            alerts,
            tip: `${cfg.name}: 1º tempo Feminino e 2º tempo Masculino (Art. 11º). Quórum mínimo ${minP} atletas + reservas com troca obrigatória na metade do tempo.`
          };
        }
      };
    }

    // Demais Individuais / E-sports / Culturais
    const minP = cfg.minPlayers || 1;
    return {
      label: `Mín. ${minP} atleta(s) • ${cfg.type}`,
      article: 'Art. 3º e 8º',
      evaluate: ({ total }) => ({
        ok: total >= minP,
        alerts: total < minP ? [`Selecione pelo menos ${minP} atleta(s) para ${cfg.name}.`] : [],
        tip: cfg.ruleNote || `${cfg.name} (${cfg.type}): todos os convocados ficam liberados na Chamada Digital (Art. 8º).`
      })
    };
  }

  function ensureConvDraftLoaded(force = false) {
    const turma = convTurma.value;
    const mod = convMod.value;
    const key = `${turma}|${mod}`;
    if (!force && key === lastConvKey) return;

    const state = window.JIPDB.getState();
    const classAthletes = (state.athletes || []).filter((a) => a.className === turma);
    convDraftIds = new Set(
      classAthletes.filter((a) => (a.modalities || []).includes(mod)).map((a) => a.id)
    );
    lastConvKey = key;
    convDirty = false;
  }

  function getVisibleConvAthletes(state) {
    const turma = convTurma.value;
    const gen = document.getElementById('convGenero').value;
    const extra = document.getElementById('convExtraFilter').value;
    const q = document.getElementById('convSearch').value.trim().toLowerCase();

    return (state.athletes || [])
      .filter((a) => a.className === turma)
      .filter((a) => gen === 'all' || a.gender === gen)
      .filter((a) => {
        if (extra === 'selected') return convDraftIds.has(a.id);
        if (extra === 'unselected') return !convDraftIds.has(a.id);
        if (extra === 'zero') return (a.modalities || []).length === 0;
        return true;
      })
      .filter((a) => !q || `${a.fullName} ${a.backName} ${a.number}`.toLowerCase().includes(q))
      .sort((a, b) => a.gender.localeCompare(b.gender, 'pt-BR') || Number(a.number) - Number(b.number));
  }

  function renderConvocacao() {
    const state = window.JIPDB.getState();
    const turma = convTurma.value;
    const mod = convMod.value;
    if (!turma || !mod) return;

    const classAthletes = (state.athletes || []).filter((a) => a.className === turma);
    const summonedObjs = classAthletes.filter((a) => convDraftIds.has(a.id));
    const total = summonedObjs.length;
    const girls = summonedObjs.filter((a) => a.gender === 'Feminino').length;
    const boys = summonedObjs.filter((a) => a.gender === 'Masculino').length;
    const zeroModCount = classAthletes.filter((a) => {
      const baseMods = (a.modalities || []).filter((x) => x !== mod);
      return baseMods.length === 0 && !convDraftIds.has(a.id);
    }).length;

    const ruleSpec = getModalityConvRules(mod);
    const evalRes = ruleSpec.evaluate({ total, boys, girls });

    const bal = window.JIPRules.computeTeamBalance(state, turma);
    const balColor = bal.balanceScore >= 8 ? 'var(--emerald-600)' : bal.balanceScore >= 5.5 ? '#B45309' : 'var(--danger)';

    document.getElementById('convStatsStrip').innerHTML = `
      <div class="conv-stat">
        <small>Convocados (${escapeHtml(turma)})</small>
        <strong>${total} / ${classAthletes.length} alunos</strong>
      </div>
      <div class="conv-stat">
        <small>Distribuição Gênero</small>
        <strong>${girls} Fem • ${boys} Masc</strong>
      </div>
      <div class="conv-stat">
        <small>Meta (${escapeHtml(ruleSpec.article)})</small>
        <strong style="font-size:0.88rem;">${escapeHtml(ruleSpec.label)}</strong>
      </div>
      <div class="conv-stat">
        <small>Equilíbrio (μ=${bal.avgPerAthlete.toFixed(2)} • Art. 3º)</small>
        <strong style="color:${balColor};">${bal.balanceScore.toFixed(2)} / 10${zeroModCount > 0 ? ` (${zeroModCount} s/ esp.)` : ''}</strong>
      </div>
    `;

    const alertsHost = document.getElementById('convRuleAlerts');
    if (evalRes.ok) {
      alertsHost.innerHTML = `
        <div class="alert alert-success" style="margin-bottom:0;font-size:0.82rem;padding:0.6rem 0.85rem;">
          ${window.JIPIcons?JIPIcons.svg('check',15):''} <strong>Convocação em conformidade com o Regulamento (${escapeHtml(ruleSpec.article)}):</strong> ${escapeHtml(evalRes.tip)}
        </div>
      `;
    } else {
      alertsHost.innerHTML = `
        <div class="alert alert-warn" style="margin-bottom:0;font-size:0.82rem;padding:0.6rem 0.85rem;">
          <strong>${window.JIPIcons?JIPIcons.svg('alert',15):''} Alertas do Regulamento (${escapeHtml(ruleSpec.article)}):</strong>
          <ul style="margin:0.35rem 0 0.25rem 1.2rem;padding:0;">
            ${evalRes.alerts.map((al) => `<li>${escapeHtml(al)}</li>`).join('')}
          </ul>
          <div style="font-size:0.76rem;opacity:0.9;">${escapeHtml(evalRes.tip)} <em>(Você pode salvar mesmo assim para concluir depois.)</em></div>
        </div>
      `;
    }

    document.getElementById('convGridTitle').innerHTML = `Convocação — ${renderTeamInlineHtml(state, turma, { size: 'sm' })} • ${escapeHtml(mod)}`;
    document.getElementById('convGridSub').innerHTML = convDirty
      ? '<span style="color:#B45309;font-weight:800;">● Alterações pendentes — clique em "Salvar Convocação" para confirmar</span>'
      : 'Clique nos alunos para convocar ou remover desta modalidade';

    const saveBtn = document.getElementById('btnConvSave');
    if (canRequest) {
      saveBtn.textContent = convDirty ? `Solicitar Aprovação (${total}) *` : `Solicitar Aprovação (${total})`;
      saveBtn.setAttribute('data-allow-request', '1');
    } else {
      saveBtn.textContent = convDirty ? `Salvar Convocação (${total}) *` : `Salvar Convocação (${total})`;
    }

    const visible = getVisibleConvAthletes(state);
    const grid = document.getElementById('convStudentsGrid');

    if (!visible.length) {
      grid.innerHTML = `<div class="alert alert-info" style="grid-column:1/-1;margin-bottom:0;">Nenhum aluno da turma ${escapeHtml(turma)} encontrado para o filtro selecionado.</div>`;
      return;
    }

    grid.innerHTML = visible.map((a) => {
      const checked = convDraftIds.has(a.id);
      const susp = getAthleteSuspensionStatus(a, state.matches, state.suspensions);
      const otherMods = (a.modalities || []).filter((x) => x !== mod);
      const totalModsCount = otherMods.length + (checked ? 1 : 0);

      return `
        <label class="conv-card ${checked ? 'selected' : ''}" data-conv-card="${escapeHtml(a.id)}">
          <input type="checkbox" data-conv-chk="${escapeHtml(a.id)}" ${checked ? 'checked' : ''} ${(!canEdit && !canRequest) ? 'disabled' : ''}>
          <div style="min-width:0;flex:1;">
            <div style="font-weight:800;font-size:0.86rem;color:var(--navy-900);line-height:1.25;">
              <span class="text-mono">#${escapeHtml(a.number)}</span> ${escapeHtml(a.fullName)}
            </div>
            <div style="font-size:0.72rem;color:var(--text-muted);margin-top:0.15rem;">
              ${escapeHtml(a.backName)} • ${escapeHtml(a.gender)}
            </div>
            <div style="margin-top:0.25rem;display:flex;flex-wrap:wrap;gap:0.2rem;">
              <span class="chip ${totalModsCount === 0 ? 'chip-sched' : 'chip-sport'}" style="font-size:0.66rem;">
                ${totalModsCount === 0 ? '0 modalidades' : `${totalModsCount} modalidade${totalModsCount > 1 ? 's' : ''}`}
              </span>
              ${susp.suspended ? `<span class="chip chip-susp" style="font-size:0.66rem;" title="${escapeHtml(susp.reason)}"> Suspenso</span>` : ''}
            </div>
          </div>
        </label>
      `;
    }).join('');

    grid.querySelectorAll('[data-conv-chk]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const id = chk.getAttribute('data-conv-chk');
        if (chk.checked) convDraftIds.add(id);
        else convDraftIds.delete(id);
        convDirty = true;
        renderConvocacao();
      });
    });
  }

  function handleConvSelectorChange(selectEl, prevValue) {
    if (convDirty && !confirm('Existem alterações não salvas na convocação atual. Deseja descartá-las e trocar de turma/modalidade?')) {
      selectEl.value = prevValue;
      return;
    }
    ensureConvDraftLoaded(true);
    renderConvocacao();
  }

  let prevConvTurma = convTurma.value;
  let prevConvMod = convMod.value;

  convTurma.addEventListener('change', () => {
    handleConvSelectorChange(convTurma, prevConvTurma);
    prevConvTurma = convTurma.value;
  });

  convMod.addEventListener('change', () => {
    handleConvSelectorChange(convMod, prevConvMod);
    prevConvMod = convMod.value;
  });

  ['convGenero', 'convExtraFilter', 'convSearch'].forEach((id) => {
    document.getElementById(id).addEventListener('input', renderConvocacao);
    document.getElementById(id).addEventListener('change', renderConvocacao);
  });

  document.getElementById('btnConvSelectVisible').addEventListener('click', () => {
    if (!canEdit && !canRequest) return;
    const visible = getVisibleConvAthletes(window.JIPDB.getState());
    visible.forEach((a) => convDraftIds.add(a.id));
    convDirty = true;
    renderConvocacao();
  });

  document.getElementById('btnConvClearVisible').addEventListener('click', () => {
    if (!canEdit && !canRequest) return;
    const visible = getVisibleConvAthletes(window.JIPDB.getState());
    visible.forEach((a) => convDraftIds.delete(a.id));
    convDirty = true;
    renderConvocacao();
  });

  document.getElementById('btnConvSave').addEventListener('click', async () => {
    if (!canEdit && !canRequest) return toast('Sem permissão para alterar convocações.', 'error');
    const state = window.JIPDB.getState();
    const turma = convTurma.value;
    const mod = convMod.value;
    const classAthletes = (state.athletes || []).filter((a) => a.className === turma);

    if (!canEdit && canRequest) {
      let added = 0;
      let removed = 0;
      classAthletes.forEach((a) => {
        const hasNow = (a.modalities || []).includes(mod);
        const shouldHave = convDraftIds.has(a.id);
        if (shouldHave && !hasNow) added++;
        else if (!shouldHave && hasNow) removed++;
      });
      if (added === 0 && removed === 0) {
        return toast('Nenhuma alteração pendente nesta convocação.', 'info');
      }
      const reason = prompt(`Justificativa da solicitação (${turma} • ${mod}: +${added} / -${removed}):`, '');
      if (reason === null) return;
      await window.JIPDB.submitChangeRequest({
        kind: 'CONVOCATION_UPDATE',
        summary: `${turma} • ${mod}: +${added} incluído(s) / -${removed} removido(s) (${convDraftIds.size} total)`,
        reason: reason.trim() || 'Solicitação de ajuste de convocação pelo Orientador.',
        payload: { className: turma, modality: mod, selectedIds: Array.from(convDraftIds) }
      });
      convDirty = false;
      ensureConvDraftLoaded(true);
      renderConvocacao();
      toast('Solicitação de convocação enviada para aprovação da Coordenação/Master!', 'success');
      return;
    }

    let added = 0;
    let removed = 0;
    classAthletes.forEach((a) => {
      a.modalities = Array.isArray(a.modalities) ? a.modalities : [];
      const hasNow = a.modalities.includes(mod);
      const shouldHave = convDraftIds.has(a.id);
      if (shouldHave && !hasNow) {
        a.modalities.push(mod);
        added++;
      } else if (!shouldHave && hasNow) {
        a.modalities = a.modalities.filter((x) => x !== mod);
        removed++;
      }
    });

    const totalNow = convDraftIds.size;
    const girlsNow = classAthletes.filter((a) => convDraftIds.has(a.id) && a.gender === 'Feminino').length;
    const boysNow = totalNow - girlsNow;
    const sess = window.JIPAuth.getSession();

    await window.JIPDB.addAuditLog(
      sess.name,
      sess.role,
      'SAVE_CONVOCACAO',
      `Salvou convocação de ${turma} em ${mod}: ${totalNow} convocados (${girlsNow}F / ${boysNow}M) • +${added} / -${removed}.`
    );

    convDirty = false;
    toast(`Convocação de ${turma} (${mod}) salva! ${totalNow} atleta(s) liberados na Chamada Digital.`, 'success');
    renderTable();
    renderConvocacao();
  });

  document.getElementById('btnConvPrint').addEventListener('click', () => {
    const state = window.JIPDB.getState();
    const turma = convTurma.value;
    const mod = convMod.value;
    const summoned = (state.athletes || [])
      .filter((a) => a.className === turma && convDraftIds.has(a.id))
      .sort((a, b) => a.gender.localeCompare(b.gender, 'pt-BR') || Number(a.number) - Number(b.number));

    const girls = summoned.filter((a) => a.gender === 'Feminino').length;
    const boys = summoned.filter((a) => a.gender === 'Masculino').length;
    const ruleSpec = getModalityConvRules(mod);

    const tpPrint = getTeamProfile(state, turma);
    document.getElementById('convPrintSheet').innerHTML = `
      <div class="a4-sheet">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0B2545;padding-bottom:8px;margin-bottom:10px;">
          <div style="display:flex;align-items:center;gap:10px;">
            ${tpPrint ? `<img src="${escapeHtml(tpPrint.jerseyImage)}" alt="Camisa" style="width:42px;height:42px;object-fit:cover;border-radius:8px;border:2px solid ${escapeHtml(tpPrint.primaryColor)};">` : ''}
            <div>
              <div style="font-size:13pt;font-weight:900;color:#0B2545;">LISTA OFICIAL DE CONVOCAÇÃO — JIP 2027</div>
              <div style="font-size:9pt;color:#475569;">Colégio Poliedro • Art. 8º (Atletas autorizados em súmula)</div>
            </div>
          </div>
          <div style="text-align:right;font-size:9pt;">
            <strong>Turma / Equipe:</strong> ${escapeHtml(formatTeamLabel(state, turma))}<br>
            <strong>Modalidade:</strong> ${escapeHtml(mod)}
          </div>
        </div>
        <div style="font-size:8.5pt;margin-bottom:10px;background:#F8FAFC;padding:6px 8px;border:1px solid #CBD5E1;">
          <strong>Total Convocados:</strong> ${summoned.length} (${girls} Feminino • ${boys} Masculino) •
          <strong>Referência (${escapeHtml(ruleSpec.article)}):</strong> ${escapeHtml(ruleSpec.label)}
        </div>
        <table>
          <thead>
            <tr>
              <th style="width:45px;">Nº</th>
              <th>Nome Completo</th>
              <th style="width:120px;">Costas</th>
              <th style="width:90px;">Gênero</th>
              <th style="width:140px;">Assinatura / Conf.</th>
            </tr>
          </thead>
          <tbody>
            ${summoned.length ? summoned.map((a) => `
              <tr>
                <td><strong>#${escapeHtml(a.number)}</strong></td>
                <td>${escapeHtml(a.fullName)}</td>
                <td>${escapeHtml(a.backName)}</td>
                <td>${escapeHtml(a.gender)}</td>
                <td></td>
              </tr>
            `).join('') : '<tr><td colspan="5" style="text-align:center;">Nenhum atleta convocado.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
    window.print();
  });

  // ============================================================================
  // ABA 3: IDENTIDADE & CAMISAS DAS 19 TURMAS
  // ============================================================================
  function renderIdentidade() {
    const state = window.JIPDB.getState();
    const gradeFilter = document.getElementById('idGradeFilter').value;
    const themeName = (state.meta && state.meta.teamTheme) || 'Países / Seleções Olímpicas';
    const subEl = document.getElementById('teamThemeSubtitle');
    if (subEl) {
      subEl.innerHTML = `Tema Oficial: <strong>${escapeHtml(themeName)}</strong> • A camisa e o nome do time aparecem automaticamente no Painel do Árbitro, Telão, Classificação e Súmulas.`;
    }

    const list = TURMAS.filter((t) => gradeFilter === 'all' || t.grade === gradeFilter);
    const grid = document.getElementById('teamIdentityGrid');
    const btnAddTurmaEl = document.getElementById('btnAddTurma');
    if (btnAddTurmaEl) btnAddTurmaEl.style.display = canEdit ? '' : 'none';

    if (!list.length) {
      grid.innerHTML = `
        <div class="card" style="grid-column:1 / -1;text-align:center;padding:2rem 1rem;">
          <div style="font-size:2rem;margin-bottom:0.4rem;">${window.JIPIcons?JIPIcons.svg('shirt',15):''}</div>
          <h3 style="margin-bottom:0.35rem;color:var(--navy-900);">Nenhuma turma ou time cadastrado</h3>
          <p class="text-muted" style="font-size:0.84rem;max-width:480px;margin:0 auto 0.85rem;">
            Clique em <strong>${window.JIPIcons?JIPIcons.svg('plus',15):''} Nova Turma / Time</strong> acima para começar a cadastrar suas turmas, seleções e camisas do zero.
          </p>
        </div>
      `;
      return;
    }

    grid.innerHTML = list.map((t) => {
      const p = getTeamProfile(state, t.name) || {
        className: t.name,
        teamName: '',
        code: '',
        primaryColor: '#1D4ED8',
        accentColor: '#FFFFFF',
        pattern: 'chest_band',
        jerseyImage: makeJerseySvgDataUrl({ primary: '#1D4ED8', accent: '#FFFFFF', code: t.id.toUpperCase() }),
        isCustomPhoto: false
      };
      const countAth = (state.athletes || []).filter((a) => a.className === t.name).length;
      const bal = window.JIPRules.computeTeamBalance(state, t.name);
      const balColor = bal.balanceScore >= 8 ? 'var(--emerald-600)' : bal.balanceScore >= 5.5 ? '#B45309' : 'var(--danger)';
      const warnMinMax = bal.belowMinModalities.length + bal.aboveMaxModalities.length;

      return `
        <article class="team-identity-card" style="border-left:5px solid ${escapeHtml(p.primaryColor)};">
          <img src="${escapeHtml(p.jerseyImage)}" alt="Camisa ${escapeHtml(t.name)}" class="team-jersey-thumb team-jersey-lg" style="border-color:${escapeHtml(p.primaryColor)};">
          <div style="flex:1;min-width:0;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:0.35rem;">
              <strong style="font-size:1rem;color:var(--navy-900);">${escapeHtml(t.name)}</strong>
              <span class="chip" style="font-size:0.68rem;">${escapeHtml(t.grade)}${t.group9 ? ` • Gr. ${t.group9}` : ''}</span>
            </div>
            <div style="font-size:0.94rem;font-weight:800;color:var(--cyan-700, #0369A1);margin-top:0.12rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${p.teamName ? escapeHtml(p.teamName) : '<span class="text-muted">Sem nome definido</span>'}
              ${p.code ? `<span class="text-mono" style="font-size:0.74rem;color:var(--text-muted);">(${escapeHtml(p.code)})</span>` : ''}
            </div>
            <div class="text-muted" style="font-size:0.74rem;margin-top:0.2rem;">
              <span class="team-identity-swatch" style="background:${escapeHtml(p.primaryColor)};"></span>
              <span class="team-identity-swatch" style="background:${escapeHtml(p.accentColor)};"></span>
              ${p.isCustomPhoto ? ' Foto da camisa' : ' Camisa ilustrada'} • ${countAth} atletas
            </div>
            <div style="font-size:0.72rem;margin-top:0.2rem;display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;">
              <span style="font-weight:800;color:${balColor};">Equilíbrio: ${bal.balanceScore.toFixed(2)}/10 (μ=${bal.avgPerAthlete.toFixed(1)})</span>
              ${warnMinMax > 0 ? `<span style="color:#B45309;font-weight:700;">• ${warnMinMax} mod. fora min/máx</span>` : ''}
            </div>
            ${(p.captainMaleName || p.captainFemaleName) ? `
              <div style="font-size:0.72rem;color:var(--navy-900);margin-top:0.24rem;line-height:1.35;">
                ${p.captainMaleName ? `<span><strong>Capitão:</strong> ${escapeHtml(p.captainMaleName)}</span>` : ''}
                ${p.captainMaleName && p.captainFemaleName ? ' • ' : ''}
                ${p.captainFemaleName ? `<span><strong>Capitã:</strong> ${escapeHtml(p.captainFemaleName)}</span>` : ''}
              </div>
            ` : ''}
            ${(canEdit || canRequest) ? `
              <div class="flex-row" style="margin-top:0.5rem;gap:0.35rem;">
                <button type="button" class="btn btn-xs btn-outline" data-edit-team="${escapeHtml(t.name)}" ${canRequest ? 'data-allow-request="1"' : ''}>${window.JIPIcons?JIPIcons.svg('edit',15):''} ${canRequest ? 'Solicitar Capitão/Time' : 'Editar Nome &amp; Camisa'}</button>
                ${canEdit ? `<button type="button" class="btn btn-xs btn-outline" data-del-team="${escapeHtml(t.name)}" style="color:var(--danger);border-color:#FECACA;" title="Remover turma">${window.JIPIcons?JIPIcons.svg('trash',14):'Excluir'}</button>` : ''}
              </div>
            ` : ''}
          </div>
        </article>
      `;
    }).join('');

    grid.querySelectorAll('[data-edit-team]').forEach((btn) => {
      btn.addEventListener('click', () => openTeamModal(btn.getAttribute('data-edit-team')));
    });
    grid.querySelectorAll('[data-del-team]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const clsName = btn.getAttribute('data-del-team');
        if (!confirm(`Remover a turma "${clsName}" do catálogo?`)) return;
        const st = window.JIPDB.getState();
        st.catalog = st.catalog || { allowEmpty: true, classes: [], sports: [], competitions: [], venues: [], relocationHistory: [] };
        st.catalog.allowEmpty = true;
        st.catalog.classes = (st.catalog.classes || []).filter((c) => c.name !== clsName);
        if (st.teamProfiles) delete st.teamProfiles[clsName];
        await window.JIPDB.saveState('DELETE_CLASS', { className: clsName });
        refreshTurmaSelects();
        renderIdentidade();
        toast(`Turma ${clsName} removida.`, 'warn');
      });
    });
  }

  const addClassModal = document.getElementById('addClassModal');
  const closeAddClassModal = () => {
    if (addClassModal) addClassModal.classList.remove('open');
  };

  function syncNewClassMeta() {
    const gradeEl = document.getElementById('newClassGrade');
    const grpWrap = document.getElementById('newClassGroup9Wrap');
    const prevEl = document.getElementById('newClassCatPreview');
    if (!gradeEl) return;
    const g = gradeEl.value || '6º Ano';
    const is9 = g.startsWith('9');
    const cat = (g.startsWith('8') || is9) ? '8º/9º Ano' : '6º/7º Ano';
    if (grpWrap) grpWrap.style.display = is9 ? '' : 'none';
    if (prevEl) prevEl.innerHTML = `Categoria olímpica: <strong>${escapeHtml(cat)}</strong>${is9 ? ' (participa de grupo no 9º Ano)' : ''}`;
  }

  if (addClassModal) {
    document.getElementById('closeAddClassModal').addEventListener('click', closeAddClassModal);
    document.getElementById('cancelAddClassModal').addEventListener('click', closeAddClassModal);
    addClassModal.addEventListener('click', (e) => {
      if (e.target === addClassModal) closeAddClassModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && addClassModal.classList.contains('open')) closeAddClassModal();
    });

    const nameInp = document.getElementById('newClassName');
    const gradeSel = document.getElementById('newClassGrade');
    if (nameInp && gradeSel) {
      nameInp.addEventListener('input', () => {
        const v = nameInp.value.trim();
        if (/^9/.test(v)) gradeSel.value = '9º Ano';
        else if (/^8/.test(v)) gradeSel.value = '8º Ano';
        else if (/^7/.test(v)) gradeSel.value = '7º Ano';
        else if (/^6/.test(v)) gradeSel.value = '6º Ano';
        syncNewClassMeta();
      });
      gradeSel.addEventListener('change', syncNewClassMeta);
    }

    document.getElementById('addClassForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!canEdit) return toast('Sem permissão para criar turmas.', 'error');
      const name = (document.getElementById('newClassName').value || '').trim().slice(0, 24);
      if (!name) return toast('Informe o nome da turma.', 'warn');

      const st = window.JIPDB.getState();
      st.catalog = st.catalog || { allowEmpty: true, classes: [], sports: [], competitions: [], venues: [], relocationHistory: [] };
      st.catalog.classes = st.catalog.classes || [];
      if (st.catalog.classes.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
        return toast('Já existe uma turma/time com este nome.', 'warn');
      }

      const grade = (document.getElementById('newClassGrade').value || '6º Ano').trim();
      const category = (grade.startsWith('8') || grade.startsWith('9')) ? '8º/9º' : '6º/7º';
      const group9 = grade.startsWith('9') ? (document.getElementById('newClassGroup9').value || 'A') : null;
      const id = name.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8) || ('T' + Date.now().toString().slice(-4));
      st.catalog.classes.push({ id, name, grade, category, group9 });
      await window.JIPDB.saveState('ADD_CLASS', { className: name });
      closeAddClassModal();
      refreshTurmaSelects();
      renderIdentidade();
      toast(`Turma "${name}" criada! Clique em Editar para personalizar o nome do time e a camisa.`, 'success');
    });
  }

  const btnAddTurma = document.getElementById('btnAddTurma');
  if (btnAddTurma) {
    btnAddTurma.addEventListener('click', () => {
      if (!canEdit) return toast('Sem permissão para criar turmas.', 'error');
      if (!addClassModal) return;
      document.getElementById('newClassName').value = '';
      document.getElementById('newClassGrade').value = '6º Ano';
      document.getElementById('newClassGroup9').value = 'A';
      syncNewClassMeta();
      addClassModal.classList.add('open');
      setTimeout(() => document.getElementById('newClassName').focus(), 60);
    });
  }

  function updateTeamModalPreview() {
    const cls = document.getElementById('teamClassKey').value;
    const teamName = document.getElementById('teamNameInput').value.trim();
    const code = document.getElementById('teamCodeInput').value.trim().toUpperCase();
    const primary = document.getElementById('teamPrimaryColor').value || '#1D4ED8';
    const accent = document.getElementById('teamAccentColor').value || '#FFFFFF';
    const pattern = document.getElementById('teamPatternSelect').value || 'chest_band';

    const previewSrc = draftIsCustomPhoto && draftCustomPhoto
      ? draftCustomPhoto
      : makeJerseySvgDataUrl({ primary, accent, code, pattern });

    const img = document.getElementById('teamJerseyPreview');
    img.src = previewSrc;
    img.style.borderColor = primary;
    document.getElementById('teamPreviewTitle').textContent = teamName ? `${cls} • ${teamName}` : cls;
    document.getElementById('teamPreviewHint').textContent = draftIsCustomPhoto && draftCustomPhoto
      ? ' Foto real da camisa carregada (pronta para salvar)'
      : ' Camisa ilustrada com as cores e sigla escolhidas';
  }

  function openTeamModal(className) {
    if (!canEdit && !canRequest) return toast('Sem permissão para editar identidade das turmas.', 'error');
    const state = window.JIPDB.getState();
    const p = getTeamProfile(state, className) || {
      className,
      teamName: '',
      code: '',
      primaryColor: '#1D4ED8',
      accentColor: '#FFFFFF',
      pattern: 'chest_band',
      jerseyImage: '',
      isCustomPhoto: false
    };

    document.getElementById('teamClassKey').value = className;
    document.getElementById('editTeamModalTitle').textContent = `Identidade & Camisa — ${className}`;
    document.getElementById('teamNameInput').value = p.teamName || '';
    document.getElementById('teamCodeInput').value = p.code || '';
    document.getElementById('teamPrimaryColor').value = p.primaryColor || '#1D4ED8';
    document.getElementById('teamAccentColor').value = p.accentColor || '#FFFFFF';
    document.getElementById('teamPatternSelect').value = p.pattern || 'chest_band';
    document.getElementById('teamJerseyFile').value = '';

    const classAthletes = (state.athletes || [])
      .filter((a) => a.className === className)
      .sort((a, b) => String(a.fullName || '').localeCompare(String(b.fullName || ''), 'pt-BR'));
    const maleSel = document.getElementById('teamCaptainMale');
    const femaleSel = document.getElementById('teamCaptainFemale');
    if (maleSel) {
      const males = classAthletes.filter((a) => a.gender === 'Masculino');
      maleSel.innerHTML = '<option value="">Nenhum definido</option>' +
        males.map((a) => `<option value="${escapeHtml(a.id)}">#${a.number || '—'} ${escapeHtml(a.fullName)}</option>`).join('');
      maleSel.value = p.captainMaleId || '';
    }
    if (femaleSel) {
      const females = classAthletes.filter((a) => a.gender === 'Feminino');
      femaleSel.innerHTML = '<option value="">Nenhuma definida</option>' +
        females.map((a) => `<option value="${escapeHtml(a.id)}">#${a.number || '—'} ${escapeHtml(a.fullName)}</option>`).join('');
      femaleSel.value = p.captainFemaleId || '';
    }

    draftIsCustomPhoto = Boolean(p.isCustomPhoto && p.jerseyImage);
    draftCustomPhoto = draftIsCustomPhoto ? p.jerseyImage : '';

    updateTeamModalPreview();
    document.getElementById('editTeamModal').classList.add('open');
  }

  function closeTeamModal() {
    document.getElementById('editTeamModal').classList.remove('open');
  }

  document.getElementById('closeTeamModal').addEventListener('click', closeTeamModal);
  document.getElementById('cancelTeamModal').addEventListener('click', closeTeamModal);
  document.getElementById('idGradeFilter').addEventListener('change', renderIdentidade);

  ['teamNameInput', 'teamCodeInput', 'teamPrimaryColor', 'teamAccentColor', 'teamPatternSelect'].forEach((id) => {
    document.getElementById(id).addEventListener('input', updateTeamModalPreview);
    document.getElementById(id).addEventListener('change', updateTeamModalPreview);
  });

  document.getElementById('teamJerseyFile').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const compressed = await compressTeamImageFile(file, 260, 0.82);
      draftCustomPhoto = compressed;
      draftIsCustomPhoto = true;
      updateTeamModalPreview();
      toast('Foto da camisa otimizada e carregada na prévia!', 'success');
    } catch (err) {
      toast(err.message || 'Erro ao carregar imagem.', 'error');
    }
  });

  document.getElementById('btnResetJerseySvg').addEventListener('click', () => {
    draftCustomPhoto = '';
    draftIsCustomPhoto = false;
    document.getElementById('teamJerseyFile').value = '';
    updateTeamModalPreview();
    toast('Prévia restaurada para camisa ilustrada.', 'info');
  });

  document.getElementById('editTeamForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!canEdit && !canRequest) return toast('Sem permissão para alterar identidade das turmas.', 'error');

    const state = window.JIPDB.getState();
    state.teamProfiles = state.teamProfiles || {};

    const cls = document.getElementById('teamClassKey').value;
    const teamName = document.getElementById('teamNameInput').value.trim();
    const code = document.getElementById('teamCodeInput').value.trim().toUpperCase();
    const primaryColor = document.getElementById('teamPrimaryColor').value || '#1D4ED8';
    const accentColor = document.getElementById('teamAccentColor').value || '#FFFFFF';
    const pattern = document.getElementById('teamPatternSelect').value || 'chest_band';
    const capMaleId = (document.getElementById('teamCaptainMale') && document.getElementById('teamCaptainMale').value) || '';
    const capFemaleId = (document.getElementById('teamCaptainFemale') && document.getElementById('teamCaptainFemale').value) || '';
    const findAthName = (aid) => {
      if (!aid) return '';
      const a = (state.athletes || []).find((x) => x.id === aid);
      return a ? String(a.fullName || a.backName || '') : '';
    };

    if (!canEdit && canRequest) {
      const capMaleName = findAthName(capMaleId);
      const capFemaleName = findAthName(capFemaleId);
      const reason = prompt(`Justificativa da solicitação para ${cls}:`, '');
      if (reason === null) return;
      await window.JIPDB.submitChangeRequest({
        kind: 'TEAM_PROFILE_UPDATE',
        summary: `${cls} • Identidade/Capitães${capMaleName ? ` (Cap.: ${capMaleName})` : ''}${capFemaleName ? ` (Capitã: ${capFemaleName})` : ''}`,
        reason: reason.trim() || 'Solicitação de ajuste de turma/capitães pelo Orientador.',
        payload: {
          className: cls,
          teamName,
          code,
          captainMaleId: capMaleId,
          captainMaleName: capMaleName,
          captainFemaleId: capFemaleId,
          captainFemaleName: capFemaleName
        }
      });
      closeTeamModal();
      toast('Solicitação enviada para aprovação da Coordenação/Master!', 'success');
      return;
    }

    const jerseyImage = draftIsCustomPhoto && draftCustomPhoto
      ? draftCustomPhoto
      : makeJerseySvgDataUrl({ primary: primaryColor, accent: accentColor, code, pattern });

    state.teamProfiles[cls] = {
      className: cls,
      teamName,
      code,
      primaryColor,
      accentColor,
      pattern,
      jerseyImage,
      isCustomPhoto: Boolean(draftIsCustomPhoto && draftCustomPhoto),
      captainMaleId: capMaleId,
      captainMaleName: findAthName(capMaleId),
      captainFemaleId: capFemaleId,
      captainFemaleName: findAthName(capFemaleId)
    };

    const sess = window.JIPAuth.getSession();
    await window.JIPDB.addAuditLog(
      sess.name,
      sess.role,
      'UPDATE_TEAM_PROFILE',
      `Atualizou identidade de ${cls}: "${teamName || 'Sem apelido'}" (${draftIsCustomPhoto ? 'foto real da camisa' : 'camisa ilustrada'}).`
    );

    closeTeamModal();
    refreshTurmaSelects();
    renderTable();
    renderIdentidade();
    if (!convDirty) renderConvocacao();
    toast(`Identidade de ${cls}${teamName ? ` (${teamName})` : ''} salva!`, 'success');
  });

  ['fSearch', 'fTurma', 'fGenero', 'fModalidade'].forEach((id) => {
    document.getElementById(id).addEventListener('input', renderTable);
    document.getElementById(id).addEventListener('change', renderTable);
  });

  window.JIPDB.subscribe(() => {
    refreshTurmaSelects();
    refreshModalitySelects();
    renderTable();
    renderIdentidade();
    if (!convDirty) {
      ensureConvDraftLoaded(true);
      renderConvocacao();
    }
  });

  const initialHash = (window.location.hash || '').replace(/^#/, '');
  setActiveTab(VALID_TABS.includes(initialHash) ? initialHash : 'elencos', false);
  renderTable();
  renderIdentidade();
})();
