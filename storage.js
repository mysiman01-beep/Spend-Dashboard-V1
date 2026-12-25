/**
 * 💾 shared/storage.js — IndexedDB 持久化儲存引擎 (WowDB)
 * - Object Stores: expenses, pending, ranges, config, rates, outbox, assets
 * - 自動從舊版 localStorage 無痛遷移並釋放 5MB 容量風險
 * - 提供標準 UUID (txId) 生成器與金融級交易指紋
 */
(function() {
  const DB_NAME = 'WowDB';
  const DB_VERSION = 1;
  const STORES = ['expenses', 'pending', 'ranges', 'config', 'rates', 'outbox', 'assets'];
  const LEGACY_CACHE_KEY = 'wow_dashboard_cache_v1';
  const LEGACY_RATES_KEY = 'wow_fx_rates_cache_v1';
  const LEGACY_MIGRATED_FLAG = 'wow_idb_migrated_v1';

  let dbPromise = null;

  function generateUuid() {
    try {
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
      }
    } catch (e) {}
    return 'tx-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10) + '-' + Math.random().toString(36).slice(2, 6);
  }

  function makeTxFingerprint(tx) {
    if (!tx) return '';
    const d = String(tx.dateStr || tx.date || '').trim();
    const a = Number(tx.origAmount !== undefined ? tx.origAmount : (tx.amount || 0));
    const p = String(tx.payment || '').trim();
    return `${d}|${isFinite(a) ? a.toFixed(2) : '0.00'}|${p}`;
  }

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function(resolve, reject) {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function(event) {
        const db = event.target.result;
        STORES.forEach(function(storeName) {
          if (!db.objectStoreNames.contains(storeName)) {
            if (storeName === 'outbox') {
              db.createObjectStore(storeName, { keyPath: 'id' });
            } else {
              db.createObjectStore(storeName, { keyPath: 'key' });
            }
          }
        });
      };
      req.onsuccess = function() { resolve(req.result); };
      req.onerror = function() { reject(req.error || new Error('IndexedDB open failed')); };
    });
    return dbPromise;
  }

  async function idbPut(storeName, record) {
    const db = await openDb();
    return new Promise(function(resolve, reject) {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(record);
      tx.oncomplete = function() { resolve(true); };
      tx.onerror = function() { reject(tx.error); };
    });
  }

  async function idbGet(storeName, key) {
    const db = await openDb();
    return new Promise(function(resolve, reject) {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = function() { resolve(req.result || null); };
      req.onerror = function() { reject(req.error); };
    });
  }

  async function idbGetAll(storeName) {
    const db = await openDb();
    return new Promise(function(resolve, reject) {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = function() { resolve(req.result || []); };
      req.onerror = function() { reject(req.error); };
    });
  }

  async function idbDelete(storeName, key) {
    const db = await openDb();
    return new Promise(function(resolve, reject) {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = function() { resolve(true); };
      tx.onerror = function() { reject(tx.error); };
    });
  }

  async function saveDashboardSnapshot(data) {
    if (!data) return false;
    const now = Date.now();
    try {
      await Promise.all([
        idbPut('expenses', { key: 'list', value: data.expenses || [], updatedAt: now }),
        idbPut('ranges', { key: 'list', value: data.ranges || [], updatedAt: now }),
        idbPut('config', { key: 'main', value: data.config || {}, updatedAt: now }),
        idbPut('pending', { key: 'list', value: data.pending || [], updatedAt: now })
      ]);
      // 保留輕量設定摘要於 localStorage 供 quick.html 同步啟動讀取
      try {
        const slimCfg = Object.assign({}, data.config || {});
        delete slimCfg.bgPhoto;
        delete slimCfg.bgPhotoDesktop;
        localStorage.setItem('wow_slim_config_v1', JSON.stringify(slimCfg));
      } catch (e) {}
      return true;
    } catch (e) {
      return false;
    }
  }

  async function loadDashboardSnapshot() {
    try {
      const [expRec, rngRec, cfgRec, penRec] = await Promise.all([
        idbGet('expenses', 'list'),
        idbGet('ranges', 'list'),
        idbGet('config', 'main'),
        idbGet('pending', 'list')
      ]);
      if (!expRec && !cfgRec) return null;
      return {
        expenses: (expRec && expRec.value) || [],
        ranges: (rngRec && rngRec.value) || [],
        config: (cfgRec && cfgRec.value) || {},
        pending: (penRec && penRec.value) || [],
        savedAt: (expRec && expRec.updatedAt) || (cfgRec && cfgRec.updatedAt) || 0
      };
    } catch (e) {
      return null;
    }
  }

  async function saveRates(ratesObj, updatedAt) {
    try {
      await idbPut('rates', { key: 'hkd_base', rates: ratesObj || {}, updatedAt: updatedAt || Date.now() });
      try {
        localStorage.setItem(LEGACY_RATES_KEY, JSON.stringify({ rates: ratesObj || {}, updatedAt: updatedAt || Date.now() }));
      } catch (e) {}
      return true;
    } catch (e) {
      return false;
    }
  }

  async function loadRates() {
    try {
      const rec = await idbGet('rates', 'hkd_base');
      if (rec && rec.rates) return { rates: rec.rates, updatedAt: rec.updatedAt || 0 };
    } catch (e) {}
    try {
      const raw = localStorage.getItem(LEGACY_RATES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.rates) return { rates: parsed.rates, updatedAt: parsed.updatedAt || 0 };
      }
    } catch (e) {}
    return null;
  }

  async function saveAsset(key, value) {
    try {
      await idbPut('assets', { key: String(key), value: value, updatedAt: Date.now() });
      return true;
    } catch (e) { return false; }
  }

  async function loadAsset(key) {
    try {
      const rec = await idbGet('assets', String(key));
      return rec ? rec.value : null;
    } catch (e) { return null; }
  }

  async function addOutboxItem(item) {
    const rec = Object.assign({
      id: generateUuid(),
      idempotencyKey: generateUuid(),
      status: 'pending',
      retries: 0,
      lastError: '',
      createdAt: Date.now()
    }, item || {});
    await idbPut('outbox', rec);
    return rec;
  }

  async function updateOutboxItem(item) {
    if (!item || !item.id) return false;
    await idbPut('outbox', item);
    return true;
  }

  async function removeOutboxItem(id) {
    await idbDelete('outbox', id);
    return true;
  }

  async function getOutboxItems() {
    try {
      const items = await idbGetAll('outbox');
      items.sort(function(a, b) { return (a.createdAt || 0) - (b.createdAt || 0); });
      return items;
    } catch (e) {
      return [];
    }
  }

  async function migrateFromLocalStorage() {
    try {
      if (localStorage.getItem(LEGACY_MIGRATED_FLAG) === '1') return;
      const rawDash = localStorage.getItem(LEGACY_CACHE_KEY);
      if (rawDash) {
        try {
          const parsed = JSON.parse(rawDash);
          if (parsed && (parsed.expenses || parsed.config)) {
            await saveDashboardSnapshot(parsed);
          }
          // 釋放舊有肥大 localStorage 快取，根治 5MB 上限炸彈
          localStorage.removeItem(LEGACY_CACHE_KEY);
        } catch (e) {}
      }
      const rawRates = localStorage.getItem(LEGACY_RATES_KEY);
      if (rawRates) {
        try {
          const parsedR = JSON.parse(rawRates);
          if (parsedR && parsedR.rates) await saveRates(parsedR.rates, parsedR.updatedAt || Date.now());
        } catch (e) {}
      }
      const customIcon = localStorage.getItem('wow_custom_icon_data_v1');
      if (customIcon) {
        await saveAsset('custom_app_icon', customIcon);
      }
      localStorage.setItem(LEGACY_MIGRATED_FLAG, '1');
    } catch (e) {}
  }

  async function init() {
    try {
      await openDb();
      await migrateFromLocalStorage();
      return true;
    } catch (e) {
      return false;
    }
  }

  window.WowStorage = {
    init: init,
    generateUuid: generateUuid,
    makeTxFingerprint: makeTxFingerprint,
    saveDashboardSnapshot: saveDashboardSnapshot,
    loadDashboardSnapshot: loadDashboardSnapshot,
    saveRates: saveRates,
    loadRates: loadRates,
    saveAsset: saveAsset,
    loadAsset: loadAsset,
    addOutboxItem: addOutboxItem,
    updateOutboxItem: updateOutboxItem,
    removeOutboxItem: removeOutboxItem,
    getOutboxItems: getOutboxItems
  };
})();
