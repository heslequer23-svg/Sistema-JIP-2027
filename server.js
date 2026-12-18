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
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const PORT = Number(process.env.PORT || process.argv[2] || 8086);
const ROOT = path.resolve(__dirname);
const ROOT_WITH_SEP = ROOT.endsWith(path.sep) ? ROOT : ROOT + path.sep;
const DATA_DIR = path.join(ROOT, 'data');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');
const BACKUPS_DIR_WITH_SEP = BACKUPS_DIR.endsWith(path.sep) ? BACKUPS_DIR : BACKUPS_DIR + path.sep;
const STATE_FILE = path.join(DATA_DIR, 'jip2027-cloud-state.json');
const AUTH_FILE = path.join(DATA_DIR, 'jip2027-auth.json');
const AI_CONFIG_FILE = path.join(DATA_DIR, 'jip2027-ai.json');
const MAX_BODY_BYTES = 15 * 1024 * 1024;
const MAX_SERVER_BACKUPS = 30;
const IDLE_MS = 60 * 60 * 1000;
const MAX_SESSION_MS = 12 * 60 * 60 * 1000;

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(BACKUPS_DIR)) {
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
}

function toBackupSlug(text) {
  const clean = String(text || 'snapshot')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
    .replace(/-+$/, '');
  return clean || 'snapshot';
}

function resolveSafeBackupPath(filename) {
  const name = String(filename || '').trim();
  if (!/^[a-zA-Z0-9._-]+\.json$/.test(name)) return null;
  const full = path.resolve(path.join(BACKUPS_DIR, name));
  if (!full.startsWith(BACKUPS_DIR_WITH_SEP)) return null;
  return full;
}

function loadAiConfig() {
  try {
    if (fs.existsSync(AI_CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(AI_CONFIG_FILE, 'utf8'));
      return {
        enabled: Boolean(parsed.enabled && parsed.apiKey),
        model: String(parsed.model || 'gemini-4-hydrogen'),
        apiKey: String(parsed.apiKey || '').trim()
      };
    }
  } catch (_) {}
  return { enabled: false, model: 'gemini-4-hydrogen', apiKey: '' };
}

function saveAiConfig(cfg) {
  fs.writeFileSync(AI_CONFIG_FILE, JSON.stringify(cfg, null, 2), 'utf8');
}

function extractGeminiInteractionText(data) {
  if (!data) return '';
  if (typeof data.output_text === 'string' && data.output_text.trim()) return data.output_text.trim();
  const parts = [];
  if (Array.isArray(data.steps)) {
    for (const st of data.steps) {
      if (!st) continue;
      if (Array.isArray(st.content)) {
        for (const item of st.content) {
          if (item && typeof item.text === 'string') parts.push(item.text);
        }
      } else if (st.content && Array.isArray(st.content.parts)) {
        for (const p of st.content.parts) {
          if (p && typeof p.text === 'string') parts.push(p.text);
        }
      }
    }
  }
  if (!parts.length && Array.isArray(data.outputs)) {
    for (const o of data.outputs) {
      if (o && typeof o.text === 'string') parts.push(o.text);
    }
  }
  return parts.join('\n').trim();
}

function callGeminiInteractions(apiKey, payloadObj) {
  return new Promise((resolve, reject) => {
    const bodyStr = JSON.stringify(payloadObj);
    const req = https.request(
      'https://generativelanguage.googleapis.com/v1/interactions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Length': Buffer.byteLength(bodyStr),
          'x-goog-api-key': apiKey
        },
        timeout: 25000
      },
      (resp) => {
        let raw = '';
        resp.on('data', (c) => { raw += c; });
        resp.on('end', () => {
          if (resp.statusCode >= 200 && resp.statusCode < 300) {
            try { resolve(JSON.parse(raw)); } catch (e) { reject(e); }
          } else {
            reject(new Error(`Gemini HTTP ${resp.statusCode}: ${raw.slice(0, 140)}`));
          }
        });
      }
    );
    req.on('timeout', () => { req.destroy(new Error('Tempo esgotado na Gemini API.')); });
    req.on('error', reject);
    req.write(bodyStr);
    req.end();
  });
}

function saveServerBackupFile(snapshotObj, label, actorName, kind = 'manual') {
  if (!snapshotObj) return null;
  const clone = JSON.parse(JSON.stringify(snapshotObj));
  clone.users = loadAuthUsers().map(toSafeUser);
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const filename = `jip2027-bkp-${stamp}-${toBackupSlug(label)}.json`;
  const targetPath = resolveSafeBackupPath(filename);
  clone.backupMeta = {
    app: 'Sistema JIP 2027',
    mode: 'full',
    label: String(label || 'Backup do Servidor').trim(),
    kind: kind === 'auto' ? 'auto' : 'manual',
    exportedAt: now.toISOString(),
    exportedBy: actorName || 'Master',
    source: 'server-disk'
  };
  const jsonText = JSON.stringify(clone, null, 2);
  fs.writeFileSync(targetPath, jsonText, 'utf8');

  const files = fs.readdirSync(BACKUPS_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => ({ f, mtime: fs.statSync(path.join(BACKUPS_DIR, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  for (const old of files.slice(MAX_SERVER_BACKUPS)) {
    try { fs.unlinkSync(path.join(BACKUPS_DIR, old.f)); } catch (_) {}
  }

  const stat = fs.statSync(targetPath);
  return {
    filename,
    sizeKb: Math.max(1, Math.round(stat.size / 1024)),
    modifiedAt: stat.mtime.toISOString(),
    label: clone.backupMeta.label,
    kind: clone.backupMeta.kind,
    createdBy: clone.backupMeta.exportedBy,
    athletesCount: Array.isArray(clone.athletes) ? clone.athletes.length : 0,
    matchesCount: Array.isArray(clone.matches) ? clone.matches.length : 0
  };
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
  arbitro: ['hub_consulta', 'arbitragem'],
  orientador: ['hub_consulta', 'times', 'calendario', 'chaveamento', 'classificacao', 'inscricoes', 'sala_vidro']
};

function getUserCategories(u) {
  if (u && Array.isArray(u.categories) && u.categories.length > 0) return u.categories;
  return [...(DEFAULT_CATEGORIES[u && u.role] || DEFAULT_CATEGORIES.arbitro)];
}

function isMaster(u) {
  return Boolean(u) && getUserCategories(u).includes('administracao');
}

function canManageAllMatches(u) {
  if (!u) return false;
  const cats = getUserCategories(u);
  return cats.includes('administracao') || cats.includes('sala_vidro') || cats.includes('chaveamento');
}

function normalizeMatchText(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function isMatchAssignedToUser(matchObj, userObj) {
  if (!matchObj || !userObj) return false;
  if (matchObj.refereeId) return String(matchObj.refereeId) === String(userObj.id);
  if (matchObj.refereeEmail) return String(matchObj.refereeEmail).toLowerCase() === String(userObj.email || '').toLowerCase();
  if (matchObj.referee && userObj.name) return normalizeMatchText(matchObj.referee) === normalizeMatchText(userObj.name);
  return false;
}

function onlyKnockoutSlotAdvanced(oldM, newM) {
  if (!oldM || !newM) return false;
  const sameScore = Number(oldM.scoreA || 0) === Number(newM.scoreA || 0) && Number(oldM.scoreB || 0) === Number(newM.scoreB || 0);
  const sameStatus = String(oldM.status || '') === String(newM.status || '');
  const sameWo = String(oldM.woWinner || '') === String(newM.woWinner || '');
  const oldEv = Array.isArray(oldM.events) ? oldM.events.length : 0;
  const newEv = Array.isArray(newM.events) ? newM.events.length : 0;
  return sameScore && sameStatus && sameWo && oldEv === newEv;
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

function hashPassword(password, salt = '') {
  const s = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), s, 32, { N: 16384, r: 8, p: 1 });
  return `scrypt1$${s}$${derived.toString('hex')}`;
}

function hashLegacySha256i(password, salt, iters = 5000) {
  let h = crypto.createHash('sha256').update(`jip2027:${salt}:${password}`, 'utf8').digest();
  for (let i = 1; i < iters; i++) {
    h = crypto.createHash('sha256').update(h).digest();
  }
  return `sha256i$${iters}$${salt}$${h.toString('hex')}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts[0] === 'scrypt1' && parts.length === 3) {
    const expected = hashPassword(password, parts[1]);
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(storedHash, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  if (parts[0] === 'sha256i' && parts.length === 4) {
    const expected = hashLegacySha256i(password, parts[2], Number(parts[1]) || 5000);
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(storedHash, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  return false;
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
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ws: wss: https://generativelanguage.googleapis.com; object-src 'none'; base-uri 'self'; frame-ancestors 'self'",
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

function stripProtoKeys(val) {
  if (Array.isArray(val)) return val.map(stripProtoKeys);
  if (val && typeof val === 'object') {
    const out = {};
    for (const k of Object.keys(val)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      out[k] = stripProtoKeys(val[k]);
    }
    return out;
  }
  return val;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const cl = Number(req.headers['content-length'] || 0);
    if (cl > MAX_BODY_BYTES) {
      req.destroy();
      reject(new Error('Payload muito grande'));
      return;
    }
    let raw = '';
    let bytes = 0;
    let settled = false;
    req.on('data', (chunk) => {
      if (settled) return;
      bytes += Buffer.byteLength(chunk, 'utf8');
      if (bytes > MAX_BODY_BYTES) {
        settled = true;
        req.destroy();
        reject(new Error('Payload muito grande'));
        return;
      }
      raw += chunk;
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      try {
        const parsed = raw ? JSON.parse(raw) : {};
        resolve(stripProtoKeys(parsed));
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', (e) => {
      if (!settled) { settled = true; reject(e); }
    });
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

  if (req.method === 'POST' && req.headers.origin && !isAllowedOrigin(req.headers.origin)) {
    return sendJson(req, res, 403, { ok: false, error: 'Origem não autorizada para escrita.' });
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
      if (typeof user.passHash === 'string' && user.passHash.startsWith('sha256i$')) {
        user.passHash = hashPassword(pass);
        saveAuthUsers(authUsers);
      }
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
    const sanitizePublicMatch = (m) => {
      if (!m || typeof m !== 'object') return m;
      return {
        id: m.id,
        competition: m.competition,
        modality: m.modality,
        gender: m.gender,
        grade: m.grade,
        category: m.category,
        phase: m.phase,
        bracketSlot: m.bracketSlot,
        teamA: m.teamA,
        teamB: m.teamB,
        scoreA: m.scoreA,
        scoreB: m.scoreB,
        woWinner: m.woWinner || null,
        day: m.day,
        time: m.time,
        venue: m.venue,
        status: m.status,
        currentPeriod: m.currentPeriod,
        clockSeconds: m.clockSeconds,
        clockRunning: Boolean(m.clockRunning),
        periodScores: m.periodScores || null,
        stoppageByPeriod: m.stoppageByPeriod || null,
        penalties: m.penalties || null,
        blueCardTimers: m.blueCardTimers || null,
        redCardTimers: m.redCardTimers || null,
        mvp: m.mvp || null,
        finalizedAt: m.finalizedAt || null,
        referee: m.referee || '',
        events: Array.isArray(m.events) ? m.events.map((ev) => ({
          id: ev.id,
          type: ev.type,
          team: ev.team,
          teamId: ev.teamId,
          minute: ev.minute,
          period: ev.period,
          athleteName: ev.athleteName || '',
          points: ev.points
        })) : []
      };
    };
    return sendJson(req, res, 200, {
      version: cloudState.version || 0,
      updatedAt: cloudState.updatedAt,
      liveState: cloudState.liveState,
      publicSnapshot: s ? {
        meta: s.meta,
        catalog: s.catalog,
        teamProfiles: s.teamProfiles,
        matches: Array.isArray(s.matches) ? s.matches.map(sanitizePublicMatch) : [],
        gincana: s.gincana,
        podiums: s.podiums,
        awards: s.awards || []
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
      const isOrientador = auth.user.role === 'orientador';
      if (isOrientador) {
        const syncTypeOri = String(body.type || '').toUpperCase();
        const secsOri = Array.isArray(body.changedSections) ? body.changedSections : [];
        const hasMatchesOri = (Array.isArray(body.changedMatches) && body.changedMatches.length > 0) ||
          (Array.isArray(body.removedMatchIds) && body.removedMatchIds.length > 0);
        if (syncTypeOri !== 'REQUEST_CHANGE' || secsOri.length !== 1 || secsOri[0] !== 'changeRequests' || hasMatchesOri) {
          return sendJson(req, res, 403, { ok: false, error: 'Perfil Orientador só pode enviar solicitações de alteração para aprovação.' });
        }
      }
      if (!isMaster(auth.user)) {
        const syncType = String(body.type || '').toUpperCase();
        if (['FACTORY_RESET_ALL', 'RESTORE_BACKUP', 'RESET_RESULTS'].includes(syncType)) {
          return sendJson(req, res, 403, { ok: false, error: 'Operação destrutiva restrita ao Administrador Master.' });
        }
        if (body.snapshot && cloudState.snapshot) {
          const oldAth = Array.isArray(cloudState.snapshot.athletes) ? cloudState.snapshot.athletes.length : 0;
          const newAth = Array.isArray(body.snapshot.athletes) ? body.snapshot.athletes.length : 0;
          const oldMat = Array.isArray(cloudState.snapshot.matches) ? cloudState.snapshot.matches.length : 0;
          const newMat = Array.isArray(body.snapshot.matches) ? body.snapshot.matches.length : 0;
          const wantsEmpty = Boolean(body.snapshot.catalog && body.snapshot.catalog.allowEmpty);
          if (wantsEmpty || (oldAth > 0 && newAth === 0) || (oldMat > 0 && newMat === 0)) {
            return sendJson(req, res, 403, { ok: false, error: 'Apenas Administrador Master pode zerar atletas, partidas ou catálogo.' });
          }
        }
        const curMatchMap = new Map((cloudState.snapshot.matches || []).filter((em) => em && em.id).map((em) => [em.id, em]));
        const isFinalizedResultTampered = (ex, incoming) => {
          if (!ex || ex.status !== 'finalizada' || !incoming) return false;
          const keys = ['status', 'scoreA', 'scoreB', 'woWinner', 'periodScores', 'events', 'signatures', 'observations', 'finalizedAt', 'mvp'];
          return keys.some((k) => JSON.stringify(ex[k] ?? null) !== JSON.stringify(incoming[k] ?? null));
        };
        if (Array.isArray(body.changedMatches) && body.changedMatches.length > 0) {
          for (const cm of body.changedMatches) {
            if (cm && cm.id && isFinalizedResultTampered(curMatchMap.get(cm.id), cm)) {
              return sendJson(req, res, 403, { ok: false, error: `Retificação de súmula finalizada (${cm.id}) é exclusiva do Administrador Master.` });
            }
          }
        } else if (syncType !== 'LIVE_EVENT' && body.snapshot && Array.isArray(body.snapshot.matches)) {
          for (const im of body.snapshot.matches) {
            if (im && im.id && isFinalizedResultTampered(curMatchMap.get(im.id), im)) {
              return sendJson(req, res, 403, { ok: false, error: `Retificação de súmula finalizada (${im.id}) é exclusiva do Administrador Master.` });
            }
          }
        }
        if (!canManageAllMatches(auth.user) && cloudState.snapshot) {
          if (Array.isArray(body.removedMatchIds) && body.removedMatchIds.length > 0) {
            return sendJson(req, res, 403, { ok: false, error: 'Perfil Árbitro não tem permissão para excluir partidas.' });
          }
          if (Array.isArray(body.changedSections) && body.changedSections.length > 0) {
            return sendJson(req, res, 403, { ok: false, error: 'Perfil Árbitro não tem permissão para alterar cadastros, classificação, Gincana ou suspensões.' });
          }
          if (Array.isArray(body.changedMatches) && body.changedMatches.length > 0) {
            for (const cm of body.changedMatches) {
              if (!cm || !cm.id) continue;
              const ex = curMatchMap.get(cm.id);
              if (!ex) return sendJson(req, res, 403, { ok: false, error: `Perfil Árbitro não pode criar novas partidas (${cm.id}).` });
              if (!isMatchAssignedToUser(ex, auth.user) && !onlyKnockoutSlotAdvanced(ex, cm)) {
                return sendJson(req, res, 403, { ok: false, error: `Acesso negado: você não está escalado para arbitrar a partida ${cm.id}.` });
              }
            }
          } else if (syncType === 'LIVE_EVENT' && body.liveState && body.liveState.matchId) {
            const ex = curMatchMap.get(body.liveState.matchId);
            if (ex && !isMatchAssignedToUser(ex, auth.user)) {
              return sendJson(req, res, 403, { ok: false, error: `Acesso negado: você não está escalado para transmitir a partida ${body.liveState.matchId}.` });
            }
          } else if (syncType !== 'LIVE_EVENT' && body.snapshot && Array.isArray(body.snapshot.matches)) {
            for (const im of body.snapshot.matches) {
              if (!im || !im.id) continue;
              const ex = curMatchMap.get(im.id);
              if (ex && !isMatchAssignedToUser(ex, auth.user) && !onlyKnockoutSlotAdvanced(ex, im)) {
                return sendJson(req, res, 403, { ok: false, error: `Acesso negado: tentativa de alterar partida não designada (${im.id}).` });
              }
            }
          }
        }
      }
      const prevVer = cloudState.version || 0;
      const syncType = String(body.type || '').toUpperCase();
      const fullReplaceTypes = ['FACTORY_RESET_ALL', 'RESTORE_BACKUP', 'RESET_RESULTS', 'RELOAD_SIMULATION', 'INIT', 'INIT_SNAPSHOT'];
      const baseVer = body.baseVersion !== undefined && body.baseVersion !== null ? Number(body.baseVersion) : prevVer;
      const isStaleMerge = Boolean(cloudState.snapshot) && !fullReplaceTypes.includes(syncType) && baseVer > 0 && baseVer < prevVer;

      cloudState.version = prevVer + 1;
      cloudState.updatedAt = new Date().toISOString();
      if (isOrientador) {
        const nextSnap = cloudState.snapshot || body.snapshot || {};
        const reqMap = new Map();
        (nextSnap.changeRequests || []).forEach((rq) => { if (rq && rq.id) reqMap.set(rq.id, rq); });
        const incomingReqs = body.snapshot && Array.isArray(body.snapshot.changeRequests) ? body.snapshot.changeRequests : [];
        incomingReqs.forEach((rq) => {
          if (rq && rq.id && !reqMap.has(rq.id)) {
            reqMap.set(rq.id, {
              ...rq,
              status: 'pendente',
              requestedBy: auth.user.name,
              requestedById: auth.user.id,
              requestedByRole: auth.user.role,
              reviewedBy: '',
              reviewedAt: ''
            });
          }
        });
        nextSnap.changeRequests = Array.from(reqMap.values())
          .sort((a, b) => String(b.requestedAt || '').localeCompare(String(a.requestedAt || '')))
          .slice(0, 200);
        nextSnap.users = loadAuthUsers().map(toSafeUser);
        cloudState.snapshot = nextSnap;
      } else if (isStaleMerge) {
        const nextSnap = cloudState.snapshot;
        if (Array.isArray(body.changedMatches) && body.changedMatches.length > 0) {
          const matchMap = new Map();
          (nextSnap.matches || []).forEach((em) => { if (em && em.id) matchMap.set(em.id, em); });
          body.changedMatches.forEach((cm) => { if (cm && cm.id) matchMap.set(cm.id, cm); });
          if (Array.isArray(body.removedMatchIds)) {
            body.removedMatchIds.forEach((rid) => matchMap.delete(rid));
          }
          nextSnap.matches = Array.from(matchMap.values());
        } else if (Array.isArray(body.removedMatchIds) && body.removedMatchIds.length > 0) {
          const remSet = new Set(body.removedMatchIds);
          nextSnap.matches = (nextSnap.matches || []).filter((em) => em && !remSet.has(em.id));
        }
        if (Array.isArray(body.changedSections) && body.snapshot) {
          const allowedSecs = ['athletes', 'catalog', 'teamProfiles', 'gincana', 'gincanaEntries', 'podiums', 'awards', 'suspensions', 'servedSuspensions', 'changeRequests'];
          body.changedSections.forEach((sec) => {
            if (allowedSecs.includes(sec) && body.snapshot[sec] !== undefined) {
              nextSnap[sec] = body.snapshot[sec];
            }
          });
        }
        if (body.snapshot && Array.isArray(body.snapshot.auditLogs)) {
          const logMap = new Map();
          (nextSnap.auditLogs || []).forEach((lg) => { if (lg && lg.id) logMap.set(lg.id, lg); });
          body.snapshot.auditLogs.forEach((lg) => {
            if (lg && lg.id && !logMap.has(lg.id)) {
              const safeLg = isMaster(auth.user) ? lg : { ...lg, actor: auth.user.name, role: auth.user.role };
              logMap.set(lg.id, safeLg);
            }
          });
          nextSnap.auditLogs = Array.from(logMap.values())
            .sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')))
            .slice(0, 500);
        }
        nextSnap.users = loadAuthUsers().map(toSafeUser);
        cloudState.snapshot = nextSnap;
      } else if (body.snapshot) {
        const nextSnap = body.snapshot;
        nextSnap.users = loadAuthUsers().map(toSafeUser);
        if (!isMaster(auth.user) && cloudState.snapshot && Array.isArray(cloudState.snapshot.auditLogs)) {
          const logMap = new Map();
          cloudState.snapshot.auditLogs.forEach((lg) => { if (lg && lg.id) logMap.set(lg.id, lg); });
          if (Array.isArray(nextSnap.auditLogs)) {
            nextSnap.auditLogs.forEach((lg) => {
              if (lg && lg.id && !logMap.has(lg.id)) {
                logMap.set(lg.id, { ...lg, actor: auth.user.name, role: auth.user.role });
              }
            });
          }
          nextSnap.auditLogs = Array.from(logMap.values())
            .sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')))
            .slice(0, 500);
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

      return sendJson(req, res, 200, isStaleMerge
        ? { ok: true, version: cloudState.version, updatedAt: cloudState.updatedAt, merged: true, snapshot: cloudState.snapshot }
        : { ok: true, version: cloudState.version, updatedAt: cloudState.updatedAt });
    } catch (err) {
      return sendJson(req, res, 400, { ok: false, error: err.message });
    }
  }

  if (pathname === '/api/backups/list' && req.method === 'GET') {
    const auth = getAuthSession(req);
    if (!auth || !isMaster(auth.user) || auth.user.mustChangePassword) {
      return sendJson(req, res, 403, { ok: false, error: 'Apenas Administrador Master pode listar backups do servidor.' });
    }
    try {
      const files = fs.readdirSync(BACKUPS_DIR)
        .filter((f) => f.endsWith('.json'))
        .map((f) => {
          const full = path.join(BACKUPS_DIR, f);
          const stat = fs.statSync(full);
          let label = f.replace(/\.json$/i, '');
          let kind = 'manual';
          let createdBy = '-';
          let athletesCount = 0;
          let matchesCount = 0;
          try {
            const parsed = JSON.parse(fs.readFileSync(full, 'utf8'));
            if (parsed.backupMeta) {
              if (parsed.backupMeta.label) label = String(parsed.backupMeta.label);
              if (parsed.backupMeta.kind) kind = String(parsed.backupMeta.kind);
              if (parsed.backupMeta.exportedBy) createdBy = String(parsed.backupMeta.exportedBy);
            }
            if (Array.isArray(parsed.athletes)) athletesCount = parsed.athletes.length;
            if (Array.isArray(parsed.matches)) matchesCount = parsed.matches.length;
          } catch (_) {}
          return {
            filename: f,
            sizeKb: Math.max(1, Math.round(stat.size / 1024)),
            modifiedAt: stat.mtime.toISOString(),
            label,
            kind,
            createdBy,
            athletesCount,
            matchesCount,
            _mtime: stat.mtimeMs
          };
        })
        .sort((a, b) => b._mtime - a._mtime)
        .map(({ _mtime, ...item }) => item);
      return sendJson(req, res, 200, { ok: true, backups: files, dir: 'data/backups/' });
    } catch (_) {
      return sendJson(req, res, 500, { ok: false, error: 'Erro ao listar backups no disco.' });
    }
  }

  if (pathname === '/api/backups/save' && req.method === 'POST') {
    const auth = getAuthSession(req);
    if (!auth || !isMaster(auth.user) || auth.user.mustChangePassword) {
      return sendJson(req, res, 403, { ok: false, error: 'Apenas Administrador Master pode salvar backups no servidor.' });
    }
    try {
      const body = await readJsonBody(req);
      const label = String((body && body.label) || 'Backup Manual').trim();
      const kind = body && body.kind === 'auto' ? 'auto' : 'manual';
      const snapToSave = (body && body.snapshot) || cloudState.snapshot;
      if (!snapToSave) return sendJson(req, res, 400, { ok: false, error: 'Nenhum estado disponível para backup.' });
      const saved = saveServerBackupFile(snapToSave, label, auth.user.name, kind);
      if (cloudState.snapshot) {
        appendAudit(auth.user.name, auth.user.role, 'SERVER_BACKUP_SAVE', `Gravou backup no servidor: ${saved.filename} (${label}).`);
        saveState();
      }
      return sendJson(req, res, 200, { ok: true, backup: saved });
    } catch (_) {
      return sendJson(req, res, 400, { ok: false, error: 'Erro ao gravar backup no servidor.' });
    }
  }

  if (pathname === '/api/backups/restore' && req.method === 'POST') {
    const auth = getAuthSession(req);
    if (!auth || !isMaster(auth.user) || auth.user.mustChangePassword) {
      return sendJson(req, res, 403, { ok: false, error: 'Apenas Administrador Master pode restaurar backups do servidor.' });
    }
    try {
      const body = await readJsonBody(req);
      const fname = String((body && body.filename) || '').trim();
      const mode = String((body && body.mode) || 'full').trim();
      const targetPath = resolveSafeBackupPath(fname);
      if (!targetPath || !fs.existsSync(targetPath)) {
        return sendJson(req, res, 404, { ok: false, error: 'Backup não encontrado no servidor.' });
      }
      if (cloudState.snapshot) {
        saveServerBackupFile(cloudState.snapshot, `Auto pre-restore (${fname})`, auth.user.name, 'auto');
      }
      const incoming = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
      delete incoming.backupMeta;
      const safeUsers = loadAuthUsers().map(toSafeUser);

      let nextSnap = cloudState.snapshot;
      if (mode === 'full' || !nextSnap) {
        nextSnap = incoming;
      } else if (mode === 'results_only') {
        if (Array.isArray(incoming.matches)) nextSnap.matches = incoming.matches;
        if (incoming.podiums) nextSnap.podiums = incoming.podiums;
        if (incoming.gincana) nextSnap.gincana = incoming.gincana;
        if (Array.isArray(incoming.suspensions)) nextSnap.suspensions = incoming.suspensions;
        if (Array.isArray(incoming.servedSuspensions)) nextSnap.servedSuspensions = incoming.servedSuspensions;
      } else if (mode === 'rosters_only') {
        if (Array.isArray(incoming.athletes)) nextSnap.athletes = incoming.athletes;
        if (incoming.teamProfiles) nextSnap.teamProfiles = incoming.teamProfiles;
        if (incoming.catalog) nextSnap.catalog = incoming.catalog;
      } else {
        return sendJson(req, res, 400, { ok: false, error: 'Modo de restauração inválido.' });
      }
      nextSnap.users = safeUsers;
      cloudState.snapshot = nextSnap;
      if (mode !== 'rosters_only' && incoming.liveState !== undefined) {
        cloudState.liveState = incoming.liveState;
      }
      cloudState.version = (cloudState.version || 0) + 1;
      cloudState.updatedAt = new Date().toISOString();
      appendAudit(auth.user.name, auth.user.role, 'SERVER_BACKUP_RESTORE', `Restaurou backup do servidor (${fname}, modo: ${mode}).`);
      saveState();

      broadcastRealtime({
        type: 'SYNC_UPDATE',
        payload: { source: 'server-backup-restore', filename: fname, mode },
        liveState: cloudState.liveState,
        version: cloudState.version,
        timestamp: Date.now()
      });
      return sendJson(req, res, 200, { ok: true, version: cloudState.version, snapshot: cloudState.snapshot });
    } catch (_) {
      return sendJson(req, res, 400, { ok: false, error: 'Erro ao restaurar backup do servidor.' });
    }
  }

  if (pathname === '/api/backups/delete' && req.method === 'POST') {
    const auth = getAuthSession(req);
    if (!auth || !isMaster(auth.user) || auth.user.mustChangePassword) {
      return sendJson(req, res, 403, { ok: false, error: 'Apenas Administrador Master pode excluir backups do servidor.' });
    }
    try {
      const body = await readJsonBody(req);
      const fname = String((body && body.filename) || '').trim();
      const targetPath = resolveSafeBackupPath(fname);
      if (!targetPath || !fs.existsSync(targetPath)) {
        return sendJson(req, res, 404, { ok: false, error: 'Backup não encontrado.' });
      }
      fs.unlinkSync(targetPath);
      if (cloudState.snapshot) {
        appendAudit(auth.user.name, auth.user.role, 'SERVER_BACKUP_DELETE', `Excluiu backup do servidor: ${fname}.`);
        saveState();
      }
      return sendJson(req, res, 200, { ok: true });
    } catch (_) {
      return sendJson(req, res, 400, { ok: false, error: 'Erro ao excluir backup do servidor.' });
    }
  }

  if (pathname === '/api/ai/config' && req.method === 'GET') {
    const auth = getAuthSession(req);
    if (!auth) return sendJson(req, res, 401, { ok: false, error: 'Autenticação obrigatória.' });
    const cfg = loadAiConfig();
    return sendJson(req, res, 200, { ok: true, enabled: Boolean(cfg.enabled && cfg.apiKey), model: cfg.model, hasKey: Boolean(cfg.apiKey) });
  }

  if (pathname === '/api/ai/config' && req.method === 'POST') {
    const auth = getAuthSession(req);
    if (!auth || !isMaster(auth.user) || auth.user.mustChangePassword) {
      return sendJson(req, res, 403, { ok: false, error: 'Apenas Administrador Master pode configurar a Gemini API.' });
    }
    try {
      const body = await readJsonBody(req);
      const cfg = loadAiConfig();
      const allowed = ['gemini-4-hydrogen', 'gemini-4-argon', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
      const model = allowed.includes(String(body.model || '').trim()) ? String(body.model).trim() : cfg.model;
      if (body.clearKey) {
        cfg.apiKey = '';
        cfg.enabled = false;
      } else {
        if (body.apiKey && String(body.apiKey).trim()) cfg.apiKey = String(body.apiKey).trim();
        cfg.model = model;
        cfg.enabled = Boolean(body.enabled && cfg.apiKey);
      }
      saveAiConfig(cfg);
      if (cloudState.snapshot) {
        appendAudit(auth.user.name, auth.user.role, 'CONFIG_GEMINI_AI', `Atualizou configuração Gemini no servidor (ativo=${cfg.enabled}, modelo=${cfg.model}).`);
        saveState();
      }
      return sendJson(req, res, 200, { ok: true, enabled: cfg.enabled, model: cfg.model, hasKey: Boolean(cfg.apiKey) });
    } catch (_) {
      return sendJson(req, res, 400, { ok: false, error: 'Erro ao salvar configuração Gemini.' });
    }
  }

  if (pathname === '/api/ai/chat' && req.method === 'POST') {
    const auth = getAuthSession(req);
    if (!auth || auth.user.mustChangePassword) {
      return sendJson(req, res, 401, { ok: false, error: 'Autenticação obrigatória.' });
    }
    try {
      const body = await readJsonBody(req);
      const cfg = loadAiConfig();
      const useKey = (body.testApiKey && isMaster(auth.user)) ? String(body.testApiKey).trim() : cfg.apiKey;
      if (!useKey) return sendJson(req, res, 400, { ok: false, error: 'Nenhuma chave Gemini API configurada no servidor.' });
      const useModel = String(body.model || cfg.model || 'gemini-4-hydrogen').trim();
      const promptInput = String(body.input || '').trim();
      if (!promptInput) return sendJson(req, res, 400, { ok: false, error: 'Pergunta vazia.' });
      const tryModels = [useModel, ...['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-4-hydrogen'].filter((m) => m !== useModel)];
      let text = '';
      let usedModel = useModel;
      let lastErr = null;
      for (const cand of tryModels) {
        try {
          const gResp = await callGeminiInteractions(useKey, {
            model: cand,
            system_instruction: String(body.systemInstruction || 'Você é a Poli, assistente oficial do Sistema JIP 2027 (Colégio Poliedro). Responda sempre em português do Brasil de acordo com o Regulamento Oficial do JIP 2027.'),
            store: false,
            input: promptInput
          });
          text = extractGeminiInteractionText(gResp);
          if (text) { usedModel = cand; break; }
        } catch (err) {
          lastErr = err;
          if (!/HTTP (503|429)/.test(String(err.message))) break;
        }
      }
      if (!text) return sendJson(req, res, 502, { ok: false, error: (lastErr && lastErr.message) || 'Resposta vazia da Gemini API.' });
      return sendJson(req, res, 200, { ok: true, text, model: usedModel });
    } catch (err) {
      return sendJson(req, res, 502, { ok: false, error: err.message });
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

  // Static File Serving (bloqueia /data/, dotfiles e scripts do servidor após resolução canônica)
  const relPath = pathname === '/' ? '/index.html' : pathname;
  let fullPath = '';
  try {
    fullPath = path.resolve(path.join(ROOT, decodeURIComponent(relPath)));
  } catch (_) {
    res.writeHead(400, { ...securityHeaders(req), 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('400 - Caminho inválido');
    return;
  }
  if (!fullPath.startsWith(ROOT_WITH_SEP)) {
    res.writeHead(403, { ...securityHeaders(req), 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 - Acesso negado');
    return;
  }
  const canonRel = '/' + fullPath.slice(ROOT_WITH_SEP.length).replace(/\\/g, '/').toLowerCase();
  if (
    canonRel.startsWith('/data/') || canonRel === '/data' ||
    /(^|\/)\./.test(canonRel) ||
    /\.(ps1|bat|cmd|log|env|bak)$/.test(canonRel) ||
    canonRel === '/server.js' || canonRel === '/package.json' || canonRel === '/package-lock.json'
  ) {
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
  if (req.headers.origin && !isAllowedOrigin(req.headers.origin)) {
    socket.destroy();
    return;
  }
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
