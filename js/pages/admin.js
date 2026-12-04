/**
 * Tela 9: Área Administrativa (admin.html) — Exclusivo Administrador Master
 */
(async function () {
  'use strict';

  const boot = await window.JIPAuth.bootPage({ pageFile: 'admin.html', requiredPerm: 'view_admin' });
  if (!boot.allowed) return;

  const { escapeHtml, toast, downloadFile, ACCESS_CATEGORIES, ROLE_PRESETS, getUserCategories, apiFetch } = window.JIPAuth;
  const { getAthleteSuspensionStatus, sanitizeHexColor, sanitizeImageDataUrl } = window.JIPRules;

  function generateProvisionalPassword() {
    const digits = String(Math.floor(1000 + Math.random() * 9000));
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const suf = letters[Math.floor(Math.random() * letters.length)] + letters[Math.floor(Math.random() * letters.length)];
    return `JIP-${digits}-${suf}`;
  }

  let loadedBackupObj = null;
  let modalSelectedRole = 'arbitro';
  const VALID_ADMIN_TABS = ['operacao', 'auditoria', 'manutencao'];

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
            <div style="font-weight:800;font-size:0.86rem;color:var(--navy-900);">${cat.icon} ${escapeHtml(cat.label)}</div>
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
      document.getElementById('rbacModalTitle').textContent = 'Novo Operador RBAC';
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
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(`Acesso JIP 2027\nE-mail: ${email}\nSenha provisória (troca obrigatória no 1º login): ${provPass}`).catch(() => {});
      }
      toast(`Operador ${name} salvo! Senha provisória (${provPass}) copiada — troca obrigatória no 1º acesso.`, 'success');
    } else {
      toast(`Acessos de ${name} atualizados com sucesso!`, 'success');
    }
  });

  function render() {
    const state = window.JIPDB.getState();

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
                : `<button type="button" class="btn btn-xs btn-success" data-serve-susp="${escapeHtml(r.ath.id)}" title="Marcar 1 jogo de suspensão como cumprido">✓ Cumprida</button>`}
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
        ? '<span class="chip chip-sched" style="font-size:0.66rem;" title="Troca obrigatória de senha provisória no próximo login">⏳ 1º Acesso</span>'
        : '<span class="chip chip-done" style="font-size:0.66rem;" title="Senha pessoal criptografada definida pelo próprio usuário">✓ Senha Pessoal</span>';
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
            <button type="button" class="btn btn-xs btn-outline" data-edit-user="${escapeHtml(u.id)}" title="Editar acessos">✏️ Acessos</button>
            <button type="button" class="btn btn-xs btn-warning" data-reset-pass="${escapeHtml(u.id)}" title="Gerar nova senha provisória (troca obrigatória no 1º login)">🔑 Senha</button>
            ${!isSoleMaster && u.id !== 'usr_master'
              ? `<button type="button" class="btn btn-xs btn-danger" data-del-user="${escapeHtml(u.id)}" title="Remover operador">🗑️</button>`
              : '<span class="text-muted" style="font-size:0.7rem;margin-left:0.2rem;" title="Conta protegida">🔒</span>'}
          </td>
        </tr>
      `;
    }).join('');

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
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(`Nova senha provisória JIP 2027 (${target.email}): ${chosen.trim()} — troca obrigatória no 1º acesso.`).catch(() => {});
        }
        await window.JIPDB.pullFromServer();
        toast(`Senha provisória (${chosen.trim()}) gerada e copiada para ${target.name}!`, 'success');
        render();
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
          ${m.status === 'finalizada' ? `<button type="button" class="btn btn-xs btn-warning" data-reopen="${escapeHtml(m.id)}" title="Reabrir súmula">🔓</button>` : ''}
          <button type="button" class="btn btn-xs btn-outline" data-assign-ref="${escapeHtml(m.id)}">👤 Árbitro</button>
          <button type="button" class="btn btn-xs btn-danger" data-del-match="${escapeHtml(m.id)}" title="Excluir partida">🗑️</button>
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
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-assign-ref');
        const m = state.matches.find((x) => x.id === id);
        if (!m) return;
        const name = prompt(`Designar árbitro principal para ${id} (nome ou e-mail do operador):`, m.referee || '');
        if (!name || !name.trim()) return;
        const qRef = name.trim().toLowerCase();
        const foundUser = (state.users || []).find((u) => u.name.toLowerCase() === qRef || u.email.toLowerCase() === qRef);
        m.referee = foundUser ? foundUser.name : name.trim();
        m.refereeId = foundUser ? foundUser.id : '';
        m.refereeEmail = foundUser ? foundUser.email : '';
        const sess = window.JIPAuth.getSession();
        await window.JIPDB.addAuditLog(sess.name, sess.role, 'ASSIGN_REFEREE', `Designou ${m.referee} para ${id}.`);
        toast('Árbitro atualizado!', 'success');
        render();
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
  }

  // Backup Download (sanitizado — nunca inclui senhas ou hashes)
  document.getElementById('btnDownloadBackup').addEventListener('click', async () => {
    const state = JSON.parse(JSON.stringify(window.JIPDB.getState()));
    if (window.JIPDB.stripSensitiveUserFields) window.JIPDB.stripSensitiveUserFields(state);
    const filename = `backup-completo-jip2027-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.json`;
    downloadFile(filename, JSON.stringify(state, null, 2));
    const sess = window.JIPAuth.getSession();
    await window.JIPDB.addAuditLog(sess.name, sess.role, 'DOWNLOAD_BACKUP', `Gerou backup completo sanitizado (${filename}).`);
    toast('Backup completo do torneio baixado (sem credenciais sensíveis)!', 'success');
    render();
  });

  // Restore Backup
  document.getElementById('restoreBackupInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!parsed.athletes || !parsed.matches) {
          loadedBackupObj = null;
          return toast('Arquivo não parece ser um backup completo válido do JIP 2027.', 'error');
        }
        loadedBackupObj = parsed;
        toast(`Backup ${file.name} validado (${parsed.athletes.length} atletas, ${parsed.matches.length} partidas). Clique em Restaurar.`, 'info');
      } catch (err) {
        loadedBackupObj = null;
        toast('Erro ao ler JSON: ' + err.message, 'error');
      }
    };
    reader.readAsText(file);
  });

  document.getElementById('btnRestoreBackup').addEventListener('click', async () => {
    if (!loadedBackupObj) return toast('Selecione um arquivo de backup JSON válido primeiro.', 'warn');
    if (!confirm('Restaurar este backup substituirá os dados esportivos atuais no IndexedDB e no servidor (senhas oficiais no servidor permanecem protegidas). Confirmar?')) return;
    if (loadedBackupObj.teamProfiles && typeof loadedBackupObj.teamProfiles === 'object') {
      Object.values(loadedBackupObj.teamProfiles).forEach((tp) => {
        if (!tp) return;
        tp.primaryColor = sanitizeHexColor(tp.primaryColor, '#1D4ED8');
        tp.accentColor = sanitizeHexColor(tp.accentColor, '#FFFFFF');
        tp.jerseyImage = sanitizeImageDataUrl(tp.jerseyImage);
      });
    }
    if (window.JIPDB.stripSensitiveUserFields) window.JIPDB.stripSensitiveUserFields(loadedBackupObj);
    await window.JIPDB.replaceAllState(loadedBackupObj);
    const sess = window.JIPAuth.getSession();
    await window.JIPDB.addAuditLog(sess.name, sess.role, 'RESTORE_BACKUP', 'Restaurou backup completo do torneio via JSON.');
    toast('Backup restaurado com sucesso!', 'success');
    loadedBackupObj = null;
    render();
  });

  // Reset de Resultados mantendo Turmas e Alunos
  document.getElementById('btnResetResults').addEventListener('click', async () => {
    if (!confirm('ATENÇÃO: Isso zerará todos os placares, cartões, súmulas e pódios, mantendo as 19 turmas e todos os atletas intactos. Confirmar?')) return;
    await window.JIPDB.resetResultsOnly();
    const sess = window.JIPAuth.getSession();
    await window.JIPDB.addAuditLog(sess.name, sess.role, 'RESET_RESULTS', 'Redefiniu placares e súmulas preservando turmas e atletas.');
    toast('Placares e súmulas redefinidos! Base de turmas e alunos preservada.', 'warn');
    render();
  });

  // Restaurar Base Completa de Simulação JIP 2027
  document.getElementById('btnReloadSimulation').addEventListener('click', async () => {
    if (!confirm('Restaurar a base completa de simulação do JIP 2027 (19 turmas, 380 atletas, 6 locais, 9 contas RBAC, 46 partidas, cartões, suspensões e pódios)?')) return;
    const fresh = window.JIPSeed.createInitialDataset();
    await window.JIPDB.replaceAllState(fresh);
    toast('Base completa de simulação JIP 2027 restaurada com sucesso!', 'success');
    render();
  });

  // Adicionar Suspensão Manual
  document.getElementById('btnAddSuspension').addEventListener('click', async () => {
    const state = window.JIPDB.getState();
    const query = prompt('Digite parte do nome do aluno para suspender:');
    if (!query || !query.trim()) return;
    const found = (state.athletes || []).find((a) => a.fullName.toLowerCase().includes(query.trim().toLowerCase()));
    if (!found) return toast('Atleta não encontrado na base.', 'error');
    const reason = prompt(`Motivo da suspensão para ${found.fullName} (${found.className}):`, 'Decisão disciplinar da Comissão (Art. 33º)');
    if (!reason) return;

    state.suspensions = state.suspensions || [];
    state.suspensions.push({ athleteId: found.id, reason: reason.trim(), active: true, createdAt: new Date().toISOString() });
    const sess = window.JIPAuth.getSession();
    await window.JIPDB.addAuditLog(sess.name, sess.role, 'ADD_SUSPENSION', `Suspendeu manualmente ${found.fullName} (${found.className}): ${reason.trim()}`);
    toast(`${found.fullName} bloqueado automaticamente no checklist pré-jogo!`, 'warn');
    render();
  });

  // Adicionar Operador RBAC (abre modal com perfis predefinidos e seleção de categorias)
  document.getElementById('btnAddUser').addEventListener('click', () => openUserModal(null));

  // Configuração do Assistente IA Híbrido (Offline / Gemini API)
  function loadAiConfigForm() {
    const modeSel = document.getElementById('aiModeToggle');
    const modelSel = document.getElementById('aiGeminiModel');
    const keyInp = document.getElementById('aiGeminiKey');
    const chip = document.getElementById('aiCfgStatusChip');
    if (!modeSel) return;
    let cfg = { enabled: false, apiKey: '', model: 'gemini-4-hydrogen' };
    try {
      const raw = localStorage.getItem('jip2027_gemini_cfg_v1');
      if (raw) cfg = { ...cfg, ...JSON.parse(raw) };
    } catch (_) {}
    modeSel.value = cfg.enabled && cfg.apiKey ? 'hybrid' : 'offline';
    modelSel.value = cfg.model || 'gemini-4-hydrogen';
    keyInp.value = cfg.apiKey || '';
    if (chip) {
      chip.textContent = cfg.enabled && cfg.apiKey ? `✨ Híbrido (${cfg.model})` : '⚡ Modo Local Offline';
    }
  }
  loadAiConfigForm();

  const btnSaveAi = document.getElementById('btnSaveAiCfg');
  if (btnSaveAi) {
    btnSaveAi.addEventListener('click', () => {
      const enabled = document.getElementById('aiModeToggle').value === 'hybrid';
      const model = document.getElementById('aiGeminiModel').value;
      const apiKey = document.getElementById('aiGeminiKey').value.trim();
      if (enabled && !apiKey) {
        return toast('Informe sua chave da Gemini API para ativar o Modo Híbrido.', 'warn');
      }
      const saved = { enabled: enabled && Boolean(apiKey), model, apiKey };
      if (window.JIPAssistant && window.JIPAssistant.saveGeminiConfig) {
        window.JIPAssistant.saveGeminiConfig(saved);
      } else {
        localStorage.setItem('jip2027_gemini_cfg_v1', JSON.stringify(saved));
      }
      loadAiConfigForm();
      toast(saved.enabled ? `Assistente IA configurado em Modo Híbrido (${model})!` : 'Assistente IA configurado em Modo Local 100% Offline!', 'success');
    });
  }

  const btnTestAi = document.getElementById('btnTestAiCfg');
  if (btnTestAi) {
    btnTestAi.addEventListener('click', async () => {
      const apiKey = document.getElementById('aiGeminiKey').value.trim();
      const model = document.getElementById('aiGeminiModel').value;
      if (!apiKey) return toast('Informe a chave Gemini API para testar a conexão.', 'warn');
      if (!window.JIPAssistant || !window.JIPAssistant.testGeminiConnection) {
        return toast('Assistente ainda carregando, tente novamente em 1 segundo.', 'info');
      }
      btnTestAi.disabled = true;
      btnTestAi.textContent = '⏳ Testando...';
      try {
        const reply = await window.JIPAssistant.testGeminiConnection(apiKey, model);
        toast(`✅ Gemini conectado: ${reply.slice(0, 90)}`, 'success');
      } catch (err) {
        toast(`Falha na conexão Gemini: ${err.message}`, 'error');
      } finally {
        btnTestAi.disabled = false;
        btnTestAi.textContent = '🔌 Testar Conexão Gemini';
      }
    });
  }

  const btnClearAi = document.getElementById('btnClearAiKey');
  if (btnClearAi) {
    btnClearAi.addEventListener('click', () => {
      localStorage.removeItem('jip2027_gemini_cfg_v1');
      if (window.JIPAssistant && window.JIPAssistant.saveGeminiConfig) {
        window.JIPAssistant.saveGeminiConfig({ enabled: false, apiKey: '', model: 'gemini-4-hydrogen' });
      }
      loadAiConfigForm();
      toast('Chave removida. Assistente operando em Modo Local 100% Offline.', 'info');
    });
  }

  document.getElementById('adminMatchSearch').addEventListener('input', render);
  document.getElementById('adminMatchStatus').addEventListener('change', render);

  window.JIPDB.subscribe(() => render());
  render();
})();
