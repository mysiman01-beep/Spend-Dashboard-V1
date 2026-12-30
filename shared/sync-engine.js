/**
 * 🔄 shared/sync-engine.js — 持久化離線同步引擎 (IndexedDB Outbox FIFO)
 * - index.html 與 quick.html 共用同一套持久化待同步佇列
 * - 失敗項目絕不靜默丟棄，會保留為 status:'failed' 並提供一鍵重試
 * - 偵測網路恢復（online）自動續傳
 * - 確保前景刷新前先排空 Outbox，絕不覆蓋未同步本地操作
 */
(function() {
  let isDraining = false;
  let listeners = [];
  let onCompleteCallbacks = [];

  async function getStats() {
    if (!window.WowStorage) return { total: 0, pending: 0, failed: 0, syncing: isDraining, items: [] };
    const items = await window.WowStorage.getOutboxItems();
    let pending = 0, failed = 0;
    items.forEach(function(it) {
      if (it.status === 'failed') failed++;
      else pending++;
    });
    return { total: items.length, pending: pending, failed: failed, syncing: isDraining, items: items };
  }

  async function notifyListeners() {
    const stats = await getStats();
    listeners.forEach(function(fn) {
      try { fn(stats); } catch (e) {}
    });
  }

  function onChange(fn) {
    if (typeof fn === 'function') listeners.push(fn);
  }

  function onAllSynced(fn) {
    if (typeof fn === 'function') onCompleteCallbacks.push(fn);
  }

  async function hasPendingWork() {
    const stats = await getStats();
    return stats.total > 0 || isDraining;
  }

  async function enqueue(action, args, meta) {
    if (!window.WowStorage) throw new Error('WowStorage not loaded');
    await window.WowStorage.init();
    const item = await window.WowStorage.addOutboxItem({
      action: action,
      args: args || [],
      label: (meta && meta.label) || action,
      txId: (meta && meta.txId) || ''
    });
    await notifyListeners();
    drain({ retryFailed: false });
    return item;
  }

  async function drain(options) {
    const opts = options || {};
    if (isDraining) return { ran: false, remaining: (await getStats()).total };
    if (!window.WowStorage || !window.WowApiClient) return { ran: false, remaining: 0 };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      await notifyListeners();
      return { ran: false, remaining: (await getStats()).total };
    }

    await window.WowStorage.init();
    let initialItems = await window.WowStorage.getOutboxItems();
    const hasActionable = opts.retryFailed
      ? initialItems.length > 0
      : initialItems.some(function(it) { return it.status !== 'failed'; });
    if (!hasActionable) {
      await notifyListeners();
      return { ran: false, syncedCount: 0, remaining: initialItems.length, syncMetas: [] };
    }

    isDraining = true;
    await notifyListeners();
    let syncedCount = 0;
    const syncMetas = [];

    try {
      let items = initialItems;

      if (opts.retryFailed) {
        for (let i = 0; i < items.length; i++) {
          if (items[i].status === 'failed') {
            items[i].status = 'pending';
            items[i].lastError = '';
            await window.WowStorage.updateOutboxItem(items[i]);
          }
        }
      }

      while (true) {
        const currentItems = await window.WowStorage.getOutboxItems();
        const nextItem = currentItems.find(function(it) { return it.status !== 'failed'; });
        if (!nextItem) break;

        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          break;
        }

        nextItem.status = 'syncing';
        await window.WowStorage.updateOutboxItem(nextItem);
        await notifyListeners();

        try {
          const res = await window.WowApiClient.callGasApi(
            nextItem.action,
            nextItem.args,
            null,
            { idempotencyKey: nextItem.idempotencyKey }
          );

          // 業務層明確成功、略過重複、或找不到已刪除項目 → 視為完成移出佇列
          const ok = res && (res.status === 'Success' || res.status === 'Duplicate' || res.status === 'Logged' || res.status === 'Ignored');
          if (ok) {
            await window.WowStorage.removeOutboxItem(nextItem.id);
            syncedCount++;
            syncMetas.push(res && res.syncMeta ? res.syncMeta : null);
          } else {
            nextItem.status = 'failed';
            nextItem.retries = (nextItem.retries || 0) + 1;
            nextItem.lastError = (res && res.message) ? String(res.message) : '伺服器回傳錯誤';
            await window.WowStorage.updateOutboxItem(nextItem);
          }
        } catch (err) {
          nextItem.status = 'failed';
          nextItem.retries = (nextItem.retries || 0) + 1;
          nextItem.lastError = (err && err.message) ? String(err.message) : '網路連線失敗';
          await window.WowStorage.updateOutboxItem(nextItem);
          // 若為斷網或驗證失敗，暫停繼續連撞其餘項目
          if (err && (err.code === 'ERR_UNAUTHORIZED' || err.code === 'ERR_OFFLINE')) {
            break;
          }
        }
        await notifyListeners();
      }
    } finally {
      isDraining = false;
      const finalStats = await getStats();
      await notifyListeners();
      if (syncedCount > 0 && finalStats.total === 0) {
        onCompleteCallbacks.forEach(function(cb) {
          try { cb(syncedCount, syncMetas); } catch (e) {}
        });
      }
    }

    return { ran: true, syncedCount: syncedCount, remaining: (await getStats()).total, syncMetas: syncMetas };
  }

  async function clearFailedItem(id) {
    if (!window.WowStorage) return;
    await window.WowStorage.removeOutboxItem(id);
    await notifyListeners();
  }

  // 網路恢復時自動續傳未同步項目
  if (typeof window !== 'undefined') {
    window.addEventListener('online', function() {
      drain({ retryFailed: true });
    });
  }

  window.WowSync = {
    enqueue: enqueue,
    drain: drain,
    getStats: getStats,
    hasPendingWork: hasPendingWork,
    clearFailedItem: clearFailedItem,
    onChange: onChange,
    onAllSynced: onAllSynced
  };
})();
