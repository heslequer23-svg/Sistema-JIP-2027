/**
 * ============================================================================
 * SISTEMA JIP 2027 — SERVIDOR LOCAL HTTP + WEBSOCKET (SEGURO • ZERO DEPENDÊNCIAS)
 * ============================================================================
 * - Autenticação real no servidor (/api/login, /api/me, /api/logout, /api/change-password)
 * - Senhas com hash SHA-256 iterado (5000x) + salt aleatório em data/jip2027-auth.json
 * - Troca obrigatória de senha provisória no 1º login (mustChangePassword)
 * - Gestão RBAC exclusiva Master (/api/users/save, /api/users/reset-password, /api/users/delete)
 * - Endpoint público somente-leitura para Modo Telão (/api/public-live)
 * - Proteção contra brute-force, path traversal, exposição de /data/ e CORS irrestrito
 *
 * Uso: node server.js [porta]   (padrão: 8086)
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const PORT = Number(process.env.PORT || process.argv[2] || 8086);
const ROOT = path.resolve(__dirname);
const ROOT_WITH_SEP = ROOT.endsWith(path.sep) ? ROOT : ROOT + path.sep;
const DATA_DIR = path.join(ROOT, 'data');
const STATE_FILE = path.join(DATA_DIR, 'jip2027-cloud-state.json');
const AUTH_FILE = path.join(DATA_DIR, 'jip2027-auth.json');
const MAX_BODY_BYTES = 15 * 1024 * 1024;
const IDLE_MS = 60 * 60 * 1000;
const MAX_SESSION_MS = 12 * 60 * 60 * 1000;

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8'
};

const DEFAULT_CATEGORIES = {
  master: ['hub_consulta', 'times', 'calendario', 'chaveamento', 'classificacao', 'arbitragem', 'inscricoes', 'sala_vidro', 'administracao'],
  coord: ['hub_consulta', 'times', 'calendario', 'chaveamento', 'classificacao', 'arbitragem', 'inscricoes', 'sala_vidro'],
  arbitro: ['hub_consulta', 'arbitragem']
};

function getUserCategories(u) {
  if (u && Array.isArray(u.categories) && u.categories.length > 0) return u.categories;
  return [...(DEFAULT_CATEGORIES[u && u.role] || DEFAULT_CATEGORIES.arbitro)];
}

function isMaster(u) {
  return Boolean(u) && getUserCategories(u).includes('administracao');
}

function toSafeUser(u) {
  return {
    id: String(u.id),
    name: String(u.name),
    email: String(u.email),
    role: String(u.role),
    roleLabel: String(u.roleLabel),
    categories: getUserCategories(u),
    mustChangePassword: Boolean(u.mustChangePassword),
    passwordUpdatedAt: u.passwordUpdatedAt || null
  };
}

function hashPassword(password, salt = '', iters = 5000) {
  const s = salt || crypto.randomBytes(16).toString('hex');
  let h = crypto.createHash('sha256').update(`jip2027:${s}:${password}`, 'utf8').digest();
  for (let i = 1; i < iters; i++) {
    h = crypto.createHash('sha256').update(h).digest();
  }
  return `sha256i$${iters}$${s}$${h.toString('hex')}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'sha256i') return false;
  const expected = hashPassword(password, parts[2], Number(parts[1]) || 5000);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(storedHash, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function initAuthStore() {
  if (fs.existsSync(AUTH_FILE)) return;
  const now = new Date().toISOString();
  const seed = [
    { id: 'usr_master', name: 'Prof. Heitor (Admin Master)', email: 'master@poliedro.com', pass: 'jip2027', role: 'master', roleLabel: 'Administrador Master', must: false },
    { id: 'usr_coord', name: 'Coord. Ana Paula (Sala de Vidro)', email: 'coord@poliedro.com', pass: 'mesa2027', role: 'coord', roleLabel: 'Coordenador / Mesário', must: false },
    { id: 'usr_coord2', name: 'Coord. Carlos Eduardo (Mesário)', email: 'carlos@poliedro.com', pass: 'mesa2027', role: 'coord', roleLabel: 'Coordenador / Mesário', must: false },
    { id: 'usr_arb1', name: 'Prof. Marcelo Rocha', email: 'arbitro@poliedro.com', pass: 'quadra2027', role: 'arbitro', roleLabel: 'Árbitro / Anotador', must: false },
    { id: 'usr_arb2', name: 'Profa. Fernanda Costa', email: 'fernanda@poliedro.com', pass: 'quadra2027', role: 'arbitro', roleLabel: 'Árbitro / Anotador', must: true },
    { id: 'usr_arb3', name: 'Prof. Ricardo Mendes', email: 'ricardo@poliedro.com', pass: 'quadra2027', role: 'arbitro', roleLabel: 'Árbitro / Anotador', must: false },
    { id: 'usr_arb4', name: 'Profa. Beatriz Lima', email: 'beatriz@poliedro.com', pass: 'quadra2027', role: 'arbitro', roleLabel: 'Árbitro / Anotador', must: false },
    { id: 'usr_arb5', name: 'Prof. Thiago Nogueira', email: 'thiago@poliedro.com', pass: 'quadra2027', role: 'arbitro', roleLabel: 'Árbitro / Anotador', must: false },
    { id: 'usr_arb6', name: 'Profa. Juliana Alves', email: 'juliana@poliedro.com', pass: 'quadra2027', role: 'arbitro', roleLabel: 'Árbitro / Anotador', must: false }
  ];
  const users = seed.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    roleLabel: u.roleLabel,
    categories: [...DEFAULT_CATEGORIES[u.role]],
    passHash: hashPassword(u.pass),
    mustChangePassword: u.must,
    passwordUpdatedAt: now
  }));
  fs.writeFileSync(AUTH_FILE, JSON.stringify({ users }, null, 2), 'utf8');
}

function loadAuthUsers() {
  initAuthStore();
  return JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8')).users || [];
}

function saveAuthUsers(users) {
  fs.writeFileSync(AUTH_FILE, JSON.stringify({ users }, null, 2), 'utf8');
}

function loadState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    }
  } catch (err) {
    console.warn('[JIP-SERVER] Erro ao carregar estado salvo:', err.message);
  }
  return { version: 0, updatedAt: null, snapshot: null, liveState: null };
}

let cloudState = loadState();
const sessions = new Map();
const loginAttempts = new Map();
const wsClients = new Set();
const sseClients = new Set();

function saveState() {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(cloudState), 'utf8');
  } catch (err) {
    console.error('[JIP-SERVER] Erro ao persistir estado:', err.message);
  }
}

function appendAudit(actor, role, action, details) {
  if (!cloudState.snapshot) return;
  cloudState.snapshot.auditLogs = cloudState.snapshot.auditLogs || [];
  cloudState.snapshot.auditLogs.unshift({
    id: 'log_' + Date.now(),
    timestamp: new Date().toISOString(),
    actor,
    role,
    action,
    details
  });
  cloudState.snapshot.auditLogs = cloudState.snapshot.auditLogs.slice(0, 400);
}

function getBearerToken(req) {
  const h = req.headers.authorization || '';
  return h.toLowerCase().startsWith('bearer ') ? h.slice(7).trim() : '';
}

function getAuthSession(req) {
  const token = getBearerToken(req);
  if (!token || !sessions.has(token)) return null;
  const s = sessions.get(token);
  const now = Date.now();
  if (now > s.expiresAt || (now - s.lastActiveAt) > IDLE_MS) {
    sessions.delete(token);
    return null;
  }
  const user = loadAuthUsers().find((u) => u.id === s.userId);
  if (!user) {
    sessions.delete(token);
    return null;
  }
  s.lastActiveAt = now;
  return { token, user, session: s };
}

function revokeUserSessions(userId, keepToken = '') {
  for (const [k, v] of sessions.entries()) {
    if (v.userId === userId && k !== keepToken) sessions.delete(k);
  }
}

function isAllowedOrigin(origin) {
  if (!origin) return false;
  return /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)(:\d+)?$/.test(origin);
}

function securityHeaders(req) {
  const h = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'same-origin',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  };
  if (isAllowedOrigin(req.headers.origin)) {
    h['Access-Control-Allow-Origin'] = req.headers.origin;
    h['Vary'] = 'Origin';
  }
  return h;
}

function sendJson(req, res, status, data) {
  res.writeHead(status, {
    ...securityHeaders(req),
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) reject(new Error('Payload muito grande'));
    });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

// --- RFC 6455 Minimal WebSocket Implementation ---
function encodeWsFrame(payloadText) {
  const payload = Buffer.from(payloadText, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x81;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function broadcastRealtime(messageObj, excludeSocket = null) {
  const text = JSON.stringify(messageObj);
  const frame = encodeWsFrame(text);
  for (const sock of wsClients) {
    if (sock !== excludeSocket && !sock.destroyed) {
      try { sock.write(frame); } catch (_) { wsClients.delete(sock); }
    }
  }
  const sseChunk = `data: ${text}\n\n`;
  for (const res of sseClients) {
    try { res.write(sseChunk); } catch (_) { sseClients.delete(res); }
  }
}

initAuthStore();

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(urlObj.pathname);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, securityHeaders(req));
    res.end();
    return;
  }

  if (pathname === '/api/health' && req.method === 'GET') {
    return sendJson(req, res, 200, { ok: true, app: 'Sistema JIP 2027', mode: 'node-secure' });
  }

  if (pathname === '/api/login' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const pass = String(body.password || '');
      if (!email || !pass) return sendJson(req, res, 400, { ok: false, error: 'Informe e-mail institucional e senha.' });

      const now = Date.now();
      const att = loginAttempts.get(email);
      if (att && att.lockedUntil && now < att.lockedUntil) {
        const waitSec = Math.ceil((att.lockedUntil - now) / 1000);
        return sendJson(req, res, 429, { ok: false, error: `Muitas tentativas incorretas. Aguarde ${waitSec} segundos.` });
      }

      const authUsers = loadAuthUsers();
      const user = authUsers.find((u) => u.email.toLowerCase() === email);
      if (!user || !verifyPassword(pass, user.passHash)) {
        const nextCount = (att ? att.count : 0) + 1;
        loginAttempts.set(email, nextCount >= 5 ? { count: 0, lockedUntil: now + 30000 } : { count: nextCount, lockedUntil: 0 });
        return sendJson(req, res, 401, { ok: false, error: 'E-mail ou senha inválidos.' });
      }

      loginAttempts.delete(email);
      const token = 'jip_' + crypto.randomBytes(32).toString('hex');
      sessions.set(token, { userId: user.id, createdAt: now, lastActiveAt: now, expiresAt: now + MAX_SESSION_MS });

      if (cloudState.snapshot) {
        appendAudit(user.name, user.role, 'LOGIN', 'Autenticação segura validada pelo servidor.');
        cloudState.snapshot.users = authUsers.map(toSafeUser);
        saveState();
      }
      return sendJson(req, res, 200, { ok: true, token, user: toSafeUser(user), mustChangePassword: Boolean(user.mustChangePassword) });
    } catch (_) {
      return sendJson(req, res, 400, { ok: false, error: 'Requisição de login inválida.' });
    }
  }

  if (pathname === '/api/me' && req.method === 'GET') {
    const auth = getAuthSession(req);
    if (!auth) return sendJson(req, res, 401, { ok: false, error: 'Sessão expirada ou não autenticada.' });
    return sendJson(req, res, 200, { ok: true, user: toSafeUser(auth.user), mustChangePassword: Boolean(auth.user.mustChangePassword) });
  }

  if (pathname === '/api/logout' && req.method === 'POST') {
    const token = getBearerToken(req);
    if (token) sessions.delete(token);
    return sendJson(req, res, 200, { ok: true });
  }

  if (pathname === '/api/change-password' && req.method === 'POST') {
    const auth = getAuthSession(req);
    if (!auth) return sendJson(req, res, 401, { ok: false, error: 'Sessão inválida.' });
    try {
      const body = await readJsonBody(req);
      const currentPass = String(body.currentPassword || '');
      const newPass = String(body.newPassword || '').trim();
      if (newPass.length < 6) return sendJson(req, res, 400, { ok: false, error: 'A nova senha deve ter pelo menos 6 caracteres.' });

      const authUsers = loadAuthUsers();
      const target = authUsers.find((u) => u.id === auth.user.id);
      if (!target) return sendJson(req, res, 404, { ok: false, error: 'Usuário não encontrado.' });

      if (!target.mustChangePassword && (!currentPass || !verifyPassword(currentPass, target.passHash))) {
        return sendJson(req, res, 403, { ok: false, error: 'Senha atual incorreta.' });
      }
      if (verifyPassword(newPass, target.passHash)) {
        return sendJson(req, res, 400, { ok: false, error: 'A nova senha pessoal deve ser diferente da anterior/provisória.' });
      }

      target.passHash = hashPassword(newPass);
      target.mustChangePassword = false;
      target.passwordUpdatedAt = new Date().toISOString();
      saveAuthUsers(authUsers);
      revokeUserSessions(target.id, auth.token);

      if (cloudState.snapshot) {
        cloudState.snapshot.users = authUsers.map(toSafeUser);
        appendAudit(target.name, target.role, 'CHANGE_PASSWORD', 'Definiu/alterou a própria senha pessoal com criptografia.');
        cloudState.version = (cloudState.version || 0) + 1;
        cloudState.updatedAt = new Date().toISOString();
        saveState();
      }
      return sendJson(req, res, 200, { ok: true, user: toSafeUser(target), mustChangePassword: false });
    } catch (_) {
      return sendJson(req, res, 400, { ok: false, error: 'Erro ao atualizar senha.' });
    }
  }

  if (pathname === '/api/users/save' && req.method === 'POST') {
    const auth = getAuthSession(req);
    if (!auth || !isMaster(auth.user) || auth.user.mustChangePassword) {
      return sendJson(req, res, 403, { ok: false, error: 'Apenas Administrador Master pode gerenciar operadores.' });
    }
    try {
      const body = await readJsonBody(req);
      const uid = String(body.id || '').trim();
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const role = String(body.role || 'arbitro').trim();
      const roleLabel = String(body.roleLabel || 'Árbitro / Anotador').trim();
      const provPass = String(body.provisionalPassword || '').trim();
      const cats = Array.isArray(body.categories) ? body.categories : [];
      if (!name || !email || !cats.length) return sendJson(req, res, 400, { ok: false, error: 'Preencha nome, e-mail e categorias.' });

      const authUsers = loadAuthUsers();
      if (authUsers.some((u) => u.email.toLowerCase() === email && u.id !== uid)) {
        return sendJson(req, res, 409, { ok: false, error: 'E-mail já cadastrado.' });
      }
      const now = new Date().toISOString();
      let saved;
      if (uid) {
        const existing = authUsers.find((u) => u.id === uid);
        if (!existing) return sendJson(req, res, 404, { ok: false, error: 'Operador não encontrado.' });
        const masters = authUsers.filter(isMaster).length;
        if (isMaster(existing) && !cats.includes('administracao') && masters <= 1) {
          return sendJson(req, res, 400, { ok: false, error: 'Não é possível rebaixar o único Master ativo.' });
        }
        existing.name = name;
        existing.email = email;
        existing.role = role;
        existing.roleLabel = roleLabel;
        existing.categories = cats;
        if (provPass) {
          if (provPass.length < 6) return sendJson(req, res, 400, { ok: false, error: 'Senha provisória mínima de 6 caracteres.' });
          existing.passHash = hashPassword(provPass);
          existing.mustChangePassword = true;
          existing.passwordUpdatedAt = now;
          revokeUserSessions(existing.id);
        }
        saved = existing;
      } else {
        if (provPass.length < 6) return sendJson(req, res, 400, { ok: false, error: 'Defina uma senha provisória de pelo menos 6 caracteres.' });
        saved = {
          id: 'usr_' + Date.now(),
          name,
          email,
          role,
          roleLabel,
          categories: cats,
          passHash: hashPassword(provPass),
          mustChangePassword: true,
          passwordUpdatedAt: now
        };
        authUsers.push(saved);
      }
      saveAuthUsers(authUsers);
      if (cloudState.snapshot) {
        cloudState.snapshot.users = authUsers.map(toSafeUser);
        appendAudit(auth.user.name, auth.user.role, uid ? 'EDIT_USER_RBAC' : 'ADD_USER', `Salvou operador ${name} (${roleLabel}).`);
        cloudState.version = (cloudState.version || 0) + 1;
        cloudState.updatedAt = now;
        saveState();
      }
      return sendJson(req, res, 200, { ok: true, user: toSafeUser(saved), users: authUsers.map(toSafeUser) });
    } catch (_) {
      return sendJson(req, res, 400, { ok: false, error: 'Erro ao salvar operador.' });
    }
  }

  if (pathname === '/api/users/reset-password' && req.method === 'POST') {
    const auth = getAuthSession(req);
    if (!auth || !isMaster(auth.user) || auth.user.mustChangePassword) {
      return sendJson(req, res, 403, { ok: false, error: 'Apenas Master pode redefinir senhas provisórias.' });
    }
    try {
      const body = await readJsonBody(req);
      const uid = String(body.id || '').trim();
      const provPass = String(body.provisionalPassword || '').trim();
      if (!uid || provPass.length < 6) return sendJson(req, res, 400, { ok: false, error: 'Senha provisória mínima de 6 caracteres.' });
      const authUsers = loadAuthUsers();
      const target = authUsers.find((u) => u.id === uid);
      if (!target) return sendJson(req, res, 404, { ok: false, error: 'Usuário não encontrado.' });
      target.passHash = hashPassword(provPass);
      target.mustChangePassword = true;
      target.passwordUpdatedAt = new Date().toISOString();
      saveAuthUsers(authUsers);
      revokeUserSessions(target.id);
      if (cloudState.snapshot) {
        cloudState.snapshot.users = authUsers.map(toSafeUser);
        appendAudit(auth.user.name, auth.user.role, 'RESET_PROVISIONAL_PASS', `Gerou senha provisória para ${target.name}.`);
        cloudState.version = (cloudState.version || 0) + 1;
        cloudState.updatedAt = new Date().toISOString();
        saveState();
      }
      return sendJson(req, res, 200, { ok: true, users: authUsers.map(toSafeUser) });
    } catch (_) {
      return sendJson(req, res, 400, { ok: false, error: 'Erro ao redefinir senha.' });
    }
  }

  if (pathname === '/api/users/delete' && req.method === 'POST') {
    const auth = getAuthSession(req);
    if (!auth || !isMaster(auth.user) || auth.user.mustChangePassword) {
      return sendJson(req, res, 403, { ok: false, error: 'Apenas Master pode excluir operadores.' });
    }
    try {
      const body = await readJsonBody(req);
      const uid = String(body.id || '').trim();
      if (uid === 'usr_master' || uid === auth.user.id) return sendJson(req, res, 400, { ok: false, error: 'Conta protegida.' });
      const authUsers = loadAuthUsers();
      const target = authUsers.find((u) => u.id === uid);
      if (!target) return sendJson(req, res, 404, { ok: false, error: 'Usuário não encontrado.' });
      if (isMaster(target) && authUsers.filter(isMaster).length <= 1) {
        return sendJson(req, res, 400, { ok: false, error: 'Não é possível remover o único Master.' });
      }
      const next = authUsers.filter((u) => u.id !== uid);
      saveAuthUsers(next);
      revokeUserSessions(uid);
      if (cloudState.snapshot) {
        cloudState.snapshot.users = next.map(toSafeUser);
        appendAudit(auth.user.name, auth.user.role, 'DELETE_USER', `Removeu operador ${target.name}.`);
        cloudState.version = (cloudState.version || 0) + 1;
        cloudState.updatedAt = new Date().toISOString();
        saveState();
      }
      return sendJson(req, res, 200, { ok: true, users: next.map(toSafeUser) });
    } catch (_) {
      return sendJson(req, res, 400, { ok: false, error: 'Erro ao excluir operador.' });
    }
  }

  if (pathname === '/api/public-live' && req.method === 'GET') {
    const s = cloudState.snapshot;
    return sendJson(req, res, 200, {
      version: cloudState.version || 0,
      updatedAt: cloudState.updatedAt,
      liveState: cloudState.liveState,
      publicSnapshot: s ? {
        meta: s.meta,
        catalog: s.catalog,
        teamProfiles: s.teamProfiles,
        matches: s.matches,
        gincana: s.gincana,
        podiums: s.podiums
      } : null
    });
  }

  if (pathname === '/api/state' && req.method === 'GET') {
    const auth = getAuthSession(req);
    if (!auth) return sendJson(req, res, 401, { ok: false, error: 'Autenticação obrigatória.' });
    if (cloudState.snapshot) {
      cloudState.snapshot.users = loadAuthUsers().map(toSafeUser);
    }
    return sendJson(req, res, 200, cloudState);
  }

  if (pathname === '/api/sync' && req.method === 'POST') {
    const auth = getAuthSession(req);
    if (!auth) return sendJson(req, res, 401, { ok: false, error: 'Autenticação obrigatória.' });
    if (auth.user.mustChangePassword) return sendJson(req, res, 403, { ok: false, error: 'Troque sua senha provisória antes de operar.' });
    try {
      const body = await readJsonBody(req);
      cloudState.version = (cloudState.version || 0) + 1;
      cloudState.updatedAt = new Date().toISOString();
      if (body.snapshot) {
        const nextSnap = body.snapshot;
        nextSnap.users = loadAuthUsers().map(toSafeUser);
        if (!isMaster(auth.user) && cloudState.snapshot && Array.isArray(cloudState.snapshot.auditLogs)) {
          if (!Array.isArray(nextSnap.auditLogs) || nextSnap.auditLogs.length < cloudState.snapshot.auditLogs.length) {
            nextSnap.auditLogs = cloudState.snapshot.auditLogs;
          }
        }
        cloudState.snapshot = nextSnap;
      }
      if (body.liveState !== undefined) cloudState.liveState = body.liveState;
      saveState();

      broadcastRealtime({
        type: body.type || 'SYNC_UPDATE',
        payload: body.payload || null,
        liveState: cloudState.liveState,
        version: cloudState.version,
        timestamp: Date.now()
      });

      return sendJson(req, res, 200, { ok: true, version: cloudState.version, updatedAt: cloudState.updatedAt });
    } catch (err) {
      return sendJson(req, res, 400, { ok: false, error: err.message });
    }
  }

  if (pathname === '/api/stream' && req.method === 'GET') {
    res.writeHead(200, {
      ...securityHeaders(req),
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive'
    });
    res.write(`data: ${JSON.stringify({ type: 'CONNECTED', liveState: cloudState.liveState, version: cloudState.version })}\n\n`);
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  // Static File Serving (bloqueia /data/, dotfiles e scripts do servidor)
  const relPath = pathname === '/' ? '/index.html' : pathname;
  const normLower = relPath.toLowerCase().replace(/\\/g, '/');
  if (
    normLower.startsWith('/data/') || normLower === '/data' ||
    /\/\./.test(normLower) ||
    /\.(ps1|bat|cmd|log|env|bak)$/.test(normLower) ||
    normLower === '/server.js' || normLower === '/package.json'
  ) {
    res.writeHead(403, { ...securityHeaders(req), 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 - Acesso negado');
    return;
  }

  const fullPath = path.resolve(path.join(ROOT, relPath));
  if (!fullPath.startsWith(ROOT_WITH_SEP)) {
    res.writeHead(403, { ...securityHeaders(req), 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 - Acesso negado');
    return;
  }

  fs.stat(fullPath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { ...securityHeaders(req), 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 - Arquivo não encontrado');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      ...securityHeaders(req),
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300'
    });
    fs.createReadStream(fullPath).pipe(res);
  });
});

// WebSocket somente-leitura para broadcast em tempo real (Telão / clientes)
server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }
  const acceptKey = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${acceptKey}\r\n\r\n`
  );
  wsClients.add(socket);
  try {
    socket.write(encodeWsFrame(JSON.stringify({
      type: 'CONNECTED',
      liveState: cloudState.liveState,
      version: cloudState.version,
      timestamp: Date.now()
    })));
  } catch (_) {}
  socket.on('close', () => wsClients.delete(socket));
  socket.on('error', () => wsClients.delete(socket));
});

function getLocalIPs() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) ips.push(net.address);
    }
  }
  return ips;
}

server.listen(PORT, '0.0.0.0', () => {
  const ips = getLocalIPs();
  console.log('==============================================================');
  console.log('  SISTEMA JIP 2027 — SERVIDOR SEGURO (AUTH + RBAC + WS)');
  console.log('==============================================================');
  console.log(`  Login:   http://localhost:${PORT}/login.html`);
  console.log(`  Hub:     http://localhost:${PORT}/index.html`);
  console.log(`  Telão:   http://localhost:${PORT}/telao.html (público)`);
  if (ips.length) {
    console.log('  Rede Wi-Fi (tablets/celulares da comissão):');
    ips.forEach((ip) => console.log(`    -> http://${ip}:${PORT}/login.html`));
  }
  console.log('==============================================================');
});
