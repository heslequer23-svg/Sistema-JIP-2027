/**
 * ============================================================================
 * SISTEMA JIP 2027 — AUTENTICAÇÃO SEGURA, RBAC (3 NÍVEIS) E MINHA CONTA
 * ============================================================================
 * - Sessão autenticada via token emitido pelo servidor (armazenado em sessionStorage)
 * - Troca obrigatória de senha provisória no 1º login (login.html)
 * - Modal "Minha Conta" na barra superior para o próprio operador alterar senha e sair
 * - Timeout automático de inatividade (60 min) para tablets compartilhados
 * - Zero senhas expostas no cliente e zero botões de login de demonstração
 */
(function (window) {
  'use strict';

  const SESSION_KEY = 'jip2027_session_v2';
  const TOKEN_KEY = 'jip2027_token_v1';
  const LAST_ACTIVE_KEY = 'jip2027_last_active_v1';
  const STATIC_AUTH_KEY = 'jip2027_static_auth_v1';
  const IDLE_LIMIT_MS = 60 * 60 * 1000; // 60 minutos

  // Hashes SHA-256 com salt para modo estático (GitHub Pages HTTPS — zero senhas em texto puro)
  const STATIC_DEFAULT_HASHES = {
    master: 'ghp$m7a9c2e4$2cf5d23642ad9933ca2bebb60c2f620a6b918395a0021658b77cd16cb309c823',
    coord: 'ghp$c3b8d1f5$e76106464946a80b73326af0c43e43065058a34fe3738b3e59d08abe80618bc7',
    arbitro: 'ghp$a5e2f9b1$7f6ae5752e74de3cd809eb1b6948f72848c8a0961ca5dc72965c680235c14a59'
  };

  let backendModePromise = null;
  const staticLoginAttempts = new Map();

  async function hasBackendServer() {
    if (window.location.protocol === 'file:') return false;
    if (!backendModePromise) {
      backendModePromise = fetch('/api/health', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => Boolean(d && d.ok))
        .catch(() => false);
    }
    return backendModePromise;
  }

  function randomHex(numBytes = 8) {
    const arr = new Uint8Array(numBytes);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(arr);
    } else {
      for (let i = 0; i < numBytes; i++) arr[i] = Math.floor(Math.random() * 256);
    }
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function hashStaticPassword(password, salt = '') {
    const s = salt || randomHex(16);
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error('Web Crypto API indisponível neste contexto para derivação segura de senha.');
    }
    const enc = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey(
      'raw',
      enc.encode(String(password)),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );
    const bits = await window.crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: enc.encode(`jip2027-ghp:${s}`), iterations: 100000, hash: 'SHA-256' },
      keyMaterial,
      256
    );
    const hex = Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, '0')).join('');
    return `ghp2$${s}$${hex}`;
  }

  async function hashLegacyGhpSha256(password, salt) {
    if (!window.crypto || !window.crypto.subtle) return '';
    const enc = new TextEncoder().encode(`jip2027-ghp:${salt}:${password}`);
    const buf = await window.crypto.subtle.digest('SHA-256', enc);
    const hex = Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
    return `ghp$${salt}$${hex}`;
  }

  function constantTimeEqualStr(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }

  async function verifyStaticPassword(password, storedHash) {
    if (!storedHash || typeof storedHash !== 'string') return false;
    const parts = storedHash.split('$');
    if (parts.length !== 3) return false;
    if (parts[0] === 'ghp2') {
      const expected = await hashStaticPassword(password, parts[1]);
      return constantTimeEqualStr(expected, storedHash);
    }
    if (parts[0] === 'ghp') {
      const expected = await hashLegacyGhpSha256(password, parts[1]);
      return constantTimeEqualStr(expected, storedHash);
    }
    return false;
  }

  function loadStaticAuthUsers() {
    try {
      const raw = localStorage.getItem(STATIC_AUTH_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) {}

    const base = window.JIPSeed ? window.JIPSeed.createInitialDataset().users : [];
    const seeded = base.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      roleLabel: u.roleLabel,
      categories: getUserCategories(u),
      mustChangePassword: Boolean(u.mustChangePassword),
      passHash: STATIC_DEFAULT_HASHES[u.role] || STATIC_DEFAULT_HASHES.arbitro
    }));
    try { localStorage.setItem(STATIC_AUTH_KEY, JSON.stringify(seeded)); } catch (_) {}
    return seeded;
  }

  function saveStaticAuthUsers(list) {
    try { localStorage.setItem(STATIC_AUTH_KEY, JSON.stringify(list)); } catch (_) {}
    const st = window.JIPDB && window.JIPDB.getState ? window.JIPDB.getState() : null;
    if (st) {
      st.users = list.map((u) => {
        const clean = { ...u };
        delete clean.passHash;
        return clean;
      });
      if (window.JIPDB.saveState) window.JIPDB.saveState('STATIC_USERS_SYNC');
    }
  }

  function toSafeStaticUser(u) {
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      roleLabel: u.roleLabel,
      categories: getUserCategories(u),
      mustChangePassword: Boolean(u.mustChangePassword)
    };
  }

  // Remove chaves legadas de sessão em localStorage (migração de segurança)
  try {
    localStorage.removeItem('jip2027_session_v1');
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(TOKEN_KEY);
  } catch (_) {}

  const ACCESS_CATEGORIES = [
    {
      id: 'hub_consulta',
      icon: 'home',
      label: 'Início, Súmulas, Regulamento & Telão',
      desc: 'Hub operacional, regulamento oficial completo, súmulas A4 e Modo Telão',
      perms: ['view_hub', 'view_sumulas', 'view_telao']
    },
    {
      id: 'times',
      icon: 'users',
      label: 'Times, Camisas & Convocação',
      desc: 'Consultar/editar elencos, identidade visual das 19 turmas e convocações',
      perms: ['view_times', 'edit_times']
    },
    {
      id: 'calendario',
      icon: 'calendar',
      label: 'Calendário & Quadras',
      desc: 'Visualizar grade semanal e remanejar jogos arrastar/soltar',
      perms: ['view_calendario', 'schedule_drag']
    },
    {
      id: 'chaveamento',
      icon: 'trophy',
      label: 'Chaveamento & Placares',
      desc: 'Gerir competições, grupos, Art. 13º, Art. 21º e placar rápido',
      perms: ['view_chaveamento', 'edit_brackets']
    },
    {
      id: 'classificacao',
      icon: 'medal_gold',
      label: 'Classificação & Gincana',
      desc: 'Ranking geral, Gincana Solidária, pódios e boletim P+',
      perms: ['view_classificacao', 'edit_gincana', 'export_boletim']
    },
    {
      id: 'arbitragem',
      icon: 'clock',
      label: 'Painel do Árbitro (Quadra)',
      desc: 'Checklist pré-jogo, cronômetro, placar, cartões e assinaturas nas partidas convocadas',
      perms: ['view_painel', 'referee_assigned']
    },
    {
      id: 'inscricoes',
      icon: 'download',
      label: 'Inscrições & Planilha',
      desc: 'Cadastro manual e importação/exportação em lote via planilha (Excel/CSV)',
      perms: ['view_inscricoes', 'manage_json']
    },
    {
      id: 'sala_vidro',
      icon: 'arena',
      label: 'Sala de Vidro (Esportes, Locais, Arbitragem & Analytics)',
      desc: 'Criar esportes, modalidades e locais, remanejar arenas, convocar arbitragem, decretar W.O. e acompanhar o dashboard Analytics',
      perms: ['view_sala_vidro', 'view_analytics', 'manage_catalog', 'relocate_venues', 'assign_referees', 'referee_all']
    },
    {
      id: 'administracao',
      icon: 'shield',
      label: 'Admin Master & Auditoria',
      desc: 'Backups, reset, exclusões, retificação de súmulas, Analytics completo e contas RBAC',
      perms: ['view_admin', 'view_analytics', 'manage_backup', 'delete_records', 'rectify_sumula', 'referee_all']
    }
  ];

  const ROLE_PRESETS = {
    master: {
      label: 'Administrador Master',
      categories: ['hub_consulta', 'times', 'calendario', 'chaveamento', 'classificacao', 'arbitragem', 'inscricoes', 'sala_vidro', 'administracao']
    },
    coord: {
      label: 'Coordenador / Mesário',
      categories: ['hub_consulta', 'times', 'calendario', 'chaveamento', 'classificacao', 'arbitragem', 'inscricoes', 'sala_vidro']
    },
    arbitro: {
      label: 'Árbitro / Anotador',
      categories: ['hub_consulta', 'arbitragem']
    },
    orientador: {
      label: 'Orientador (Somente Leitura)',
      categories: ['hub_consulta', 'times', 'calendario', 'chaveamento', 'classificacao', 'inscricoes', 'sala_vidro']
    }
  };

  const NAV_ITEMS = [
    { href: 'index.html', label: 'Início', perm: 'view_hub' },
    { href: 'score.html', label: 'Score', perm: 'view_hub' },
    { href: 'sumulas.html', label: 'Súmulas', perm: 'view_sumulas' },
    { href: 'regulamento.html', label: 'Regulamento', perm: 'view_hub' },
    { href: 'painel.html', label: 'Painel Árbitro', perm: 'view_painel' },
    { href: 'calendario.html', label: 'Calendário', perm: 'view_calendario' },
    { href: 'times.html', label: 'Times', perm: 'view_times' },
    { href: 'chaveamento.html', label: 'Chaveamento', perm: 'view_chaveamento' },
    { href: 'classificacao.html', label: 'Classificação', perm: 'view_classificacao' },
    { href: 'gincana.html', label: 'Gincana', perm: 'view_classificacao' },
    { href: 'sala-de-vidro.html', label: 'Sala de Vidro', perm: 'view_sala_vidro' },
    { href: 'admin.html', label: 'Admin', perm: 'view_admin' },
    { href: 'telao.html', label: 'Telão', perm: 'view_telao', target: '_blank' }
  ];

  let verifiedUserCache = null;
  let idleMonitorStarted = false;

  function getUserCategories(user) {
    if (!user) return [];
    if (Array.isArray(user.categories) && user.categories.length > 0) {
      return user.categories;
    }
    const preset = ROLE_PRESETS[user.role];
    return preset ? [...preset.categories] : [];
  }

  function resolveUserPermissions(user) {
    const cats = getUserCategories(user);
    const permSet = new Set();
    const readOnlyRole = Boolean(user && user.role === 'orientador');
    ACCESS_CATEGORIES.forEach((cat) => {
      if (cats.includes(cat.id)) {
        cat.perms.forEach((p) => {
          if (readOnlyRole) {
            if (p.startsWith('view_') && p !== 'view_admin') permSet.add(p);
          } else {
            permSet.add(p);
          }
        });
      }
    });
    return Array.from(permSet);
  }

  function getToken() {
    try {
      return sessionStorage.getItem(TOKEN_KEY) || '';
    } catch (_) {
      return '';
    }
  }

  function clearLocalSession() {
    verifiedUserCache = null;
    try {
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(LAST_ACTIVE_KEY);
      sessionStorage.removeItem('jip2027_ai_chat_v1');
      sessionStorage.removeItem('jip2027_gemini_cfg_v1');
      localStorage.removeItem('jip2027_gemini_cfg_v1');
    } catch (_) {}
  }

  function setSession(user, token = null) {
    const clean = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      roleLabel: user.roleLabel,
      categories: getUserCategories(user),
      mustChangePassword: Boolean(user.mustChangePassword)
    };
    verifiedUserCache = clean;
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(clean));
      if (token) sessionStorage.setItem(TOKEN_KEY, token);
      sessionStorage.setItem(LAST_ACTIVE_KEY, String(Date.now()));
    } catch (_) {}
    return clean;
  }

  function getSession() {
    if (verifiedUserCache) return verifiedUserCache;
    try {
      const token = getToken();
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!token || !raw) return null;
      const last = Number(sessionStorage.getItem(LAST_ACTIVE_KEY) || 0);
      if (last > 0 && (Date.now() - last) > IDLE_LIMIT_MS) {
        clearLocalSession();
        return null;
      }
      const sess = JSON.parse(raw);
      verifiedUserCache = sess;
      return sess;
    } catch (_) {
      return null;
    }
  }

  function touchActivity() {
    try {
      if (getToken()) sessionStorage.setItem(LAST_ACTIVE_KEY, String(Date.now()));
    } catch (_) {}
  }

  function startIdleMonitor() {
    if (idleMonitorStarted) return;
    idleMonitorStarted = true;
    ['click', 'keydown', 'pointerdown'].forEach((evt) => {
      window.addEventListener(evt, touchActivity, { passive: true });
    });
    setInterval(() => {
      const last = Number(sessionStorage.getItem(LAST_ACTIVE_KEY) || 0);
      if (getToken() && last > 0 && (Date.now() - last) > IDLE_LIMIT_MS) {
        logout('Sessão encerrada automaticamente por inatividade (60 min).');
      }
    }, 30000);
  }

  async function handleStaticUserApi(url, options) {
    const sess = getSession();
    const isMaster = sess && getUserCategories(sess).includes('administracao') && !sess.mustChangePassword;
    if (!isMaster) {
      return { ok: false, status: 403, data: { ok: false, error: 'Apenas Administrador Master pode gerenciar operadores.' } };
    }
    const body = options && options.body ? JSON.parse(options.body) : {};
    const list = loadStaticAuthUsers();

    if (url === '/api/users/save') {
      const uid = String(body.id || '').trim();
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const role = String(body.role || 'arbitro').trim();
      const roleLabel = String(body.roleLabel || 'Árbitro / Anotador').trim();
      const provPass = String(body.provisionalPassword || '').trim();
      const cats = Array.isArray(body.categories) ? body.categories : [];
      if (!name || !email || !cats.length) return { ok: false, status: 400, data: { ok: false, error: 'Preencha nome, e-mail e categorias.' } };
      if (list.some((u) => u.email.toLowerCase() === email && u.id !== uid)) {
        return { ok: false, status: 409, data: { ok: false, error: 'Já existe operador cadastrado com este e-mail.' } };
      }
      let saved;
      if (uid) {
        const ex = list.find((u) => u.id === uid);
        if (!ex) return { ok: false, status: 404, data: { ok: false, error: 'Operador não encontrado.' } };
        const masters = list.filter((u) => getUserCategories(u).includes('administracao')).length;
        if (getUserCategories(ex).includes('administracao') && !cats.includes('administracao') && masters <= 1) {
          return { ok: false, status: 400, data: { ok: false, error: 'Não é possível rebaixar o único Master ativo.' } };
        }
        ex.name = name;
        ex.email = email;
        ex.role = role;
        ex.roleLabel = roleLabel;
        ex.categories = cats;
        if (provPass) {
          ex.passHash = await hashStaticPassword(provPass);
          ex.mustChangePassword = true;
        }
        saved = ex;
      } else {
        if (provPass.length < 6) return { ok: false, status: 400, data: { ok: false, error: 'Defina uma senha provisória de pelo menos 6 caracteres.' } };
        saved = {
          id: 'usr_' + Date.now(),
          name,
          email,
          role,
          roleLabel,
          categories: cats,
          passHash: await hashStaticPassword(provPass),
          mustChangePassword: true
        };
        list.push(saved);
      }
      saveStaticAuthUsers(list);
      if (window.JIPDB && window.JIPDB.addAuditLog) {
        await window.JIPDB.addAuditLog(sess.name, sess.role, uid ? 'EDIT_USER_RBAC' : 'ADD_USER', `Salvou operador ${name} (${roleLabel}) [Modo Estático].`);
      }
      return { ok: true, status: 200, data: { ok: true, user: toSafeStaticUser(saved), users: list.map(toSafeStaticUser) } };
    }

    if (url === '/api/users/reset-password') {
      const uid = String(body.id || '').trim();
      const provPass = String(body.provisionalPassword || '').trim();
      const target = list.find((u) => u.id === uid);
      if (!target || provPass.length < 6) return { ok: false, status: 400, data: { ok: false, error: 'Dados inválidos.' } };
      target.passHash = await hashStaticPassword(provPass);
      target.mustChangePassword = true;
      saveStaticAuthUsers(list);
      if (window.JIPDB && window.JIPDB.addAuditLog) {
        await window.JIPDB.addAuditLog(sess.name, sess.role, 'RESET_PROVISIONAL_PASS', `Redefiniu senha provisória de ${target.name}.`);
      }
      return { ok: true, status: 200, data: { ok: true, users: list.map(toSafeStaticUser) } };
    }

    if (url === '/api/users/delete') {
      const uid = String(body.id || '').trim();
      if (uid === 'usr_master' || uid === sess.id) return { ok: false, status: 400, data: { ok: false, error: 'Conta protegida.' } };
      const target = list.find((u) => u.id === uid);
      if (!target) return { ok: false, status: 404, data: { ok: false, error: 'Operador não encontrado.' } };
      const next = list.filter((u) => u.id !== uid);
      saveStaticAuthUsers(next);
      if (window.JIPDB && window.JIPDB.addAuditLog) {
        await window.JIPDB.addAuditLog(sess.name, sess.role, 'DELETE_USER', `Removeu operador ${target.name}.`);
      }
      return { ok: true, status: 200, data: { ok: true, users: next.map(toSafeStaticUser) } };
    }

    return { ok: false, status: 404, data: { ok: false, error: 'Endpoint indisponível no modo estático.' } };
  }

  async function apiFetch(url, options = {}) {
    const serverUp = await hasBackendServer();
    if (!serverUp && url.startsWith('/api/users/')) {
      return handleStaticUserApi(url, options);
    }
    const token = getToken();
    const headers = { ...(options.headers || {}) };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (options.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(url, { ...options, headers, cache: 'no-store' });
    let data = {};
    try {
      data = await res.json();
    } catch (_) {}
    return { ok: res.ok, status: res.status, data };
  }

  async function loginWithPassword(email, password) {
    const serverUp = await hasBackendServer();
    if (serverUp) {
      try {
        const res = await fetch('/api/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
          cache: 'no-store'
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok || !data.token || !data.user) {
          return { ok: false, error: data.error || 'E-mail ou senha inválidos.' };
        }
        const cleanUser = setSession({ ...data.user, mustChangePassword: Boolean(data.mustChangePassword) }, data.token);
        return { ok: true, user: cleanUser, mustChangePassword: Boolean(data.mustChangePassword) };
      } catch (_) {
        return { ok: false, error: 'Erro de comunicação com o servidor local.' };
      }
    }

    // Modo Estático / GitHub Pages (HTTPS + SHA-256 local via Web Crypto)
    const normEmail = String(email || '').trim().toLowerCase();
    const now = Date.now();
    const att = staticLoginAttempts.get(normEmail);
    if (att && att.lockedUntil && now < att.lockedUntil) {
      return { ok: false, error: `Muitas tentativas incorretas. Aguarde ${Math.ceil((att.lockedUntil - now) / 1000)}s.` };
    }

    const list = loadStaticAuthUsers();
    const user = list.find((u) => String(u.email || '').toLowerCase() === normEmail);
    const valid = user ? await verifyStaticPassword(String(password || ''), user.passHash) : false;
    if (!valid) {
      const nextCount = (att ? att.count : 0) + 1;
      staticLoginAttempts.set(normEmail, nextCount >= 5 ? { count: 0, lockedUntil: now + 30000 } : { count: nextCount, lockedUntil: 0 });
      return { ok: false, error: 'E-mail ou senha inválidos.' };
    }

    staticLoginAttempts.delete(normEmail);
    const token = 'ghp_' + randomHex(20);
    const cleanUser = setSession(toSafeStaticUser(user), token);
    return { ok: true, user: cleanUser, mustChangePassword: Boolean(user.mustChangePassword), staticMode: true };
  }

  async function verifyServerSession() {
    const token = getToken();
    if (!token) {
      clearLocalSession();
      return { ok: false };
    }
    const serverUp = await hasBackendServer();
    if (!serverUp) {
      const local = getSession();
      if (!local) {
        clearLocalSession();
        return { ok: false };
      }
      const live = loadStaticAuthUsers().find((u) => u.id === local.id);
      if (!live) {
        clearLocalSession();
        return { ok: false };
      }
      const cleanUser = setSession(toSafeStaticUser(live), token);
      return { ok: true, user: cleanUser, mustChangePassword: Boolean(live.mustChangePassword), staticMode: true };
    }

    try {
      const res = await apiFetch('/api/me', { method: 'GET' });
      if (!res.ok || !res.data || !res.data.ok || !res.data.user) {
        clearLocalSession();
        return { ok: false };
      }
      const cleanUser = setSession({ ...res.data.user, mustChangePassword: Boolean(res.data.mustChangePassword) }, token);
      return { ok: true, user: cleanUser, mustChangePassword: Boolean(res.data.mustChangePassword) };
    } catch (_) {
      const local = getSession();
      if (local && token) {
        return { ok: true, user: local, mustChangePassword: Boolean(local.mustChangePassword), offline: true };
      }
      clearLocalSession();
      return { ok: false };
    }
  }

  async function changeMyPassword(currentPassword, newPassword) {
    const serverUp = await hasBackendServer();
    if (!serverUp) {
      const sess = getSession();
      if (!sess) return { ok: false, error: 'Sessão inválida.' };
      const cleanNew = String(newPassword || '').trim();
      if (cleanNew.length < 6) return { ok: false, error: 'A nova senha deve ter pelo menos 6 caracteres.' };
      const list = loadStaticAuthUsers();
      const target = list.find((u) => u.id === sess.id);
      if (!target) return { ok: false, error: 'Usuário não encontrado.' };
      if (!target.mustChangePassword) {
        const curOk = await verifyStaticPassword(String(currentPassword || ''), target.passHash);
        if (!curOk) return { ok: false, error: 'Senha atual incorreta.' };
      }
      const sameAsOld = await verifyStaticPassword(cleanNew, target.passHash);
      if (sameAsOld) return { ok: false, error: 'A nova senha pessoal deve ser diferente da senha anterior/provisória.' };

      target.passHash = await hashStaticPassword(cleanNew);
      target.mustChangePassword = false;
      saveStaticAuthUsers(list);
      const updated = setSession(toSafeStaticUser(target), getToken());
      return { ok: true, user: updated };
    }

    try {
      const res = await apiFetch('/api/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword })
      });
      if (!res.ok || !res.data || !res.data.ok) {
        return { ok: false, error: (res.data && res.data.error) || 'Não foi possível alterar a senha.' };
      }
      const updated = setSession({ ...res.data.user, mustChangePassword: false }, getToken());
      return { ok: true, user: updated };
    } catch (_) {
      return { ok: false, error: 'Erro de conexão com o servidor ao alterar senha.' };
    }
  }

  async function logout(reasonMsg = '') {
    try {
      const serverUp = await hasBackendServer();
      if (serverUp && getToken()) {
        await apiFetch('/api/logout', { method: 'POST' });
      }
    } catch (_) {}
    clearLocalSession();
    const qs = reasonMsg ? `?msg=${encodeURIComponent(reasonMsg)}` : '';
    window.location.replace(`login.html${qs}`);
  }

  function can(permission) {
    const sess = getSession();
    if (!sess) return false;
    const list = resolveUserPermissions(sess);
    return list.includes(permission);
  }

  function isReadOnly(user) {
    const u = user || getSession();
    return Boolean(u && u.role === 'orientador');
  }

  function canManageAllMatches(user) {
    const u = user || getSession();
    if (!u || u.role === 'orientador') return false;
    const perms = resolveUserPermissions(u);
    return perms.includes('view_admin') || perms.includes('view_sala_vidro') || perms.includes('edit_brackets');
  }

  function isMatchAssignedToUser(match, user) {
    const u = user || getSession();
    if (!match || !u) return false;
    if (match.refereeId) {
      return match.refereeId === u.id;
    }
    if (match.refereeEmail) {
      return String(match.refereeEmail).toLowerCase() === String(u.email || '').toLowerCase();
    }
    if (match.referee && u.name) {
      const norm = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
      return norm(match.referee) === norm(u.name);
    }
    return false;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toast(message, type = 'info') {
    let container = document.getElementById('jip-toasts');
    if (!container) {
      container = document.createElement('div');
      container.id = 'jip-toasts';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s';
      setTimeout(() => el.remove(), 260);
    }, 3400);
  }

  function registerSW() {
    if ('serviceWorker' in navigator && (window.location.protocol === 'http:' || window.location.protocol === 'https:')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  // Modal "Minha Conta" (Alterar Própria Senha + Sair com Segurança)
  function renderAccountModal(openNow = true) {
    const sess = getSession();
    if (!sess) {
      window.location.replace('login.html');
      return;
    }

    let backdrop = document.getElementById('jip-account-modal');
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.id = 'jip-account-modal';
      backdrop.className = 'modal-backdrop';
      backdrop.innerHTML = `
        <div class="modal modal-sm" role="dialog" aria-modal="true" aria-label="Minha Conta e Segurança">
          <div class="modal-header">
            <div class="flex-row">
              <img src="./assets/icon.svg" alt="JIP 2027" style="width:32px;height:32px;border-radius:8px;">
              <div>
                <h3 style="margin:0;">Minha Conta — Segurança</h3>
                <div style="font-size:0.74rem;color:#93C5FD;">Senha pessoal criptografada • Sessão protegida</div>
              </div>
            </div>
            <button type="button" class="btn btn-sm btn-outline" id="btnCloseAccountModal" style="background:rgba(255,255,255,0.12);color:#fff;border-color:rgba(255,255,255,0.25);">${window.JIPIcons?JIPIcons.svg('close',15):''}</button>
          </div>
          <div class="modal-body">
            <div id="acctSummaryBox" style="background:var(--surface-alt);border:1px solid var(--border);border-radius:12px;padding:0.85rem;margin-bottom:1rem;"></div>

            <form id="acctChangePassForm" autocomplete="off">
              <div style="font-size:0.78rem;font-weight:800;text-transform:uppercase;color:var(--navy-900);margin-bottom:0.6rem;">
                 Alterar Minha Senha Pessoal
              </div>
              <div class="field mb-2">
                <label for="acctCurPass">Senha Atual</label>
                <input id="acctCurPass" class="input" type="password" required autocomplete="current-password" placeholder="Digite sua senha atual">
              </div>
              <div class="grid-2 mb-2">
                <div class="field">
                  <label for="acctNewPass">Nova Senha (mín. 6)</label>
                  <input id="acctNewPass" class="input" type="password" required minlength="6" autocomplete="new-password" placeholder="Nova senha">
                </div>
                <div class="field">
                  <label for="acctConfPass">Confirmar Nova</label>
                  <input id="acctConfPass" class="input" type="password" required minlength="6" autocomplete="new-password" placeholder="Repita a nova senha">
                </div>
              </div>
              <div id="acctPassError" class="alert alert-danger" style="display:none;padding:0.5rem 0.75rem;font-size:0.8rem;"></div>
              <button type="submit" class="btn btn-primary" id="btnAcctSavePass" style="width:100%;">${window.JIPIcons?JIPIcons.svg('save',15):''} Atualizar Minha Senha</button>
            </form>

            <div style="border-top:1px solid var(--border);margin-top:1rem;padding-top:0.85rem;display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
              <span class="text-muted" style="font-size:0.74rem;">Encerre sempre ao deixar um tablet compartilhado.</span>
              <button type="button" class="btn btn-sm btn-danger" id="btnAcctLogout">${window.JIPIcons?JIPIcons.svg('info',15):''} Sair da Conta</button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(backdrop);

      backdrop.querySelector('#btnCloseAccountModal').addEventListener('click', () => backdrop.classList.remove('open'));
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.classList.remove('open');
      });

      backdrop.querySelector('#btnAcctLogout').addEventListener('click', () => logout());

      backdrop.querySelector('#acctChangePassForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const errBox = backdrop.querySelector('#acctPassError');
        errBox.style.display = 'none';
        const cur = backdrop.querySelector('#acctCurPass').value;
        const next = backdrop.querySelector('#acctNewPass').value.trim();
        const conf = backdrop.querySelector('#acctConfPass').value.trim();

        if (next.length < 6) {
          errBox.textContent = 'A nova senha deve ter pelo menos 6 caracteres.';
          errBox.style.display = 'block';
          return;
        }
        if (next !== conf) {
          errBox.textContent = 'A confirmação não coincide com a nova senha.';
          errBox.style.display = 'block';
          return;
        }

        const btn = backdrop.querySelector('#btnAcctSavePass');
        btn.disabled = true;
        btn.textContent = ' Salvando...';
        const res = await changeMyPassword(cur, next);
        btn.disabled = false;
        btn.textContent = ' Atualizar Minha Senha';

        if (!res.ok) {
          errBox.textContent = res.error || 'Erro ao atualizar senha.';
          errBox.style.display = 'block';
          return;
        }

        backdrop.querySelector('#acctChangePassForm').reset();
        backdrop.classList.remove('open');
        toast('Sua senha pessoal foi atualizada com segurança!', 'success');
      });
    }

    const cats = getUserCategories(sess);
    backdrop.querySelector('#acctSummaryBox').innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
        <div>
          <div style="font-weight:900;color:var(--navy-900);">${escapeHtml(sess.name)}</div>
          <div class="text-mono" style="font-size:0.76rem;color:var(--text-muted);">${escapeHtml(sess.email)}</div>
        </div>
        <span class="role-badge role-${escapeHtml(sess.role)}">${escapeHtml(sess.roleLabel)}</span>
      </div>
      <div style="font-size:0.74rem;color:var(--text-muted);margin-top:0.45rem;">
         Sessão autenticada pelo servidor • ${cats.length}/${ACCESS_CATEGORIES.length} módulos liberados
      </div>
    `;

    if (openNow) backdrop.classList.add('open');
  }

  function renderTopbar(activePage) {
    const headerHost = document.getElementById('jip-topbar');
    if (!headerHost) return;
    const sess = getSession();
    const roleClass = sess ? `role-${sess.role}` : 'role-coord';

    const linksHtml = NAV_ITEMS.map((item) => {
      const isAnalyticsOnly = item.href === 'admin.html' && sess && !can('view_admin') && can('view_analytics');
      const allowed = !sess || can(item.perm) || isAnalyticsOnly;
      if (!allowed) return '';
      const active = activePage === item.href ? 'active' : '';
      const target = item.target ? `target="${item.target}"` : '';
      const href = isAnalyticsOnly ? 'admin.html#analytics' : item.href;
      const label = isAnalyticsOnly ? 'Analytics' : item.label;
      return `<a class="nav-link ${active}" href="${href}" ${target} title="${label}">${label}</a>`;
    }).join('');

    headerHost.innerHTML = `
      <header class="topbar no-print">
        <div class="topbar-inner">
          <a href="index.html" class="brand">
            <img src="./assets/icon.svg" alt="Logo JIP 2027">
            <div>
              <div class="brand-title">SISTEMA JIP 2027</div>
              <div class="brand-sub">Colégio Poliedro • Jogos Internos</div>
            </div>
          </a>

          <nav class="nav-links" aria-label="Navegação Principal">
            ${linksHtml}
          </nav>

          <div class="topbar-meta">
            <div class="sync-pill" data-sync-indicator>
              <span class="sync-dot"></span>
              <span data-sync-text>Offline-First</span>
            </div>
            <button type="button" class="user-pill" id="btnUserSwitch" title="Minha Conta: alterar senha ou sair">
              <span class="role-badge ${roleClass}">${sess ? escapeHtml(sess.role) : 'login'}</span>
              <span>${sess ? escapeHtml(sess.name.split(' ')[0]) : 'Entrar'}</span>
            </button>
          </div>
        </div>
      </header>
    `;

    headerHost.querySelectorAll('[data-locked="1"]').forEach((a) => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        toast('Acesso restrito: este módulo não está liberado para o perfil atual.', 'warn');
      });
    });

    const userBtn = document.getElementById('btnUserSwitch');
    if (userBtn) {
      userBtn.addEventListener('click', () => renderAccountModal(true));
    }
  }

  /**
   * Inicializa a página: valida token no servidor, exige troca de senha no 1º acesso e checa RBAC.
   */
  async function bootPage({ pageFile, requiredPerm, skipAuth = false }) {
    registerSW();

    if (skipAuth) {
      await window.JIPDB.init({ publicMode: true });
      return { state: window.JIPDB.getState(), user: getSession(), allowed: true };
    }

    const verified = await verifyServerSession();
    if (!verified.ok || !verified.user) {
      const nextTarget = encodeURIComponent(`${pageFile}${window.location.search || ''}${window.location.hash || ''}`);
      window.location.replace(`login.html?next=${nextTarget}`);
      return { state: null, user: null, allowed: false };
    }

    if (verified.mustChangePassword) {
      window.location.replace('login.html?forcePassword=1');
      return { state: null, user: verified.user, allowed: false };
    }

    startIdleMonitor();
    await window.JIPDB.init();
    const sess = verified.user;
    renderTopbar(pageFile);

    // Injeta o Assistente IA JIP 2027 automaticamente em todas as telas autenticadas
    if (!document.getElementById('jip-assistant-script') && !window.JIPAssistant) {
      const s = document.createElement('script');
      s.id = 'jip-assistant-script';
      s.src = './js/assistant.js';
      document.body.appendChild(s);
    } else if (window.JIPAssistant && typeof window.JIPAssistant.mount === 'function') {
      window.JIPAssistant.mount();
    }

    if (requiredPerm && !can(requiredPerm)) {
      const main = document.querySelector('main.container') || document.body;
      main.innerHTML = `
        <div class="card" style="max-width:620px;margin:3rem auto;text-align:center;padding:2.25rem;">
          <div style="font-size:2.8rem;margin-bottom:0.5rem;">${window.JIPIcons?JIPIcons.svg('shield',15):''}</div>
          <h2 style="margin:0;color:var(--navy-900);">Acesso Restrito pelo Controle RBAC</h2>
          <p class="text-muted" style="margin:0.75rem 0 1.4rem;">
            Seu perfil atual (<strong>${escapeHtml(sess.roleLabel)}</strong>) não tem permissão para acessar esta tela.
            ${sess.role === 'arbitro' ? 'Árbitros possuem acesso dedicado ao Painel do Árbitro em quadra.' : 'Solicite ao Administrador Master caso precise elevar privilégios.'}
          </p>
          <div class="flex-row" style="justify-content:center;">
            <a href="${sess.role === 'arbitro' ? 'painel.html' : 'index.html'}" class="btn btn-primary">
              ${sess.role === 'arbitro' ? 'Ir para Painel do Árbitro' : 'Voltar ao Início'}
            </a>
            <button type="button" class="btn btn-outline" id="btnLogoutDenied">${window.JIPIcons?JIPIcons.svg('info',15):''} Sair / Trocar Conta</button>
          </div>
        </div>
      `;
      const btn = document.getElementById('btnLogoutDenied');
      if (btn) btn.addEventListener('click', () => logout());
      return { state: window.JIPDB.getState(), user: sess, allowed: false };
    }

    if (isReadOnly(sess)) {
      mountConsultiveReadOnlyMode();
    }

    return { state: window.JIPDB.getState(), user: sess, allowed: true };
  }

  function mountConsultiveReadOnlyMode() {
    const main = document.querySelector('main.container');
    if (!main) return;
    if (!document.getElementById('orientadorReadOnlyBanner')) {
      const banner = document.createElement('div');
      banner.id = 'orientadorReadOnlyBanner';
      banner.className = 'alert alert-info no-print';
      banner.style.cssText = 'margin-bottom:1rem;font-size:0.82rem;padding:0.55rem 0.9rem;display:flex;align-items:center;justify-content:space-between;gap:0.5rem;';
      banner.innerHTML = '<span> <strong>Modo Consultivo (Somente Leitura — Orientador):</strong> você pode navegar e consultar os dados desta área, mas alterações, cadastros e exclusões estão desabilitados.</span>';
      main.insertBefore(banner, main.firstChild);
    }

    const MUTATION_WORDS = /\b(salvar|adicionar|cadastrar|importar|excluir|remover|editar|retificar|gerar|remanejar|decretar|finalizar|encerrar|validar chamada|designar|suspender|restaurar|resetar|limpar base|aplicar|mover|transferir|novo |nova |agendar|confirmar|trocar|escalar|desativar|ativar|w\.o\.|iniciar partida|pr[oó]ximo per[ií]odo|pr[oó]ximo set|fechar .*set)\b/i;
    const SAFE_WORDS = /\b(fechar|voltar|imprimir|baixar|exportar|exemplo|filtrar|buscar|detalhes|ver |consultar|cancelar)\b/i;

    const applyLock = () => {
      document.querySelectorAll('form button[type="submit"]').forEach((btn) => {
        if (btn.closest('#jip-account-backdrop') || btn.closest('#jip-assistant-root')) return;
        if (btn.closest('[data-allow-request="1"]')) {
          btn.disabled = false;
          btn.style.display = '';
          return;
        }
        btn.disabled = true;
        btn.style.display = 'none';
      });
      document.querySelectorAll('button').forEach((btn) => {
        if (btn.closest('#jip-topbar') || btn.closest('#jip-account-backdrop') || btn.closest('#jip-assistant-root') || btn.closest('#orientadorReadOnlyBanner')) return;
        if (btn.closest('[data-allow-request="1"]')) {
          if (btn.title === 'Modo Consultivo (Orientador): somente leitura') {
            btn.disabled = false;
            btn.style.opacity = '';
            btn.style.pointerEvents = '';
            btn.title = '';
          }
          return;
        }
        if (btn.getAttribute('role') === 'tab' || btn.classList.contains('tab-btn')) return;
        if (btn.hasAttribute('data-times-tab') || btn.hasAttribute('data-sv-tab') || btn.hasAttribute('data-grade') || btn.hasAttribute('data-sumula-tab') || btn.hasAttribute('data-admin-tab')) return;
        if (btn.closest('.filter-bar')) return;
        const txt = (btn.textContent || '').trim();
        if (SAFE_WORDS.test(txt) && !MUTATION_WORDS.test(txt)) return;
        const isMutation = MUTATION_WORDS.test(txt) ||
          /^[+\-]\s*\d/.test(txt) ||
          txt.includes('W.O.') ||
          btn.hasAttribute('data-quick-score') ||
          btn.hasAttribute('data-del-athlete') ||
          btn.hasAttribute('data-edit-team') ||
          btn.hasAttribute('data-assign-ref') ||
          btn.hasAttribute('data-wo-match') ||
          btn.hasAttribute('data-del-sport') ||
          btn.hasAttribute('data-del-venue') ||
          btn.classList.contains('ref-qcard-btn');
        if (isMutation) {
          btn.disabled = true;
          btn.title = 'Modo Consultivo (Orientador): somente leitura';
          btn.style.opacity = '0.45';
          btn.style.pointerEvents = 'none';
        }
      });
      document.querySelectorAll('form input:not([type="search"]), form select, form textarea').forEach((el) => {
        if (el.closest('#jip-account-backdrop') || el.closest('#jip-assistant-root') || el.closest('.filter-bar')) return;
        if (el.closest('[data-allow-request="1"]')) {
          el.disabled = false;
          return;
        }
        el.disabled = true;
      });
      document.querySelectorAll('[draggable="true"]').forEach((el) => {
        el.setAttribute('draggable', 'false');
      });
    };

    applyLock();
    const obs = new MutationObserver(() => applyLock());
    obs.observe(document.body, { childList: true, subtree: true });
  }

  function escapeXml(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function buildExcelWorkbookXml(sheets) {
    const safeSheets = (Array.isArray(sheets) ? sheets : [sheets]).filter(Boolean);
    const worksheetsXml = safeSheets.map((sheet, sIdx) => {
      const cols = sheet.columns || [];
      const totalCols = Math.max(1, cols.length);
      const rows = sheet.rows || [];
      const blocks = sheet.blocks || [];
      const sheetName = String(sheet.name || `Relatorio ${sIdx + 1}`)
        .replace(/[\\/?*\[\]:]/g, ' ')
        .trim()
        .slice(0, 31) || `Planilha ${sIdx + 1}`;

      const colDefs = cols.map((c) => `<Column ss:Width="${Number(c.width || 110)}"/>`).join('');
      const hasBlocks = blocks.length > 0;
      const headerRowNum = hasBlocks ? 4 : 3;
      const totalRowCount = headerRowNum + rows.length + (sheet.totalRow ? 1 : 0);

      const blocksRowXml = hasBlocks
        ? `<Row ss:Height="22">${blocks.map((b) => {
            const st = b.style === 'green' ? 'sBlock2' : 'sBlock1';
            const spanAttr = b.span > 1 ? ` ss:MergeAcross="${b.span - 1}"` : '';
            return `<Cell${spanAttr} ss:StyleID="${st}"><Data ss:Type="String">${escapeXml(b.title)}</Data></Cell>`;
          }).join('')}</Row>`
        : '';

      // Determina cor do cabeçalho por bloco (azul/verde)
      const colBlockStyle = [];
      if (hasBlocks) {
        blocks.forEach((b) => {
          const st = b.style === 'green' ? 'sHead2' : 'sHead1';
          for (let i = 0; i < (b.span || 1); i++) colBlockStyle.push(st);
        });
      }

      const headersRowXml = `<Row ss:Height="26">${cols.map((c, cIdx) => {
        const st = colBlockStyle[cIdx] || 'sHead1';
        return `<Cell ss:StyleID="${st}"><Data ss:Type="String">${escapeXml(c.header)}</Data></Cell>`;
      }).join('')}</Row>`;

      const dataRowsXml = rows.map((row) => {
        const cells = cols.map((c, cIdx) => {
          const rawVal = row[cIdx];
          const isNum = c.type === 'Number' && rawVal !== '' && rawVal !== null && rawVal !== undefined && !Number.isNaN(Number(rawVal));
          const align = c.align || (isNum ? 'right' : 'left');
          const st = isNum
            ? (c.bold ? 'sCellNumBold' : 'sCellNum')
            : (align === 'center' ? (c.bold ? 'sCellCenterBold' : 'sCellCenter') : 'sCellText');
          const valStr = isNum ? String(Number(rawVal)) : escapeXml(rawVal == null ? '' : rawVal);
          return `<Cell ss:StyleID="${st}"><Data ss:Type="${isNum ? 'Number' : 'String'}">${valStr}</Data></Cell>`;
        }).join('');
        return `<Row ss:Height="20">${cells}</Row>`;
      }).join('');

      let totalRowXml = '';
      if (sheet.totalRow) {
        const tr = sheet.totalRow;
        const span = Math.max(1, tr.labelSpan || 1);
        const remSpan = totalCols - span - 1;
        totalRowXml = `<Row ss:Height="22">
          <Cell${span > 1 ? ` ss:MergeAcross="${span - 1}"` : ''} ss:StyleID="sTotalLabel"><Data ss:Type="String">${escapeXml(tr.label || 'TOTAL:')}</Data></Cell>
          <Cell ss:StyleID="sTotalNum"><Data ss:Type="Number">${Number(tr.value || 0)}</Data></Cell>
          ${remSpan > 0 ? `<Cell${remSpan > 1 ? ` ss:MergeAcross="${remSpan - 1}"` : ''} ss:StyleID="sTotalLabel"><Data ss:Type="String">${escapeXml(tr.note || '')}</Data></Cell>` : ''}
        </Row>`;
      }

      return `<Worksheet ss:Name="${escapeXml(sheetName)}">
  <Table ss:ExpandedColumnCount="${totalCols}" ss:ExpandedRowCount="${totalRowCount}">
   ${colDefs}
   <Row ss:Height="26">
    <Cell ss:MergeAcross="${totalCols - 1}" ss:StyleID="sTitle"><Data ss:Type="String">${escapeXml(sheet.title || 'SISTEMA JIP 2027')}</Data></Cell>
   </Row>
   <Row ss:Height="24">
    <Cell ss:MergeAcross="${totalCols - 1}" ss:StyleID="sInstr"><Data ss:Type="String">${escapeXml(sheet.subtitle || 'Use os filtros no cabeçalho para facilitar a conferência.')}</Data></Cell>
   </Row>
   ${blocksRowXml}
   ${headersRowXml}
   ${dataRowsXml}
   ${totalRowXml}
  </Table>
  <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">
   <FreezePanes/><FrozenNoSplit/><SplitHorizontal>${headerRowNum}</SplitHorizontal><TopRowBottomPane>${headerRowNum}</TopRowBottomPane><ActivePane>2</ActivePane>
  </WorksheetOptions>
  <AutoFilter x:Range="R${headerRowNum}C1:R${headerRowNum + Math.max(1, rows.length)}C${totalCols}" xmlns="urn:schemas-microsoft-com:office:excel"></AutoFilter>
 </Worksheet>`;
    }).join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal"><Alignment ss:Vertical="Center"/><Font ss:FontName="Calibri" ss:Size="10" ss:Color="#0F172A"/></Style>
  <Style ss:ID="sTitle"><Alignment ss:Horizontal="Left" ss:Vertical="Center"/><Font ss:FontName="Calibri" ss:Size="12" ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#0F172A" ss:Pattern="Solid"/></Style>
  <Style ss:ID="sInstr"><Alignment ss:Horizontal="Left" ss:Vertical="Center" ss:WrapText="1"/><Font ss:FontName="Calibri" ss:Size="9.5" ss:Color="#334155"/><Interior ss:Color="#F1F5F9" ss:Pattern="Solid"/></Style>
  <Style ss:ID="sBlock1"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Borders><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#FFFFFF"/></Borders><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#1D4ED8" ss:Pattern="Solid"/></Style>
  <Style ss:ID="sBlock2"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#15803D" ss:Pattern="Solid"/></Style>
  <Style ss:ID="sHead1"><Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#1D4ED8"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#BFDBFE"/></Borders><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#1E3A8A"/><Interior ss:Color="#DBEAFE" ss:Pattern="Solid"/></Style>
  <Style ss:ID="sHead2"><Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#15803D"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#BBF7D0"/></Borders><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#14532D"/><Interior ss:Color="#DCFCE7" ss:Pattern="Solid"/></Style>
  <Style ss:ID="sCellText"><Alignment ss:Horizontal="Left" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders></Style>
  <Style ss:ID="sCellCenter"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders></Style>
  <Style ss:ID="sCellCenterBold"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#15803D"/></Style>
  <Style ss:ID="sCellNum"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders></Style>
  <Style ss:ID="sCellNumBold"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#0F172A"/></Style>
  <Style ss:ID="sTotalLabel"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><Borders><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#0F172A"/></Borders><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#0F172A"/><Interior ss:Color="#E2E8F0" ss:Pattern="Solid"/></Style>
  <Style ss:ID="sTotalNum"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><Borders><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#0F172A"/></Borders><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#15803D"/><Interior ss:Color="#DCFCE7" ss:Pattern="Solid"/></Style>
 </Styles>
 ${worksheetsXml}
</Workbook>`;
  }

  function downloadFile(filename, content, mime = 'application/json;charset=utf-8') {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 100);
  }

  function setButtonLoading(btn, isLoading) {
    if (!btn || !(btn instanceof HTMLElement)) return;
    if (isLoading) {
      btn.dataset.jipBusy = '1';
      btn.classList.add('is-loading');
      btn.setAttribute('aria-busy', 'true');
    } else {
      delete btn.dataset.jipBusy;
      btn.classList.remove('is-loading');
      btn.removeAttribute('aria-busy');
    }
  }

  async function withButtonLoading(btn, fn) {
    if (!btn || btn.dataset.jipBusy === '1') return;
    setButtonLoading(btn, true);
    try {
      return await fn();
    } finally {
      setButtonLoading(btn, false);
    }
  }

  function initJipUxPolish() {
    if (typeof document === 'undefined' || window.__jipUxPolishInit) return;
    window.__jipUxPolishInit = true;

    // 1. Proteção anti-duplo-clique + animação de carregamento em botões de ação
    document.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('.btn, button[type="submit"]') : null;
      if (!btn || btn.disabled) return;
      if (btn.dataset.allowRapid === '1' || btn.dataset.scoreDelta !== undefined || btn.dataset.clockAction !== undefined) return;
      if (/^(btnStartPause|btnClockToggle|btnPeriodNext)$/.test(btn.id || '') || btn.classList.contains('score-btn')) return;

      if (btn.dataset.jipBusy === '1') {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (btn.tagName === 'A' && btn.getAttribute('target') === '_blank') return;

      setButtonLoading(btn, true);
      setTimeout(() => setButtonLoading(btn, false), 420);
    }, true);

    // 2. Pull-to-Refresh touch-first (preservando scroll interno e Drag & Drop do calendário)
    const isTelao = /(^|\/)telao\.html$/i.test(window.location.pathname || '');
    if (isTelao || !('ontouchstart' in window)) return;

    let startY = 0;
    let startX = 0;
    let pulling = false;
    let pullDist = 0;
    let ptrEl = null;

    const ensurePtrEl = () => {
      if (ptrEl) return ptrEl;
      ptrEl = document.createElement('div');
      ptrEl.className = 'jip-ptr-indicator';
      ptrEl.setAttribute('aria-live', 'polite');
      ptrEl.textContent = '↓ Puxe para atualizar';
      document.body.appendChild(ptrEl);
      return ptrEl;
    };

    const isBlockedTouchTarget = (el) => {
      if (!el || !el.closest) return false;
      if (el.closest('[draggable="true"], .cal-drag-card, .cal-slot-drop, canvas, input, textarea, select, [data-no-ptr]')) return true;
      let cur = el;
      while (cur && cur !== document.body && cur !== document.documentElement) {
        if (cur.scrollTop > 0) return true;
        cur = cur.parentElement;
      }
      return false;
    };

    document.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1 || window.scrollY > 2) { pulling = false; return; }
      if (isBlockedTouchTarget(e.target)) { pulling = false; return; }
      startY = e.touches[0].clientY;
      startX = e.touches[0].clientX;
      pullDist = 0;
      pulling = true;
    }, { passive: true });

    document.addEventListener('touchmove', (e) => {
      if (!pulling || e.touches.length !== 1) return;
      const dy = e.touches[0].clientY - startY;
      const dx = e.touches[0].clientX - startX;
      if (dy <= 8 || window.scrollY > 2 || dy < Math.abs(dx) * 1.5) {
        if (dy < -8) pulling = false;
        return;
      }
      pullDist = Math.min(82, dy * 0.42);
      const ind = ensurePtrEl();
      ind.classList.add('is-visible');
      ind.style.transform = `translate(-50%, ${Math.round(pullDist - 12)}px)`;
      if (pullDist >= 62) {
        ind.classList.add('is-ready');
        ind.textContent = '↻ Solte para atualizar';
      } else {
        ind.classList.remove('is-ready');
        ind.textContent = '↓ Puxe para atualizar';
      }
    }, { passive: true });

    const endPull = async () => {
      if (!pulling) return;
      pulling = false;
      if (!ptrEl) return;
      if (pullDist >= 62) {
        ptrEl.classList.remove('is-ready');
        ptrEl.classList.add('is-refreshing');
        ptrEl.style.transform = 'translate(-50%, 10px)';
        ptrEl.textContent = ' Atualizando dados...';
        try {
          if (window.JIPDB && typeof window.JIPDB.pullFromServer === 'function') {
            await window.JIPDB.pullFromServer();
          }
        } catch (_) {}
        setTimeout(() => {
          if (ptrEl) {
            ptrEl.classList.remove('is-visible', 'is-refreshing');
            ptrEl.style.transform = 'translate(-50%, -80px)';
          }
          if (!window.JIPDB || !window.JIPDB.isServerOnline || !window.JIPDB.isServerOnline()) {
            window.location.reload();
          }
        }, 320);
      } else {
        ptrEl.classList.remove('is-visible', 'is-ready');
        ptrEl.style.transform = 'translate(-50%, -80px)';
      }
      pullDist = 0;
    };

    document.addEventListener('touchend', endPull, { passive: true });
    document.addEventListener('touchcancel', endPull, { passive: true });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initJipUxPolish);
    } else {
      initJipUxPolish();
    }
  }

  window.JIPUX = {
    setButtonLoading,
    withLoading: withButtonLoading
  };

  window.JIPAuth = {
    ACCESS_CATEGORIES,
    ROLE_PRESETS,
    getUserCategories,
    resolveUserPermissions,
    getToken,
    getSession,
    setSession,
    apiFetch,
    loginWithPassword,
    verifyServerSession,
    changeMyPassword,
    logout,
    can,
    isReadOnly,
    canManageAllMatches,
    isMatchAssignedToUser,
    escapeHtml,
    toast,
    bootPage,
    renderAccountModal,
    renderLoginModal: renderAccountModal,
    renderTopbar,
    buildExcelWorkbookXml,
    downloadFile
  };
})(window);
