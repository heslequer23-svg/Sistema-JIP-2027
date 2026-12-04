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
  const DB_VERSION = 1;
  const STORE_STATE = 'app_state';
  const STORE_QUEUE = 'sync_queue';
  const LS_BACKUP_KEY = 'jip2027_state_mirror_v1';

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

    stripSensitiveUserFields(memoryState);

    try {
      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          type,
          payload,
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
        } catch (_) {}
        await clearSyncQueue();
        updateSyncIndicators(true);
      } else if (res.status === 401 || res.status === 403) {
        updateSyncIndicators(false);
      } else {
        await enqueueSync({ type, payload });
        updateSyncIndicators(false);
      }
    } catch (_) {
      serverAvailable = false;
      await enqueueSync({ type, payload });
      updateSyncIndicators(false);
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
        memoryState.matches = data.publicSnapshot.matches || memoryState.matches;
        memoryState.gincana = data.publicSnapshot.gincana || memoryState.gincana;
        memoryState.podiums = data.publicSnapshot.podiums || memoryState.podiums;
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
    if (!isHttpOrigin() || !navigator.onLine) return false;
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

      if (data.snapshot && data.snapshot.athletes && data.snapshot.athletes.length > 0 && remoteVer !== lastServerVersion) {
        lastServerVersion = remoteVer;
        memoryState = stripSensitiveUserFields(data.snapshot);
        if (data.liveState) {
          memoryState.liveState = data.liveState;
          lastLiveUpdatedAt = remoteLiveAt;
        }
        syncRulesCatalog();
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

      const OUTDATED_SCHEMAS = ['2027.1', '2027.2-sim', '2027.3-sim', '2027.4-sim'];
      if (!stored || !stored.athletes || !stored.matches || (stored.meta && OUTDATED_SCHEMAS.includes(stored.meta.schemaVersion))) {
        stored = window.JIPSeed.createInitialDataset();
        await idbSet('main', stripSensitiveUserFields(stored));
      }
      if (!stored.teamProfiles && window.JIPSeed && typeof window.JIPSeed.buildInitialTeamProfiles === 'function') {
        stored.teamProfiles = window.JIPSeed.buildInitialTeamProfiles();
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

    async publishLiveState(liveState, popupEvent = null) {
      if (!memoryState) return;
      const stampedPopup = popupEvent
        ? { ...popupEvent, ts: popupEvent.ts || `${Date.now()}_${Math.random().toString(36).slice(2, 6)}` }
        : null;
      const nowTs = Date.now();
      lastLiveUpdatedAt = nowTs;
      memoryState.liveState = { ...liveState, lastPopup: stampedPopup, updatedAt: nowTs };
      await idbSet('main', memoryState);

      const packet = {
        type: 'LIVE_EVENT',
        liveState: memoryState.liveState,
        payload: stampedPopup,
        timestamp: nowTs
      };

      if (bc) {
        try { bc.postMessage(packet); } catch (_) {}
      }
      if (ws && ws.readyState === WebSocket.OPEN) {
        try { ws.send(JSON.stringify(packet)); } catch (_) {}
      }
      pushToServer('LIVE_EVENT', popupEvent);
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
      memoryState = newSnapshot;
      syncRulesCatalog();
      await this.saveState('RESTORE_BACKUP');
    },

    async resetResultsOnly() {
      if (!memoryState) return;
      const fresh = window.JIPSeed.createInitialDataset();
      // Preserva atletas, usuários e logs anteriores, zera placares e pódios
      memoryState.matches.forEach((m) => {
        m.scoreA = 0;
        m.scoreB = 0;
        m.woWinner = null;
        m.status = 'agendada';
        m.events = [];
        m.blueCardTimers = [];
        m.redCardTimers = [];
        m.periodScores = [{ period: 1, scoreA: 0, scoreB: 0 }];
        m.signatures = { capA: '', capB: '' };
        m.observations = '';
        m.finalizedAt = null;
        m.checklistDone = false;
        m.currentPeriod = 1;
        m.clockSeconds = window.JIPRules.getModalityConfig(m.modality).periodSeconds;
        m.clockRunning = false;
      });
      memoryState.podiums = {};
      memoryState.suspensions = [];
      memoryState.servedSuspensions = [];
      memoryState.liveState = fresh.liveState ? { ...fresh.liveState, scoreA: 0, scoreB: 0, clockRunning: false } : null;
      await this.saveState('RESET_RESULTS');
    },

    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    pullFromServer,
    pullPublicLive,
    stripSensitiveUserFields,
    isServerOnline: () => serverAvailable && navigator.onLine
  };

  window.JIPDB = JIPDB;
})(window);
