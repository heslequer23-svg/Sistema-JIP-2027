/**
 * Tela 9: Área Administrativa (admin.html) — Exclusivo Administrador Master
 */
(async function () {
  'use strict';

  const boot = await window.JIPAuth.bootPage({ pageFile: 'admin.html', requiredPerm: 'view_analytics' });
  if (!boot.allowed) return;

  const { escapeHtml, toast, downloadFile, can, ACCESS_CATEGORIES, ROLE_PRESETS, getUserCategories, apiFetch, buildExcelWorkbookXml } = window.JIPAuth;
  const {
    getAthleteSuspensionStatus, sanitizeHexColor, sanitizeImageDataUrl,
    TURMAS, MODALIDADES, EVENT_DAYS, validatePreGameLineup
  } = window.JIPRules;
  const isFullAdmin = can('view_admin');

  if (typeof window.JIPInitAdminAnalytics === 'function') {
    window.JIPInitAdminAnalytics();
  }

  // Modo Coordenação: acesso exclusivo à aba Analytics (sem Operação/Auditoria/Backup Master)
  if (!isFullAdmin) {
    const titleEl = document.getElementById('adminPageTitle');
    const subEl = document.getElementById('adminPageSubtitle');
    if (titleEl) titleEl.textContent = ' Analytics & Monitoramento em Tempo Real';
    if (subEl) subEl.textContent = 'Acompanhamento executivo de partidas, arenas, disciplina, acontecimentos e relatório do dia (Coordenação / Gestão)';

    ['tabBtnOperacao', 'tabBtnAuditoria', 'tabBtnManutencao'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.style.display = 'none';
    });
    ['panelOperacao', 'panelAuditoria', 'panelManutencao'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.hidden = true;
    });
    const tabAn = document.getElementById('tabBtnAnalytics');
    const panAn = document.getElementById('panelAnalytics');
    if (tabAn) {
      tabAn.classList.add('active');
      tabAn.setAttribute('aria-selected', 'true');
    }
    if (panAn) panAn.hidden = false;
    return;
  }

  function generateProvisionalPassword() {
    const digits = String(Math.floor(1000 + Math.random() * 9000));
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const suf = letters[Math.floor(Math.random() * letters.length)] + letters[Math.floor(Math.random() * letters.length)];
    return `JIP-${digits}-${suf}`;
  }

  let loadedBackupObj = null;
  let loadedBackupFileName = '';
  let loadedBackupChecksumMismatch = false;
  let modalSelectedRole = 'arbitro';
  const VALID_ADMIN_TABS = ['operacao', 'analytics', 'auditoria', 'manutencao'];

  function setActiveAdminTab(tabId, updateHash = true) {
    const target = VALID_ADMIN_TABS.includes(tabId) ? tabId : 'operacao';
    document.querySelectorAll('#adminTabs [data-admin-tab]').forEach((btn) => {
      const isActive = btn.getAttribute('data-admin-tab') === target;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });
    document.querySelectorAll('[data-admin-panel]').forEach((panel) => {
      const isActive = panel.getAttribute('data-admin-panel') === target;
      panel.hidden = !isActive;
    });
    if (updateHash && window.history && window.history.replaceState) {
      const newHash = target === 'operacao' ? '' : `#${target}`;
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${newHash}`);
    }
    if (target === 'analytics' && window.JIPAdminAnalytics && typeof window.JIPAdminAnalytics.render === 'function') {
      window.JIPAdminAnalytics.render();
    } else if (target === 'manutencao' && typeof renderBackupCenter === 'function') {
      renderBackupCenter();
    }
  }

  document.querySelectorAll('#adminTabs [data-admin-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setActiveAdminTab(btn.getAttribute('data-admin-tab'));
    });
  });

  const initialHashTab = (window.location.hash || '').replace(/^#/, '');
  setActiveAdminTab(VALID_ADMIN_TABS.includes(initialHashTab) ? initialHashTab : 'operacao', false);

  function isPresetExact(role, cats) {
    const preset = ROLE_PRESETS[role];
    if (!preset) return false;
    if (preset.categories.length !== cats.length) return false;
    return preset.categories.every((c) => cats.includes(c));
  }

  function countMasters(users) {
    return (users || []).filter((u) => getUserCategories(u).includes('administracao')).length;
  }

  function highlightRolePresetButtons() {
    document.querySelectorAll('#rolePresetCards [data-role-preset]').forEach((btn) => {
      const r = btn.getAttribute('data-role-preset');
      btn.className = r === modalSelectedRole ? 'btn btn-primary' : 'btn btn-outline';
    });
  }

  function updateCategoryCounter() {
    const checked = Array.from(document.querySelectorAll('#rbacCategoriesGrid input[type="checkbox"]:checked')).map((el) => el.value);
    const presetMatch = isPresetExact(modalSelectedRole, checked);
    const el = document.getElementById('selectedCatsCounter');
    el.textContent = `${checked.length}/${ACCESS_CATEGORIES.length} categorias${presetMatch ? ' (Padrão)' : ' (Personalizado)'}`;
  }

  function renderCategoryCheckboxes(selectedIds, lockAdminCat = false) {
    const grid = document.getElementById('rbacCategoriesGrid');
    grid.innerHTML = ACCESS_CATEGORIES.map((cat) => {
      const isChecked = selectedIds.includes(cat.id);
      const isLocked = lockAdminCat && cat.id === 'administracao';
      return `
        <label style="display:flex;align-items:flex-start;gap:0.65rem;padding:0.7rem 0.85rem;border:1px solid ${isChecked ? 'var(--cyan-500)' : 'var(--border)'};background:${isChecked ? '#F0F9FF' : 'var(--surface)'};border-radius:12px;cursor:${isLocked ? 'not-allowed' : 'pointer'};">
          <input type="checkbox" value="${escapeHtml(cat.id)}" ${isChecked ? 'checked' : ''} ${isLocked ? 'disabled' : ''} style="margin-top:0.2rem;width:18px;height:18px;accent-color:var(--navy-900);">
          <div>
            <div style="font-weight:800;font-size:0.86rem;color:var(--navy-900);">${window.JIPIcons ? JIPIcons.svg(cat.icon, 15) : ''} ${escapeHtml(cat.label)}</div>
            <div style="font-size:0.74rem;color:var(--text-muted);line-height:1.35;">${escapeHtml(cat.desc)}</div>
          </div>
        </label>
      `;
    }).join('');

    grid.querySelectorAll('input[type="checkbox"]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const label = chk.closest('label');
        if (label) {
          label.style.borderColor = chk.checked ? 'var(--cyan-500)' : 'var(--border)';
          label.style.background = chk.checked ? '#F0F9FF' : 'var(--surface)';
        }
        // Ajusta papel base automaticamente se marcar/desmarcar administração
        const allChecked = Array.from(grid.querySelectorAll('input:checked')).map((i) => i.value);
        if (allChecked.includes('administracao')) modalSelectedRole = 'master';
        else if (allChecked.length > 2) modalSelectedRole = 'coord';
        else modalSelectedRole = 'arbitro';
        highlightRolePresetButtons();
        updateCategoryCounter();
      });
    });
    updateCategoryCounter();
  }

  function openUserModal(userId = null) {
    const state = window.JIPDB.getState();
    const modal = document.getElementById('rbacUserModal');
    const notice = document.getElementById('rbacMasterNotice');

    if (userId) {
      const u = (state.users || []).find((x) => x.id === userId);
      if (!u) return;
      const cats = getUserCategories(u);
      const isSoleMaster = cats.includes('administracao') && countMasters(state.users) <= 1;

      document.getElementById('rbacModalTitle').textContent = `Editar Acessos — ${u.name}`;
      document.getElementById('uId').value = u.id;
      document.getElementById('uName').value = u.name;
      document.getElementById('uEmail').value = u.email;
      document.getElementById('uPass').value = '';
      document.getElementById('uPass').required = false;
      document.getElementById('uPassLabel').textContent = 'Nova Senha Provisória (opcional)';
      modalSelectedRole = u.role || 'arbitro';
      notice.style.display = isSoleMaster ? 'block' : 'none';
      highlightRolePresetButtons();
      renderCategoryCheckboxes(cats, isSoleMaster);
    } else {
      document.getElementById('rbacModalTitle').textContent = 'Novo Usuário & Permissões';
      document.getElementById('uId').value = '';
      document.getElementById('uName').value = '';
      document.getElementById('uEmail').value = '';
      document.getElementById('uPass').value = generateProvisionalPassword();
      document.getElementById('uPass').required = true;
      document.getElementById('uPassLabel').textContent = 'Senha Provisória (1º Acesso)';
      modalSelectedRole = 'arbitro';
      notice.style.display = 'none';
      highlightRolePresetButtons();
      renderCategoryCheckboxes(ROLE_PRESETS.arbitro.categories, false);
    }

    modal.classList.add('open');
  }

  function closeUserModal() {
    document.getElementById('rbacUserModal').classList.remove('open');
  }

  document.querySelectorAll('#rolePresetCards [data-role-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const role = btn.getAttribute('data-role-preset');
      const preset = ROLE_PRESETS[role];
      if (!preset) return;
      const state = window.JIPDB.getState();
      const uid = document.getElementById('uId').value;
      const editingUser = uid ? (state.users || []).find((x) => x.id === uid) : null;
      const isSoleMaster = editingUser && getUserCategories(editingUser).includes('administracao') && countMasters(state.users) <= 1;
      if (isSoleMaster && role !== 'master') {
        return toast('Não é possível rebaixar o único Administrador Master ativo.', 'warn');
      }
      modalSelectedRole = role;
      highlightRolePresetButtons();
      renderCategoryCheckboxes([...preset.categories], isSoleMaster);
    });
  });

  document.getElementById('closeRbacModal').addEventListener('click', closeUserModal);
  document.getElementById('cancelRbacModal').addEventListener('click', closeUserModal);

  // =========================================================================
  // MODAL DE SELEÇÃO INTELIGENTE DE ÁRBITRO (BUSCA COM NOMES SIMILARES)
  // =========================================================================
  const assignRefModal = document.getElementById('assignRefereeModal');
  const assignRefSearch = document.getElementById('assignRefSearch');
  const assignRefList = document.getElementById('assignRefList');
  const assignRefHint = document.getElementById('assignRefHint');
  let assigningMatchId = null;

  function normalizeSearchText(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  // Distância de Levenshtein leve para capturar nomes similares / erros leves de digitação
  function levenshteinDist(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    const curr = new Array(b.length + 1);
    for (let i = 1; i <= a.length; i++) {
      curr[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      }
      for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
    }
    return prev[b.length];
  }

  function scoreRefereeSimilarity(user, queryRaw) {
    const q = normalizeSearchText(queryRaw);
    if (!q) return { matched: true, score: 100, similarOnly: false };

    const normName = normalizeSearchText(user.name);
    const normEmail = normalizeSearchText(user.email);
    const normRole = normalizeSearchText(`${user.role} ${user.roleLabel || ''}`);
    const fullHay = `${normName} ${normEmail} ${normRole}`;

    if (normName === q || normEmail === q) return { matched: true, score: 1000, similarOnly: false };
    if (normName.startsWith(q) || normEmail.startsWith(q)) return { matched: true, score: 850, similarOnly: false };
    if (fullHay.includes(q)) return { matched: true, score: 700, similarOnly: false };

    const qTokens = q.split(/\s+/).filter(Boolean);
    const nameTokens = normName.split(/[^a-z0-9]+/).filter(Boolean);

    // Todos os termos aparecem parcialmente
    if (qTokens.length > 1 && qTokens.every((t) => fullHay.includes(t))) {
      return { matched: true, score: 620, similarOnly: false };
    }

    // Similaridade fonética/ortográfica por token (captura ex.: "marselo" -> "marcelo", "fernada" -> "fernanda")
    let bestSim = 0;
    qTokens.forEach((qt) => {
      if (qt.length < 2) return;
      nameTokens.forEach((nt) => {
        if (nt.startsWith(qt) || qt.startsWith(nt)) {
          bestSim = Math.max(bestSim, 0.88);
          return;
        }
        const maxLen = Math.max(qt.length, nt.length);
        const dist = levenshteinDist(qt, nt.slice(0, Math.max(qt.length + 2, nt.length)));
        const fullDist = levenshteinDist(qt, nt);
        const bestDist = Math.min(dist, fullDist);
        const sim = 1 - bestDist / Math.max(1, maxLen);
        if (sim > bestSim) bestSim = sim;
      });
    });

    if (bestSim >= 0.52) {
      return { matched: true, score: Math.round(bestSim * 500), similarOnly: true };
    }
    return { matched: false, score: Math.round(bestSim * 100), similarOnly: true };
  }

  function closeAssignRefModal() {
    if (assignRefModal) assignRefModal.classList.remove('open');
    assigningMatchId = null;
  }

  function renderAssignRefList() {
    if (!assignRefList || !assigningMatchId) return;
    const state = window.JIPDB.getState();
    const m = (state.matches || []).find((x) => x.id === assigningMatchId);
    if (!m) return;

    const query = (assignRefSearch ? assignRefSearch.value : '').trim();
    const users = state.users || [];
    const roleWeight = { arbitro: 0, coord: 1, master: 2 };

    // Conta jogos designados e detecta conflito no mesmo dia/horário
    const loadByUserId = new Map();
    const conflictByUserId = new Map();
    (state.matches || []).forEach((xm) => {
      const uid = xm.refereeId || '';
      const uname = normalizeSearchText(xm.referee);
      users.forEach((u) => {
        const isSame = (uid && uid === u.id) || (uname && uname === normalizeSearchText(u.name));
        if (!isSame) return;
        loadByUserId.set(u.id, (loadByUserId.get(u.id) || 0) + 1);
        if (xm.id !== m.id && xm.day === m.day && xm.time === m.time && xm.status !== 'finalizada') {
          conflictByUserId.set(u.id, `${xm.id} (${xm.modality} • ${xm.venue})`);
        }
      });
    });

    const scored = users.map((u) => {
      const res = scoreRefereeSimilarity(u, query);
      const isCurrent = (m.refereeId && m.refereeId === u.id) ||
        (m.referee && normalizeSearchText(m.referee) === normalizeSearchText(u.name));
      return { user: u, ...res, isCurrent };
    });

    let visible = scored.filter((x) => x.matched);
    let fallbackSimilar = false;
    if (query && !visible.length) {
      // Nenhum match forte: ainda exibe os nomes mais similares para evitar erro
      fallbackSimilar = true;
      visible = [...scored].sort((a, b) => b.score - a.score).slice(0, 6);
    } else {
      visible.sort((a, b) => {
        if (query && b.score !== a.score) return b.score - a.score;
        if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
        const rw = (roleWeight[a.user.role] ?? 9) - (roleWeight[b.user.role] ?? 9);
        if (rw !== 0) return rw;
        return a.user.name.localeCompare(b.user.name, 'pt-BR');
      });
    }

    if (assignRefHint) {
      if (!query) {
        assignRefHint.innerHTML = `Exibindo <strong>${visible.length}</strong> operador(es) cadastrado(s). Clique em um nome para designar imediatamente (sem risco de erro de digitação).`;
      } else if (fallbackSimilar) {
        assignRefHint.innerHTML = `<span style="color:#B45309;font-weight:700;">${window.JIPIcons?JIPIcons.svg('alert',15):''} Nenhum nome exato para "${escapeHtml(query)}" — exibindo operadores mais similares:</span>`;
      } else {
        const hasApprox = visible.some((v) => v.similarOnly);
        assignRefHint.innerHTML = `<strong>${visible.length}</strong> resultado(s) encontrado(s) para "<strong>${escapeHtml(query)}</strong>"${hasApprox ? ' (incluindo nomes similares)' : ''}:`;
      }
    }

    assignRefList.innerHTML = visible.length ? visible.map(({ user: u, isCurrent, similarOnly }) => {
      const count = loadByUserId.get(u.id) || 0;
      const conflict = conflictByUserId.get(u.id);
      return `
        <button type="button" data-pick-ref-uid="${escapeHtml(u.id)}"
          style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;width:100%;text-align:left;padding:0.7rem 0.9rem;border-radius:12px;border:1.5px solid ${isCurrent ? 'var(--cyan-500)' : 'var(--border)'};background:${isCurrent ? '#F0F9FF' : 'var(--surface)'};cursor:pointer;transition:border-color 0.15s,background 0.15s;">
          <div style="min-width:0;">
            <div style="display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;">
              <strong style="font-size:0.9rem;color:var(--navy-900);">${escapeHtml(u.name)}</strong>
              <span class="role-badge role-${escapeHtml(u.role)}" style="font-size:0.66rem;">${escapeHtml(u.roleLabel || u.role)}</span>
              ${isCurrent ? '<span class="chip chip-done" style="font-size:0.66rem;"> Atual</span>' : ''}
              ${similarOnly && query ? '<span class="chip chip-sched" style="font-size:0.64rem;">≈ Similar</span>' : ''}
            </div>
            <div style="font-size:0.74rem;color:var(--text-muted);margin-top:0.18rem;">
              <span class="text-mono">${escapeHtml(u.email)}</span> • ${count} partida(s) na escala
            </div>
            ${conflict ? `<div style="font-size:0.72rem;color:#B45309;font-weight:700;margin-top:0.2rem;">${window.JIPIcons?JIPIcons.svg('alert',15):''} Atenção: já escalado às ${escapeHtml(m.time)} em ${escapeHtml(conflict)}</div>` : ''}
          </div>
          <span class="btn btn-xs ${isCurrent ? 'btn-cyan' : 'btn-primary'}" style="pointer-events:none;flex-shrink:0;">
            ${isCurrent ? 'Manter' : 'Selecionar'}
          </span>
        </button>
      `;
    }).join('') : '<div class="alert alert-info" style="margin:0;">Nenhum operador cadastrado na base RBAC.</div>';

    assignRefList.querySelectorAll('[data-pick-ref-uid]').forEach((cardBtn) => {
      cardBtn.addEventListener('click', async () => {
        const uid = cardBtn.getAttribute('data-pick-ref-uid');
        const chosen = (state.users || []).find((u) => u.id === uid);
        if (!chosen) return;
        const prevRef = m.referee || 'Sem árbitro';
        m.referee = chosen.name;
        m.refereeId = chosen.id;
        m.refereeEmail = chosen.email;
        const sess = window.JIPAuth.getSession();
        await window.JIPDB.addAuditLog(
          sess.name,
          sess.role,
          'ASSIGN_REFEREE',
          `Alterou árbitro de ${m.id} (${m.modality}: ${m.teamA} × ${m.teamB}): ${prevRef} → ${chosen.name}.`
        );
        closeAssignRefModal();
        toast(` Árbitro de ${m.id} atualizado para ${chosen.name}!`, 'success');
        render();
      });
    });
  }

  function openAssignRefModal(matchId) {
    const state = window.JIPDB.getState();
    const m = (state.matches || []).find((x) => x.id === matchId);
    if (!m || !assignRefModal) return;
    assigningMatchId = matchId;
    document.getElementById('assignRefModalTitle').textContent = ` Designar / Trocar Árbitro — ${m.id}`;
    document.getElementById('assignRefModalSub').textContent =
      `${m.modality} • ${m.teamA} × ${m.teamB} • ${m.venue} (${m.day.slice(5)} ${m.time}) • Atual: ${m.referee || 'Sem árbitro'}`;
    if (assignRefSearch) assignRefSearch.value = '';
    renderAssignRefList();
    assignRefModal.classList.add('open');
    if (assignRefSearch) setTimeout(() => assignRefSearch.focus(), 60);
  }

  if (assignRefModal) {
    document.getElementById('closeAssignRefModal').addEventListener('click', closeAssignRefModal);
    document.getElementById('cancelAssignRefModal').addEventListener('click', closeAssignRefModal);
    assignRefModal.addEventListener('click', (e) => {
      if (e.target === assignRefModal) closeAssignRefModal();
    });
    if (assignRefSearch) {
      assignRefSearch.addEventListener('input', renderAssignRefList);
    }
    const btnClearRef = document.getElementById('btnClearAssignedRef');
    if (btnClearRef) {
      btnClearRef.addEventListener('click', async () => {
        if (!assigningMatchId) return;
        const state = window.JIPDB.getState();
        const m = (state.matches || []).find((x) => x.id === assigningMatchId);
        if (!m) return;
        const prevRef = m.referee || 'Sem árbitro';
        m.referee = '';
        m.refereeId = '';
        m.refereeEmail = '';
        const sess = window.JIPAuth.getSession();
        await window.JIPDB.addAuditLog(sess.name, sess.role, 'ASSIGN_REFEREE', `Removeu árbitro (${prevRef}) da partida ${m.id}.`);
        closeAssignRefModal();
        toast(`Árbitro removido de ${m.id}.`, 'warn');
        render();
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && assignRefModal.classList.contains('open')) closeAssignRefModal();
    });
  }

  // =========================================================================
  // MODAL DE SELEÇÃO INTELIGENTE PARA SUSPENSÃO MANUAL (NOMES SIMILARES)
  // =========================================================================
  const addSuspModal = document.getElementById('addSuspensionModal');
  const suspSearchInput = document.getElementById('suspAthleteSearch');
  const suspClassFilter = document.getElementById('suspClassFilter');
  const suspSearchHint = document.getElementById('suspSearchHint');
  const suspAthleteList = document.getElementById('suspAthleteList');
  const suspSelectedBanner = document.getElementById('suspSelectedBanner');
  const suspReasonInput = document.getElementById('suspReasonInput');
  const btnConfirmAddSusp = document.getElementById('btnConfirmAddSusp');
  let selectedSuspAthleteId = null;

  function scoreAthleteSimilarity(ath, queryRaw) {
    const q = normalizeSearchText(queryRaw).replace(/^#/, '');
    if (!q) return { matched: true, score: 100, similarOnly: false };

    const normName = normalizeSearchText(ath.fullName);
    const normBack = normalizeSearchText(ath.backName || '');
    const normClass = normalizeSearchText(ath.className);
    const normNum = String(ath.number || '').trim();
    const fullHay = `${normNum} ${normName} ${normBack} ${normClass}`;

    if (normName === q || normNum === q) return { matched: true, score: 1000, similarOnly: false };
    if (normName.startsWith(q) || normBack.startsWith(q)) return { matched: true, score: 860, similarOnly: false };
    if (fullHay.includes(q)) return { matched: true, score: 720, similarOnly: false };

    const qTokens = q.split(/\s+/).filter(Boolean);
    const nameTokens = `${normName} ${normBack}`.split(/[^a-z0-9]+/).filter(Boolean);

    if (qTokens.length > 1 && qTokens.every((t) => fullHay.includes(t))) {
      return { matched: true, score: 650, similarOnly: false };
    }

    let bestSim = 0;
    qTokens.forEach((qt) => {
      if (qt.length < 2) return;
      nameTokens.forEach((nt) => {
        if (nt.startsWith(qt) || qt.startsWith(nt)) {
          bestSim = Math.max(bestSim, 0.88);
          return;
        }
        const maxLen = Math.max(qt.length, nt.length);
        const dist = levenshteinDist(qt, nt.slice(0, Math.max(qt.length + 2, nt.length)));
        const fullDist = levenshteinDist(qt, nt);
        const bestDist = Math.min(dist, fullDist);
        const sim = 1 - bestDist / Math.max(1, maxLen);
        if (sim > bestSim) bestSim = sim;
      });
    });

    if (bestSim >= 0.56) {
      return { matched: true, score: Math.round(bestSim * 500), similarOnly: true };
    }
    return { matched: false, score: Math.round(bestSim * 100), similarOnly: true };
  }

  function closeAddSuspModal() {
    if (addSuspModal) addSuspModal.classList.remove('open');
    selectedSuspAthleteId = null;
  }

  function updateSuspSelectionUi(state) {
    const ath = selectedSuspAthleteId ? (state.athletes || []).find((a) => a.id === selectedSuspAthleteId) : null;
    if (suspSelectedBanner) {
      if (ath) {
        suspSelectedBanner.style.display = 'block';
        suspSelectedBanner.innerHTML = `${window.JIPIcons?JIPIcons.svg('ban',15):''} <strong>Aluno selecionado:</strong> #${escapeHtml(ath.number)} <strong>${escapeHtml(ath.fullName)}</strong> (${escapeHtml(ath.className)} • ${ath.gender === 'Feminino' ? 'Fem.' : 'Masc.'})`;
      } else {
        suspSelectedBanner.style.display = 'none';
        suspSelectedBanner.innerHTML = '';
      }
    }
    if (btnConfirmAddSusp) {
      btnConfirmAddSusp.disabled = !ath;
      btnConfirmAddSusp.textContent = ath ? ` Suspender #${ath.number} ${ath.fullName.split(' ')[0]}` : ' Confirmar Suspensão';
    }
  }

  function renderSuspAthleteList() {
    if (!suspAthleteList) return;
    const state = window.JIPDB.getState();
    const query = (suspSearchInput ? suspSearchInput.value : '').trim();
    const classVal = suspClassFilter ? suspClassFilter.value : 'all';

    const pool = (state.athletes || []).filter((a) => classVal === 'all' || a.className === classVal);
    const scored = pool.map((a) => {
      const res = scoreAthleteSimilarity(a, query);
      const susp = getAthleteSuspensionStatus(a, state.matches, state.suspensions);
      return { ath: a, ...res, alreadySuspended: susp.suspended, suspReason: susp.reason };
    });

    let visible = scored.filter((x) => x.matched);
    let fallbackSimilar = false;
    if (query && !visible.length) {
      fallbackSimilar = true;
      visible = [...scored].sort((a, b) => b.score - a.score).slice(0, 10);
    } else {
      visible.sort((a, b) => {
        if (a.ath.id === selectedSuspAthleteId) return -1;
        if (b.ath.id === selectedSuspAthleteId) return 1;
        if (query && b.score !== a.score) return b.score - a.score;
        if (a.alreadySuspended !== b.alreadySuspended) return a.alreadySuspended ? 1 : -1;
        const cCmp = String(a.ath.className || '').localeCompare(String(b.ath.className || ''), 'pt-BR');
        if (cCmp !== 0) return cCmp;
        return Number(a.ath.number) - Number(b.ath.number);
      });
    }

    const totalFound = visible.length;
    const shown = visible.slice(0, 35);

    if (suspSearchHint) {
      if (!query) {
        suspSearchHint.innerHTML = `Exibindo <strong>${shown.length}</strong> de <strong>${totalFound}</strong> aluno(s)${classVal !== 'all' ? ` da turma <strong>${escapeHtml(classVal)}</strong>` : ''}. Digite o nome ou filtre a turma para encontrar rapidamente.`;
      } else if (fallbackSimilar) {
        suspSearchHint.innerHTML = `<span style="color:#B45309;font-weight:700;">${window.JIPIcons?JIPIcons.svg('alert',15):''} Nenhum nome exato para "${escapeHtml(query)}" — exibindo alunos com nomes mais similares:</span>`;
      } else {
        const hasApprox = shown.some((x) => x.similarOnly);
        suspSearchHint.innerHTML = `<strong>${totalFound}</strong> aluno(s) encontrado(s) para "<strong>${escapeHtml(query)}</strong>"${hasApprox ? ' (incluindo nomes similares)' : ''}${totalFound > shown.length ? ` — mostrando os ${shown.length} mais relevantes` : ''}:`;
      }
    }

    suspAthleteList.innerHTML = shown.length ? shown.map(({ ath, similarOnly, alreadySuspended, suspReason }) => {
      const isSelected = ath.id === selectedSuspAthleteId;
      const modsTxt = (ath.modalities || []).slice(0, 4).join(', ');
      return `
        <button type="button" data-pick-susp-ath="${escapeHtml(ath.id)}" ${alreadySuspended ? 'disabled' : ''}
          style="display:flex;justify-content:space-between;align-items:center;gap:0.7rem;width:100%;text-align:left;padding:0.6rem 0.85rem;border-radius:11px;border:1.5px solid ${isSelected ? '#DC2626' : alreadySuspended ? '#E2E8F0' : 'var(--border)'};background:${isSelected ? '#FEF2F2' : alreadySuspended ? '#F8FAFC' : 'var(--surface)'};opacity:${alreadySuspended ? '0.68' : '1'};cursor:${alreadySuspended ? 'not-allowed' : 'pointer'};">
          <div style="min-width:0;">
            <div style="display:flex;align-items:center;gap:0.38rem;flex-wrap:wrap;">
              <strong style="font-size:0.88rem;color:var(--navy-900);">#${escapeHtml(ath.number)} ${escapeHtml(ath.fullName)}</strong>
              <span class="chip chip-sport" style="font-size:0.66rem;">${escapeHtml(ath.className)}</span>
              <span style="font-size:0.7rem;color:var(--text-muted);font-weight:700;">${ath.gender === 'Feminino' ? 'Fem.' : 'Masc.'}</span>
              ${isSelected ? '<span class="chip chip-susp" style="font-size:0.65rem;"> Selecionado</span>' : ''}
              ${similarOnly && query ? '<span class="chip chip-sched" style="font-size:0.64rem;">≈ Similar</span>' : ''}
              ${alreadySuspended ? `<span class="chip chip-susp" style="font-size:0.64rem;" title="${escapeHtml(suspReason || '')}"> Já suspenso</span>` : ''}
            </div>
            ${modsTxt ? `<div style="font-size:0.72rem;color:var(--text-muted);margin-top:0.15rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(modsTxt)}</div>` : ''}
          </div>
          <span class="btn btn-xs ${alreadySuspended ? 'btn-outline' : isSelected ? 'btn-danger' : 'btn-outline'}" style="pointer-events:none;flex-shrink:0;">
            ${alreadySuspended ? 'Suspenso' : isSelected ? ' Escolhido' : 'Escolher'}
          </span>
        </button>
      `;
    }).join('') : '<div class="alert alert-info" style="margin:0;">Nenhum aluno cadastrado para este filtro.</div>';

    suspAthleteList.querySelectorAll('[data-pick-susp-ath]').forEach((cardBtn) => {
      cardBtn.addEventListener('click', () => {
        selectedSuspAthleteId = cardBtn.getAttribute('data-pick-susp-ath');
        updateSuspSelectionUi(state);
        renderSuspAthleteList();
      });
    });

    updateSuspSelectionUi(state);
  }

  function openAddSuspModal() {
    if (!addSuspModal) return;
    const state = window.JIPDB.getState();
    selectedSuspAthleteId = null;

    if (suspClassFilter) {
      const classes = [...new Set((state.athletes || []).map((a) => a.className).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, 'pt-BR'));
      suspClassFilter.innerHTML = '<option value="all">Todas as turmas</option>' +
        classes.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
      suspClassFilter.value = 'all';
    }
    if (suspSearchInput) suspSearchInput.value = '';
    if (suspReasonInput) suspReasonInput.value = 'Decisão disciplinar da Comissão (Art. 33º)';

    renderSuspAthleteList();
    addSuspModal.classList.add('open');
    if (suspSearchInput) setTimeout(() => suspSearchInput.focus(), 60);
  }

  if (addSuspModal) {
    document.getElementById('closeAddSuspModal').addEventListener('click', closeAddSuspModal);
    document.getElementById('cancelAddSuspModal').addEventListener('click', closeAddSuspModal);
    addSuspModal.addEventListener('click', (e) => {
      if (e.target === addSuspModal) closeAddSuspModal();
    });
    if (suspSearchInput) suspSearchInput.addEventListener('input', renderSuspAthleteList);
    if (suspClassFilter) suspClassFilter.addEventListener('change', renderSuspAthleteList);

    document.querySelectorAll('#suspReasonPresets [data-susp-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (suspReasonInput) suspReasonInput.value = btn.getAttribute('data-susp-preset') || '';
      });
    });

    if (btnConfirmAddSusp) {
      btnConfirmAddSusp.addEventListener('click', async () => {
        const state = window.JIPDB.getState();
        const found = (state.athletes || []).find((a) => a.id === selectedSuspAthleteId);
        if (!found) return toast('Selecione um aluno da lista antes de confirmar.', 'warn');
        const reason = (suspReasonInput ? suspReasonInput.value : '').trim();
        if (!reason) return toast('Informe o motivo oficial da suspensão.', 'warn');

        state.suspensions = state.suspensions || [];
        state.suspensions.push({
          athleteId: found.id,
          reason,
          active: true,
          createdAt: new Date().toISOString()
        });
        const sess = window.JIPAuth.getSession();
        await window.JIPDB.addAuditLog(
          sess.name,
          sess.role,
          'ADD_SUSPENSION',
          `Suspendeu manualmente #${found.number} ${found.fullName} (${found.className}): ${reason}`
        );
        closeAddSuspModal();
        toast(` ${found.fullName} (${found.className}) bloqueado automaticamente no checklist pré-jogo!`, 'warn');
        render();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && addSuspModal.classList.contains('open')) closeAddSuspModal();
    });
  }

  const btnGenProv = document.getElementById('btnGenProvPass');
  if (btnGenProv) {
    btnGenProv.addEventListener('click', () => {
      document.getElementById('uPass').value = generateProvisionalPassword();
    });
  }

  document.getElementById('rbacUserForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const state = window.JIPDB.getState();
    const uid = document.getElementById('uId').value;
    const name = document.getElementById('uName').value.trim();
    const email = document.getElementById('uEmail').value.trim().toLowerCase();
    const provPass = document.getElementById('uPass').value.trim();

    const selectedCats = Array.from(document.querySelectorAll('#rbacCategoriesGrid input[type="checkbox"]:checked')).map((el) => el.value);
    if (!selectedCats.length) {
      return toast('Selecione pelo menos uma categoria de acesso.', 'warn');
    }
    if (!uid && provPass.length < 6) {
      return toast('Informe uma senha provisória de pelo menos 6 caracteres para o 1º acesso.', 'warn');
    }
    if (uid && provPass && provPass.length < 6) {
      return toast('A nova senha provisória deve ter pelo menos 6 caracteres.', 'warn');
    }

    const preset = ROLE_PRESETS[modalSelectedRole] || ROLE_PRESETS.arbitro;
    const customFlag = !isPresetExact(modalSelectedRole, selectedCats);
    const roleLabel = customFlag ? `${preset.label} (Personalizado)` : preset.label;
    const sess = window.JIPAuth.getSession();

    const res = await apiFetch('/api/users/save', {
      method: 'POST',
      body: JSON.stringify({
        id: uid,
        name,
        email,
        role: modalSelectedRole,
        roleLabel,
        categories: selectedCats,
        provisionalPassword: provPass
      })
    });

    if (!res.ok || !res.data || !res.data.ok) {
      return toast((res.data && res.data.error) || 'Não foi possível salvar o operador no servidor.', 'error');
    }

    state.users = res.data.users || state.users;
    if (sess && res.data.user && sess.id === res.data.user.id) {
      window.JIPAuth.setSession(res.data.user);
      window.JIPAuth.renderTopbar('admin.html');
    }

    closeUserModal();
    await window.JIPDB.pullFromServer();
    render();

    if (provPass) {
      const savedId = (res.data.user && res.data.user.id) || uid || '';
      openUserInviteModal({ id: savedId, name, email, roleLabel, provisionalPassword: provPass, isReset: Boolean(uid) });
      toast(`Operador ${name} salvo! Mensagem de acesso pronta para WhatsApp, Teams ou cópia.`, 'success');
    } else {
      toast(`Acessos de ${name} atualizados com sucesso!`, 'success');
    }
  });

  // ---- Modal de Comunicação / Convite (WhatsApp, Teams e Cópia Manual) ----
  let currentInviteCtx = null;

  function buildLoginUrl() {
    return `${window.location.origin}${window.location.pathname.replace(/[^/]*$/, '')}login.html`;
  }

  function buildInviteMessage({ name, email, roleLabel, provisionalPassword, isReset }, format = 'whatsapp') {
    const loginUrl = buildLoginUrl();
    const b = (txt) => (format === 'teams' ? `**${txt}**` : `*${txt}*`);
    const passLine = provisionalPassword
      ? ` ${b('Senha provisória:')} ${provisionalPassword}`
      : ` ${b('Senha:')} utilize sua senha provisória atual (ou solicite uma nova ao Admin Master)`;

    const intro = isReset
      ? `Sua senha provisória no ${b('Sistema JIP 2027 (Colégio Poliedro)')} foi redefinida.`
      : `Seu acesso ao ${b('Sistema JIP 2027 (Colégio Poliedro)')} foi liberado.`;

    return [
      `Olá, ${name}! `,
      '',
      intro,
      '',
      ` ${b('Link de acesso:')} ${loginUrl}`,
      ` ${b('Perfil:')} ${roleLabel || 'Operador'}`,
      ` ${b('E-mail:')} ${email}`,
      passLine,
      '',
      ` ${b('Como fazer seu acesso com segurança:')}`,
      '1. Abra o link acima e entre com seu e-mail e a senha provisória.',
      `2. No 1º acesso, o sistema vai pedir para você criar uma ${b('nova senha pessoal')} (ela é criptografada e ninguém mais consegue visualizá-la).`,
      `3. ${b('Dica de senha segura:')} use de 6 a 8+ caracteres combinando letras, números e símbolos, sem repetir a senha provisória.`
    ].join('\n');
  }

  function openUserInviteModal(ctx) {
    currentInviteCtx = ctx;
    const modal = document.getElementById('userInviteModal');
    const sub = document.getElementById('inviteModalSub');
    const txt = document.getElementById('inviteMessageText');
    const genBtn = document.getElementById('btnInviteGenPass');
    if (!modal || !txt) return;
    if (sub) sub.textContent = `${ctx.name} (${ctx.email}) • WhatsApp, Microsoft Teams ou cópia manual`;
    if (genBtn) genBtn.style.display = (!ctx.provisionalPassword && ctx.id) ? 'inline-flex' : 'none';
    txt.value = buildInviteMessage(ctx, 'whatsapp');
    modal.classList.add('open');
    setTimeout(() => txt.focus(), 60);
  }

  function convertInviteBold(text, format) {
    const raw = String(text || '');
    if (format === 'teams') {
      return raw.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1**$2**');
    }
    return raw.replace(/\*\*([^*\n]+)\*\*/g, '*$1*');
  }

  function closeUserInviteModal() {
    const modal = document.getElementById('userInviteModal');
    if (modal) modal.classList.remove('open');
  }

  const btnCloseInvite = document.getElementById('closeInviteModal');
  const btnCloseInviteFooter = document.getElementById('btnCloseInviteFooter');
  if (btnCloseInvite) btnCloseInvite.addEventListener('click', closeUserInviteModal);
  if (btnCloseInviteFooter) btnCloseInviteFooter.addEventListener('click', closeUserInviteModal);

  const btnInviteCopy = document.getElementById('btnInviteCopy');
  if (btnInviteCopy) {
    btnInviteCopy.addEventListener('click', () => {
      const txt = document.getElementById('inviteMessageText');
      if (!txt) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt.value).then(
          () => toast('Mensagem copiada! Cole no canal que desejar.', 'success'),
          () => { txt.select(); toast('Selecione o texto e pressione Ctrl+C.', 'info'); }
        );
      } else {
        txt.select();
        toast('Selecione o texto e pressione Ctrl+C.', 'info');
      }
    });
  }

  const btnInviteWhatsapp = document.getElementById('btnInviteWhatsapp');
  if (btnInviteWhatsapp) {
    btnInviteWhatsapp.addEventListener('click', () => {
      const txt = document.getElementById('inviteMessageText');
      const msg = convertInviteBold(txt ? txt.value : '', 'whatsapp');
      if (txt) txt.value = msg;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(msg).catch(() => {});
      }
      window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
      toast('Mensagem copiada e WhatsApp aberto!', 'success');
    });
  }

  const btnInviteTeams = document.getElementById('btnInviteTeams');
  if (btnInviteTeams) {
    btnInviteTeams.addEventListener('click', () => {
      const txt = document.getElementById('inviteMessageText');
      const msg = convertInviteBold(txt ? txt.value : '', 'teams');
      if (txt) txt.value = msg;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(msg).catch(() => {});
      }
      const targetEmail = currentInviteCtx && currentInviteCtx.email ? currentInviteCtx.email : '';
      const teamsUrl = `https://teams.microsoft.com/l/chat/0/0?users=${encodeURIComponent(targetEmail)}&message=${encodeURIComponent(msg)}`;
      window.open(teamsUrl, '_blank', 'noopener');
      toast('Mensagem formatada copiada e Microsoft Teams aberto!', 'success');
    });
  }

  const btnInviteGenPass = document.getElementById('btnInviteGenPass');
  if (btnInviteGenPass) {
    btnInviteGenPass.addEventListener('click', async () => {
      if (!currentInviteCtx || !currentInviteCtx.id) return;
      const newProv = generateProvisionalPassword();
      const res = await apiFetch('/api/users/reset-password', {
        method: 'POST',
        body: JSON.stringify({ id: currentInviteCtx.id, provisionalPassword: newProv })
      });
      if (!res.ok || !res.data || !res.data.ok) {
        return toast((res.data && res.data.error) || 'Erro ao gerar nova senha provisória.', 'error');
      }
      const state = window.JIPDB.getState();
      state.users = res.data.users || state.users;
      await window.JIPDB.pullFromServer();
      render();
      currentInviteCtx = { ...currentInviteCtx, provisionalPassword: newProv, isReset: true };
      const txt = document.getElementById('inviteMessageText');
      if (txt) txt.value = buildInviteMessage(currentInviteCtx, 'whatsapp');
      btnInviteGenPass.style.display = 'none';
      toast(`Nova senha provisória (${newProv}) gerada e incluída na mensagem!`, 'success');
    });
  }

  function renderPreEventReadiness(state) {
    const grid = document.getElementById('readinessCardsGrid');
    const chip = document.getElementById('readinessOverallChip');
    const detailsWrap = document.getElementById('readinessDetailsWrap');
    if (!grid || !state) return;

    const allMatches = state.matches || [];
    const openDefined = allMatches.filter(
      (m) => m && m.status !== 'finalizada' && m.teamA && !String(m.teamA).startsWith('A definir') && !String(m.teamA).startsWith('Vencedor')
    );
    const unassigned = openDefined.filter((m) => {
      const refTxt = String(m.referee || '').trim().toLowerCase();
      return !refTxt || refTxt === 'a definir' || refTxt === 'sem árbitro' || refTxt === 'sem arbitro';
    });

    // Quórum mínimo nas modalidades coletivas
    const collectives = (MODALIDADES || []).filter((mod) => mod && mod.type === 'Coletiva');
    const quorumIssues = [];
    (TURMAS || []).forEach((turma) => {
      const classAthletes = (state.athletes || []).filter((a) => a.className === turma.name && a.active !== false);
      collectives.forEach((mod) => {
        const enrolled = classAthletes.filter((a) => Array.isArray(a.modalities) && a.modalities.includes(mod.id));
        const val = validatePreGameLineup(mod.id, enrolled);
        if (!val.valid) {
          quorumIssues.push({ turma: turma.name, modality: mod.name || mod.id, reason: val.errors[0] || 'Abaixo do quórum' });
        }
      });
    });

    // Segurança das contas RBAC
    const users = state.users || [];
    const pendingPwdUsers = users.filter((u) => u && u.mustChangePassword);

    // Calendário / Grade
    const daysRange = (EVENT_DAYS || []).length
      ? `${EVENT_DAYS[0].label} → ${EVENT_DAYS[EVENT_DAYS.length - 1].label}`
      : 'Não definido';
    const finalizedCount = allMatches.filter((m) => m.status === 'finalizada').length;
    const liveCount = allMatches.filter((m) => m.status === 'ao_vivo').length;

    const totalPendingCategories =
      (unassigned.length > 0 ? 1 : 0) +
      (quorumIssues.length > 0 ? 1 : 0) +
      (pendingPwdUsers.length > 0 ? 1 : 0);

    if (chip) {
      if (totalPendingCategories === 0) {
        chip.className = 'chip chip-done';
        chip.textContent = ' Tudo pronto para o evento';
      } else {
        chip.className = 'chip chip-sched';
        chip.textContent = ` ${totalPendingCategories} ponto(s) de atenção`;
      }
    }

    const cardBox = (ok, icon, title, valueHtml, subHtml, actionHtml = '') => `
      <div style="border:1.5px solid ${ok ? '#86EFAC' : '#FCD34D'};background:${ok ? '#F0FDF4' : '#FFFBEB'};border-radius:12px;padding:0.65rem 0.8rem;display:flex;flex-direction:column;justify-content:space-between;gap:0.35rem;">
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.3rem;">
            <span style="font-size:0.74rem;font-weight:800;color:var(--navy-900);">${icon} ${title}</span>
            <span style="font-size:0.7rem;font-weight:900;color:${ok ? '#15803D' : '#B45309'};">${ok ? ' OK' : ' Atenção'}</span>
          </div>
          <div style="font-size:1.12rem;font-weight:900;color:${ok ? '#166534' : '#92400E'};margin-top:0.2rem;">${valueHtml}</div>
          <div style="font-size:0.72rem;color:var(--text-muted);line-height:1.3;margin-top:0.12rem;">${subHtml}</div>
        </div>
        ${actionHtml ? `<div style="margin-top:0.2rem;">${actionHtml}</div>` : ''}
      </div>
    `;

    grid.innerHTML =
      cardBox(
        unassigned.length === 0,
        '',
        'Arbitragem Escalada',
        unassigned.length === 0 ? '100% escalado' : `${unassigned.length} jogo(s) sem árbitro`,
        `${openDefined.length - unassigned.length}/${openDefined.length} partidas abertas com árbitro definido.`,
        unassigned.length > 0 ? '<a href="sala-de-vidro.html#arbitragem" class="btn btn-xs btn-warning">Escalar na Sala de Vidro →</a>' : ''
      ) +
      cardBox(
        quorumIssues.length === 0,
        '',
        'Quórum (5 Coletivas)',
        quorumIssues.length === 0 ? `${(TURMAS || []).length} turmas completas` : `${quorumIssues.length} alerta(s) de quórum`,
        quorumIssues.length === 0
          ? 'Todas as turmas atingem o mínimo regulamentar (Art. 12º).'
          : 'Há turma(s) abaixo do mínimo em modalidade coletiva.',
        quorumIssues.length > 0 ? '<a href="times.html" class="btn btn-xs btn-warning">Ajustar em Times →</a>' : ''
      ) +
      cardBox(
        pendingPwdUsers.length === 0,
        '',
        'Usuários & Senhas',
        pendingPwdUsers.length === 0 ? `${users.length} contas ativas` : `${pendingPwdUsers.length} senha(s) provisória(s)`,
        pendingPwdUsers.length === 0
          ? 'Lembre-se de trocar senhas de teste antes do evento oficial.'
          : `Pendente 1º acesso: ${pendingPwdUsers.map((u) => escapeHtml(u.name)).join(', ')}.`,
        ''
      ) +
      cardBox(
        true,
        '',
        'Calendário & Grade',
        `${allMatches.length} partidas`,
        `${daysRange} • ${liveCount} ao vivo • ${finalizedCount} finalizadas (ajuste datas quando oficializadas).`,
        '<a href="sala-de-vidro.html#grade" class="btn btn-xs btn-outline">Abrir Grade Rápida →</a>'
      );

    if (detailsWrap) {
      if (quorumIssues.length || unassigned.length) {
        detailsWrap.innerHTML = `
          <details style="font-size:0.76rem;color:var(--text-muted);border-top:1px dashed var(--border);padding-top:0.45rem;">
            <summary style="cursor:pointer;font-weight:800;color:var(--navy-900);">${window.JIPIcons?JIPIcons.svg('search',15):''} Ver lista detalhada de pendências (${unassigned.length} sem árbitro • ${quorumIssues.length} quórum)</summary>
            <div class="grid-2" style="margin-top:0.45rem;gap:0.65rem;">
              <div>
                <strong style="color:var(--navy-900);">Partidas abertas sem árbitro (${unassigned.length}):</strong>
                ${unassigned.length
                  ? `<ul style="margin:0.25rem 0 0 1rem;padding:0;">${unassigned.slice(0, 12).map((m) => `<li><strong class="text-mono">${escapeHtml(m.id)}</strong> • ${escapeHtml(m.modality)}: ${escapeHtml(m.teamA)} × ${escapeHtml(m.teamB)} (${escapeHtml(m.venue)} ${escapeHtml(m.time)})</li>`).join('')}${unassigned.length > 12 ? `<li>… e mais ${unassigned.length - 12} partida(s)</li>` : ''}</ul>`
                  : '<div style="color:#15803D;"> Nenhuma pendência.</div>'}
              </div>
              <div>
                <strong style="color:var(--navy-900);">Alertas de quórum mínimo (${quorumIssues.length}):</strong>
                ${quorumIssues.length
                  ? `<ul style="margin:0.25rem 0 0 1rem;padding:0;">${quorumIssues.slice(0, 12).map((q) => `<li><strong>${escapeHtml(q.turma)}</strong> (${escapeHtml(q.modality)}): ${escapeHtml(q.reason)}</li>`).join('')}${quorumIssues.length > 12 ? `<li>… e mais ${quorumIssues.length - 12} alerta(s)</li>` : ''}</ul>`
                  : '<div style="color:#15803D;"> Todas as turmas cumprem o Art. 12º.</div>'}
              </div>
            </div>
          </details>
        `;
      } else {
        detailsWrap.innerHTML = '';
      }
    }
  }

  function render() {
    const state = window.JIPDB.getState();

    // 0. Painel de Prontidão Pré-Evento
    renderPreEventReadiness(state);

    // 1. Suspensões (automáticas + manuais)
    const suspRows = [];
    (state.athletes || []).forEach((a) => {
      const s = getAthleteSuspensionStatus(a, state.matches, state.suspensions);
      if (s.suspended) {
        const isManual = (state.suspensions || []).some((x) => x.athleteId === a.id && x.active);
        suspRows.push({ ath: a, reason: s.reason, isManual });
      }
    });

    document.getElementById('suspensionsBody').innerHTML = suspRows.length
      ? suspRows.map((r) => `
          <tr>
            <td>
              <strong>#${escapeHtml(r.ath.number)} ${escapeHtml(r.ath.fullName)}</strong>
              <div style="font-size:0.7rem;color:var(--text-muted);">${escapeHtml(r.ath.className)}</div>
            </td>
            <td><span class="chip chip-susp">${escapeHtml(r.reason)}</span></td>
            <td style="text-align:right;white-space:nowrap;">
              ${r.isManual
                ? `<button type="button" class="btn btn-xs btn-outline" data-revoke-susp="${escapeHtml(r.ath.id)}">Revogar</button>`
                : `<button type="button" class="btn btn-xs btn-success" data-serve-susp="${escapeHtml(r.ath.id)}" title="Marcar 1 jogo de suspensão como cumprido"> Cumprida</button>`}
            </td>
          </tr>
        `).join('')
      : `<tr><td colspan="3" style="text-align:center;color:var(--text-muted);padding:0.85rem;">Nenhum atleta suspenso no momento.</td></tr>`;

    document.querySelectorAll('[data-revoke-susp]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const athId = btn.getAttribute('data-revoke-susp');
        state.suspensions = (state.suspensions || []).filter((s) => s.athleteId !== athId);
        const sess = window.JIPAuth.getSession();
        await window.JIPDB.addAuditLog(sess.name, sess.role, 'REVOKE_SUSPENSION', `Revogou suspensão manual do atleta ${athId}.`);
        toast('Suspensão revogada.', 'success');
        render();
      });
    });

    document.querySelectorAll('[data-serve-susp]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const athId = btn.getAttribute('data-serve-susp');
        const ath = (state.athletes || []).find((a) => a.id === athId);
        if (!confirm(`Confirmar que ${ath ? ath.fullName : athId} já cumpriu 1 jogo de suspensão e está liberado para a próxima partida?`)) return;
        state.servedSuspensions = state.servedSuspensions || [];
        state.servedSuspensions.push({
          id: 'srv_' + Date.now(),
          athleteId: athId,
          servedAt: new Date().toISOString()
        });
        const sess = window.JIPAuth.getSession();
        await window.JIPDB.addAuditLog(sess.name, sess.role, 'SERVE_SUSPENSION', `Registrou cumprimento de 1 jogo de suspensão para ${ath ? `${ath.fullName} (${ath.className})` : athId}.`);
        toast(`${ath ? ath.fullName : 'Atleta'} liberado após cumprimento da suspensão!`, 'success');
        render();
      });
    });

    // 2. Usuários RBAC
    const totalMasters = countMasters(state.users);
    document.getElementById('usersTableBody').innerHTML = (state.users || []).map((u) => {
      const cats = getUserCategories(u);
      const isSoleMaster = cats.includes('administracao') && totalMasters <= 1;
      const isCustom = !isPresetExact(u.role, cats);
      const catNames = ACCESS_CATEGORIES.filter((c) => cats.includes(c.id)).map((c) => c.label).join(', ');
      const pwdStatusHtml = u.mustChangePassword
        ? '<span class="chip chip-sched" style="font-size:0.66rem;" title="Troca obrigatória de senha provisória no próximo login"> 1º Acesso</span>'
        : '<span class="chip chip-done" style="font-size:0.66rem;" title="Senha pessoal criptografada definida pelo próprio usuário"> Senha Pessoal</span>';
      return `
        <tr>
          <td>
            <div style="font-weight:800;color:var(--navy-900);">${escapeHtml(u.name)}</div>
            <div class="text-mono" style="font-size:0.7rem;color:var(--text-muted);">${escapeHtml(u.email)}</div>
          </td>
          <td>
            <span class="role-badge role-${escapeHtml(u.role)}">${escapeHtml(u.roleLabel)}</span>
            <div style="font-size:0.68rem;color:var(--text-muted);margin-top:0.2rem;display:flex;align-items:center;gap:0.35rem;flex-wrap:wrap;" title="${escapeHtml(catNames)}">
              <span>${cats.length}/${ACCESS_CATEGORIES.length} cat.${isCustom ? ' • Pers.' : ''}</span>
              ${pwdStatusHtml}
            </div>
          </td>
          <td style="text-align:right;white-space:nowrap;">
            <button type="button" class="btn btn-xs btn-outline" data-invite-user="${escapeHtml(u.id)}" title="Enviar orientações de acesso (WhatsApp / Teams / Cópia)">${window.JIPIcons?JIPIcons.svg('megaphone',14):'Enviar'}</button>
            <button type="button" class="btn btn-xs btn-outline" data-edit-user="${escapeHtml(u.id)}" title="Editar acessos">${window.JIPIcons?JIPIcons.svg('edit',14):''} Acessos</button>
            <button type="button" class="btn btn-xs btn-warning" data-reset-pass="${escapeHtml(u.id)}" title="Gerar nova senha provisória (troca obrigatória no 1º login)">${window.JIPIcons?JIPIcons.svg('key',14):''} Senha</button>
            ${!isSoleMaster && u.id !== 'usr_master'
              ? `<button type="button" class="btn btn-xs btn-danger" data-del-user="${escapeHtml(u.id)}" title="Remover operador">${window.JIPIcons?JIPIcons.svg('trash',14):'Remover'}</button>`
              : `<span class="text-muted" style="font-size:0.7rem;margin-left:0.2rem;" title="Conta protegida">${window.JIPIcons?JIPIcons.svg('lock',13):''}</span>`}
          </td>
        </tr>
      `;
    }).join('');

    document.querySelectorAll('[data-invite-user]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.getAttribute('data-invite-user');
        const target = (state.users || []).find((x) => x.id === uid);
        if (!target) return;
        openUserInviteModal({
          id: target.id,
          name: target.name,
          email: target.email,
          roleLabel: target.roleLabel,
          provisionalPassword: '',
          isReset: false
        });
      });
    });

    document.querySelectorAll('[data-edit-user]').forEach((btn) => {
      btn.addEventListener('click', () => openUserModal(btn.getAttribute('data-edit-user')));
    });

    document.querySelectorAll('[data-reset-pass]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const uid = btn.getAttribute('data-reset-pass');
        const target = (state.users || []).find((x) => x.id === uid);
        if (!target) return;
        const suggested = generateProvisionalPassword();
        const chosen = prompt(
          `Gerar senha provisória para ${target.name} (${target.email}):\n\nO operador será desconectado imediatamente e obrigado a cadastrar sua nova senha pessoal no próximo login.`,
          suggested
        );
        if (!chosen || !chosen.trim()) return;
        if (chosen.trim().length < 6) return toast('A senha provisória precisa ter pelo menos 6 caracteres.', 'warn');

        const res = await apiFetch('/api/users/reset-password', {
          method: 'POST',
          body: JSON.stringify({ id: uid, provisionalPassword: chosen.trim() })
        });
        if (!res.ok || !res.data || !res.data.ok) {
          return toast((res.data && res.data.error) || 'Erro ao redefinir senha provisória.', 'error');
        }
        state.users = res.data.users || state.users;
        await window.JIPDB.pullFromServer();
        render();
        openUserInviteModal({
          name: target.name,
          email: target.email,
          roleLabel: target.roleLabel,
          provisionalPassword: chosen.trim(),
          isReset: true
        });
        toast(`Senha provisória (${chosen.trim()}) gerada para ${target.name}!`, 'success');
      });
    });

    document.querySelectorAll('[data-del-user]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const uid = btn.getAttribute('data-del-user');
        if (!confirm('Remover definitivamente esta conta operacional?')) return;
        const res = await apiFetch('/api/users/delete', {
          method: 'POST',
          body: JSON.stringify({ id: uid })
        });
        if (!res.ok || !res.data || !res.data.ok) {
          return toast((res.data && res.data.error) || 'Não foi possível remover o operador.', 'error');
        }
        state.users = res.data.users || state.users.filter((u) => u.id !== uid);
        await window.JIPDB.pullFromServer();
        toast('Operador removido.', 'warn');
        render();
      });
    });

    // 3. Auditoria de Partidas
    const q = document.getElementById('adminMatchSearch').value.trim().toLowerCase();
    const stFilter = document.getElementById('adminMatchStatus').value;
    const matches = (state.matches || []).filter((m) => {
      if (stFilter !== 'all' && m.status !== stFilter) return false;
      if (q && !`${m.id} ${m.teamA} ${m.teamB} ${m.modality} ${m.referee}`.toLowerCase().includes(q)) return false;
      return true;
    });

    document.getElementById('adminMatchesBody').innerHTML = matches.map((m) => `
      <tr>
        <td class="text-mono"><strong>${escapeHtml(m.id)}</strong></td>
        <td><strong>${escapeHtml(m.modality)}</strong><div class="text-muted" style="font-size:0.7rem;">${escapeHtml(m.phase)} • ${escapeHtml(m.venue)}</div></td>
        <td>${escapeHtml(m.teamA)} × ${escapeHtml(m.teamB)}</td>
        <td class="text-mono"><strong>${m.scoreA} × ${m.scoreB}</strong></td>
        <td>${escapeHtml(m.referee || '—')}</td>
        <td><span class="chip ${m.status === 'finalizada' ? 'chip-done' : m.status === 'ao_vivo' ? 'chip-live' : 'chip-sched'}">${escapeHtml(m.status)}</span></td>
        <td style="text-align:right;white-space:nowrap;">
          ${m.status === 'finalizada' ? `<button type="button" class="btn btn-xs btn-warning" data-reopen="${escapeHtml(m.id)}" title="Reabrir súmula">${window.JIPIcons?JIPIcons.svg('unlock',14):'Reabrir'}</button>` : ''}
          <button type="button" class="btn btn-xs btn-outline" data-assign-ref="${escapeHtml(m.id)}">${window.JIPIcons?JIPIcons.svg('user',15):''} Árbitro</button>
          <button type="button" class="btn btn-xs btn-danger" data-del-match="${escapeHtml(m.id)}" title="Excluir partida">${window.JIPIcons?JIPIcons.svg('trash',14):'Excluir'}</button>
        </td>
      </tr>
    `).join('');

    document.querySelectorAll('[data-reopen]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-reopen');
        const m = state.matches.find((x) => x.id === id);
        if (!m || !confirm(`Reabrir partida ${id} para edição em quadra?`)) return;
        m.status = 'ao_vivo';
        const sess = window.JIPAuth.getSession();
        await window.JIPDB.addAuditLog(sess.name, sess.role, 'REOPEN_MATCH', `Reabriu súmula ${id} para edição.`);
        toast(`Partida ${id} reaberta.`, 'warn');
        render();
      });
    });

    document.querySelectorAll('[data-assign-ref]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openAssignRefModal(btn.getAttribute('data-assign-ref'));
      });
    });

    document.querySelectorAll('[data-del-match]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-del-match');
        if (!confirm(`Excluir definitivamente a partida ${id}?`)) return;
        state.matches = state.matches.filter((x) => x.id !== id);
        const sess = window.JIPAuth.getSession();
        await window.JIPDB.addAuditLog(sess.name, sess.role, 'DELETE_MATCH', `Excluiu partida ${id}.`);
        toast(`Partida ${id} excluída.`, 'warn');
        render();
      });
    });

    // 4. Logs de Auditoria
    const logs = state.auditLogs || [];
    document.getElementById('auditCountChip').textContent = `${logs.length} registros`;

    // Alerta de solicitações pendentes de Orientadores
    const pendingReqs = (state.changeRequests || []).filter((r) => r && r.status === 'pendente');
    let reqBanner = document.getElementById('adminPendingReqBanner');
    const opTab = document.getElementById('panelOperacao') || document.querySelector('[data-admin-panel="operacao"]');
    if (opTab) {
      if (!reqBanner) {
        reqBanner = document.createElement('div');
        reqBanner.id = 'adminPendingReqBanner';
        opTab.prepend(reqBanner);
      }
      reqBanner.innerHTML = pendingReqs.length
        ? `<div class="alert alert-warn flex-between mb-2" style="flex-wrap:wrap;gap:0.65rem;">
            <div>
              ${window.JIPIcons ? JIPIcons.svg('alert', 16) : ''}
              <strong>${pendingReqs.length} solicitação(ões) de Orientadores pendente(s)</strong> aguardando análise e aprovação.
            </div>
            <a href="sala-de-vidro.html#solicitacoes" class="btn btn-sm btn-primary">Abrir Fila de Solicitações</a>
          </div>`
        : '';
    }
    const auditTabBadge = document.getElementById('auditTabBadge');
    if (auditTabBadge) auditTabBadge.textContent = String(logs.length);
    document.getElementById('auditLogsBody').innerHTML = logs.slice(0, 80).map((l) => `
      <tr>
        <td class="text-mono" style="font-size:0.72rem;">${new Date(l.timestamp).toLocaleString('pt-BR')}</td>
        <td><strong>${escapeHtml(l.actor)}</strong></td>
        <td><span class="role-badge role-${escapeHtml(l.role)}">${escapeHtml(l.role)}</span></td>
        <td class="text-mono" style="font-size:0.72rem;">${escapeHtml(l.action)}</td>
        <td>${escapeHtml(l.details)}</td>
      </tr>
    `).join('');

    // 5. Central de Backup & Pontos de Restauração
    renderBackupCenter();
  }

  const btnExportAuditXls = document.getElementById('btnExportAuditXls');
  if (btnExportAuditXls) {
    btnExportAuditXls.addEventListener('click', () => {
      const state = window.JIPDB.getState();
      const logs = [...(state.auditLogs || [])].reverse();
      const nowStr = new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      const rows = logs.map((l) => [
        new Date(l.timestamp).toLocaleString('pt-BR'),
        l.actor || '—',
        l.role || '—',
        l.action || '—',
        l.details || '—'
      ]);
      const xml = buildExcelWorkbookXml([
        {
          name: 'Logs de Auditoria',
          title: 'JIP 2027 — TRILHA OFICIAL DE LOGS DE AUDITORIA (COLÉGIO POLIEDRO)',
          subtitle: `Emitido em ${nowStr} • ${rows.length} registro(s) • Use os filtros na linha 4 para conferir por Operador, Perfil ou Ação.`,
          blocks: [
            { title: 'BLOCO 1 — RESPONSÁVEL & DATA', span: 3, style: 'blue' },
            { title: 'BLOCO 2 — AÇÃO & DETALHES', span: 2, style: 'green' }
          ],
          columns: [
            { header: 'Data / Hora', width: 125, align: 'center' },
            { header: 'Operador', width: 175, align: 'left' },
            { header: 'Perfil', width: 95, align: 'center' },
            { header: 'Ação', width: 155, align: 'center' },
            { header: 'Detalhes do Registro', width: 340, align: 'left' }
          ],
          rows
        }
      ]);
      downloadFile(`auditoria-jip2027-${new Date().toISOString().slice(0, 10)}.xls`, xml, 'application/vnd.ms-excel;charset=utf-8');
      toast(`Auditoria em blocos (.XLS) com ${rows.length} registro(s) exportada!`, 'success');
    });
  }

  // =========================================================================
  // CENTRAL AVANÇADA DE BACKUP, SNAPSHOTS, PRÉVIA SELETIVA & SERVIDOR LOCAL
  // =========================================================================
  function isStaticDemoSession() {
    const tok = window.JIPAuth && window.JIPAuth.getToken ? window.JIPAuth.getToken() : '';
    return !tok || tok.startsWith('ghp_');
  }

  function formatShortDateTime(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch (_) {
      return String(iso);
    }
  }

  function formatRelativeBackupAge(iso) {
    if (!iso) return { text: 'Nenhum exportado', warn: true, sub: 'Baixe um backup JSON de segurança' };
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.max(0, Math.floor(diffMs / 60000));
    if (mins < 2) return { text: 'Agora mesmo', warn: false, sub: formatShortDateTime(iso) };
    if (mins < 60) return { text: `Há ${mins} min`, warn: false, sub: formatShortDateTime(iso) };
    const hours = Math.floor(mins / 60);
    if (hours < 24) return { text: `Há ${hours}h`, warn: hours >= 12, sub: formatShortDateTime(iso) };
    const days = Math.floor(hours / 24);
    return { text: `Há ${days} dia(s)`, warn: true, sub: formatShortDateTime(iso) };
  }

  async function renderBackupCenter() {
    const kpiBox = document.getElementById('backupHealthKpis');
    if (!kpiBox || !window.JIPDB.getBackupHealthStats) return;

    const stats = window.JIPDB.getBackupHealthStats();
    const snaps = await window.JIPDB.listLocalSnapshots();
    const age = formatRelativeBackupAge(stats.lastExport && stats.lastExport.at);

    kpiBox.innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">${window.JIPIcons?JIPIcons.svg('save',15):''} Tamanho da Base</div>
        <div class="kpi-value">${stats.sizeKb} KB</div>
        <div class="kpi-sub">${stats.customJerseysCount} camisa(s) com foto • ${stats.logsCount} logs</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${window.JIPIcons?JIPIcons.svg('futebol',15):''} Dados Esportivos</div>
        <div class="kpi-value">${stats.matchesCount} jogos</div>
        <div class="kpi-sub">${stats.athletesCount} atletas • ${stats.classesCount} turmas • ${stats.sportsCount} esportes • ${stats.venuesCount} locais</div>
      </div>
      <div class="kpi-card" style="${age.warn ? 'border-color:#F59E0B;background:#FFFBEB;' : 'border-color:#86EFAC;background:#F0FDF4;'}">
        <div class="kpi-label">${age.warn ? '' : ''} Último Backup JSON</div>
        <div class="kpi-value" style="font-size:1.35rem;color:${age.warn ? '#B45309' : '#15803D'};">${escapeHtml(age.text)}</div>
        <div class="kpi-sub">${escapeHtml(age.sub)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${window.JIPIcons?JIPIcons.svg('camera',15):''} Pontos de Restauração</div>
        <div class="kpi-value">${snaps.length}/12</div>
        <div class="kpi-sub">${stats.pendingSyncCount > 0 ? ` ${stats.pendingSyncCount} na fila offline` : (stats.serverOnline ? ' Servidor sincronizado' : ' Modo Local IndexedDB')}</div>
      </div>
    `;

    // Tabela de Snapshots Locais (IndexedDB)
    const snapChip = document.getElementById('localSnapCountChip');
    const snapBody = document.getElementById('localSnapshotsBody');
    if (snapChip) snapChip.textContent = `${snaps.length} de 12 snapshots`;
    if (snapBody) {
      if (!snaps.length) {
        snapBody.innerHTML = '<tr><td colspan="6" class="text-center text-muted" style="padding:1rem;">Nenhum ponto de restauração salvo ainda. Clique em <strong> Criar Ponto de Restauração</strong> para gravar o estado atual.</td></tr>';
      } else {
        snapBody.innerHTML = snaps.map((s) => {
          const badge = s.kind === 'auto'
            ? '<span class="chip" style="background:#FEF3C7;color:#92400E;"> Auto</span>'
            : '<span class="chip chip-sport"> Manual</span>';
          return `
            <tr>
              <td class="text-mono" style="font-size:0.74rem;">${escapeHtml(formatShortDateTime(s.createdAt))}</td>
              <td><strong>${escapeHtml(s.label)}</strong></td>
              <td>${badge}</td>
              <td style="font-size:0.76rem;">${s.athletesCount} atletas • ${s.matchesCount} jogos (${s.finalizedCount} fin.)</td>
              <td class="text-mono" style="font-size:0.75rem;">${s.sizeKb} KB</td>
              <td>
                <div class="flex-row" style="gap:0.3rem;">
                  <button type="button" class="btn btn-sm btn-cyan" data-snap-restore="${escapeHtml(s.id)}">${window.JIPIcons?JIPIcons.svg('refresh',15):''} Restaurar</button>
                  <button type="button" class="btn btn-sm btn-outline" data-snap-download="${escapeHtml(s.id)}" title="Baixar este ponto como JSON">${window.JIPIcons?JIPIcons.svg('download',14):'Baixar'}</button>
                  <button type="button" class="btn btn-sm btn-outline" data-snap-delete="${escapeHtml(s.id)}" style="color:var(--danger);border-color:#FECACA;" title="Excluir snapshot">${window.JIPIcons?JIPIcons.svg('trash',14):'Excluir'}</button>
                </div>
              </td>
            </tr>
          `;
        }).join('');

        snapBody.querySelectorAll('[data-snap-restore]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const id = btn.getAttribute('data-snap-restore');
            const rec = await window.JIPDB.getLocalSnapshot(id);
            if (!rec || !rec.snapshot) return toast('Snapshot não encontrado.', 'error');
            if (!confirm(`Restaurar o ponto "${rec.label}" (${formatShortDateTime(rec.createdAt)})?\n\nUm ponto de segurança automático do estado atual será criado antes da restauração.`)) return;
            await window.JIPDB.createLocalSnapshot(`[Auto] Antes de voltar para "${rec.label}"`, 'auto');
            await window.JIPDB.applySelectiveRestore(rec.snapshot, 'full');
            const sess = window.JIPAuth.getSession();
            await window.JIPDB.addAuditLog(sess.name, sess.role, 'RESTORE_SNAPSHOT', `Restaurou ponto local "${rec.label}" (${formatShortDateTime(rec.createdAt)}).`);
            toast(`Ponto "${rec.label}" restaurado com sucesso!`, 'success');
            render();
          });
        });

        snapBody.querySelectorAll('[data-snap-download]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const id = btn.getAttribute('data-snap-download');
            const rec = await window.JIPDB.getLocalSnapshot(id);
            if (!rec || !rec.snapshot) return toast('Snapshot não encontrado.', 'error');
            const pkg = JSON.parse(JSON.stringify(rec.snapshot));
            pkg.backupMeta = {
              app: 'Sistema JIP 2027',
              mode: 'full',
              label: rec.label,
              exportedAt: rec.createdAt,
              checksum: rec.checksum || window.JIPDB.computeStateChecksum(pkg)
            };
            const safeSlug = String(rec.label || 'snapshot').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28) || 'snapshot';
            const fname = `snapshot-jip2027-${safeSlug}.json`;
            downloadFile(fname, JSON.stringify(pkg, null, 2));
            toast(`Snapshot baixado (${fname}).`, 'info');
          });
        });

        snapBody.querySelectorAll('[data-snap-delete]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const id = btn.getAttribute('data-snap-delete');
            if (!confirm('Remover este ponto de restauração local?')) return;
            await window.JIPDB.deleteLocalSnapshot(id);
            toast('Snapshot local removido.', 'warn');
            renderBackupCenter();
          });
        });
      }
    }

    // Backups no Disco do Servidor Local (data/backups/)
    await loadServerBackups(false);
  }

  async function loadServerBackups(showToast = false) {
    const statusChip = document.getElementById('serverBackupsStatusChip');
    const noticeEl = document.getElementById('serverBackupsNotice');
    const tableWrap = document.getElementById('serverBackupsTableWrap');
    const tbody = document.getElementById('serverBackupsBody');
    const btnSave = document.getElementById('btnSaveServerBackup');
    if (!statusChip || !tbody) return;

    if (isStaticDemoSession()) {
      statusChip.textContent = ' Modo Estático / Offline';
      if (btnSave) btnSave.disabled = true;
      if (noticeEl) {
        noticeEl.style.display = 'block';
        noticeEl.innerHTML = 'ℹ️ <strong>Modo Estático (GitHub Pages / Offline):</strong> não há servidor local em disco conectado neste acesso. Use os <strong>Pontos de Restauração Locais (IndexedDB)</strong> e o download de <strong>Backup .JSON</strong> acima — eles funcionam 100% offline. Ao rodar com <code>Iniciar-JIP2027.bat</code> ou <code>server.ps1</code>, os backups em <code>data/backups/</code> são ativados automaticamente.';
      }
      if (tableWrap) tableWrap.style.display = 'none';
      return;
    }

    try {
      const res = await apiFetch('/api/backups/list');
      if (!res.ok) throw new Error('Servidor indisponível');
      const data = res.data || {};
      const list = Array.isArray(data.backups) ? data.backups : [];
      statusChip.textContent = ` ${list.length} arquivo(s) em disco`;
      if (btnSave) btnSave.disabled = false;
      if (noticeEl) noticeEl.style.display = 'none';
      if (tableWrap) tableWrap.style.display = 'block';

      if (!list.length) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted" style="padding:1rem;">Nenhum backup salvo na pasta <code>data/backups/</code> ainda. Clique em <strong> Salvar no Servidor</strong>.</td></tr>';
      } else {
        tbody.innerHTML = list.map((b) => `
          <tr>
            <td class="text-mono" style="font-size:0.74rem;">${escapeHtml(formatShortDateTime(b.modifiedAt))}</td>
            <td>
              <strong>${escapeHtml(b.label || b.filename)}</strong>
              <div class="text-mono text-muted" style="font-size:0.68rem;">${escapeHtml(b.filename)}</div>
            </td>
            <td style="font-size:0.78rem;">${escapeHtml(b.createdBy || 'Master')}</td>
            <td style="font-size:0.76rem;">${b.athletesCount || 0} atletas • ${b.matchesCount || 0} jogos</td>
            <td class="text-mono" style="font-size:0.75rem;">${b.sizeKb || 1} KB</td>
            <td>
              <div class="flex-row" style="gap:0.3rem;">
                <button type="button" class="btn btn-sm btn-cyan" data-srv-restore="${escapeHtml(b.filename)}">${window.JIPIcons?JIPIcons.svg('refresh',15):''} Restaurar</button>
                <button type="button" class="btn btn-sm btn-outline" data-srv-delete="${escapeHtml(b.filename)}" style="color:var(--danger);border-color:#FECACA;" title="Excluir do disco">${window.JIPIcons?JIPIcons.svg('trash',14):'Excluir'}</button>
              </div>
            </td>
          </tr>
        `).join('');

        tbody.querySelectorAll('[data-srv-restore]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const fname = btn.getAttribute('data-srv-restore');
            if (!confirm(`Restaurar o backup do servidor "${fname}"?\n\nO servidor e este navegador criarão automaticamente um ponto de segurança antes de sobrescrever os dados (senhas oficiais continuam protegidas).`)) return;
            await window.JIPDB.createLocalSnapshot(`[Auto] Antes de restaurar servidor (${fname})`, 'auto');
            const r = await apiFetch('/api/backups/restore', {
              method: 'POST',
              body: JSON.stringify({ filename: fname, mode: 'full' })
            });
            const d = r.data || {};
            if (!r.ok) return toast(d.error || 'Falha ao restaurar backup do servidor.', 'error');
            if (d.snapshot) {
              await window.JIPDB.replaceAllState(d.snapshot);
            } else {
              await window.JIPDB.pullFromServer();
            }
            toast(`Backup do servidor "${fname}" restaurado com sucesso!`, 'success');
            render();
          });
        });

        tbody.querySelectorAll('[data-srv-delete]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const fname = btn.getAttribute('data-srv-delete');
            if (!confirm(`Excluir permanentemente o arquivo "${fname}" de data/backups/?`)) return;
            const r = await apiFetch('/api/backups/delete', {
              method: 'POST',
              body: JSON.stringify({ filename: fname })
            });
            const d = r.data || {};
            if (!r.ok) return toast(d.error || 'Erro ao excluir arquivo do servidor.', 'error');
            toast(`Arquivo "${fname}" excluído do servidor.`, 'warn');
            await loadServerBackups(false);
          });
        });
      }
      if (showToast) toast(`Lista de backups do servidor atualizada (${list.length}).`, 'info');
    } catch (_) {
      statusChip.textContent = ' Servidor offline';
      if (btnSave) btnSave.disabled = true;
      if (noticeEl) {
        noticeEl.style.display = 'block';
        noticeEl.innerHTML = ' <strong>Servidor local não respondeu:</strong> não foi possível acessar <code>/api/backups/list</code>. Os backups locais (IndexedDB e download .JSON) continuam disponíveis.';
      }
      if (tableWrap) tableWrap.style.display = 'none';
    }
  }

  // Backup Completo Download (sanitizado + checksum + registro do último backup)
  document.getElementById('btnDownloadBackup').addEventListener('click', async () => {
    const sess = window.JIPAuth.getSession();
    const pkg = window.JIPDB.buildExportPackage('full', sess.name);
    const filename = `backup-completo-jip2027-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.json`;
    downloadFile(filename, JSON.stringify(pkg, null, 2));
    window.JIPDB.markLastBackupExport(filename);
    await window.JIPDB.addAuditLog(sess.name, sess.role, 'DOWNLOAD_BACKUP', `Gerou backup completo sanitizado (${filename}, checksum ${pkg.backupMeta.checksum}).`);
    toast('Backup completo baixado com selo de integridade (sem credenciais sensíveis)!', 'success');
    render();
  });

  // Exportar Somente Turmas, Atletas & Camisas
  document.getElementById('btnExportRostersOnly').addEventListener('click', async () => {
    const sess = window.JIPAuth.getSession();
    const pkg = window.JIPDB.buildExportPackage('rosters_only', sess.name);
    const filename = `backup-turmas-atletas-camisas-jip2027-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.json`;
    downloadFile(filename, JSON.stringify(pkg, null, 2));
    window.JIPDB.markLastBackupExport(filename);
    await window.JIPDB.addAuditLog(sess.name, sess.role, 'DOWNLOAD_ROSTERS_BACKUP', `Exportou somente Turmas, Atletas e Camisas (${filename}).`);
    toast('Backup de Turmas, Atletas & Camisas baixado!', 'success');
    render();
  });

  // Criar Ponto de Restauração (IndexedDB + Disco do Servidor se online)
  document.getElementById('btnCreateSnapshot').addEventListener('click', async () => {
    const defLabel = `Ponto Manual — ${new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`;
    const label = prompt('Nome do Ponto de Restauração (ex: "Fim do Dia 1 — 14/Set"):', defLabel);
    if (label === null) return;
    const cleanLabel = label.trim() || defLabel;
    const snap = await window.JIPDB.createLocalSnapshot(cleanLabel, 'manual');
    if (!snap) return toast('Não foi possível gravar o snapshot no IndexedDB.', 'error');

    let serverSavedMsg = '';
    if (!isStaticDemoSession()) {
      try {
        const r = await apiFetch('/api/backups/save', {
          method: 'POST',
          body: JSON.stringify({ label: cleanLabel, kind: 'manual', snapshot: window.JIPDB.getState() })
        });
        if (r.ok) serverSavedMsg = ' + salvo no disco do servidor';
      } catch (_) {}
    }

    const sess = window.JIPAuth.getSession();
    await window.JIPDB.addAuditLog(sess.name, sess.role, 'CREATE_SNAPSHOT', `Criou ponto de restauração "${cleanLabel}" (${snap.sizeKb} KB${serverSavedMsg}).`);
    toast(`Ponto "${cleanLabel}" criado (${snap.sizeKb} KB${serverSavedMsg})!`, 'success');
    render();
  });

  // Botões da seção de Servidor
  const btnRefreshSrv = document.getElementById('btnRefreshServerBackups');
  if (btnRefreshSrv) btnRefreshSrv.addEventListener('click', () => loadServerBackups(true));

  const btnSaveSrv = document.getElementById('btnSaveServerBackup');
  if (btnSaveSrv) {
    btnSaveSrv.addEventListener('click', async () => {
      const defLabel = `Servidor — ${new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`;
      const label = prompt('Rótulo do backup no disco do servidor (data/backups/):', defLabel);
      if (label === null) return;
      const cleanLabel = label.trim() || defLabel;
      const r = await apiFetch('/api/backups/save', {
        method: 'POST',
        body: JSON.stringify({ label: cleanLabel, kind: 'manual', snapshot: window.JIPDB.getState() })
      });
      const d = r.data || {};
      if (!r.ok) return toast(d.error || 'Erro ao gravar backup no servidor.', 'error');
      toast(`Backup salvo em data/backups/${d.backup.filename} (${d.backup.sizeKb} KB)!`, 'success');
      await loadServerBackups(false);
    });
  }

  // Prévia Comparativa (Atual × Arquivo) + Validação de Checksum
  function renderBackupPreview(file, parsed) {
    const box = document.getElementById('backupPreviewBox');
    const modeSel = document.getElementById('restoreModeSelect');
    const btnRestore = document.getElementById('btnRestoreBackup');
    if (!box || !modeSel || !btnRestore) return;

    if (!parsed) {
      box.style.display = 'none';
      box.innerHTML = '';
      btnRestore.disabled = true;
      return;
    }

    const cur = window.JIPDB.getState() || {};
    const curAthletes = Array.isArray(cur.athletes) ? cur.athletes.length : 0;
    const curMatches = Array.isArray(cur.matches) ? cur.matches.length : 0;
    const curFinalized = Array.isArray(cur.matches) ? cur.matches.filter((m) => m.status === 'finalizada').length : 0;
    const curJerseys = cur.teamProfiles ? Object.values(cur.teamProfiles).filter((t) => t && t.jerseyImage).length : 0;

    const hasAthletes = Array.isArray(parsed.athletes);
    const hasMatches = Array.isArray(parsed.matches);
    const fileAthletes = hasAthletes ? parsed.athletes.length : '—';
    const fileMatches = hasMatches ? parsed.matches.length : '—';
    const fileFinalized = hasMatches ? parsed.matches.filter((m) => m.status === 'finalizada').length : '—';
    const fileJerseys = parsed.teamProfiles ? Object.values(parsed.teamProfiles).filter((t) => t && t.jerseyImage).length : 0;

    // Verifica selo de integridade (checksum)
    const meta = parsed.backupMeta || null;
    loadedBackupChecksumMismatch = false;
    let integrityHtml = '<span class="chip" style="background:#FEF3C7;color:#92400E;"> Backup legado (sem checksum)</span>';
    if (meta && meta.checksum) {
      const expected = window.JIPDB.computeStateChecksum(parsed);
      if (expected === meta.checksum) {
        integrityHtml = '<span class="chip" style="background:#DCFCE7;color:#166534;"> Checksum válido</span>';
      } else {
        loadedBackupChecksumMismatch = true;
        integrityHtml = '<span class="chip" style="background:#FEE2E2;color:#991B1B;"> Checksum divergente (arquivo alterado)</span>';
      }
    }

    // Habilita apenas modos compatíveis com o arquivo carregado
    Array.from(modeSel.options).forEach((opt) => {
      if (opt.value === 'full') opt.disabled = !(hasAthletes && hasMatches);
      if (opt.value === 'results_only') opt.disabled = !hasMatches;
      if (opt.value === 'rosters_only') opt.disabled = !hasAthletes;
    });
    if (meta && meta.mode === 'rosters_only' && hasAthletes) {
      modeSel.value = 'rosters_only';
    } else if (hasAthletes && hasMatches) {
      modeSel.value = 'full';
    } else if (hasMatches) {
      modeSel.value = 'results_only';
    } else if (hasAthletes) {
      modeSel.value = 'rosters_only';
    }

    box.style.display = 'block';
    box.innerHTML = `
      <div class="flex-between mb-1" style="gap:0.4rem;flex-wrap:wrap;">
        <strong style="color:var(--navy-900);">${window.JIPIcons?JIPIcons.svg('file',15):''} ${escapeHtml(file.name)}</strong>
        ${integrityHtml}
      </div>
      ${meta && meta.exportedAt ? `<div class="text-muted mb-1" style="font-size:0.71rem;">Exportado em ${escapeHtml(formatShortDateTime(meta.exportedAt))}${meta.exportedBy ? ` por ${escapeHtml(meta.exportedBy)}` : ''}</div>` : ''}
      <table class="table-compact" style="margin-top:0.35rem;font-size:0.74rem;">
        <thead><tr><th>Indicador</th><th>Base Atual</th><th>Arquivo</th></tr></thead>
        <tbody>
          <tr><td>Atletas</td><td>${curAthletes}</td><td><strong>${fileAthletes}</strong></td></tr>
          <tr><td>Partidas</td><td>${curMatches}</td><td><strong>${fileMatches}</strong></td></tr>
          <tr><td>Jogos Finalizados</td><td>${curFinalized}</td><td><strong>${fileFinalized}</strong></td></tr>
          <tr><td>Camisas c/ Foto</td><td>${curJerseys}</td><td><strong>${fileJerseys}</strong></td></tr>
        </tbody>
      </table>
    `;
    btnRestore.disabled = false;
  }

  // Restore Backup — Leitura e Validação
  document.getElementById('restoreBackupInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) {
      loadedBackupObj = null;
      loadedBackupFileName = '';
      renderBackupPreview(null, null);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        const hasAthletes = Array.isArray(parsed.athletes);
        const hasMatches = Array.isArray(parsed.matches);
        if (!hasAthletes && !hasMatches) {
          loadedBackupObj = null;
          loadedBackupFileName = '';
          renderBackupPreview(null, null);
          return toast('Arquivo não contém estrutura válida de turmas ou partidas do JIP 2027.', 'error');
        }
        loadedBackupObj = parsed;
        loadedBackupFileName = file.name;
        renderBackupPreview(file, parsed);
        toast(`Arquivo ${file.name} analisado! Revise a prévia e clique em Restaurar.`, 'info');
      } catch (err) {
        loadedBackupObj = null;
        loadedBackupFileName = '';
        renderBackupPreview(null, null);
        toast('Erro ao ler JSON: ' + err.message, 'error');
      }
    };
    reader.readAsText(file);
  });

  document.getElementById('btnRestoreBackup').addEventListener('click', async () => {
    if (!loadedBackupObj) return toast('Selecione um arquivo de backup JSON válido primeiro.', 'warn');
    const modeSel = document.getElementById('restoreModeSelect');
    const mode = modeSel ? modeSel.value : 'full';
    const modeLabels = {
      full: 'Base Esportiva Completa',
      results_only: 'Somente Partidas, Placares, Pódios & Gincana',
      rosters_only: 'Somente Turmas, Atletas & Camisas'
    };
    const warnMismatch = loadedBackupChecksumMismatch
      ? '\n\n ALERTA DE INTEGRIDADE: o checksum deste arquivo NÃO confere — ele pode ter sido editado manualmente ou corrompido!'
      : '';
    if (!confirm(`Confirmar restauração no modo "${modeLabels[mode] || mode}"?\n\n• Um snapshot automático de segurança será salvo antes de aplicar.\n• Senhas oficiais no servidor permanecem protegidas.${warnMismatch}`)) return;

    try {
      await window.JIPDB.createLocalSnapshot(`[Auto] Antes de restaurar (${loadedBackupFileName || 'JSON'})`, 'auto');
      await window.JIPDB.applySelectiveRestore(loadedBackupObj, mode);
      const sess = window.JIPAuth.getSession();
      await window.JIPDB.addAuditLog(sess.name, sess.role, 'RESTORE_BACKUP', `Restaurou backup "${loadedBackupFileName || 'JSON'}" no modo ${mode}.`);
      toast(`Backup restaurado (${modeLabels[mode] || mode}) com sucesso!`, 'success');
      loadedBackupObj = null;
      loadedBackupFileName = '';
      const fileInp = document.getElementById('restoreBackupInput');
      if (fileInp) fileInp.value = '';
      renderBackupPreview(null, null);
      render();
    } catch (err) {
      toast('Falha ao restaurar: ' + (err.message || err), 'error');
    }
  });

  // Reset de Resultados mantendo Turmas e Alunos (com trava digitada ZERAR + auto-snapshot)
  document.getElementById('btnResetResults').addEventListener('click', async () => {
    const typed = prompt(' TRAVA DE SEGURANÇA\n\nIsso zerará todos os placares, cartões, acréscimos, pênaltis, súmulas e pódios (mantendo as 19 turmas, atletas e camisas intactos).\nUm snapshot automático será salvo antes.\n\nPara confirmar, digite exatamente: ZERAR');
    if (typed === null) return;
    if (typed.trim().toUpperCase() !== 'ZERAR') {
      return toast('Confirmação cancelada: você precisa digitar ZERAR.', 'warn');
    }
    await window.JIPDB.createLocalSnapshot('[Auto] Antes de zerar placares', 'auto');
    await window.JIPDB.resetResultsOnly();
    const sess = window.JIPAuth.getSession();
    await window.JIPDB.addAuditLog(sess.name, sess.role, 'RESET_RESULTS', 'Redefiniu placares e súmulas (com snapshot automático pré-reset) preservando turmas, atletas e camisas.');
    toast('Placares e súmulas redefinidos! Um snapshot automático de segurança foi salvo.', 'warn');
    render();
  });

  // Restaurar Base Completa de Simulação JIP 2027 (com trava digitada SIMULACAO + auto-snapshot)
  document.getElementById('btnReloadSimulation').addEventListener('click', async () => {
    const typed = prompt(' TRAVA DE SEGURANÇA\n\nRestaurar a base completa de simulação do JIP 2027 (19 Seleções Olímpicas, 380 atletas, 6 locais, 9 contas RBAC, 124 partidas, cartões, suspensões e pódios)?\nUm snapshot automático do estado atual será salvo antes.\n\nPara confirmar, digite exatamente: SIMULACAO');
    if (typed === null) return;
    const norm = typed.trim().toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (norm !== 'SIMULACAO') {
      return toast('Confirmação cancelada: você precisa digitar SIMULACAO.', 'warn');
    }
    await window.JIPDB.createLocalSnapshot('[Auto] Antes de restaurar simulação', 'auto');
    const fresh = window.JIPSeed.createInitialDataset();
    await window.JIPDB.replaceAllState(fresh);
    const sess = window.JIPAuth.getSession();
    await window.JIPDB.addAuditLog(sess.name, sess.role, 'RELOAD_SIMULATION', 'Restaurou base completa de simulação JIP 2027 (124 partidas, 19 Seleções Olímpicas).');
    toast('Base completa de simulação JIP 2027 restaurada (snapshot automático salvo)!', 'success');
    render();
  });

  // Reset Completo do Sistema (Apagar Tudo: alunos, turmas/times, camisas, esportes, locais, jogos, pódios, Gincana)
  document.getElementById('btnFactoryResetAll').addEventListener('click', async () => {
    const typed = prompt(
      ' RESET COMPLETO DO SISTEMA (BASE 100% ZERADA)\n\n' +
      'Isso APAGARÁ TODAS as informações do banco de dados:\n' +
      '• Todos os alunos e convocações\n' +
      '• Todas as turmas, times e camisas\n' +
      '• Todos os esportes / modalidades e competições\n' +
      '• Todos os locais / quadras\n' +
      '• Todas as partidas, súmulas, cartões, pódios e Gincana\n\n' +
      'Apenas suas contas de acesso (operadores) permanecem preservadas.\n' +
      'Um snapshot automático de segurança será gravado antes de apagar.\n\n' +
      'Para confirmar, digite exatamente: APAGAR TUDO'
    );
    if (typed === null) return;
    if (typed.trim().toUpperCase() !== 'APAGAR TUDO') {
      return toast('Reset cancelado: você precisa digitar exatamente APAGAR TUDO.', 'warn');
    }

    const sess = window.JIPAuth.getSession();
    // Cria snapshot de segurança local + no disco do servidor (se online) antes de zerar
    await window.JIPDB.createLocalSnapshot('[Auto] Antes do Reset Completo (Apagar Tudo)', 'auto');
    if (!isStaticDemoSession()) {
      try {
        await apiFetch('/api/backups/save', {
          method: 'POST',
          body: JSON.stringify({
            label: 'Auto pre-reset-completo',
            kind: 'auto',
            snapshot: window.JIPDB.getState()
          })
        });
      } catch (_) {}
    }

    await window.JIPDB.factoryResetAll(sess.name, sess.role);
    toast('Reset completo concluído! Base 100% zerada (snapshot de segurança salvo).', 'warn');
    render();
  });

  // Adicionar Suspensão Manual (abre modal inteligente com busca por nomes similares)
  document.getElementById('btnAddSuspension').addEventListener('click', openAddSuspModal);

  // Adicionar Operador RBAC (abre modal com perfis predefinidos e seleção de categorias)
  document.getElementById('btnAddUser').addEventListener('click', () => openUserModal(null));

  // Configuração do Assistente IA Híbrido (Offline / Proxy Servidor / Gemini API Direto)
  let serverAiAvailable = false;
  let serverAiHasKey = false;

  async function loadAiConfigForm() {
    const modeSel = document.getElementById('aiModeToggle');
    const modelSel = document.getElementById('aiGeminiModel');
    const keyInp = document.getElementById('aiGeminiKey');
    const keyLabel = document.getElementById('aiGeminiKeyLabel');
    const chip = document.getElementById('aiCfgStatusChip');
    if (!modeSel) return;

    serverAiAvailable = false;
    serverAiHasKey = false;

    if (!isStaticDemoSession()) {
      try {
        const res = await apiFetch('/api/ai/config');
        if (res.ok) {
          const srv = res.data || {};
          serverAiAvailable = true;
          serverAiHasKey = Boolean(srv.hasKey);
          modeSel.value = srv.enabled && srv.hasKey ? 'hybrid' : 'offline';
          modelSel.value = srv.model || 'gemini-4-hydrogen';
          keyInp.value = '';
          keyInp.placeholder = srv.hasKey ? ' Chave salva no servidor (deixe vazio p/ manter)' : 'AIza... (será salva em data/jip2027-ai.json)';
          if (keyLabel) keyLabel.textContent = 'Chave Gemini API (Servidor — toda a equipe)';
          if (chip) {
            chip.textContent = srv.enabled && srv.hasKey ? ` Gemini Servidor (${srv.model})` : ' Modo Local Offline';
          }
          return;
        }
      } catch (_) {}
    }

    let cfg = { enabled: false, apiKey: '', model: 'gemini-4-hydrogen' };
    try {
      const raw = sessionStorage.getItem('jip2027_gemini_cfg_v1') || localStorage.getItem('jip2027_gemini_cfg_v1');
      if (raw) cfg = { ...cfg, ...JSON.parse(raw) };
    } catch (_) {}
    modeSel.value = cfg.enabled && cfg.apiKey ? 'hybrid' : 'offline';
    modelSel.value = cfg.model || 'gemini-4-hydrogen';
    keyInp.value = cfg.apiKey || '';
    keyInp.placeholder = 'AIza... (salva apenas nesta sessão)';
    if (keyLabel) keyLabel.textContent = 'Chave Gemini API (sessão atual)';
    if (chip) {
      chip.textContent = cfg.enabled && cfg.apiKey ? ` Gemini (${cfg.model})` : ' Modo Local Offline';
    }
  }
  loadAiConfigForm();

  const btnSaveAi = document.getElementById('btnSaveAiCfg');
  if (btnSaveAi) {
    btnSaveAi.addEventListener('click', async () => {
      const enabled = document.getElementById('aiModeToggle').value === 'hybrid';
      const model = document.getElementById('aiGeminiModel').value;
      const apiKey = document.getElementById('aiGeminiKey').value.trim();

      if (serverAiAvailable) {
        if (enabled && !apiKey && !serverAiHasKey) {
          return toast('Informe sua chave da Gemini API (AIza...) para ativar no servidor.', 'warn');
        }
        try {
          const r = await apiFetch('/api/ai/config', {
            method: 'POST',
            body: JSON.stringify({ enabled, model, apiKey })
          });
          const d = r.data || {};
          if (!r.ok) return toast(d.error || 'Erro ao salvar configuração Gemini no servidor.', 'error');
          if (window.JIPAssistant && window.JIPAssistant.refreshServerAiStatus) {
            await window.JIPAssistant.refreshServerAiStatus();
          }
          await loadAiConfigForm();
          toast(d.enabled ? ` Poli conectada ao Gemini (${d.model}) no servidor para toda a equipe!` : 'Poli configurada em Modo Local 100% Offline!', 'success');
        } catch (err) {
          toast('Erro ao salvar no servidor: ' + err.message, 'error');
        }
        return;
      }

      if (enabled && !apiKey) {
        return toast('Informe sua chave da Gemini API para ativar o Modo Gemini.', 'warn');
      }
      const saved = { enabled: enabled && Boolean(apiKey), model, apiKey };
      if (window.JIPAssistant && window.JIPAssistant.saveGeminiConfig) {
        window.JIPAssistant.saveGeminiConfig(saved);
      } else {
        try {
          if (saved.apiKey) sessionStorage.setItem('jip2027_gemini_cfg_v1', JSON.stringify(saved));
          else sessionStorage.removeItem('jip2027_gemini_cfg_v1');
          localStorage.removeItem('jip2027_gemini_cfg_v1');
        } catch (_) {}
      }
      await loadAiConfigForm();
      toast(saved.enabled ? ` Poli conectada ao Gemini (${model}) neste navegador!` : 'Poli configurada em Modo Local 100% Offline!', 'success');
    });
  }

  const btnTestAi = document.getElementById('btnTestAiCfg');
  if (btnTestAi) {
    btnTestAi.addEventListener('click', async () => {
      const apiKey = document.getElementById('aiGeminiKey').value.trim();
      const model = document.getElementById('aiGeminiModel').value;
      if (!apiKey && !(serverAiAvailable && serverAiHasKey)) {
        return toast('Informe a chave Gemini API (AIza...) para testar a conexão.', 'warn');
      }
      btnTestAi.disabled = true;
      btnTestAi.textContent = ' Testando...';
      try {
        let reply = '';
        if (serverAiAvailable) {
          const r = await apiFetch('/api/ai/chat', {
            method: 'POST',
            body: JSON.stringify({
              input: 'Responda em 1 frase curta em português confirmando que a conexão Gemini do Sistema JIP 2027 está ativa.',
              model,
              testApiKey: apiKey || ''
            })
          });
          const d = r.data || {};
          if (!r.ok || !d.ok) throw new Error(d.error || `HTTP ${r.status}`);
          reply = d.text || 'Conectado!';
        } else {
          if (!window.JIPAssistant || !window.JIPAssistant.testGeminiConnection) {
            throw new Error('Assistente ainda carregando, tente em 1 segundo.');
          }
          reply = await window.JIPAssistant.testGeminiConnection(apiKey, model);
        }
        toast(` Gemini conectado: ${reply.slice(0, 100)}`, 'success');
      } catch (err) {
        toast(`Falha na conexão Gemini: ${err.message}`, 'error');
      } finally {
        btnTestAi.disabled = false;
        btnTestAi.textContent = ' Testar Conexão Gemini';
      }
    });
  }

  const btnClearAi = document.getElementById('btnClearAiKey');
  if (btnClearAi) {
    btnClearAi.addEventListener('click', async () => {
      sessionStorage.removeItem('jip2027_gemini_cfg_v1');
      localStorage.removeItem('jip2027_gemini_cfg_v1');
      if (serverAiAvailable) {
        try {
          await apiFetch('/api/ai/config', { method: 'POST', body: JSON.stringify({ clearKey: true }) });
        } catch (_) {}
      }
      if (window.JIPAssistant && window.JIPAssistant.saveGeminiConfig) {
        window.JIPAssistant.saveGeminiConfig({ enabled: false, apiKey: '', model: 'gemini-4-hydrogen' });
      }
      if (window.JIPAssistant && window.JIPAssistant.refreshServerAiStatus) {
        await window.JIPAssistant.refreshServerAiStatus();
      }
      await loadAiConfigForm();
      toast('Chave removida. Assistente operando em Modo Local 100% Offline.', 'info');
    });
  }

  document.getElementById('adminMatchSearch').addEventListener('input', render);
  document.getElementById('adminMatchStatus').addEventListener('change', render);

  window.JIPDB.subscribe(() => render());
  render();
})();
