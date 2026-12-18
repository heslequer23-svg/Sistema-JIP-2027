/**
 * ============================================================================
 * SISTEMA JIP 2027 — CAMADA OFFLINE-FIRST (INDEXEDDB + SYNC CLOUD/WS)
 * ============================================================================
 * - Armazenamento primário em IndexedDB (jip2027_db) com espelho de segurança.
 * - Fila de sincronização offline (syncQueue) que envia alterações automaticamente
 *   quando o servidor local/nuvem (/api/sync) volta a ficar acessível.
 * - Espelhamento em tempo real via WebSocket (quando servido por server.js),
 *   Polling/REST (/api/state no server.ps1) e BroadcastChannel entre abas locais.
 */
(function (window) {
  'use strict';

  const DB_NAME = 'jip2027_db';
  const DB_VERSION = 2;
  const STORE_STATE = 'app_state';
  const STORE_QUEUE = 'sync_queue';
  const STORE_SNAPSHOTS = 'backup_snapshots';
  const LS_BACKUP_KEY = 'jip2027_state_mirror_v1';
  const LS_LAST_BKP_KEY = 'jip2027_last_bkp_export_v1';
  const MAX_LOCAL_SNAPSHOTS = 12;

  let idb = null;
  let memoryState = null;
  let ws = null;
  let serverAvailable = false;
  let pendingSyncCount = 0;
  let lastServerVersion = -1;
  let lastLiveUpdatedAt = 0;
  const listeners = new Set();

  let bc = null;
  try {
    bc = new BroadcastChannel('jip2027_realtime');
  } catch (_) {}

  function syncRulesCatalog() {
    if (memoryState && window.JIPRules && typeof window.JIPRules.syncFromState === 'function') {
      window.JIPRules.syncFromState(memoryState);
    }
  }

  function notify(eventType, payload) {
    listeners.forEach((fn) => {
      try { fn(eventType, payload, memoryState); } catch (e) { console.error(e); }
    });
  }

  function openIDB() {
    return new Promise((resolve) => {
      if (!window.indexedDB) return resolve(null);
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_STATE)) {
          db.createObjectStore(STORE_STATE, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_QUEUE)) {
          db.createObjectStore(STORE_QUEUE, { keyPath: 'id', autoIncrement: true });
        }
        if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
          db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'id' });
        }
      };
      req.onsuccess = (e) => resolve(e.target.result);
      req.onerror = () => resolve(null);
    });
  }

  function idbGet(key) {
    return new Promise((resolve) => {
      if (!idb) return resolve(null);
      try {
        const tx = idb.transaction(STORE_STATE, 'readonly');
        const req = tx.objectStore(STORE_STATE).get(key);
        req.onsuccess = () => resolve(req.result ? req.result.value : null);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  function idbSet(key, value) {
    return new Promise((resolve) => {
      try {
        localStorage.setItem(LS_BACKUP_KEY, JSON.stringify(value));
      } catch (_) {}
      if (!idb) return resolve(true);
      try {
        const tx = idb.transaction(STORE_STATE, 'readwrite');
        tx.objectStore(STORE_STATE).put({ key, value, updatedAt: Date.now() });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_) {
        resolve(false);
      }
    });
  }

  function enqueueSync(entry) {
    return new Promise((resolve) => {
      pendingSyncCount++;
      if (!idb) return resolve();
      try {
        const tx = idb.transaction(STORE_QUEUE, 'readwrite');
        tx.objectStore(STORE_QUEUE).add({ ...entry, createdAt: Date.now() });
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (_) {
        resolve();
      }
    });
  }

  function countSyncQueue() {
    return new Promise((resolve) => {
      if (!idb) return resolve(0);
      try {
        const tx = idb.transaction(STORE_QUEUE, 'readonly');
        const req = tx.objectStore(STORE_QUEUE).count();
        req.onsuccess = () => resolve(Number(req.result) || 0);
        req.onerror = () => resolve(0);
      } catch (_) {
        resolve(0);
      }
    });
  }

  function clearSyncQueue() {
    pendingSyncCount = 0;
    return new Promise((resolve) => {
      if (!idb) return resolve();
      try {
        const tx = idb.transaction(STORE_QUEUE, 'readwrite');
        tx.objectStore(STORE_QUEUE).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (_) {
        resolve();
      }
    });
  }

  function idbGetAllSnapshots() {
    return new Promise((resolve) => {
      if (!idb) return resolve([]);
      try {
        const tx = idb.transaction(STORE_SNAPSHOTS, 'readonly');
        const req = tx.objectStore(STORE_SNAPSHOTS).getAll();
        req.onsuccess = () => {
          const list = Array.isArray(req.result) ? req.result : [];
          list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
          resolve(list);
        };
        req.onerror = () => resolve([]);
      } catch (_) {
        resolve([]);
      }
    });
  }

  function idbPutSnapshot(record) {
    return new Promise((resolve) => {
      if (!idb) return resolve(false);
      try {
        const tx = idb.transaction(STORE_SNAPSHOTS, 'readwrite');
        tx.objectStore(STORE_SNAPSHOTS).put(record);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_) {
        resolve(false);
      }
    });
  }

  function idbGetSnapshot(id) {
    return new Promise((resolve) => {
      if (!idb) return resolve(null);
      try {
        const tx = idb.transaction(STORE_SNAPSHOTS, 'readonly');
        const req = tx.objectStore(STORE_SNAPSHOTS).get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  function idbDeleteSnapshot(id) {
    return new Promise((resolve) => {
      if (!idb) return resolve(false);
      try {
        const tx = idb.transaction(STORE_SNAPSHOTS, 'readwrite');
        tx.objectStore(STORE_SNAPSHOTS).delete(id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_) {
        resolve(false);
      }
    });
  }

  function computeStateChecksum(stateObj) {
    try {
      const clone = JSON.parse(JSON.stringify(stateObj || {}));
      delete clone.backupMeta;
      stripSensitiveUserFields(clone);
      const str = JSON.stringify(clone);
      let h1 = 0x811c9dc5;
      let h2 = 0x01000193;
      for (let i = 0; i < str.length; i++) {
        const c = str.charCodeAt(i);
        h1 ^= c;
        h1 = Math.imul(h1, 0x01000193);
        h2 ^= (c + (i & 0xff));
        h2 = Math.imul(h2, 0x85ebca6b);
      }
      const p1 = (h1 >>> 0).toString(16).padStart(8, '0');
      const p2 = (h2 >>> 0).toString(16).padStart(8, '0');
      return `fnv64:${p1}${p2}`;
    } catch (_) {
      return '';
    }
  }

  function sanitizeTeamProfiles(teamProfiles) {
    if (!teamProfiles || typeof teamProfiles !== 'object') return teamProfiles;
    const rules = window.JIPRules || {};
    Object.values(teamProfiles).forEach((tp) => {
      if (!tp || typeof tp !== 'object') return;
      if (typeof rules.sanitizeHexColor === 'function') {
        tp.primaryColor = rules.sanitizeHexColor(tp.primaryColor, '#1D4ED8');
        tp.accentColor = rules.sanitizeHexColor(tp.accentColor, '#FFFFFF');
      }
      if (typeof rules.sanitizeImageDataUrl === 'function') {
        tp.jerseyImage = rules.sanitizeImageDataUrl(tp.jerseyImage);
      }
    });
    return teamProfiles;
  }

  function sanitizeMatchSignatures(matches) {
    if (!Array.isArray(matches)) return matches;
    const rules = window.JIPRules || {};
    if (typeof rules.sanitizeImageDataUrl !== 'function') return matches;
    matches.forEach((m) => {
      if (!m || !m.signatures || typeof m.signatures !== 'object') return;
      if (m.signatures.capA) m.signatures.capA = rules.sanitizeImageDataUrl(m.signatures.capA);
      if (m.signatures.capB) m.signatures.capB = rules.sanitizeImageDataUrl(m.signatures.capB);
    });
    return matches;
  }

  function markLastBackupExport(filename) {
    try {
      const info = { at: new Date().toISOString(), filename: String(filename || '') };
      localStorage.setItem(LS_LAST_BKP_KEY, JSON.stringify(info));
      return info;
    } catch (_) {
      return null;
    }
  }

  function getLastBackupExport() {
    try {
      const raw = localStorage.getItem(LS_LAST_BKP_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  const TOKEN_KEY = 'jip2027_token_v1';

  function getAuthToken() {
    try {
      return sessionStorage.getItem(TOKEN_KEY) || '';
    } catch (_) {
      return '';
    }
  }

  function getAuthHeaders(extra = {}) {
    const token = getAuthToken();
    return token ? { ...extra, Authorization: `Bearer ${token}` } : { ...extra };
  }

  function stripSensitiveUserFields(stateObj) {
    if (!stateObj || !Array.isArray(stateObj.users)) return stateObj;
    stateObj.users = stateObj.users.map((u) => {
      const clean = { ...u };
      delete clean.pass;
      delete clean.passHash;
      return clean;
    });
    return stateObj;
  }

  function isHttpOrigin() {
    return window.location.protocol === 'http:' || window.location.protocol === 'https:';
  }

  let isPushing = false;
  let queuedPush = null;
  const SYNC_SECTIONS = ['athletes', 'catalog', 'teamProfiles', 'gincana', 'gincanaEntries', 'podiums', 'awards', 'suspensions', 'servedSuspensions', 'changeRequests'];
  let lastSyncedMatchJsonMap = new Map();
  let lastSyncedSectionJsonMap = new Map();

  function captureSyncedBaseline(snap) {
    if (!snap || typeof snap !== 'object') return;
    const nextMatches = new Map();
    if (Array.isArray(snap.matches)) {
      snap.matches.forEach((m) => {
        if (m && m.id) nextMatches.set(m.id, JSON.stringify(m));
      });
    }
    lastSyncedMatchJsonMap = nextMatches;

    const nextSections = new Map();
    SYNC_SECTIONS.forEach((sec) => {
      if (snap[sec] !== undefined) nextSections.set(sec, JSON.stringify(snap[sec]));
    });
    lastSyncedSectionJsonMap = nextSections;
  }

  function computeSyncDelta(snap) {
    const changedMatches = [];
    const removedMatchIds = [];
    const changedSections = [];
    if (!snap || typeof snap !== 'object' || lastServerVersion <= 0) {
      return { changedMatches, removedMatchIds, changedSections };
    }

    const curIds = new Set();
    if (Array.isArray(snap.matches)) {
      snap.matches.forEach((m) => {
        if (!m || !m.id) return;
        curIds.add(m.id);
        const raw = JSON.stringify(m);
        if (lastSyncedMatchJsonMap.get(m.id) !== raw) {
          changedMatches.push(m);
        }
      });
    }
    lastSyncedMatchJsonMap.forEach((_, id) => {
      if (!curIds.has(id)) removedMatchIds.push(id);
    });

    SYNC_SECTIONS.forEach((sec) => {
      if (snap[sec] === undefined) return;
      const raw = JSON.stringify(snap[sec]);
      if (lastSyncedSectionJsonMap.get(sec) !== raw) {
        changedSections.push(sec);
      }
    });

    return { changedMatches, removedMatchIds, changedSections };
  }

  async function pushToServer(type, payload = null) {
    if (!isHttpOrigin() || !navigator.onLine) {
      await enqueueSync({ type, payload });
      updateSyncIndicators(false);
      return;
    }

    const token = getAuthToken();
    if (!token || token.startsWith('ghp_')) {
      updateSyncIndicators(false);
      return;
    }

    // Serializa envios simultâneos para impedir que um POST antigo sobrescreva um mais recente no servidor
    if (isPushing) {
      queuedPush = { type, payload };
      return;
    }

    isPushing = true;
    try {
      let current = { type, payload };
      while (current) {
        stripSensitiveUserFields(memoryState);
        const delta = computeSyncDelta(memoryState);
        const sentBaseVersion = lastServerVersion;
        try {
          const res = await fetch('/api/sync', {
            method: 'POST',
            headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
              type: current.type,
              payload: current.payload,
              baseVersion: sentBaseVersion,
              changedMatches: delta.changedMatches,
              removedMatchIds: delta.removedMatchIds,
              changedSections: delta.changedSections,
              snapshot: memoryState,
              liveState: memoryState.liveState
            })
          });
          if (res.ok) {
            serverAvailable = true;
            try {
              const respData = await res.json();
              if (respData && typeof respData.version === 'number') {
                lastServerVersion = respData.version;
              }
              if (respData && respData.merged && respData.snapshot) {
                memoryState = stripSensitiveUserFields(respData.snapshot);
                syncRulesCatalog();
                await idbSet('main', memoryState);
                captureSyncedBaseline(memoryState);
                notify('STATE_CHANGED', { source: 'merge' });
              } else {
                captureSyncedBaseline(memoryState);
              }
            } catch (_) {
              captureSyncedBaseline(memoryState);
            }
            await clearSyncQueue();
            updateSyncIndicators(true);
          } else if (res.status === 401 || res.status === 403) {
            updateSyncIndicators(false);
            queuedPush = null;
            break;
          } else {
            await enqueueSync({ type: current.type, payload: current.payload });
            updateSyncIndicators(false);
            queuedPush = null;
            break;
          }
        } catch (_) {
          serverAvailable = false;
          await enqueueSync({ type: current.type, payload: current.payload });
          updateSyncIndicators(false);
          queuedPush = null;
          break;
        }
        current = queuedPush;
        queuedPush = null;
      }
    } finally {
      isPushing = false;
    }
  }

  function connectRealtime() {
    if (bc) {
      bc.onmessage = (ev) => {
        const msg = ev.data || {};
        if (msg.type === 'STATE_CHANGED' && msg.snapshot) {
          memoryState = msg.snapshot;
          syncRulesCatalog();
          idbSet('main', memoryState);
          notify('STATE_CHANGED', msg.payload);
        } else if (msg.type === 'LIVE_EVENT') {
          if (msg.liveState && memoryState) {
            memoryState.liveState = msg.liveState;
          }
          notify('LIVE_EVENT', msg);
        }
      };
    }

    if (!isHttpOrigin()) return;

    // Detect server mode and connect WebSocket if supported
    fetch('/api/health')
      .then((r) => r.ok ? r.json() : null)
      .then((info) => {
        if (!info || !info.ok) return;
        serverAvailable = true;
        updateSyncIndicators(true);

        if (info.mode === 'node-ws' || info.mode === 'node-secure') {
          const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
          try {
            ws = new WebSocket(`${wsProto}//${window.location.host}`);
            ws.onopen = () => updateSyncIndicators(true);
            ws.onmessage = (e) => {
              try {
                const msg = JSON.parse(e.data);
                if (msg.liveState && memoryState) {
                  memoryState.liveState = msg.liveState;
                }
                if (msg.type === 'LIVE_EVENT' || msg.type === 'LIVE_STATE') {
                  notify('LIVE_EVENT', msg);
                } else if (msg.type === 'SYNC_UPDATE') {
                  pullFromServer();
                }
              } catch (_) {}
            };
            ws.onclose = () => {
              ws = null;
              setTimeout(connectRealtime, 4000);
            };
          } catch (_) {}
        }
      })
      .catch(() => {
        serverAvailable = false;
        updateSyncIndicators(false);
      });
  }

  async function pullPublicLive() {
    if (!isHttpOrigin() || !navigator.onLine) return false;
    try {
      const res = await fetch('/api/public-live', { cache: 'no-store' });
      if (!res.ok) return false;
      const data = await res.json();
      serverAvailable = true;
      updateSyncIndicators(true);

      const remoteVer = Number(data.version || 0);
      const remoteLiveAt = Number((data.liveState && data.liveState.updatedAt) || 0);
      if (remoteVer > 0 && remoteVer === lastServerVersion && remoteLiveAt === lastLiveUpdatedAt) {
        return false;
      }

      if (data.publicSnapshot && memoryState && remoteVer !== lastServerVersion) {
        lastServerVersion = remoteVer;
        memoryState.meta = data.publicSnapshot.meta || memoryState.meta;
        memoryState.catalog = data.publicSnapshot.catalog || memoryState.catalog;
        memoryState.teamProfiles = data.publicSnapshot.teamProfiles || memoryState.teamProfiles;
        if (Array.isArray(data.publicSnapshot.athletes)) memoryState.athletes = data.publicSnapshot.athletes;
        memoryState.matches = data.publicSnapshot.matches || memoryState.matches;
        memoryState.gincana = data.publicSnapshot.gincana || memoryState.gincana;
        memoryState.podiums = data.publicSnapshot.podiums || memoryState.podiums;
        if (Array.isArray(data.publicSnapshot.awards)) memoryState.awards = data.publicSnapshot.awards;
        if (Array.isArray(data.publicSnapshot.suspensions)) memoryState.suspensions = data.publicSnapshot.suspensions;
        if (data.liveState) {
          memoryState.liveState = data.liveState;
          lastLiveUpdatedAt = remoteLiveAt;
        }
        syncRulesCatalog();
        notify('STATE_CHANGED', { source: 'public-live', lastEvent: data.lastEvent });
        if (data.liveState && data.liveState.lastPopup) {
          notify('LIVE_EVENT', { liveState: data.liveState, payload: data.liveState.lastPopup, timestamp: data.liveState.lastPopup.ts || remoteLiveAt });
        }
        return true;
      }
      if (data.liveState && memoryState && remoteLiveAt !== lastLiveUpdatedAt) {
        lastLiveUpdatedAt = remoteLiveAt;
        memoryState.liveState = data.liveState;
        notify('LIVE_EVENT', { liveState: data.liveState, payload: data.liveState.lastPopup || data.lastEvent, timestamp: remoteLiveAt });
      }
    } catch (_) {}
    return false;
  }

  async function pullFromServer() {
    if (!isHttpOrigin() || !navigator.onLine || isPushing) return false;
    const tok = getAuthToken();
    if (!tok || tok.startsWith('ghp_')) return false;
    // Se há alterações offline pendentes localmente, envia primeiro sem sobrescrever
    if (pendingSyncCount > 0) {
      await pushToServer('FLUSH_OFFLINE_QUEUE');
      return false;
    }
    try {
      const res = await fetch('/api/state', {
        cache: 'no-store',
        headers: getAuthHeaders()
      });
      if (!res.ok) return false;
      const data = await res.json();
      serverAvailable = true;
      updateSyncIndicators(true);

      const remoteVer = Number(data.version || 0);
      const remoteLiveAt = Number((data.liveState && data.liveState.updatedAt) || 0);
      if (remoteVer > 0 && remoteVer === lastServerVersion && remoteLiveAt === lastLiveUpdatedAt) {
        return false;
      }

      if (data.snapshot && Array.isArray(data.snapshot.athletes) && Array.isArray(data.snapshot.matches) && remoteVer !== lastServerVersion) {
        lastServerVersion = remoteVer;
        memoryState = stripSensitiveUserFields(data.snapshot);
        if (data.liveState) {
          memoryState.liveState = data.liveState;
          lastLiveUpdatedAt = remoteLiveAt;
        }
        syncRulesCatalog();
        captureSyncedBaseline(memoryState);
        await idbSet('main', memoryState);
        notify('STATE_CHANGED', { source: 'server', lastEvent: data.lastEvent });
        if (data.liveState && data.liveState.lastPopup) {
          notify('LIVE_EVENT', { liveState: data.liveState, payload: data.liveState.lastPopup, timestamp: data.liveState.lastPopup.ts || remoteLiveAt });
        }
        return true;
      }
      if (data.liveState && memoryState && remoteLiveAt !== lastLiveUpdatedAt) {
        lastLiveUpdatedAt = remoteLiveAt;
        memoryState.liveState = data.liveState;
        notify('LIVE_EVENT', { liveState: data.liveState, payload: data.liveState.lastPopup || data.lastEvent, timestamp: remoteLiveAt });
      }
    } catch (_) {}
    return false;
  }

  function updateSyncIndicators(online) {
    document.querySelectorAll('[data-sync-indicator]').forEach((el) => {
      el.classList.toggle('offline', !online || !navigator.onLine);
      const txt = el.querySelector('[data-sync-text]');
      if (txt) {
        if (!navigator.onLine) {
          txt.textContent = 'Offline (IndexedDB Local)';
        } else if (online && serverAvailable) {
          txt.textContent = ws ? 'Online • Tempo Real WS' : 'Online • Sync Local';
        } else {
          txt.textContent = 'Offline-First (Local)';
        }
      }
    });
  }

  const JIPDB = {
    async init(opts = {}) {
      const publicMode = Boolean(opts && opts.publicMode);
      idb = await openIDB();
      let stored = await idbGet('main');

      if (!stored) {
        try {
          const raw = localStorage.getItem(LS_BACKUP_KEY);
          if (raw) stored = JSON.parse(raw);
        } catch (_) {}
      }

      const OUTDATED_SCHEMAS = ['2027.1', '2027.2-sim', '2027.3-sim', '2027.4-sim', '2027.5-sim', '2027.6-sim'];
      const isStoredEmptyReset = Boolean(stored && stored.catalog && stored.catalog.allowEmpty);
      if (!stored || !stored.athletes || !stored.matches || (!isStoredEmptyReset && stored.meta && OUTDATED_SCHEMAS.includes(stored.meta.schemaVersion))) {
        stored = window.JIPSeed.createInitialDataset();
        await idbSet('main', stripSensitiveUserFields(stored));
      }
      const isEmptyReset = Boolean(stored.catalog && stored.catalog.allowEmpty);
      if (!Array.isArray(stored.awards)) stored.awards = [];
      if (!isEmptyReset && !stored.teamProfiles && window.JIPSeed && typeof window.JIPSeed.buildInitialTeamProfiles === 'function') {
        stored.teamProfiles = window.JIPSeed.buildInitialTeamProfiles();
      }
      if (isEmptyReset && !stored.teamProfiles) {
        stored.teamProfiles = {};
      }
      stripSensitiveUserFields(stored);

      memoryState = stored;
      pendingSyncCount = await countSyncQueue();
      syncRulesCatalog();
      connectRealtime();

      if (publicMode) {
        // Modo Telão público somente-leitura (não exige token e nunca recebe usuários/logs)
        await pullPublicLive();
      } else if (isHttpOrigin() && navigator.onLine && getAuthToken() && !getAuthToken().startsWith('ghp_')) {
        // Se houver servidor ativo e sessão autenticada, respeita alterações offline pendentes antes de baixar estado remoto
        try {
          if (pendingSyncCount > 0) {
            await pushToServer('FLUSH_OFFLINE_ON_BOOT');
          } else {
            const res = await fetch('/api/state', {
              cache: 'no-store',
              headers: getAuthHeaders()
            });
            if (res.ok) {
              const remote = await res.json();
              const remoteSchema = remote && remote.snapshot && remote.snapshot.meta ? remote.snapshot.meta.schemaVersion : null;
              const remoteIsOutdated = remoteSchema && OUTDATED_SCHEMAS.includes(remoteSchema);
              if (remote && remote.snapshot && remote.snapshot.athletes && remote.version > 0 && !remoteIsOutdated) {
                lastServerVersion = Number(remote.version);
                memoryState = stripSensitiveUserFields(remote.snapshot);
                if (remote.liveState) {
                  memoryState.liveState = remote.liveState;
                  lastLiveUpdatedAt = Number(remote.liveState.updatedAt || 0);
                }
                syncRulesCatalog();
                captureSyncedBaseline(memoryState);
                await idbSet('main', memoryState);
              } else {
                // Inicializa (ou atualiza) o servidor com a base local mais recente
                pushToServer('INIT_SNAPSHOT');
              }
            }
          }
        } catch (_) {}
      }

      window.addEventListener('online', () => {
        if (!publicMode && pendingSyncCount > 0 && getAuthToken()) pushToServer('FLUSH_QUEUE');
        else updateSyncIndicators(true);
      });
      window.addEventListener('offline', () => updateSyncIndicators(false));
      return memoryState;
    },

    getState() {
      return memoryState;
    },

    async saveState(reason = 'UPDATE', payload = null) {
      if (!memoryState) return;
      if (window.JIPAuth && typeof window.JIPAuth.isReadOnly === 'function' && window.JIPAuth.isReadOnly()) {
        return;
      }
      syncRulesCatalog();
      await idbSet('main', memoryState);
      if (bc) {
        try {
          bc.postMessage({ type: 'STATE_CHANGED', snapshot: memoryState, payload, timestamp: Date.now() });
        } catch (_) {}
      }
      pushToServer(reason, payload);
      notify('STATE_CHANGED', { reason, payload });
    },

    async publishLiveState(liveState, popupEvent = null, opts = {}) {
      if (!memoryState) return;
      const lightTick = Boolean(opts && opts.lightTick);
      const stampedPopup = popupEvent
        ? { ...popupEvent, ts: popupEvent.ts || `${Date.now()}_${Math.random().toString(36).slice(2, 6)}` }
        : null;
      const nowTs = Date.now();
      lastLiveUpdatedAt = nowTs;
      memoryState.liveState = { ...liveState, lastPopup: stampedPopup, updatedAt: nowTs };
      if (!lightTick) {
        await idbSet('main', memoryState);
      }

      const packet = {
        type: 'LIVE_EVENT',
        liveState: memoryState.liveState,
        payload: stampedPopup,
        timestamp: nowTs,
        lightTick
      };

      if (bc) {
        try { bc.postMessage(packet); } catch (_) {}
      }
      if (ws && ws.readyState === WebSocket.OPEN) {
        try { ws.send(JSON.stringify(packet)); } catch (_) {}
      }
      if (!lightTick || serverAvailable) {
        pushToServer('LIVE_EVENT', popupEvent);
      }
      notify('LIVE_EVENT', packet);
    },

    async addAuditLog(actor, role, action, details) {
      if (!memoryState) return;
      memoryState.auditLogs = memoryState.auditLogs || [];
      memoryState.auditLogs.unshift({
        id: 'log_' + Date.now() + '_' + Math.floor(Math.random() * 999),
        timestamp: new Date().toISOString(),
        actor: actor || 'Sistema',
        role: role || 'system',
        action,
        details
      });
      if (memoryState.auditLogs.length > 500) {
        memoryState.auditLogs = memoryState.auditLogs.slice(0, 500);
      }
      await this.saveState('AUDIT_LOG', { action });
    },

    async replaceAllState(newSnapshot) {
      if (!newSnapshot || typeof newSnapshot !== 'object' || Array.isArray(newSnapshot)) {
        throw new Error('Snapshot inválido para restauração.');
      }
      const stripProto = (val) => {
        if (Array.isArray(val)) return val.map(stripProto);
        if (val && typeof val === 'object') {
          const out = {};
          Object.keys(val).forEach((k) => {
            if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
            out[k] = stripProto(val[k]);
          });
          return out;
        }
        return val;
      };
      const clean = stripProto(JSON.parse(JSON.stringify(newSnapshot)));
      delete clean.backupMeta;
      sanitizeTeamProfiles(clean.teamProfiles);
      sanitizeMatchSignatures(clean.matches);
      stripSensitiveUserFields(clean);
      if ((!Array.isArray(clean.users) || clean.users.length === 0) && memoryState && Array.isArray(memoryState.users)) {
        clean.users = memoryState.users;
      }
      memoryState = clean;
      syncRulesCatalog();
      await this.saveState('RESTORE_BACKUP');
    },

    async applySelectiveRestore(parsedObj, mode = 'full') {
      if (!parsedObj || typeof parsedObj !== 'object' || Array.isArray(parsedObj)) {
        throw new Error('Objeto de backup inválido.');
      }
      const stripProto = (val) => {
        if (Array.isArray(val)) return val.map(stripProto);
        if (val && typeof val === 'object') {
          const out = {};
          Object.keys(val).forEach((k) => {
            if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
            out[k] = stripProto(val[k]);
          });
          return out;
        }
        return val;
      };
      const incoming = stripProto(JSON.parse(JSON.stringify(parsedObj)));
      delete incoming.backupMeta;
      sanitizeTeamProfiles(incoming.teamProfiles);
      sanitizeMatchSignatures(incoming.matches);
      stripSensitiveUserFields(incoming);

      if (mode === 'full') {
        if (!Array.isArray(incoming.athletes) || !Array.isArray(incoming.matches)) {
          throw new Error('Este arquivo não possui base completa (atletas e partidas).');
        }
        if ((!Array.isArray(incoming.users) || incoming.users.length === 0) && memoryState && Array.isArray(memoryState.users)) {
          incoming.users = memoryState.users;
        }
        memoryState = incoming;
      } else if (mode === 'results_only') {
        if (!Array.isArray(incoming.matches)) {
          throw new Error('Este arquivo não contém partidas/resultados para restaurar.');
        }
        memoryState.matches = incoming.matches;
        if (incoming.podiums && typeof incoming.podiums === 'object') memoryState.podiums = incoming.podiums;
        if (incoming.gincana && typeof incoming.gincana === 'object') memoryState.gincana = incoming.gincana;
        if (Array.isArray(incoming.awards)) memoryState.awards = incoming.awards;
        if (Array.isArray(incoming.suspensions)) memoryState.suspensions = incoming.suspensions;
        if (Array.isArray(incoming.servedSuspensions)) memoryState.servedSuspensions = incoming.servedSuspensions;
        if (incoming.liveState !== undefined) memoryState.liveState = incoming.liveState;
      } else if (mode === 'rosters_only') {
        if (!Array.isArray(incoming.athletes)) {
          throw new Error('Este arquivo não contém atletas/turmas para restaurar.');
        }
        memoryState.athletes = incoming.athletes;
        if (incoming.teamProfiles && typeof incoming.teamProfiles === 'object') {
          memoryState.teamProfiles = incoming.teamProfiles;
        }
        if (incoming.catalog && typeof incoming.catalog === 'object') {
          memoryState.catalog = incoming.catalog;
        }
      } else {
        throw new Error('Modo de restauração desconhecido.');
      }

      syncRulesCatalog();
      await this.saveState('RESTORE_BACKUP', { mode });
      return memoryState;
    },

    buildExportPackage(mode = 'full', actorName = 'Master') {
      const base = JSON.parse(JSON.stringify(memoryState || {}));
      delete base.backupMeta;
      stripSensitiveUserFields(base);

      let pkg;
      if (mode === 'rosters_only') {
        pkg = {
          meta: base.meta || { schemaVersion: '2027.6-sim' },
          catalog: base.catalog || {},
          athletes: base.athletes || [],
          teamProfiles: base.teamProfiles || {}
        };
      } else {
        pkg = base;
      }

      const checksum = computeStateChecksum(pkg);
      pkg.backupMeta = {
        app: 'Sistema JIP 2027',
        mode: mode === 'rosters_only' ? 'rosters_only' : 'full',
        schemaVersion: (base.meta && base.meta.schemaVersion) || '2027.6-sim',
        exportedAt: new Date().toISOString(),
        exportedBy: actorName || 'Master',
        checksum
      };
      return pkg;
    },

    async createLocalSnapshot(label = 'Ponto de Restauração', kind = 'manual') {
      if (!memoryState) return null;
      const cloned = JSON.parse(JSON.stringify(memoryState));
      delete cloned.backupMeta;
      stripSensitiveUserFields(cloned);
      const jsonStr = JSON.stringify(cloned);
      const matches = Array.isArray(cloned.matches) ? cloned.matches : [];
      const record = {
        id: `snap_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        label: String(label || 'Ponto de Restauração').trim().slice(0, 80),
        kind: kind === 'auto' ? 'auto' : 'manual',
        createdAt: new Date().toISOString(),
        sizeKb: Math.max(1, Math.round(jsonStr.length / 1024)),
        athletesCount: Array.isArray(cloned.athletes) ? cloned.athletes.length : 0,
        matchesCount: matches.length,
        finalizedCount: matches.filter((m) => m.status === 'finalizada').length,
        checksum: computeStateChecksum(cloned),
        snapshot: cloned
      };
      const saved = await idbPutSnapshot(record);
      if (!saved) return null;

      // Mantém no máximo MAX_LOCAL_SNAPSHOTS (12) removendo os mais antigos
      const all = await idbGetAllSnapshots();
      if (all.length > MAX_LOCAL_SNAPSHOTS) {
        const toDelete = all.slice(MAX_LOCAL_SNAPSHOTS);
        for (const old of toDelete) {
          await idbDeleteSnapshot(old.id);
        }
      }
      const { snapshot, ...meta } = record;
      return meta;
    },

    async listLocalSnapshots() {
      const all = await idbGetAllSnapshots();
      return all.map(({ snapshot, ...meta }) => meta);
    },

    async getLocalSnapshot(id) {
      return idbGetSnapshot(id);
    },

    async deleteLocalSnapshot(id) {
      return idbDeleteSnapshot(id);
    },

    getBackupHealthStats() {
      const st = memoryState || {};
      const matches = Array.isArray(st.matches) ? st.matches : [];
      const athletes = Array.isArray(st.athletes) ? st.athletes : [];
      const cat = st.catalog || {};
      const classes = Array.isArray(cat.classes) ? cat.classes : [];
      const sports = Array.isArray(cat.sports) ? cat.sports : [];
      const venues = Array.isArray(cat.venues) ? cat.venues : [];
      const teamProfiles = st.teamProfiles && typeof st.teamProfiles === 'object' ? Object.values(st.teamProfiles) : [];
      const customJerseysCount = teamProfiles.filter((tp) => tp && tp.jerseyImage).length;
      const logsCount = Array.isArray(st.auditLogs) ? st.auditLogs.length : 0;
      const suspensionsCount = Array.isArray(st.suspensions) ? st.suspensions.filter((s) => s.active !== false).length : 0;
      let sizeKb = 0;
      try {
        sizeKb = Math.max(1, Math.round(JSON.stringify(st).length / 1024));
      } catch (_) {}

      return {
        sizeKb,
        classesCount: classes.length,
        sportsCount: sports.length,
        venuesCount: venues.length,
        athletesCount: athletes.length,
        matchesCount: matches.length,
        finalizedCount: matches.filter((m) => m.status === 'finalizada').length,
        liveCount: matches.filter((m) => m.status === 'ao_vivo').length,
        scheduledCount: matches.filter((m) => m.status === 'agendada').length,
        customJerseysCount,
        logsCount,
        suspensionsCount,
        lastExport: getLastBackupExport(),
        pendingSyncCount,
        serverOnline: serverAvailable && navigator.onLine
      };
    },

    async factoryResetAll(actorName = 'Master', actorRole = 'master') {
      const preservedUsers = memoryState && Array.isArray(memoryState.users)
        ? JSON.parse(JSON.stringify(memoryState.users))
        : [];
      const nowIso = new Date().toISOString();
      const emptyState = {
        meta: {
          schemaVersion: '2027.7-sim',
          eventTitle: 'JIP 2027 — Base Zerada',
          teamTheme: 'Personalizado',
          factoryResetAt: nowIso,
          resetBy: actorName || 'Master'
        },
        catalog: {
          allowEmpty: true,
          classes: [],
          sports: [],
          competitions: [],
          venues: [],
          relocationHistory: []
        },
        athletes: [],
        teamProfiles: {},
        matches: [],
        podiums: {},
        gincana: {},
        awards: [],
        suspensions: [],
        servedSuspensions: [],
        liveState: null,
        users: preservedUsers,
        auditLogs: [
          {
            id: 'log_' + Date.now() + '_factory',
            timestamp: nowIso,
            actor: actorName || 'Master',
            role: actorRole || 'master',
            action: 'FACTORY_RESET_ALL',
            details: 'Executou Reset Completo do Sistema (base 100% zerada: alunos, turmas/times, camisas, esportes, locais, partidas, súmulas, Gincana e pódios removidos).'
          }
        ]
      };
      stripSensitiveUserFields(emptyState);
      memoryState = emptyState;
      syncRulesCatalog();
      await this.saveState('FACTORY_RESET_ALL');
      return memoryState;
    },

    async resetResultsOnly() {
      if (!memoryState) return;
      const fresh = window.JIPSeed.createInitialDataset();
      // Preserva atletas, turmas, camisas, usuários e logs anteriores; zera placares, cartões, acréscimos, pênaltis e pódios
      memoryState.matches.forEach((m) => {
        m.scoreA = 0;
        m.scoreB = 0;
        m.woWinner = null;
        m.status = 'agendada';
        m.events = [];
        m.blueCardTimers = [];
        m.redCardTimers = [];
        m.periodScores = [{ period: 1, scoreA: 0, scoreB: 0 }];
        m.stoppageByPeriod = {};
        m.penalties = null;
        m.mvp = null;
        m.presentA = [];
        m.presentB = [];
        m.signatures = { capA: '', capB: '' };
        m.observations = '';
        m.finalizedAt = null;
        m.rectifiedHistory = [];
        m.checklistDone = false;
        m.currentPeriod = 1;
        m.clockSeconds = window.JIPRules.getModalityConfig(m.modality).periodSeconds;
        m.clockRunning = false;
      });
      memoryState.gincana = {};
      memoryState.podiums = {};
      memoryState.awards = [];
      memoryState.suspensions = [];
      memoryState.servedSuspensions = [];
      if (memoryState.catalog && Array.isArray(memoryState.catalog.relocationHistory)) {
        memoryState.catalog.relocationHistory = [];
      }
      memoryState.liveState = fresh.liveState ? { ...fresh.liveState, scoreA: 0, scoreB: 0, clockRunning: false } : null;
      await this.saveState('RESET_RESULTS');
    },

    async submitChangeRequest({ kind, summary, reason, payload }) {
      if (!memoryState) throw new Error('Base de dados não inicializada.');
      const sess = window.JIPAuth && window.JIPAuth.getSession ? window.JIPAuth.getSession() : null;
      if (!sess) throw new Error('Sessão inválida.');
      memoryState.changeRequests = Array.isArray(memoryState.changeRequests) ? memoryState.changeRequests : [];
      const req = {
        id: 'req_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        kind: String(kind || 'CONVOCATION_UPDATE'),
        status: 'pendente',
        summary: String(summary || '').trim(),
        reason: String(reason || '').trim(),
        payload: payload && typeof payload === 'object' ? JSON.parse(JSON.stringify(payload)) : {},
        requestedBy: sess.name || 'Orientador',
        requestedById: sess.id || '',
        requestedByRole: sess.role || 'orientador',
        requestedAt: new Date().toISOString(),
        reviewedBy: '',
        reviewedAt: '',
        reviewNote: ''
      };
      memoryState.changeRequests.unshift(req);
      if (memoryState.changeRequests.length > 200) {
        memoryState.changeRequests = memoryState.changeRequests.slice(0, 200);
      }
      await this.saveState('REQUEST_CHANGE', { requestId: req.id });
      return req;
    },

    async reviewChangeRequest(requestId, decision, reviewNote = '') {
      if (!memoryState) throw new Error('Base de dados não inicializada.');
      const sess = window.JIPAuth && window.JIPAuth.getSession ? window.JIPAuth.getSession() : null;
      if (!sess || (window.JIPAuth.isReadOnly && window.JIPAuth.isReadOnly())) {
        throw new Error('Apenas Master ou Coordenador pode aprovar ou recusar solicitações.');
      }
      memoryState.changeRequests = Array.isArray(memoryState.changeRequests) ? memoryState.changeRequests : [];
      const req = memoryState.changeRequests.find((r) => r && r.id === requestId);
      if (!req) throw new Error('Solicitação não encontrada.');
      if (req.status !== 'pendente') throw new Error('Esta solicitação já foi analisada.');

      if (decision === 'aprovada') {
        const p = req.payload || {};
        if (req.kind === 'CONVOCATION_UPDATE' && p.className && p.modality && Array.isArray(p.selectedIds)) {
          const selSet = new Set(p.selectedIds);
          (memoryState.athletes || []).forEach((a) => {
            if (a.className !== p.className) return;
            const mods = Array.isArray(a.modalities) ? [...a.modalities] : [];
            const has = mods.includes(p.modality);
            if (selSet.has(a.id) && !has) {
              mods.push(p.modality);
              a.modalities = mods;
            } else if (!selSet.has(a.id) && has) {
              a.modalities = mods.filter((m) => m !== p.modality);
            }
          });
        } else if (req.kind === 'TEAM_PROFILE_UPDATE' && p.className) {
          memoryState.teamProfiles = memoryState.teamProfiles || {};
          const cur = memoryState.teamProfiles[p.className] || {
            className: p.className,
            teamName: '',
            code: '',
            primaryColor: '#1D4ED8',
            accentColor: '#FFFFFF',
            pattern: 'chest_band',
            jerseyImage: '',
            isCustomPhoto: false
          };
          memoryState.teamProfiles[p.className] = {
            ...cur,
            teamName: p.teamName !== undefined ? String(p.teamName).trim() : cur.teamName,
            code: p.code !== undefined ? String(p.code).trim().toUpperCase() : cur.code,
            captainMaleId: p.captainMaleId !== undefined ? p.captainMaleId : (cur.captainMaleId || ''),
            captainMaleName: p.captainMaleName !== undefined ? p.captainMaleName : (cur.captainMaleName || ''),
            captainFemaleId: p.captainFemaleId !== undefined ? p.captainFemaleId : (cur.captainFemaleId || ''),
            captainFemaleName: p.captainFemaleName !== undefined ? p.captainFemaleName : (cur.captainFemaleName || '')
          };
        } else if (req.kind === 'ATHLETE_UPDATE' && p.athleteId) {
          const ath = (memoryState.athletes || []).find((a) => a.id === p.athleteId);
          if (ath) {
            if (p.fullName) ath.fullName = String(p.fullName).trim();
            if (p.backName) ath.backName = String(p.backName).trim();
            if (p.number !== undefined) ath.number = String(p.number).trim();
            if (p.gender) ath.gender = p.gender;
            if (Array.isArray(p.modalities)) ath.modalities = p.modalities;
          }
        }
      }

      req.status = decision === 'aprovada' ? 'aprovada' : 'recusada';
      req.reviewedBy = sess.name || 'Coordenação';
      req.reviewedAt = new Date().toISOString();
      req.reviewNote = String(reviewNote || '').trim();

      memoryState.auditLogs = memoryState.auditLogs || [];
      memoryState.auditLogs.unshift({
        id: 'log_' + Date.now() + '_' + Math.floor(Math.random() * 999),
        timestamp: new Date().toISOString(),
        actor: sess.name || 'Coordenação',
        role: sess.role || 'coord',
        action: decision === 'aprovada' ? 'APPROVE_CHANGE_REQUEST' : 'REJECT_CHANGE_REQUEST',
        details: `${decision === 'aprovada' ? 'Aprovou e aplicou' : 'Recusou'} solicitação de ${req.requestedBy}: ${req.summary}${req.reviewNote ? ` (${req.reviewNote})` : ''}`
      });
      await this.saveState('REVIEW_CHANGE_REQUEST', { requestId: req.id, decision: req.status });
      return req;
    },

    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    pullFromServer,
    pullPublicLive,
    stripSensitiveUserFields,
    computeStateChecksum,
    markLastBackupExport,
    getLastBackupExport,
    isServerOnline: () => serverAvailable && navigator.onLine
  };

  window.JIPDB = JIPDB;
})(window);
