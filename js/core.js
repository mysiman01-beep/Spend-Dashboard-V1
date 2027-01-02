/**
 * 知止 (ZhiZhi) v1.6.0 — js/core.js
 * Core state, privacy mask, math parser, outbox sync bridge, navigation, settings, recurring UI, gestures & image cropper.
 */

let allData = [];
let savedRanges = [];
let configData = {};
let exchangeRates = {};
let selectedDay = null;
let selectedFilterValue = null; 
let selectedWeekdayFilter = null; 
let activeStatMode = 'monthly'; 
let currentMainChartMode = 'pie'; 
let isPieView = false;
let isRangeMode = false;
let activeRange = null; 
let charts = {};
let imageCache = {}; // 圖片快取物件


let DEFAULT_CATEGORY_CONFIG = {
  '交通': { emoji: '🚇', color: '#0ea5e9' },
  '飲食': { emoji: '🍔', color: '#f97316' },
  '日常用品': { emoji: '🛒', color: '#10b981' },
  '娛樂': { emoji: '🎬', color: '#8b5cf6' },
  '衫褲鞋襪': { emoji: '👕', color: '#ec4899' },
  '個人護理': { emoji: '🧴', color: '#14b8a6' },
  '學習': { emoji: '📚', color: '#6366f1' },
  '醫療': { emoji: '💊', color: '#f43f5e' },
  '保險': { emoji: '🛡️', color: '#64748b' },
  '水電煤等雜費': { emoji: '⚡', color: '#eab308' },
  '供樓': { emoji: '🏠', color: '#2563eb' },
  '家用': { emoji: '🧧', color: '#dc2626' },
  '其它': { emoji: '📦', color: '#94a3b8' }
};


let DEFAULT_PAYMENT_CONFIG = {
  'Octopus': { emoji: '🐙', color: '#f97316' },
  'CreditCard': { emoji: '💳', color: '#3b82f6' },
  'Alipay': { emoji: '🔵', color: '#0ea5e9' },
  'FPS': { emoji: '⚡', color: '#10b981' },
  'Payme': { emoji: '🟣', color: '#8b5cf6' },
  'Cash': { emoji: '💵', color: '#22c55e' },
  'WeChatPay': { emoji: '🟢', color: '#10b981' },
  '其它': { emoji: '💳', color: '#64748b' }
};


function isDriveImageUrl(url) {
  if (!url) return false;
  let parsed = parseDriveLink(url);
  return parsed.startsWith('http://') || parsed.startsWith('https://') || parsed.startsWith('data:image/');
}


function renderIconHtml(icon) {
  if (!icon) return '🏷️';
  let parsed = parseDriveLink(icon);
  
  // 如果是圖片連結，加上 onerror 防護：萬一載入失敗或網絡問題，自動隱藏並顯示預設 Emoji，絕不出現問號！
  if (isDriveImageUrl(parsed)) {
    return `<img src="${parsed}" class="icon-img-thumb" loading="lazy" onerror="this.style.display='none'; this.nextElementSibling.style.display='inline';"><span style="display:none;">💳</span>`;
  }
  return parsed;
}


function getChartCleanEmoji(icon, defaultEmoji) {
  if (!icon) return defaultEmoji || '🏷️';
  let parsed = parseDriveLink(icon);
  // 如果係 Google Drive 圖片，自動退回使用該項目的預設 Emoji（例如 Alipay 的 🔵）
  if (isDriveImageUrl(parsed)) {
    return defaultEmoji || '💳';
  }
  return parsed;
}


// 預載入圖片並自動轉為 Data URL（繞過 Canvas CORS 污染限制）
function preloadImagesForChart(keys, filterKey) {
  // Google Drive 圖片受 CORS 限制無法直接繪製於 Canvas
  // 圖表部分會自動採用對應 Emoji 或名稱顯示
}


// Chart.js 畫布 Plugin：在圓餅圖切片中心繪製圖片或 Emoji
// 修正版：完美支援圖片快取與 Emoji 繪製嘅 Chart Plugin
const sliceImageDrawingPlugin = {
  id: 'sliceImageDrawing',
  afterDatasetsDraw(chart) {
    if (chart.config.type !== 'doughnut' && chart.config.type !== 'pie') return;
    const { ctx } = chart;
    chart.data.datasets.forEach((dataset, i) => {
      const meta = chart.getDatasetMeta(i);
      if (!meta.hidden) {
        meta.data.forEach((element, index) => {
          const { x, y } = element.tooltipPosition();
          const rawKey = chart.data.rawKeys ? chart.data.rawKeys[index] : null;
          const filterKey = chart.data.filterKey;
          
          let info = null;
          if (filterKey === 'category' && rawKey) info = getCategoryInfo(rawKey);
          else if (filterKey === 'payment' && rawKey) info = getPaymentInfo(rawKey);


          let iconVal = info ? info.emoji : null;
          let parsed = parseDriveLink(iconVal);


          // 如果是圖片且成功快取，則畫出圖片
          if (isDriveImageUrl(parsed)) {
            let img = imageCache[parsed];
            if (img && img.complete && img.naturalWidth > 0) {
              ctx.save();
              ctx.beginPath();
              ctx.arc(x, y, 11, 0, 2 * Math.PI);
              ctx.fillStyle = '#ffffff';
              ctx.fill();
              ctx.lineWidth = 1;
              ctx.strokeStyle = '#cbd5e1';
              ctx.stroke();
              ctx.clip();
              ctx.drawImage(img, x - 10, y - 10, 20, 20);
              ctx.restore();
              return;
            }
          }


          // 否則（或圖片載入失敗/CORS限制），自動使用該項目的預設 Emoji (例如 Alipay 的 🔵)
          let textEmoji = (info ? info.defaultEmoji : null) || (chart.data.labels[index] ? chart.data.labels[index].split(' ')[0] : '💳');


          if (textEmoji && !isDriveImageUrl(parseDriveLink(textEmoji))) {
            ctx.save();
            ctx.font = '16px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(textEmoji, x, y);
            ctx.restore();
          }
        });
      }
    });
  }
};


function logStatus(msg, percent = 20) {
  console.log("[WoW Dashboard Log]: " + msg);
  const logEl = document.getElementById('loadingLogSub');
  if (logEl) logEl.innerText = msg;
  const fillEl = document.getElementById('progressBarFill');
  if (fillEl) fillEl.style.width = percent + '%';
  const textEl = document.getElementById('loadingText');
  if (textEl) textEl.innerText = `⚡ ${msg} (${percent}%)`;
}


function parseDriveLink(url) {
  if (!url) return "";
  // 🎯 如果後端已經轉左做 Base64 數據，直接回傳，唔需要再做 Drive 連結轉換
  if (url.startsWith('data:image/')) return url; 
  
  let match = url.match(/\/d\/([a-zA-Z0-9_-]+)/) || url.match(/id=([a-zA-Z0-9_-]+)/);
  if (match && match[1]) {
    return "https://lh3.googleusercontent.com/d/" + match[1];
  }
  return url;
}


let parsedConfigCache = {
  catColors: {}, catIcons: {}, payColors: {}, payIcons: {}, rawRef: null
};

function refreshParsedConfig() {
  parsedConfigCache = {
    catColors: {}, catIcons: {}, payColors: {}, payIcons: {}, rawRef: configData
  };
  try { parsedConfigCache.catColors = JSON.parse((configData && configData.categoryColors) || '{}'); } catch(e){}
  try { parsedConfigCache.catIcons = JSON.parse((configData && configData.categoryIcons) || '{}'); } catch(e){}
  try { parsedConfigCache.payColors = JSON.parse((configData && configData.paymentColors) || '{}'); } catch(e){}
  try { parsedConfigCache.payIcons = JSON.parse((configData && configData.paymentIcons) || '{}'); } catch(e){}
}

function ensureParsedConfig() {
  if (parsedConfigCache.rawRef !== configData) refreshParsedConfig();
  return parsedConfigCache;
}

function getCategoryInfo(cat) {
  const cache = ensureParsedConfig();
  let defaultConf = DEFAULT_CATEGORY_CONFIG[cat] || { emoji: '🏷️', color: '#6366f1' };
  let icon = cache.catIcons[cat] || defaultConf.emoji;
  let color = cache.catColors[cat] || defaultConf.color;
  return { emoji: icon, color: color, defaultEmoji: defaultConf.emoji };
}


const DASHBOARD_CACHE_KEY = 'wow_dashboard_cache_v1';
let txSearchQuery = '';
let txSearchAllMonths = false;
let pendingList = [];
let recurringList = [];

// 👁️ 一鍵隱私遮罩（隱藏／顯示所有銀碼＋圖表畫布數值）
const PRIVACY_MASK_KEY = 'wow_privacy_mask_v1';
function isPrivacyMasked() {
  return document.body.classList.contains('privacy-masked');
}
function applyPrivacyMaskState(masked) {
  document.body.classList.toggle('privacy-masked', Boolean(masked));
  const btn = document.getElementById('privacyToggleBtn');
  const ico = document.getElementById('privacyEyeIcon');
  if (btn) btn.classList.toggle('active', Boolean(masked));
  if (ico) {
    ico.innerHTML = masked
      ? '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/>'
      : '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>';
  }
}
function initPrivacyMask() {
  try {
    applyPrivacyMaskState(localStorage.getItem(PRIVACY_MASK_KEY) === '1');
  } catch (e) {}
}
function togglePrivacyMask() {
  const next = !document.body.classList.contains('privacy-masked');
  applyPrivacyMaskState(next);
  try { localStorage.setItem(PRIVACY_MASK_KEY, next ? '1' : '0'); } catch (e) {}
  if (typeof updateDashboard === 'function' && Array.isArray(allData) && allData.length > 0) {
    updateDashboard();
  }
  const rangeSec = document.getElementById('rangeSection');
  if (rangeSec && rangeSec.classList.contains('active') && typeof renderRangeTab === 'function') {
    renderRangeTab();
  }
  showToast(next ? '🙈 已開啟隱私遮罩' : '👁️ 已顯示金額', 'success');
}

// 🧮 零 eval 安全算式解析器（支援 128+45/2、50*3-10、括號及全形符號）
function evaluateAmountExpr(raw) {
  if (raw === null || raw === undefined) return NaN;
  let s = String(raw).trim()
    .replace(/,/g, '')
    .replace(/[＋]/g, '+')
    .replace(/[－—–]/g, '-')
    .replace(/[×xX]/g, '*')
    .replace(/[÷]/g, '/')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/\s+/g, '');
  if (!s) return NaN;
  if (/^[+-]?\d+(?:\.\d+)?$/.test(s)) return parseFloat(s);
  if (!/^[0-9+\-*/().]+$/.test(s)) return NaN;

  const tokens = s.match(/\d+(?:\.\d+)?|[+\-*/()]/g);
  if (!tokens) return NaN;
  let pos = 0;
  function parseExpr() {
    let val = parseTerm();
    while (pos < tokens.length && (tokens[pos] === '+' || tokens[pos] === '-')) {
      const op = tokens[pos++];
      const rhs = parseTerm();
      val = op === '+' ? (val + rhs) : (val - rhs);
    }
    return val;
  }
  function parseTerm() {
    let val = parseFactor();
    while (pos < tokens.length && (tokens[pos] === '*' || tokens[pos] === '/')) {
      const op = tokens[pos++];
      const rhs = parseFactor();
      if (op === '/' && rhs === 0) return NaN;
      val = op === '*' ? (val * rhs) : (val / rhs);
    }
    return val;
  }
  function parseFactor() {
    if (tokens[pos] === '+') { pos++; return parseFactor(); }
    if (tokens[pos] === '-') { pos++; return -parseFactor(); }
    if (tokens[pos] === '(') {
      pos++;
      const v = parseExpr();
      if (tokens[pos] === ')') pos++;
      return v;
    }
    const t = tokens[pos++];
    return t !== undefined ? parseFloat(t) : NaN;
  }
  const res = parseExpr();
  if (pos !== tokens.length || !isFinite(res)) return NaN;
  return Math.round((res + Number.EPSILON) * 100) / 100;
}

function resolveAmountInputExpr(inputId) {
  const el = document.getElementById(inputId);
  if (!el) return;
  const raw = String(el.value || '').trim();
  if (!raw || /^[+-]?\d+(?:\.\d+)?$/.test(raw)) return;
  const val = evaluateAmountExpr(raw);
  if (isFinite(val) && val > 0) {
    el.value = String(val);
    calculateHkd();
  }
}

function appendMathOp(inputId, op) {
  const el = document.getElementById(inputId);
  if (!el) return;
  let cur = String(el.value || '').trim();
  if (!cur) {
    if (op === '-') el.value = '-';
    el.focus();
    return;
  }
  if (/[+\-*/]$/.test(cur)) {
    cur = cur.slice(0, -1) + op;
  } else {
    cur = cur + op;
  }
  el.value = cur;
  el.focus();
  calculateHkd();
}

function evalMathKey(inputId) {
  const el = document.getElementById(inputId);
  if (!el) return;
  const val = evaluateAmountExpr(el.value);
  if (isFinite(val) && val > 0) {
    el.value = String(val);
    calculateHkd();
  }
  el.focus();
}

// 🗜️ 大圖上傳前端自動壓縮（大幅加快上傳速度，並穩定低於 3MB 上限）
function compressImageFile(file, maxDim, quality) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve(null);
    reader.onload = (e) => {
      const origDataUrl = e.target.result;
      const img = new Image();
      img.onerror = () => resolve({ dataUrl: origDataUrl, mimeType: file.type || 'image/jpeg' });
      img.onload = () => {
        try {
          const limit = maxDim || 1920;
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > limit || h > limit) {
            const ratio = Math.min(limit / w, limit / h);
            w = Math.round(w * ratio);
            h = Math.round(h * ratio);
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const outMime = 'image/jpeg';
          const outUrl = canvas.toDataURL(outMime, quality || 0.82);
          resolve({ dataUrl: outUrl, mimeType: outMime });
        } catch (err) {
          resolve({ dataUrl: origDataUrl, mimeType: file.type || 'image/jpeg' });
        }
      };
      img.src = origDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

const FULL_SYNC_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 日靜默全量自檢安全網
let currentSyncMeta = { fullUid: '', archiveUid: '', archiveYm: '', lastFullSyncAt: 0 };

function saveDashboardCache(payload) {
  if (!payload) return;
  const metaToSave = (payload.syncMeta && payload.syncMeta.fullUid)
    ? {
        fullUid: payload.syncMeta.fullUid,
        archiveUid: payload.syncMeta.archiveUid || '',
        archiveYm: payload.syncMeta.archiveYm || '',
        lastFullSyncAt: payload.syncMeta.lastFullSyncAt || currentSyncMeta.lastFullSyncAt || Date.now()
      }
    : (currentSyncMeta && currentSyncMeta.fullUid ? Object.assign({}, currentSyncMeta) : null);

  const snapshot = {
    expenses: payload.expenses || [],
    ranges: payload.ranges || [],
    config: payload.config || {},
    pending: payload.pending || [],
    recurring: Array.isArray(payload.recurring) ? payload.recurring : (Array.isArray(recurringList) ? recurringList : []),
    syncMeta: metaToSave,
    lastFullSyncAt: metaToSave ? metaToSave.lastFullSyncAt : 0,
    savedAt: Date.now()
  };
  if (window.WowStorage) {
    window.WowStorage.saveDashboardSnapshot(snapshot).catch(() => {});
  } else {
    try { localStorage.setItem(DASHBOARD_CACHE_KEY, JSON.stringify(snapshot)); } catch (e) {}
  }
}

async function loadDashboardCacheAsync() {
  if (window.WowStorage) {
    try {
      await window.WowStorage.init();
      const snap = await window.WowStorage.loadDashboardSnapshot();
      if (snap && Array.isArray(snap.expenses)) return snap;
    } catch (e) {}
  }
  return loadDashboardCache();
}

function loadDashboardCache() {
  try {
    const raw = localStorage.getItem(DASHBOARD_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.expenses)) return parsed;
  } catch (e) {}
  return null;
}


// 🔄 背景排隊同步佇列（FIFO 順序執行，絕不鎖畫面、絕不撞行）
const bgSyncQueue = [];
let bgSyncRunning = false;
let bgSyncHadError = false;
let bgSyncHideTimer = null;

let toastTimer = null;
function showToast(msg, type) {
  const el = document.getElementById('appToast');
  if (!el) return;
  if (toastTimer) clearTimeout(toastTimer);
  el.className = '';
  el.innerText = msg;
  if (type === 'warn') el.classList.add('warn');
  else if (type === 'success') el.classList.add('success');
  el.classList.add('show');
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

function stepMonth(delta) {
  const yearSel = document.getElementById('yearSelect');
  const monthSel = document.getElementById('monthSelect');
  if (!yearSel || !monthSel) return;
  let y = parseInt(yearSel.value, 10) || new Date().getFullYear();
  let m = monthSel.value === 'ALL' ? (new Date().getMonth() + 1) : (parseInt(monthSel.value, 10) || 1);
  m += delta;
  if (m < 1) { m = 12; y -= 1; }
  else if (m > 12) { m = 1; y += 1; }

  if (!Array.from(yearSel.options).some(o => parseInt(o.value, 10) === y)) {
    const opt = document.createElement('option');
    opt.value = String(y);
    opt.textContent = String(y);
    yearSel.appendChild(opt);
  }
  yearSel.value = String(y);
  monthSel.value = String(m);
  if (currentBottomTab === 'range' && typeof switchBottomTab === 'function') {
    switchBottomTab('overview');
  }
  onMonthChange();
}

function showSyncPill(text, autoHideMs) {
  const pill = document.getElementById('syncStatusPill');
  if (!pill) return;
  if (bgSyncHideTimer) {
    clearTimeout(bgSyncHideTimer);
    bgSyncHideTimer = null;
  }
  pill.innerText = text;
  pill.classList.add('show');
  if (autoHideMs) {
    bgSyncHideTimer = setTimeout(() => {
      if (!bgSyncRunning && bgSyncQueue.length === 0) {
        pill.classList.remove('show');
      }
    }, autoHideMs);
  }
}

function mapBgTaskToGasAction(task) {
  if (!task) return null;
  if (task.type === 'approve') return { action: 'approvePendingRow', args: [Object.assign({}, task.payload, { lightweight: true })], label: '確認待處理' };
  if (task.type === 'dismiss') return { action: 'deletePendingRow', args: [task.payload, true], label: '忽略待處理' };
  if (task.type === 'saveTx') return { action: 'addTransaction', args: [Object.assign({}, task.payload, { lightweight: true })], label: '儲存帳單', txId: task.payload && task.payload.txId };
  if (task.type === 'deleteTx') return { action: 'deleteExpenseRow', args: [Object.assign({}, task.payload, { lightweight: true })], label: '刪除帳單' };
  if (task.type === 'saveConfig') return { action: 'saveConfigData', args: [Object.assign({}, task.payload, { lightweight: true })], label: '儲存設定' };
  if (task.type === 'saveRange') return { action: 'saveDateRange', args: [task.payload.name, task.payload.startDate, task.payload.endDate, true, task.payload.group || '', task.payload.excludedIds || []], label: '儲存區間' };
  if (task.type === 'updateRange') return { action: 'updateDateRange', args: [task.payload.sheetRow, task.payload.name, task.payload.startDate, task.payload.endDate, task.payload.group || '', task.payload.excludedIds || [], true], label: '更新區間' };
  if (task.type === 'deleteRange') return { action: 'deleteDateRangeRow', args: [task.payload, true], label: '刪除區間' };
  return null;
}

function initPersistentSyncBridge() {
  const pill = document.getElementById('syncStatusPill');
  if (pill && !pill.__retryBound) {
    pill.__retryBound = true;
    pill.addEventListener('click', function() {
      if (pill.classList.contains('has-failed') && window.WowSync) {
        showToast('🔄 正在重新同步待處理項目…', 'success');
        window.WowSync.drain({ retryFailed: true });
      }
    });
  }
  if (!window.WowSync || window.WowSync.__dashBound) return;
  window.WowSync.__dashBound = true;

  window.WowSync.onChange(function(stats) {
    const p = document.getElementById('syncStatusPill');
    if (!p) return;
    p.classList.remove('has-failed');
    if (stats.syncing && stats.total > 0) {
      showSyncPill(`☁️ 背景儲存中（${stats.total}）…`, 0);
    } else if (stats.failed > 0) {
      p.classList.add('has-failed');
      showSyncPill(`⚠️ ${stats.failed} 筆待同步 · 點擊重試`, 0);
    } else if (stats.pending > 0) {
      showSyncPill(`☁️ 待背景同步（${stats.pending}）`, 0);
    } else if (!bgSyncHideTimer) {
      p.classList.remove('show');
    }
  });

  window.WowSync.onAllSynced(function(syncedCount, syncMetas) {
    showSyncPill('✅ 已寫入雲端', 1600);
    // ⚡ Optimistic UID Fast-Forward：若寫入鏈條無任何外部插入（prevFullUid 完美銜接），直接快進本地 UID 並省去額外一次拉表！
    let allFastForwarded = false;
    if (Array.isArray(syncMetas) && syncMetas.length > 0 && currentSyncMeta && currentSyncMeta.fullUid && currentSyncMeta.archiveYm) {
      let cursorFullUid = currentSyncMeta.fullUid;
      let cursorArchiveUid = currentSyncMeta.archiveUid;
      let chainOk = true;
      for (let i = 0; i < syncMetas.length; i++) {
        const m = syncMetas[i];
        if (!m || !m.fullUid || !m.prevFullUid || m.archiveYm !== currentSyncMeta.archiveYm || m.prevFullUid !== cursorFullUid) {
          chainOk = false;
          break;
        }
        cursorFullUid = m.fullUid;
        cursorArchiveUid = m.archiveUid || cursorArchiveUid;
      }
      if (chainOk) {
        allFastForwarded = true;
        currentSyncMeta = {
          fullUid: cursorFullUid,
          archiveUid: cursorArchiveUid,
          archiveYm: currentSyncMeta.archiveYm,
          lastFullSyncAt: currentSyncMeta.lastFullSyncAt || Date.now()
        };
        saveDashboardCache({
          expenses: allData,
          ranges: savedRanges,
          config: configData,
          pending: pendingList,
          recurring: recurringList,
          syncMeta: currentSyncMeta
        });
      }
    }
    if (!allFastForwarded && (!window.WowApiClient || window.WowApiClient.getConn())) {
      loadData(null, { skipOutboxWait: true });
    }
  });
}

function enqueueBgSync(task) {
  const mapped = mapBgTaskToGasAction(task);
  if (!mapped) return;
  if (window.WowSync) {
    initPersistentSyncBridge();
    window.WowSync.enqueue(mapped.action, mapped.args, { label: mapped.label, txId: mapped.txId || '' });
    return;
  }
  bgSyncQueue.push(task);
  showSyncPill(`☁️ 背景儲存中（${bgSyncQueue.length}）…`, 0);
}

function drainBgSyncQueue() {
  if (window.WowSync) {
    window.WowSync.drain({ retryFailed: false });
  }
}

window.addEventListener('beforeunload', function() {
  if (typeof flushPendingUndoDelete === 'function') flushPendingUndoDelete(true);
  if (window.WowSync && typeof window.WowSync.flushOnExit === 'function') {
    window.WowSync.flushOnExit();
  }
});
window.addEventListener('pagehide', function() {
  if (typeof flushPendingUndoDelete === 'function') flushPendingUndoDelete(true);
  if (window.WowSync && typeof window.WowSync.flushOnExit === 'function') {
    window.WowSync.flushOnExit();
  }
});


function getActiveCategoryKeys() {
  const cache = ensureParsedConfig();
  const keys = Array.from(new Set([...Object.keys(cache.catIcons), ...Object.keys(cache.catColors)])).filter(Boolean);
  return keys.length > 0 ? keys : Object.keys(DEFAULT_CATEGORY_CONFIG);
}

function renderCategorySettingRow(cat, col, ico) {
  const safeCol = (col && col.startsWith('#')) ? col : '#4f46e5';
  const safeCat = escapeHtml(cat);
  const safeIco = escapeHtml(ico || '🏷️');
  return `
    <div class="custom-row" data-cat="${safeCat}">
      <label>${renderIconHtml(ico || '🏷️')} ${safeCat}</label>
      <input type="color" class="cat-color-picker" value="${safeCol}" onchange="this.nextElementSibling.value=this.value">
      <input type="text" class="cat-color-val hidden-color-val" value="${escapeHtml(col || safeCol)}">
      <input type="text" class="cat-icon-val" value="${safeIco}" placeholder="Emoji or Drive Link" style="flex:1.5;">
      <button type="button" class="pay-del-btn" onclick="removeCustomCategoryRow(this)" title="移除此分類">✕</button>
    </div>
  `;
}

function addCustomCategoryRow() {
  const nameEl = document.getElementById('newCatName');
  const iconEl = document.getElementById('newCatIcon');
  const colorEl = document.getElementById('newCatColor');
  const name = (nameEl.value || '').trim();
  if (!name) {
    showToast('⚠️ 請輸入分類名稱', 'warn');
    nameEl.focus();
    return;
  }
  const listEl = document.getElementById('categoryCustomList');
  const exists = Array.from(listEl.querySelectorAll('.custom-row')).some(r => (r.getAttribute('data-cat') || '').toLowerCase() === name.toLowerCase());
  if (exists) {
    alert(`「${name}」已經喺分類列表入面！`);
    return;
  }
  const icon = (iconEl.value || '').trim() || '🏷️';
  const color = colorEl.value || '#0ea5e9';
  listEl.insertAdjacentHTML('beforeend', renderCategorySettingRow(name, color, icon));
  nameEl.value = '';
  iconEl.value = '';
}

function removeCustomCategoryRow(btn) {
  const listEl = document.getElementById('categoryCustomList');
  if (listEl.querySelectorAll('.custom-row').length <= 1) {
    showToast('⚠️ 最少要保留 1 個分類', 'warn');
    return;
  }
  const row = btn.closest('.custom-row');
  if (row) row.remove();
}

function getActivePaymentKeys() {
  const cache = ensureParsedConfig();
  const keys = Array.from(new Set([...Object.keys(cache.payIcons), ...Object.keys(cache.payColors)])).filter(Boolean);
  return keys.length > 0 ? keys : Object.keys(DEFAULT_PAYMENT_CONFIG);
}

function getPaymentInfo(pay) {
  const cache = ensureParsedConfig();
  const customColors = cache.payColors;
  const customIcons = cache.payIcons;

  if (customColors[pay] || customIcons[pay]) {
    return {
      emoji: customIcons[pay] || (DEFAULT_PAYMENT_CONFIG[pay] ? DEFAULT_PAYMENT_CONFIG[pay].emoji : '💳'),
      color: customColors[pay] || (DEFAULT_PAYMENT_CONFIG[pay] ? DEFAULT_PAYMENT_CONFIG[pay].color : '#64748b'),
      defaultEmoji: DEFAULT_PAYMENT_CONFIG[pay] ? DEFAULT_PAYMENT_CONFIG[pay].emoji : '💳'
    };
  }

  const normPay = pay ? pay.toUpperCase().replace(/\s+/g, '') : '';
  for (let key in DEFAULT_PAYMENT_CONFIG) {
    if (normPay === key.toUpperCase() || normPay.includes(key.toUpperCase())) {
      return {
        emoji: customIcons[key] || DEFAULT_PAYMENT_CONFIG[key].emoji,
        color: customColors[key] || DEFAULT_PAYMENT_CONFIG[key].color,
        defaultEmoji: DEFAULT_PAYMENT_CONFIG[key].emoji
      };
    }
  }
  return { emoji: customIcons[pay] || '💳', color: customColors[pay] || '#64748b', defaultEmoji: '💳' };
}

function renderPaymentSettingRow(pay, col, ico) {
  const safeCol = (col && col.startsWith('#')) ? col : '#3b82f6';
  const safePay = escapeHtml(pay);
  const safeIco = escapeHtml(ico || '💳');
  return `
    <div class="custom-row" data-pay="${safePay}">
      <label>${renderIconHtml(ico || '💳')} ${safePay}</label>
      <input type="color" class="pay-color-picker" value="${safeCol}" onchange="this.nextElementSibling.value=this.value">
      <input type="text" class="pay-color-val hidden-color-val" value="${escapeHtml(col || safeCol)}">
      <input type="text" class="pay-icon-val" value="${safeIco}" placeholder="Emoji or Drive Link" style="flex:1.5;">
      <button type="button" class="pay-del-btn" onclick="removeCustomPaymentRow(this)" title="移除此支付方式">✕</button>
    </div>
  `;
}

function addCustomPaymentRow() {
  const nameEl = document.getElementById('newPayName');
  const iconEl = document.getElementById('newPayIcon');
  const colorEl = document.getElementById('newPayColor');
  const name = (nameEl.value || '').trim();
  if (!name) {
    showToast('⚠️ 請輸入支付方式名稱', 'warn');
    nameEl.focus();
    return;
  }
  const listEl = document.getElementById('paymentCustomList');
  const exists = Array.from(listEl.querySelectorAll('.custom-row')).some(r => (r.getAttribute('data-pay') || '').toLowerCase() === name.toLowerCase());
  if (exists) {
    alert(`「${name}」已經喺列表入面！`);
    return;
  }
  const icon = (iconEl.value || '').trim() || '💳';
  const color = colorEl.value || '#22c55e';
  listEl.insertAdjacentHTML('beforeend', renderPaymentSettingRow(name, color, icon));
  nameEl.value = '';
  iconEl.value = '';
}

function removeCustomPaymentRow(btn) {
  const listEl = document.getElementById('paymentCustomList');
  if (listEl.querySelectorAll('.custom-row').length <= 1) {
    showToast('⚠️ 最少要保留 1 個支付方式', 'warn');
    return;
  }
  const row = btn.closest('.custom-row');
  if (row) row.remove();
}

function setTxType(type) {
  const mode = (type === 'refund') ? 'refund' : 'expense';
  document.getElementById('txType').value = mode;
  const expBtn = document.getElementById('btnTypeExpense');
  const refBtn = document.getElementById('btnTypeRefund');
  if (expBtn && refBtn) {
    expBtn.className = 'tx-type-btn' + (mode === 'expense' ? ' active-expense' : '');
    refBtn.className = 'tx-type-btn' + (mode === 'refund' ? ' active-refund' : '');
  }
  calculateHkd();
}

function toggleTxSearchBar() {
  const wrap = document.getElementById('txSearchWrap');
  const btn = document.getElementById('txSearchToggleBtn');
  const input = document.getElementById('txSearchInput');
  if (!wrap) return;
  const willOpen = !wrap.classList.contains('open');
  wrap.classList.toggle('open', willOpen);
  if (btn) btn.classList.toggle('active', willOpen);
  if (willOpen) {
    if (input) setTimeout(() => input.focus(), 40);
  } else if (txSearchQuery) {
    clearSearchInput(true);
  }
}

let txSearchDebounceTimer = null;
function onSearchInput() {
  const input = document.getElementById('txSearchInput');
  const clearBtn = document.getElementById('txSearchClear');
  txSearchQuery = (input.value || '').trim();
  if (clearBtn) clearBtn.classList.toggle('show', txSearchQuery.length > 0);
  if (txSearchDebounceTimer) clearTimeout(txSearchDebounceTimer);
  txSearchDebounceTimer = setTimeout(() => {
    txSearchDebounceTimer = null;
    if (typeof renderTransactionListOnly === 'function') renderTransactionListOnly();
    else updateDashboard();
  }, 150);
}

function clearSearchInput(keepCollapsed) {
  if (txSearchDebounceTimer) {
    clearTimeout(txSearchDebounceTimer);
    txSearchDebounceTimer = null;
  }
  const input = document.getElementById('txSearchInput');
  if (input) input.value = '';
  txSearchQuery = '';
  const clearBtn = document.getElementById('txSearchClear');
  if (clearBtn) clearBtn.classList.remove('show');
  if (keepCollapsed !== false) {
    const wrap = document.getElementById('txSearchWrap');
    const btn = document.getElementById('txSearchToggleBtn');
    if (wrap) wrap.classList.remove('open');
    if (btn) btn.classList.remove('active');
  }
  if (typeof renderTransactionListOnly === 'function') renderTransactionListOnly();
  else updateDashboard();
}


// ==========================================
// 🚀 網頁初始化與載入入口
// ==========================================
    // ==========================================
// 🚀 網頁初始化與載入入口
// ==========================================
const APP_VERSION = 'v1.14.0';
const APP_BUILD_LABEL = '區間本日選項 + Apple 多彩分類管理';
let lastActiveTime = Date.now();

async function forceCheckAppUpdate() {
  try {
    showToast('🔄 正在清除快取並載入最新版本…', 'success');
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map(r => r.unregister()));
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map(k => caches.delete(k)));
    }
  } catch (e) {}
  const url = new URL(window.location.href);
  url.searchParams.set('_v', String(Date.now()));
  window.location.replace(url.toString());
}


function handleInitialDeepLink() {
  try {
    const params = new URLSearchParams(window.location.search);
    const tab = (params.get('tab') || '').trim().toLowerCase();
    if (!tab) return;
    if (tab === 'add') {
      setTimeout(() => { if (typeof toggleAddTxView === 'function') toggleAddTxView(); }, 120);
    } else if (['pending', 'charts', 'list', 'range', 'export', 'settings', 'overview'].includes(tab)) {
      setTimeout(() => { if (typeof switchBottomTab === 'function') switchBottomTab(tab); }, 120);
    }
    if (window.history && window.history.replaceState) {
      params.delete('tab');
      const cleanSearch = params.toString();
      window.history.replaceState(null, '', window.location.pathname + (cleanSearch ? '?' + cleanSearch : ''));
    }
  } catch (e) {}
}

window.onload = function() {
  logStatus("Initializing application...", 10);
  try {
    initPersistentSyncBridge();
    if (window.WowStorage) window.WowStorage.init().catch(function(){});
    if (typeof initPrivacyMask === 'function') initPrivacyMask();
    initAddTxDefaults();
    loadCachedRatesSWR();
    fetchLiveExchangeRates();
    loadData();
    setupGestures();
    initPullToRefresh();
    initPendingMascotFab();
    initBottomBarScrollAutoHide();
    handleInitialDeepLink();

    if (window.WowSync) {
      window.WowSync.drain({ retryFailed: false });
    }

    const refreshBtn = document.getElementById('refreshBtn');
    if (refreshBtn) {
      refreshBtn.onclick = function() {
        refreshData();
      };
    }

    // 🎯 監聽網頁重新回到前景（例如在 iOS 切走超過 5 分鐘再開返），先排空 Outbox，再靜默核對雙層 UID（唔強制全量）
    document.addEventListener("visibilitychange", async function() {
      if (document.visibilityState === "visible") {
        let now = Date.now();
        if (window.WowSync && await window.WowSync.hasPendingWork()) {
          await window.WowSync.drain({ retryFailed: true });
        } else if (now - lastActiveTime > 5 * 60 * 1000) {
          loadData();
        }
        lastActiveTime = now;
      } else {
        lastActiveTime = Date.now();
      }
    });

  } catch (e) {
    logStatus("Init Error: " + e.message, 100);
    setTimeout(function() {
      let overlay = document.getElementById('loadingOverlay');
      if (overlay) overlay.classList.remove('active');
    }, 1000);
  }
};


function previewBgTransparency(val) {
  document.getElementById('bgTransVal').innerText = val + '%';
  const alpha = Math.max(0, Math.min(1, parseFloat(val) / 100));
  if (!isNaN(alpha)) {
    document.documentElement.style.setProperty('--bg-overlay-alpha', String(alpha));
  }
}


function previewWidgetTransparency(val) {
  document.getElementById('widgetTransVal').innerText = val + '%';
  const alpha = Math.max(0.2, Math.min(1, parseFloat(val) / 100));
  if (!isNaN(alpha)) {
    document.documentElement.style.setProperty('--card-alpha', String(alpha));
  }
}

// 🌙 系統切換深淺色模式時即時重繪所有 Chart.js 圖表配色
if (window.matchMedia) {
  const darkMq = window.matchMedia('(prefers-color-scheme: dark)');
  const onThemeChange = () => {
    if (typeof updateDashboard === 'function' && Array.isArray(allData) && allData.length > 0) {
      updateDashboard();
    }
  };
  if (darkMq.addEventListener) darkMq.addEventListener('change', onThemeChange);
  else if (darkMq.addListener) darkMq.addListener(onThemeChange);
}


// 🎯 直覺靈敏的「鬆手觸發 Pull to Refresh」邏輯
// 🎯 極速、零 LAG 的原生輕量 Pull to Refresh
// 🎯 兼具流暢提示與零 LAG 的 Pull to Refresh 機制


function toggleNavBar() {
  document.getElementById('navBar').classList.toggle('active');
}


let currentBottomTab = 'overview'; // 'overview' | 'charts' | 'range' | 'export' | 'list' | 'pending' | 'settings'
let lastExportDataUrl = '';
let lastExportFilename = 'expense_report.png';

const bottomBarScrollState = {
  isHidden: false,
  accumDelta: 0,
  lastY: 0
};

function setBottomTabBarHidden(hidden) {
  const next = Boolean(hidden);
  if (bottomBarScrollState.isHidden === next) return;
  bottomBarScrollState.isHidden = next;
  bottomBarScrollState.accumDelta = 0;
  if (!next) {
    bottomBarScrollState.lastY = Math.max(0, window.scrollY || window.pageYOffset || 0);
  }
  const bar = document.getElementById('bottomTabBar');
  if (bar) bar.classList.toggle('tabbar-hidden', next);
}

function showBottomTabBar() {
  setBottomTabBarHidden(false);
}

// ==========================================
// 🫧 iOS 26 Liquid Glass 膠囊導覽列：向下捲自動收起・上拉順滑彈出（零待機耗電・零 Observer）
// ==========================================
let bottomBarScrollInitDone = false;

function initBottomBarScrollAutoHide() {
  if (bottomBarScrollInitDone) return;
  bottomBarScrollInitDone = true;

  bottomBarScrollState.lastY = Math.max(0, window.scrollY || window.pageYOffset || 0);
  let rafId = null;

  function onScrollFrame() {
    rafId = null;
    if (window.innerWidth >= 1024) return;

    const docEl = document.documentElement;
    const winH = window.innerHeight || docEl.clientHeight || 0;
    const scrollH = Math.max(docEl.scrollHeight || 0, document.body ? document.body.scrollHeight : 0);
    const maxScroll = Math.max(0, scrollH - winH);

    // 頁面內容不足以捲動時，永遠顯示工具列
    if (maxScroll < 64) {
      if (bottomBarScrollState.isHidden) setBottomTabBarHidden(false);
      bottomBarScrollState.lastY = 0;
      bottomBarScrollState.accumDelta = 0;
      return;
    }

    // 鎖死範圍於 [0, maxScroll]，防止 iOS 頂部/底部彈性回彈觸發閃動
    const rawY = window.scrollY || window.pageYOffset || 0;
    const y = Math.min(maxScroll, Math.max(0, rawY));
    const delta = y - bottomBarScrollState.lastY;
    bottomBarScrollState.lastY = y;

    // 回到最頂部必顯示
    if (y <= 18) {
      bottomBarScrollState.accumDelta = 0;
      if (bottomBarScrollState.isHidden) setBottomTabBarHidden(false);
      return;
    }

    // 忽略極微細震動或底部回彈區
    if (Math.abs(delta) < 1 || rawY > maxScroll - 2) return;

    // 轉向即重置累積距離
    if ((delta > 0 && bottomBarScrollState.accumDelta < 0) || (delta < 0 && bottomBarScrollState.accumDelta > 0)) {
      bottomBarScrollState.accumDelta = 0;
    }
    bottomBarScrollState.accumDelta += delta;

    // 有彈窗開緊時唔收起工具列；若「更多」開緊向下捲就順手關埋選單
    const moreOverlay = document.getElementById('moreMenuOverlay');
    if (moreOverlay && moreOverlay.classList.contains('open')) {
      if (bottomBarScrollState.accumDelta > 22) {
        closeMoreMenuSheet();
        bottomBarScrollState.accumDelta = 0;
      }
      return;
    }
    const formSec = document.getElementById('formSection');
    const ymOverlay = document.getElementById('ymWheelOverlay');
    if ((formSec && formSec.classList.contains('active')) || (ymOverlay && ymOverlay.classList.contains('active'))) {
      return;
    }

    // 向下拉 > 16px 且離開頂部 → 左右柔和收合並進入 GPU 休眠
    if (bottomBarScrollState.accumDelta > 16 && y > 48 && !bottomBarScrollState.isHidden) {
      setBottomTabBarHidden(true);
    }
    // 向上拉 > 10px → 左右流暢彈開
    else if (bottomBarScrollState.accumDelta < -10 && bottomBarScrollState.isHidden) {
      setBottomTabBarHidden(false);
    }
  }

  window.addEventListener('scroll', function() {
    if (rafId !== null) return;
    rafId = window.requestAnimationFrame(onScrollFrame);
  }, { passive: true });
}

function updateBottomTabActive(tabKey) {
  document.body.dataset.tab = tabKey || 'overview';
  const map = {
    overview: 'tabOverview',
    charts: 'tabCharts',
    add: 'tabAddBtn',
    list: 'tabList',
    range: 'tabMore',
    export: 'tabMore',
    pending: 'tabMore',
    settings: 'tabMore',
    more: 'tabMore'
  };
  const slotIndexMap = {
    overview: 0,
    charts: 1,
    add: 2,
    list: 3,
    range: 4,
    export: 4,
    pending: 4,
    settings: 4,
    more: 4
  };
  ['tabOverview', 'tabCharts', 'tabAddBtn', 'tabList', 'tabMore'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.toggle('active', id === map[tabKey]);
  });
  const bar = document.getElementById('bottomTabBar');
  if (bar) {
    const idx = Object.prototype.hasOwnProperty.call(slotIndexMap, tabKey) ? slotIndexMap[tabKey] : 0;
    bar.style.setProperty('--active-tab-idx', String(idx));
  }
  ['overview', 'charts', 'list', 'range', 'pending', 'export', 'settings'].forEach(k => {
    const dsEl = document.getElementById('dsNav-' + k);
    if (dsEl) dsEl.classList.toggle('active', k === tabKey);
  });
  if (typeof syncPendingMascotVisibility === 'function') {
    syncPendingMascotVisibility();
  }
}

// ==========================================
// ✨「更多」iOS 底部彈出功能選單
// ==========================================
function openMoreMenuSheet() {
  showBottomTabBar();
  triggerTabIconSpring('more');
  const overlay = document.getElementById('moreMenuOverlay');
  if (!overlay) return;
  if (overlay.classList.contains('open')) {
    overlay.classList.remove('open');
    return;
  }
  const count = (pendingList && pendingList.length) ? pendingList.length : 0;
  const pill = document.getElementById('morePendingCountPill');
  if (pill) {
    pill.innerText = count > 99 ? '99+' : String(count);
    pill.classList.toggle('show', count > 0);
  }
  overlay.classList.add('open');
}

function closeMoreMenuSheet() {
  const overlay = document.getElementById('moreMenuOverlay');
  if (overlay) overlay.classList.remove('open');
}

function selectMoreMenuAction(action) {
  closeMoreMenuSheet();
  setTimeout(() => {
    if (action === 'csv') {
      if (typeof exportAllCsvBackup === 'function') exportAllCsvBackup();
      return;
    }
    if (action === 'range' || action === 'settings' || action === 'export' || action === 'pending') {
      switchBottomTab(action);
    }
  }, 110);
}

// ==========================================
// 🎀 可愛小女孩浮動待處理按鈕（自由拖曳＋記住位置＋點擊光環彈入轉場）
// ==========================================
const MASCOT_POS_STORAGE_KEY = 'wow_mascot_pos_v1';
let mascotLaunching = false;

function getMascotBounds_() {
  const fabSize = 62;
  const padX = 10;
  const minY = 66;
  const maxY = Math.max(minY + 20, window.innerHeight - fabSize - 88);
  const maxX = Math.max(padX, window.innerWidth - fabSize - padX);
  return { fabSize, minX: padX, maxX, minY, maxY };
}

function applySavedMascotPosition_(fab) {
  if (!fab) return;
  const b = getMascotBounds_();
  let left = b.maxX;
  let top = Math.min(b.maxY, Math.max(b.minY, window.innerHeight * 0.66));
  try {
    const raw = localStorage.getItem(MASCOT_POS_STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      if (saved && typeof saved.xRatio === 'number' && typeof saved.yRatio === 'number') {
        left = b.minX + Math.min(1, Math.max(0, saved.xRatio)) * (b.maxX - b.minX);
        top = b.minY + Math.min(1, Math.max(0, saved.yRatio)) * (b.maxY - b.minY);
      }
    }
  } catch (e) {}
  fab.style.left = Math.round(Math.min(b.maxX, Math.max(b.minX, left))) + 'px';
  fab.style.top = Math.round(Math.min(b.maxY, Math.max(b.minY, top))) + 'px';
}

function saveMascotPosition_(left, top) {
  const b = getMascotBounds_();
  const xRatio = (b.maxX > b.minX) ? (left - b.minX) / (b.maxX - b.minX) : 1;
  const yRatio = (b.maxY > b.minY) ? (top - b.minY) / (b.maxY - b.minY) : 0.7;
  try {
    localStorage.setItem(MASCOT_POS_STORAGE_KEY, JSON.stringify({
      xRatio: Number(Math.min(1, Math.max(0, xRatio)).toFixed(4)),
      yRatio: Number(Math.min(1, Math.max(0, yRatio)).toFixed(4))
    }));
  } catch (e) {}
}

function syncPendingMascotVisibility() {
  const fab = document.getElementById('pendingMascotFab');
  if (!fab) return;
  const count = (pendingList && pendingList.length) ? pendingList.length : 0;
  const settingSec = document.getElementById('settingSection');
  const formSec = document.getElementById('formSection');
  const pendingSec = document.getElementById('pendingSection');
  const isInPending = currentBottomTab === 'pending' || (pendingSec && pendingSec.classList.contains('active'));
  const isInModal = (settingSec && settingSec.classList.contains('active')) || (formSec && formSec.classList.contains('active'));
  const shouldShow = count > 0 && !isInPending && !isInModal && !mascotLaunching;

  if (shouldShow) {
    if (!fab.classList.contains('visible')) {
      applySavedMascotPosition_(fab);
      fab.classList.remove('is-launching');
      fab.classList.add('visible');
    }
  } else if (!mascotLaunching) {
    fab.classList.remove('visible');
  }
}

function triggerMascotToPendingTransition(originX, originY) {
  const fab = document.getElementById('pendingMascotFab');
  const ring = document.getElementById('mascotTransitionRing');
  const pendingSec = document.getElementById('pendingSection');
  if (mascotLaunching) return;
  mascotLaunching = true;

  // 1. 觸發公仔彈跳微旋轉縮放
  if (fab) {
    fab.classList.remove('is-snapping', 'is-dragging');
    fab.classList.add('is-launching');
  }

  // 2. 由點擊座標發射柔光擴散環
  if (ring) {
    ring.style.left = Math.round(originX) + 'px';
    ring.style.top = Math.round(originY) + 'px';
    ring.classList.remove('burst');
    void ring.offsetWidth;
    ring.classList.add('burst');
  }

  // 3. 在彈跳高潮切換去待處理畫面，並將面板展開原點指向公仔位置
  setTimeout(() => {
    closeMoreMenuSheet();
    switchBottomTab('pending');
    if (pendingSec) {
      const originXPct = Math.min(95, Math.max(5, Math.round((originX / Math.max(1, window.innerWidth)) * 100)));
      const originYPct = Math.min(90, Math.max(10, Math.round((originY / Math.max(1, window.innerHeight)) * 100)));
      pendingSec.style.transformOrigin = `${originXPct}% ${originYPct}%`;
      pendingSec.classList.remove('mascot-pending-bloom');
      void pendingSec.offsetWidth;
      pendingSec.classList.add('mascot-pending-bloom');
      setTimeout(() => {
        pendingSec.classList.remove('mascot-pending-bloom');
        pendingSec.style.transformOrigin = '';
      }, 420);
    }
  }, 150);

  setTimeout(() => {
    mascotLaunching = false;
    if (fab) {
      fab.classList.remove('is-launching', 'visible');
    }
    if (ring) ring.classList.remove('burst');
    syncPendingMascotVisibility();
  }, 440);
}

function initPendingMascotFab() {
  const fab = document.getElementById('pendingMascotFab');
  if (!fab || fab.__mascotBound) return;
  fab.__mascotBound = true;
  applySavedMascotPosition_(fab);

  let isDown = false;
  let moved = false;
  let startX = 0, startY = 0;
  let origLeft = 0, origTop = 0;
  let curLeft = 0, curTop = 0;

  // 🛑 阻止觸控冒泡到 document，徹底防止拖曳公仔時誤觸下拉更新或滑動手勢
  fab.addEventListener('touchstart', function(e) { e.stopPropagation(); }, { passive: true });
  fab.addEventListener('touchmove', function(e) { e.stopPropagation(); }, { passive: true });

  fab.addEventListener('pointerdown', function(e) {
    if (mascotLaunching) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    isDown = true;
    moved = false;
    window.__isDraggingMascot = true;
    const rect = fab.getBoundingClientRect();
    startX = e.clientX;
    startY = e.clientY;
    origLeft = rect.left;
    origTop = rect.top;
    curLeft = origLeft;
    curTop = origTop;
    fab.classList.remove('is-snapping');
    try { fab.setPointerCapture(e.pointerId); } catch (err) {}
  });

  fab.addEventListener('pointermove', function(e) {
    if (!isDown) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (!moved && Math.hypot(dx, dy) >= 8) {
      moved = true;
      fab.classList.add('is-dragging');
    }
    if (!moved) return;
    const b = getMascotBounds_();
    curLeft = Math.min(b.maxX, Math.max(b.minX, origLeft + dx));
    curTop = Math.min(b.maxY, Math.max(b.minY, origTop + dy));
    fab.style.left = Math.round(curLeft) + 'px';
    fab.style.top = Math.round(curTop) + 'px';
  });

  function finishPointer(e, canceled) {
    if (!isDown) return;
    isDown = false;
    window.__isDraggingMascot = false;
    fab.classList.remove('is-dragging');
    try { if (e && e.pointerId !== undefined) fab.releasePointerCapture(e.pointerId); } catch (err) {}
    if (moved) {
      saveMascotPosition_(curLeft, curTop);
    } else if (!canceled) {
      const rect = fab.getBoundingClientRect();
      triggerMascotToPendingTransition(rect.left + rect.width / 2, rect.top + rect.height / 2);
    }
  }

  fab.addEventListener('pointerup', function(e) { finishPointer(e, false); });
  fab.addEventListener('pointercancel', function(e) { finishPointer(e, true); });

  // 鍵盤無障礙支援（Enter / Space）
  fab.addEventListener('keydown', function(e) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const rect = fab.getBoundingClientRect();
      triggerMascotToPendingTransition(rect.left + rect.width / 2, rect.top + rect.height / 2);
    }
  });

  window.addEventListener('resize', function() {
    if (fab.classList.contains('visible')) {
      applySavedMascotPosition_(fab);
    }
  });

  syncPendingMascotVisibility();
}

function setDesktopPeriodMode(mode) {
  const monthSel = document.getElementById('monthSelect');
  const navBar = document.getElementById('navBar');
  if (mode === 'month') {
    isRangeMode = false;
    activeRange = null;
    activeStatMode = 'monthly';
    if (monthSel && monthSel.value === 'ALL') {
      monthSel.value = String(new Date().getMonth() + 1);
    }
    if (navBar) { navBar.classList.remove('active'); navBar.classList.remove('desktop-range-only'); }
    if (currentBottomTab === 'range') {
      switchBottomTab('overview');
    }
    onMonthChange();
  } else if (mode === 'year') {
    isRangeMode = false;
    activeRange = null;
    activeStatMode = 'yearlyAvg';
    if (monthSel) monthSel.value = 'ALL';
    if (navBar) { navBar.classList.remove('active'); navBar.classList.remove('desktop-range-only'); }
    if (currentBottomTab === 'range') {
      switchBottomTab('overview');
    }
    updateDashboard();
    applyBottomTabVisibility();
  } else if (mode === 'range') {
    switchBottomTab('range');
  }
}

function renderSavedRangeQuickView() {
  if (typeof renderRangeTab === 'function') renderRangeTab();
}

function toggleSavedRangeQuickView() {
  if (typeof switchBottomTab === 'function') switchBottomTab('range');
}

function selectSavedRangeQuick(idx) {
  const range = savedRanges[idx];
  if (range && typeof applyRangeAndOpenOverview === 'function') {
    applyRangeAndOpenOverview(range.startDate, range.endDate, range.name, range.sheetRow);
  }
}

// 🎡 iOS 原生年月滾輪選擇器邏輯
let ymWheelYears = [];
const ymWheelMonths = [
  { val: 'ALL', label: '全年' },
  { val: '1', label: '1月' }, { val: '2', label: '2月' }, { val: '3', label: '3月' },
  { val: '4', label: '4月' }, { val: '5', label: '5月' }, { val: '6', label: '6月' },
  { val: '7', label: '7月' }, { val: '8', label: '8月' }, { val: '9', label: '9月' },
  { val: '10', label: '10月' }, { val: '11', label: '11月' }, { val: '12', label: '12月' }
];
let ymWheelState = { yearIdx: 0, monthIdx: 0 };

function syncWheelColActive(colEl, itemCount, onIndexChange) {
  const idx = Math.max(0, Math.min(itemCount - 1, Math.round(colEl.scrollTop / 40)));
  const items = colEl.querySelectorAll('.ym-wheel-item');
  items.forEach((el, i) => el.classList.toggle('active', i === idx));
  onIndexChange(idx);
}

function openYearMonthWheelPicker() {
  const overlay = document.getElementById('ymWheelOverlay');
  const yearCol = document.getElementById('ymWheelYear');
  const monthCol = document.getElementById('ymWheelMonth');
  const yearSel = document.getElementById('yearSelect');
  const monthSel = document.getElementById('monthSelect');
  if (!overlay || !yearCol || !monthCol || !yearSel || !monthSel) return;

  ymWheelYears = Array.from(yearSel.options).map(o => ({ val: String(o.value), label: `${o.value}年` }));
  if (ymWheelYears.length === 0) {
    const curY = String(new Date().getFullYear());
    ymWheelYears = [{ val: curY, label: `${curY}年` }];
  }

  const curYearVal = String(yearSel.value);
  const curMonthVal = String(monthSel.value);
  ymWheelState.yearIdx = Math.max(0, ymWheelYears.findIndex(y => y.val === curYearVal));
  ymWheelState.monthIdx = Math.max(0, ymWheelMonths.findIndex(m => m.val === curMonthVal));

  yearCol.innerHTML = ymWheelYears.map((y, i) =>
    `<div class="ym-wheel-item${i === ymWheelState.yearIdx ? ' active' : ''}" onclick="scrollWheelTo('ymWheelYear', ${i})">${y.label}</div>`
  ).join('');
  monthCol.innerHTML = ymWheelMonths.map((m, i) =>
    `<div class="ym-wheel-item${i === ymWheelState.monthIdx ? ' active' : ''}" onclick="scrollWheelTo('ymWheelMonth', ${i})">${m.label}</div>`
  ).join('');

  let rafY = null, rafM = null;
  yearCol.onscroll = () => {
    if (rafY) cancelAnimationFrame(rafY);
    rafY = requestAnimationFrame(() => syncWheelColActive(yearCol, ymWheelYears.length, idx => { ymWheelState.yearIdx = idx; }));
  };
  monthCol.onscroll = () => {
    if (rafM) cancelAnimationFrame(rafM);
    rafM = requestAnimationFrame(() => syncWheelColActive(monthCol, ymWheelMonths.length, idx => { ymWheelState.monthIdx = idx; }));
  };

  overlay.classList.add('active');
  requestAnimationFrame(() => {
    yearCol.scrollTop = ymWheelState.yearIdx * 40;
    monthCol.scrollTop = ymWheelState.monthIdx * 40;
    syncWheelColActive(yearCol, ymWheelYears.length, idx => { ymWheelState.yearIdx = idx; });
    syncWheelColActive(monthCol, ymWheelMonths.length, idx => { ymWheelState.monthIdx = idx; });
  });
}

function scrollWheelTo(colId, idx) {
  const col = document.getElementById(colId);
  if (col) col.scrollTo({ top: idx * 40, behavior: 'smooth' });
}

function closeYearMonthWheelPicker() {
  const overlay = document.getElementById('ymWheelOverlay');
  if (overlay) overlay.classList.remove('active');
}

function confirmYearMonthWheelPicker() {
  const yObj = ymWheelYears[ymWheelState.yearIdx];
  const mObj = ymWheelMonths[ymWheelState.monthIdx];
  const yearSel = document.getElementById('yearSelect');
  const monthSel = document.getElementById('monthSelect');
  if (yObj && yearSel) yearSel.value = yObj.val;
  if (mObj && monthSel) monthSel.value = mObj.val;

  isRangeMode = false;
  activeRange = null;
  selectedDay = null;
  selectedFilterValue = null;
  selectedWeekdayFilter = null;
  activeStatMode = (mObj && mObj.val === 'ALL') ? 'yearlyAvg' : 'monthly';
  closeRangePanel();
  closeYearMonthWheelPicker();
  if (currentBottomTab === 'range') {
    switchBottomTab('overview');
  }
  updateDashboard();
  applyBottomTabVisibility();
}

function toggleMobileRangeOnly() {
  if (typeof switchBottomTab === 'function') switchBottomTab('range');
}

function closeRangePanel() {
  const navBar = document.getElementById('navBar');
  const rangePanel = document.getElementById('rangePanel');
  const rangeBtn = document.getElementById('rangeBtn');
  if (rangePanel) rangePanel.classList.remove('active');
  if (rangeBtn) rangeBtn.classList.remove('active');
  if (navBar && navBar.classList.contains('desktop-range-only')) {
    navBar.classList.remove('active');
    navBar.classList.remove('desktop-range-only');
  }
}

const RANGE_AUTO_PRESET_LABELS = ['本日', '近 7 日', '近 30 日', '本月至今', '本季至今', '上個月', '今年至今'];

function applyQuickRangePreset(preset) {
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  let startDate = new Date(now);
  let endDate = new Date(now);
  let label = '';

  if (preset === 'today') {
    label = '本日';
  } else if (preset === 'month') {
    startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    label = '本月至今';
  } else if (preset === 'quarter') {
    const qStartMonth = Math.floor(now.getMonth() / 3) * 3;
    startDate = new Date(now.getFullYear(), qStartMonth, 1);
    label = '本季至今';
  } else if (preset === 'lastMonth') {
    startDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    endDate = new Date(now.getFullYear(), now.getMonth(), 0);
    label = '上個月';
  } else if (preset === 'ytd') {
    startDate = new Date(now.getFullYear(), 0, 1);
    label = '今年至今';
  } else {
    const days = parseInt(preset, 10) || 7;
    startDate.setDate(now.getDate() - (days - 1));
    label = `近 ${days} 日`;
  }

  const startEl = document.getElementById('startDateInput');
  const endEl = document.getElementById('endDateInput');
  const noteEl = document.getElementById('rangeNoteInput');
  if (startEl) startEl.value = fmt(startDate);
  if (endEl) endEl.value = fmt(endDate);
  if (noteEl && (!noteEl.value.trim() || RANGE_AUTO_PRESET_LABELS.includes(noteEl.value.trim()))) {
    noteEl.value = label;
  }

  document.querySelectorAll('#rangeSection .range-preset-chip').forEach(btn => {
    btn.classList.toggle('active', String(btn.dataset.preset) === String(preset));
  });

  if (typeof updateRangeTabLivePreview === 'function') {
    updateRangeTabLivePreview();
  }
}

// ⌨️ 電腦版鍵盤快捷鍵（N 新增記帳、Esc 關閉彈窗）
document.addEventListener('keydown', function(e) {
  if (window.innerWidth < 1024) return;
  const tag = (e.target && e.target.tagName || '').toLowerCase();
  const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable);
  if (e.key === 'Escape') {
    const iosBack = document.getElementById('iosConfirmBackdrop');
    if (iosBack && iosBack.classList.contains('show')) {
      const cancelBtn = document.getElementById('iosConfirmCancel');
      if (cancelBtn) cancelBtn.click();
      return;
    }
    const formSec = document.getElementById('formSection');
    if (formSec && formSec.classList.contains('active')) {
      toggleAddTxView();
    }
  } else if (!isTyping && !e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 'n' || e.key === 'N')) {
    e.preventDefault();
    switchBottomTab('add');
  }
});

function applyBottomTabVisibility() {
  const sumGrid = document.getElementById('summaryGrid');
  const mainView = document.getElementById('mainDashboardView');
  const calView = document.getElementById('calendarView');
  const dailyCard = document.getElementById('dailyTrendViewCard');
  const yearlyCard = document.getElementById('yearlyTrendView');
  const mainChart = document.getElementById('mainChartPanel');
  const chartSec = document.getElementById('chartSection');
  const txPanel = document.getElementById('txListPanel');
  const pendingSec = document.getElementById('pendingSection');
  const exportSec = document.getElementById('exportSection');
  const rangeSec = document.getElementById('rangeSection');
  const settingSec = document.getElementById('settingSection');
  const formSec = document.getElementById('formSection');
  const arb = document.getElementById('activeRangeBar');

  if (settingSec.classList.contains('active') || formSec.classList.contains('active')) {
    if (pendingSec) pendingSec.classList.remove('active');
    if (exportSec) exportSec.classList.remove('active');
    if (rangeSec) rangeSec.classList.remove('active');
    if (arb) arb.classList.remove('show');
    return;
  }

  if (currentBottomTab === 'pending') {
    sumGrid.style.display = 'none';
    mainView.style.display = 'none';
    if (exportSec) exportSec.classList.remove('active');
    if (rangeSec) rangeSec.classList.remove('active');
    if (arb) arb.classList.remove('show');
    if (pendingSec) {
      renderPendingList();
      pendingSec.classList.add('active');
    }
    renderPendingBanner();
    return;
  }

  if (currentBottomTab === 'export') {
    sumGrid.style.display = 'none';
    mainView.style.display = 'none';
    if (pendingSec) pendingSec.classList.remove('active');
    if (rangeSec) rangeSec.classList.remove('active');
    if (arb) arb.classList.remove('show');
    if (exportSec) {
      initExportPanel();
      exportSec.classList.add('active');
    }
    renderPendingBanner();
    return;
  }

  if (currentBottomTab === 'range') {
    sumGrid.style.display = 'none';
    mainView.style.display = 'none';
    if (pendingSec) pendingSec.classList.remove('active');
    if (exportSec) exportSec.classList.remove('active');
    if (arb) arb.classList.remove('show');
    if (rangeSec) {
      if (typeof initRangeTab === 'function') initRangeTab();
      rangeSec.classList.add('active');
    }
    renderPendingBanner();
    return;
  }

  if (pendingSec) pendingSec.classList.remove('active');
  if (exportSec) exportSec.classList.remove('active');
  if (rangeSec) rangeSec.classList.remove('active');
  if (arb) arb.classList.toggle('show', Boolean(isRangeMode && activeRange));
  renderPendingBanner();

  const restoreTopWidget = () => {
    if (calView) calView.style.display = (activeTopWidgetId === 'calendarView') ? 'block' : 'none';
    if (dailyCard) dailyCard.style.display = (activeTopWidgetId === 'dailyTrendViewCard') ? 'block' : 'none';
    if (yearlyCard) yearlyCard.style.display = (activeTopWidgetId === 'yearlyTrendView') ? 'block' : 'none';
  };

  if (currentBottomTab === 'overview') {
    sumGrid.style.display = 'grid';
    mainView.style.display = 'block';
    restoreTopWidget();
    if (mainChart) mainChart.style.display = 'block';
    if (chartSec && !isPieView) {
      chartSec.style.display = 'none';
      chartSec.classList.remove('active');
    }
    if (txPanel) txPanel.style.display = 'block';
  } else if (currentBottomTab === 'charts') {
    sumGrid.style.display = 'grid';
    mainView.style.display = 'block';
    restoreTopWidget();
    if (mainChart) mainChart.style.display = 'block';
    if (chartSec) {
      chartSec.style.display = 'block';
      chartSec.classList.add('active');
    }
    if (txPanel) txPanel.style.display = 'none';
  } else if (currentBottomTab === 'list') {
    sumGrid.style.display = 'none';
    mainView.style.display = 'block';
    if (calView) calView.style.display = 'none';
    if (dailyCard) dailyCard.style.display = 'none';
    if (yearlyCard) yearlyCard.style.display = 'none';
    if (mainChart) mainChart.style.display = 'none';
    if (chartSec) {
      chartSec.style.display = 'none';
      chartSec.classList.remove('active');
    }
    if (txPanel) txPanel.style.display = 'block';
  }
}

let activeTopWidgetId = 'calendarView';
let lastVisitedTab = 'overview';
let lastFilteredDataForCharts = [];
let lastDashboardDataVersion = 0;
let lastRenderedAllChartsVersion = -1;

function triggerIosTabTransition(elements) {
  elements.forEach(el => {
    if (!el) return;
    el.classList.remove('ios-tab-enter-fade');
    void el.offsetWidth;
    el.classList.add('ios-tab-enter-fade');
    const onEnd = () => {
      el.classList.remove('ios-tab-enter-fade');
      el.removeEventListener('animationend', onEnd);
    };
    el.addEventListener('animationend', onEnd);
  });
}


function triggerTabIconSpring(tab) {
  const selectors = [
    `#bottomTabBar .tab-item[data-tab="${tab}"] .tab-ico`,
    `#bottomTabBar .tab-add-btn[data-tab="${tab}"] .tab-ico`,
    `#desktopSidebar .ds-nav-item[data-tab="${tab}"] .ds-ico`
  ];
  selectors.forEach(sel => {
    const ico = document.querySelector(sel);
    if (!ico) return;
    ico.classList.remove('tab-icon-spring');
    void ico.offsetWidth;
    ico.classList.add('tab-icon-spring');
  });
}

function switchBottomTab(tab) {
  showBottomTabBar();
  closeMoreMenuSheet();
  const settingSec = document.getElementById('settingSection');
  const formSec = document.getElementById('formSection');
  const pendingSec = document.getElementById('pendingSection');
  const exportSec = document.getElementById('exportSection');
  const rangeSec = document.getElementById('rangeSection');
  const settingBtn = document.getElementById('settingBtn');
  const addBtn = document.getElementById('addTxBtn');
  const prevTab = settingSec.classList.contains('active') ? 'settings' : lastVisitedTab;

  triggerTabIconSpring(tab);

  if (tab === 'add') {
    if (pendingSec) pendingSec.classList.remove('active');
    if (exportSec) exportSec.classList.remove('active');
    if (rangeSec) rangeSec.classList.remove('active');
    if (!formSec.classList.contains('active')) {
      settingSec.classList.remove('active');
      if (settingBtn) settingBtn.classList.remove('active');
      toggleAddTxView();
    } else {
      toggleAddTxView();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  if (tab === 'settings') {
    if (prevTab === 'settings') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (pendingSec) pendingSec.classList.remove('active');
    if (exportSec) exportSec.classList.remove('active');
    if (rangeSec) rangeSec.classList.remove('active');
    if (!settingSec.classList.contains('active')) {
      formSec.classList.remove('active');
      if (addBtn) { addBtn.classList.remove('active'); addBtn.innerText = '➕'; }
      toggleSettingView();
    }
    updateBottomTabActive('settings');
    window.scrollTo({ top: 0, behavior: 'instant' });
    triggerIosTabTransition([settingSec]);
    lastVisitedTab = 'settings';
    return;
  }

  // 點擊目前分頁：平滑回頂部，不重複閃動
  if (tab === prevTab && !settingSec.classList.contains('active') && !formSec.classList.contains('active')) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  // 切去 overview / charts / range / export / list / pending
  settingSec.classList.remove('active');
  formSec.classList.remove('active');
  if (settingBtn) settingBtn.classList.remove('active');
  if (addBtn) { addBtn.classList.remove('active'); addBtn.innerText = '➕'; }

  currentBottomTab = tab;
  if (tab === 'charts') isPieView = true;
  else if (tab === 'overview') isPieView = false;

  updateBottomTabActive(tab);
  applyBottomTabVisibility();
  window.scrollTo({ top: 0, behavior: 'instant' });

  // 只針對新顯示出嚟嘅容器做極輕微交叉淡入，已喺畫面上嘅卡片完全唔閃
  let animTargets = [];
  if (tab === 'pending') animTargets = [pendingSec];
  else if (tab === 'export') animTargets = [exportSec];
  else if (tab === 'range') animTargets = [rangeSec];
  else if (tab === 'list') animTargets = [document.getElementById('txListPanel')];
  else if (tab === 'charts') {
    animTargets = (prevTab === 'overview')
      ? [document.getElementById('chartSection')]
      : [document.getElementById('mainView')];
  } else {
    animTargets = (prevTab === 'charts')
      ? [document.getElementById('txListPanel')]
      : [document.getElementById('mainView')];
  }
  triggerIosTabTransition(animTargets);
  lastVisitedTab = tab;

  // 🚀 零重複重載：總覽 ⇄ 圖表 ⇄ 明細 切換時唔會重新 destroy/重建現有圖表
  if (tab === 'charts') {
    if (lastRenderedAllChartsVersion !== lastDashboardDataVersion) {
      requestAnimationFrame(() => {
        renderCharts(lastFilteredDataForCharts);
        lastRenderedAllChartsVersion = lastDashboardDataVersion;
      });
    } else {
      requestAnimationFrame(() => {
        Object.values(charts).forEach(ch => { if (ch && typeof ch.resize === 'function') ch.resize(); });
      });
    }
  } else if (tab === 'overview') {
    requestAnimationFrame(() => {
      Object.values(charts).forEach(ch => { if (ch && typeof ch.resize === 'function') ch.resize(); });
    });
  }
}


function toggleSettingView() {
  const settingSec = document.getElementById('settingSection');
  const formSec = document.getElementById('formSection');
  const rangeSec = document.getElementById('rangeSection');
  const mainView = document.getElementById('mainDashboardView');
  const sumGrid = document.getElementById('summaryGrid');
  const settingBtn = document.getElementById('settingBtn');
  const arb = document.getElementById('activeRangeBar');
  const isVisible = settingSec.classList.contains('active');


  if (!isVisible) {
    formSec.classList.remove('active');
    if (rangeSec) rangeSec.classList.remove('active');
    if (arb) arb.classList.remove('show');
    populateSettingForm();
    settingSec.classList.add('active');
    mainView.style.display = 'none';
    sumGrid.style.display = 'none';
    settingBtn.classList.add('active');
    updateBottomTabActive('settings');
  } else {
    settingSec.classList.remove('active');
    mainView.style.display = 'block';
    sumGrid.style.display = 'grid';
    settingBtn.classList.remove('active');
    updateBottomTabActive(currentBottomTab);
    updateDashboard();
    applyBottomTabVisibility();
  }
}


function populateSettingForm() {
  document.getElementById('cfgTitle').value = configData.title || "⚡ WoW Dashboard HKD$ 🪙";
  const iconInput = document.getElementById('cfgAppIcon');
  const iconPrev = document.getElementById('cfgAppIconPreview');
  const savedIcon = configData.appIcon || "";
  if (iconInput) iconInput.value = savedIcon;
  if (iconPrev) {
    let cachedData = "";
    try { cachedData = localStorage.getItem('wow_custom_icon_data_v1') || ""; } catch (e) {}
    iconPrev.src = savedIcon ? (savedIcon.includes('imgur.com') ? savedIcon : parseDriveLink(savedIcon)) : (cachedData || './icon.png');
  }

  document.getElementById('cfgTitleFontSize').value = configData.titleFontSize || "20";
  document.getElementById('fontSizeVal').innerText = (configData.titleFontSize || "20") + "px";
  document.getElementById('cfgWidgetFontScale').value = configData.widgetFontScale || "1.0";
  document.getElementById('fontScaleVal').innerText = (configData.widgetFontScale || "1.0") + "x";
  document.getElementById('cfgBgPhoto').value = configData.bgPhoto || "";
  if (document.getElementById('cfgBgPhotoDesktop')) document.getElementById('cfgBgPhotoDesktop').value = configData.bgPhotoDesktop || "";
  if (document.getElementById('cfgBgPosition')) document.getElementById('cfgBgPosition').value = configData.bgPosition || "center";
  if (document.getElementById('cfgBgSizeMode')) document.getElementById('cfgBgSizeMode').value = configData.bgSizeMode || "cover";
  if (document.getElementById('cfgBgScale')) {
    const sc = configData.bgScale || "100";
    document.getElementById('cfgBgScale').value = sc;
    document.getElementById('bgScaleVal').innerText = sc + "%";
  }
  if (document.getElementById('cfgBgRepeat')) document.getElementById('cfgBgRepeat').value = configData.bgRepeat || "no-repeat";
  const bgTVal = (configData.bgTransparency !== undefined && configData.bgTransparency !== "") ? String(configData.bgTransparency) : "85";
  document.getElementById('cfgBgTransparency').value = bgTVal;
  document.getElementById('bgTransVal').innerText = bgTVal + "%";
  const widTVal = (configData.widgetTransparency !== undefined && configData.widgetTransparency !== "") ? String(configData.widgetTransparency) : "92";
  document.getElementById('cfgWidgetTransparency').value = widTVal;
  document.getElementById('widgetTransVal').innerText = widTVal + "%";
  onBgSizeModeChange();


  let mColor = configData.monthlyCardColor || "linear-gradient(135deg, #6366f1, #4f46e5)";
  document.getElementById('monthlyColorText').value = mColor;
  if(mColor.startsWith('#')) document.getElementById('cfgMonthlyColor').value = mColor;


  let yColor = configData.yearlyCardColor || "linear-gradient(135deg, #0ea5e9, #0284c7)";
  document.getElementById('yearlyColorText').value = yColor;
  if(yColor.startsWith('#')) document.getElementById('cfgYearlyColor').value = yColor;


  let customColors = {}, customIcons = {};
  try { customColors = JSON.parse(configData.categoryColors || '{}'); } catch(e){}
  try { customIcons = JSON.parse(configData.categoryIcons || '{}'); } catch(e){}


  let catHtml = '';
  getActiveCategoryKeys().forEach(cat => {
    let def = DEFAULT_CATEGORY_CONFIG[cat] || { color: '#4f46e5', emoji: '🏷️' };
    let col = customColors[cat] || def.color;
    let ico = customIcons[cat] || def.emoji;
    catHtml += renderCategorySettingRow(cat, col, ico);
  });
  document.getElementById('categoryCustomList').innerHTML = catHtml;


  let payColors = {}, payIcons = {};
  try { payColors = JSON.parse(configData.paymentColors || '{}'); } catch(e){}
  try { payIcons = JSON.parse(configData.paymentIcons || '{}'); } catch(e){}

  let payHtml = '';
  getActivePaymentKeys().forEach(pay => {
    let def = DEFAULT_PAYMENT_CONFIG[pay] || { color: '#3b82f6', emoji: '💳' };
    let col = payColors[pay] || def.color;
    let ico = payIcons[pay] || def.emoji;
    payHtml += renderPaymentSettingRow(pay, col, ico);
  });
  document.getElementById('paymentCustomList').innerHTML = payHtml;
  let calAmtColor = configData.calendarAmountColor || "#4f46e5";
  document.getElementById('calendarAmountColorText').value = calAmtColor;
  document.getElementById('cfgCalendarAmountColor').value = calAmtColor.startsWith('#') ? calAmtColor : '#4f46e5';


  let waterColor = configData.waterFillColor || "#4f46e5";
  document.getElementById('waterFillColorText').value = waterColor;
  document.getElementById('cfgWaterFillColor').value = waterColor.startsWith('#') ? waterColor : '#4f46e5';

  const fxInp = document.getElementById('cfgFxMarkupPct');
  if (fxInp) {
    const pctVal = (configData.fxMarkupPct !== undefined && configData.fxMarkupPct !== "") ? configData.fxMarkupPct : "2";
    fxInp.value = pctVal;
  }

  // 🎯 填入知止預算設定
  const mbInp = document.getElementById('cfgMonthlyBudget');
  if (mbInp) mbInp.value = (configData.monthlyBudget !== undefined && configData.monthlyBudget !== "") ? configData.monthlyBudget : "";
  const cbList = document.getElementById('categoryBudgetList');
  if (cbList) {
    let catBudgets = {};
    try { catBudgets = JSON.parse(configData.categoryBudgets || '{}'); } catch (e) {}
    cbList.innerHTML = getActiveCategoryKeys().map(cat => {
      const info = getCategoryInfo(cat);
      const val = catBudgets[cat] || '';
      return `<div class="custom-row" data-cat-budget="${escapeHtml(cat)}">
        <label>${renderIconHtml(info.emoji)} ${escapeHtml(cat)}</label>
        <input type="number" class="cat-budget-val" min="0" step="100" value="${escapeHtml(String(val))}" placeholder="不設限" style="max-width:120px; text-align:right; font-weight:600;">
      </div>`;
    }).join('');
  }

  // 🔁 填入固定帳單分類／付款下拉並渲染清單
  const recCat = document.getElementById('recCategory');
  if (recCat) {
    recCat.innerHTML = getActiveCategoryKeys().map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
  }
  const recPay = document.getElementById('recPayment');
  if (recPay) {
    recPay.innerHTML = getActivePaymentKeys().map(p => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join('');
  }
  if (typeof renderRecurringSettingsList === 'function') renderRecurringSettingsList();
}

let currentBgPreviewDevice = 'mobile';
let lastAppliedBgState = null;

function applyBgStyles(bgPhoto, mode, scale, repeat, pos, bgPhotoDesktop) {
  lastAppliedBgState = { bgPhoto, mode, scale, repeat, pos, bgPhotoDesktop: bgPhotoDesktop || "" };
  const isDesktop = window.innerWidth >= 1024;
  const effectivePhoto = (isDesktop && bgPhotoDesktop) ? bgPhotoDesktop : bgPhoto;
  const urlStr = effectivePhoto ? `url('${parseDriveLink(effectivePhoto)}')` : 'none';
  let sizeVal = 'cover';
  let repVal = 'no-repeat';
  if (mode === 'contain') {
    sizeVal = 'contain';
    repVal = 'no-repeat';
  } else if (mode === 'custom') {
    sizeVal = (parseInt(scale, 10) || 100) + '% auto';
    repVal = repeat || 'repeat';
  } else {
    sizeVal = 'cover';
    repVal = 'no-repeat';
  }
  const posVal = pos || 'center';
  const bgLayer = document.getElementById('bgImageLayer');
  if (bgLayer) {
    bgLayer.style.backgroundImage = urlStr;
    bgLayer.style.backgroundSize = sizeVal;
    bgLayer.style.backgroundRepeat = repVal;
    bgLayer.style.backgroundPosition = posVal;
  }
  // 清除舊有 html/body 背景，避免雙層重疊或捲動跳動
  document.documentElement.style.backgroundImage = 'none';
  document.body.style.backgroundImage = 'none';
}

window.addEventListener('resize', function() {
  if (lastAppliedBgState) {
    applyBgStyles(
      lastAppliedBgState.bgPhoto,
      lastAppliedBgState.mode,
      lastAppliedBgState.scale,
      lastAppliedBgState.repeat,
      lastAppliedBgState.pos,
      lastAppliedBgState.bgPhotoDesktop
    );
  }
});

function onBgSizeModeChange() {
  const modeEl = document.getElementById('cfgBgSizeMode');
  const customRow = document.getElementById('bgCustomScaleRow');
  if (modeEl && customRow) {
    customRow.style.display = (modeEl.value === 'custom') ? 'block' : 'none';
  }
  updateBgLivePreview();
}

function setBgPreviewDevice(device) {
  currentBgPreviewDevice = (device === 'desktop') ? 'desktop' : 'mobile';
  const stage = document.getElementById('bgPreviewStage');
  const btnM = document.getElementById('bgPrevBtnMobile');
  const btnD = document.getElementById('bgPrevBtnDesktop');
  if (!stage) return;
  stage.classList.toggle('mobile', currentBgPreviewDevice !== 'desktop');
  stage.classList.toggle('desktop', currentBgPreviewDevice === 'desktop');
  if (btnM) btnM.classList.toggle('active', currentBgPreviewDevice !== 'desktop');
  if (btnD) btnD.classList.toggle('active', currentBgPreviewDevice === 'desktop');
  updateBgLivePreview();
}

function updateBgLivePreview() {
  const mobileUrl = (document.getElementById('cfgBgPhoto') ? document.getElementById('cfgBgPhoto').value.trim() : '');
  const desktopUrl = (document.getElementById('cfgBgPhotoDesktop') ? document.getElementById('cfgBgPhotoDesktop').value.trim() : '');
  const mode = (document.getElementById('cfgBgSizeMode') ? document.getElementById('cfgBgSizeMode').value : 'cover');
  const scale = (document.getElementById('cfgBgScale') ? document.getElementById('cfgBgScale').value : '100');
  const repeat = (document.getElementById('cfgBgRepeat') ? document.getElementById('cfgBgRepeat').value : 'no-repeat');
  const pos = (document.getElementById('cfgBgPosition') ? document.getElementById('cfgBgPosition').value : 'center');
  const bgTrans = (parseFloat(document.getElementById('cfgBgTransparency') ? document.getElementById('cfgBgTransparency').value : 85) || 0) / 100;
  const widgetTrans = (parseFloat(document.getElementById('cfgWidgetTransparency') ? document.getElementById('cfgWidgetTransparency').value : 92) || 92) / 100;

  // 即時套用到實際頁面背景（自動按當前螢幕寬度揀手機/電腦圖）
  applyBgStyles(mobileUrl, mode, scale, repeat, pos, desktopUrl);

  // 同步更新預覽視窗（手機預覽顯示手機圖，電腦預覽優先顯示電腦圖）
  const previewUrl = (currentBgPreviewDevice === 'desktop' && desktopUrl) ? desktopUrl : mobileUrl;
  const stage = document.getElementById('bgPreviewStage');
  const mask = document.getElementById('bgPreviewMask');
  const mockCard = document.getElementById('bgPreviewMockCard');
  if (stage) {
    stage.style.backgroundImage = previewUrl ? `url('${parseDriveLink(previewUrl)}')` : 'none';
    stage.style.backgroundPosition = pos;
    if (mode === 'contain') {
      stage.style.backgroundSize = 'contain';
      stage.style.backgroundRepeat = 'no-repeat';
    } else if (mode === 'custom') {
      stage.style.backgroundSize = (parseInt(scale, 10) || 100) + '% auto';
      stage.style.backgroundRepeat = repeat;
    } else {
      stage.style.backgroundSize = 'cover';
      stage.style.backgroundRepeat = 'no-repeat';
    }
  }
  if (mask) mask.style.background = `rgba(248, 250, 252, ${bgTrans})`;
  if (mockCard) mockCard.style.background = `rgba(255, 255, 255, ${widgetTrans})`;
}

const BG_LOCAL_OVERRIDE_KEY = 'wow_bg_local_override_v1';
function saveLocalBgOverride(patch) {
  try {
    const cur = JSON.parse(localStorage.getItem(BG_LOCAL_OVERRIDE_KEY) || '{}');
    Object.assign(cur, patch || {});
    localStorage.setItem(BG_LOCAL_OVERRIDE_KEY, JSON.stringify(cur));
  } catch (e) {}
}
function mergeLocalBgOverride(cfg) {
  const merged = Object.assign({}, cfg || {});
  try {
    const ov = JSON.parse(localStorage.getItem(BG_LOCAL_OVERRIDE_KEY) || '{}');
    ['bgPhotoDesktop', 'bgPosition', 'bgSizeMode', 'bgScale', 'bgRepeat', 'appIcon', 'fxMarkupPct'].forEach(k => {
      if ((merged[k] === undefined || merged[k] === '') && ov[k] !== undefined && ov[k] !== '') {
        merged[k] = ov[k];
      }
    });
  } catch (e) {}
  return merged;
}

function clearBgPhoto(target) {
  const isDesk = (target === 'desktop');
  const inp = document.getElementById(isDesk ? 'cfgBgPhotoDesktop' : 'cfgBgPhoto');
  if (inp) inp.value = '';
  if (isDesk) {
    saveLocalBgOverride({ bgPhotoDesktop: '' });
    configData.bgPhotoDesktop = '';
  } else {
    configData.bgPhoto = '';
  }
  updateBgLivePreview();
  showToast(isDesk ? '已清除電腦專屬背景（將沿用手機版）' : '已清除手機背景相（記得按 Save Settings）');
}

function previewAppIconUrl(val) {
  const prev = document.getElementById('cfgAppIconPreview');
  if (!prev) return;
  const v = String(val || '').trim();
  prev.src = v ? (v.includes('imgur.com') ? v : parseDriveLink(v)) : './icon.png';
}

function resetAppIcon() {
  const inp = document.getElementById('cfgAppIcon');
  const prev = document.getElementById('cfgAppIconPreview');
  if (inp) inp.value = '';
  if (prev) prev.src = './icon.png';
  try { localStorage.removeItem('wow_custom_icon_data_v1'); } catch (e) {}
  saveLocalBgOverride({ appIcon: '' });
  updateAppIconAndManifest('./icon.png', document.getElementById('cfgTitle').value.trim());
  showToast('已還原預設 App Icon（記得按 Save Settings）');
}

// 1. 本地檔案上傳 -> 0ms 即時預覽 + 背景靜默上傳並自動儲存（唔鎖畫面、唔使等兩次！）
async function handleBgImageUpload(input, target) {
  if (input.files && input.files[0]) {
    const isDesk = (target === 'desktop');
    let file = input.files[0];
    showSyncPill(isDesk ? '🗜️ 正在壓縮電腦背景圖片…' : '🗜️ 正在壓縮手機背景圖片…', 0);

    const compressed = await compressImageFile(file, isDesk ? 1920 : 1440, 0.82);
    if (!compressed || !compressed.dataUrl) {
      showSyncPill('⚠️ 圖片讀取失敗', 2000);
      return;
    }
    const dataUrl = compressed.dataUrl;
    const mimeType = compressed.mimeType || 'image/jpeg';
    const base64Data = dataUrl.split(',')[1];
    const safeName = (file.name || 'bg.jpg').replace(/\.[^.]+$/, '') + '.jpg';

    // ⚡ 0ms 即時先喺畫面顯示你揀嘅相片（零等待！）
    const bgLayer = document.getElementById('bgImageLayer');
    const stage = document.getElementById('bgPreviewStage');
    setBgPreviewDevice(isDesk ? 'desktop' : 'mobile');
    if (stage) stage.style.backgroundImage = `url('${dataUrl}')`;
    if (bgLayer && ((isDesk && window.innerWidth >= 1024) || (!isDesk && window.innerWidth < 1024))) {
      bgLayer.style.backgroundImage = `url('${dataUrl}')`;
    }
    showSyncPill(isDesk ? '🔄 正在背景上傳並儲存電腦背景…' : '🔄 正在背景上傳並儲存手機背景…', 0);

    google.script.run
      .withFailureHandler(err => {
        showSyncPill('⚠️ 背景上傳失敗', 2500);
        showToast('⚠️ 上傳失敗：' + err.message, 'warn');
      })
      .withSuccessHandler(res => {
        if (res && res.status === "Success") {
          const targetInput = document.getElementById(isDesk ? 'cfgBgPhotoDesktop' : 'cfgBgPhoto');
          if (targetInput) targetInput.value = res.url;
          if (isDesk) {
            configData.bgPhotoDesktop = res.url;
            saveLocalBgOverride({ bgPhotoDesktop: res.url });
          } else {
            configData.bgPhoto = res.url;
          }
          saveDashboardCache({ expenses: allData, ranges: savedRanges, config: configData, pending: pendingList, recurring: recurringList });
          updateBgLivePreview();

          // ⚡ 自動背景排隊寫入 Google Sheet Config，唔使再額外撳一次 Save 等多次！
          const patchCfg = Object.assign({}, configData);
          enqueueBgSync({ type: 'saveConfig', payload: patchCfg });
          showToast(isDesk ? '✅ 電腦版背景已壓縮並自動儲存！' : '✅ 手機版背景已壓縮並自動儲存！', 'success');
        } else {
          showSyncPill('⚠️ 背景上傳失敗', 2500);
          showToast('⚠️ 上傳失敗：' + (res ? res.message : '未知錯誤'), 'warn');
        }
      })
      .uploadImageToDrive(base64Data, mimeType, (isDesk ? 'desktop_' : 'mobile_') + safeName);
  }
}


function previewBgPosition(pos) {
  const bgLayer = document.getElementById('bgImageLayer');
  if (bgLayer) bgLayer.style.backgroundPosition = pos;
  updateBgLivePreview();
}


function cropCurrentInputBg(target) {
  const isDesk = (target === 'desktop');
  let val = isDesk
    ? ((document.getElementById('cfgBgPhotoDesktop') ? document.getElementById('cfgBgPhotoDesktop').value.trim() : '') ||
       (document.getElementById('cfgBgPhoto') ? document.getElementById('cfgBgPhoto').value.trim() : ''))
    : (document.getElementById('cfgBgPhoto') ? document.getElementById('cfgBgPhoto').value.trim() : '');
  if (!val) {
    showToast('⚠️ 請先貼上圖片連結或上傳相片', 'warn');
    return;
  }
  let parsedUrl = parseDriveLink(val);
  openCropModal(parsedUrl, isDesk ? 'desktop' : 'mobile');
}


function saveSettings() {
  let catColors = {}, catIcons = {};
  document.querySelectorAll('#categoryCustomList .custom-row').forEach(row => {
    let cat = row.getAttribute('data-cat');
    let col = row.querySelector('.cat-color-val').value.trim();
    let ico = row.querySelector('.cat-icon-val').value.trim();
    if(col) catColors[cat] = col;
    if(ico) catIcons[cat] = ico;
  });


  let payColors = {}, payIcons = {};
  document.querySelectorAll('#paymentCustomList .custom-row').forEach(row => {
    let pay = row.getAttribute('data-pay');
    let col = row.querySelector('.pay-color-val').value.trim();
    let ico = row.querySelector('.pay-icon-val').value.trim();
    if(col) payColors[pay] = col;
    if(ico) payIcons[pay] = ico;
  });


  const newConfig = {
    title: document.getElementById('cfgTitle').value.trim(),
    appIcon: document.getElementById('cfgAppIcon') ? document.getElementById('cfgAppIcon').value.trim() : (configData.appIcon || ""),
    titleFontSize: document.getElementById('cfgTitleFontSize').value,
    widgetFontScale: document.getElementById('cfgWidgetFontScale').value,
    bgPhoto: document.getElementById('cfgBgPhoto').value.trim(),
    bgPhotoDesktop: document.getElementById('cfgBgPhotoDesktop') ? document.getElementById('cfgBgPhotoDesktop').value.trim() : "",
    bgPosition: document.getElementById('cfgBgPosition') ? document.getElementById('cfgBgPosition').value : "center",
    bgSizeMode: document.getElementById('cfgBgSizeMode') ? document.getElementById('cfgBgSizeMode').value : "cover",
    bgScale: document.getElementById('cfgBgScale') ? document.getElementById('cfgBgScale').value : "100",
    bgRepeat: document.getElementById('cfgBgRepeat') ? document.getElementById('cfgBgRepeat').value : "no-repeat",
    bgTransparency: document.getElementById('cfgBgTransparency').value,
    widgetTransparency: document.getElementById('cfgWidgetTransparency').value,
    monthlyCardColor: document.getElementById('monthlyColorText').value.trim(),
    yearlyCardColor: document.getElementById('yearlyColorText').value.trim(),
    calendarAmountColor: document.getElementById('calendarAmountColorText').value.trim(),
    waterFillColor: document.getElementById('waterFillColorText').value.trim(),
    
    categoryColors: JSON.stringify(catColors),
    categoryIcons: JSON.stringify(catIcons),
    paymentColors: JSON.stringify(payColors),
    paymentIcons: JSON.stringify(payIcons),
    fxMarkupPct: (document.getElementById('cfgFxMarkupPct') && document.getElementById('cfgFxMarkupPct').value !== "")
      ? String(Math.max(0, parseFloat(document.getElementById('cfgFxMarkupPct').value) || 0))
      : "2",
    monthlyBudget: (document.getElementById('cfgMonthlyBudget') && document.getElementById('cfgMonthlyBudget').value !== "")
      ? String(Math.max(0, parseFloat(document.getElementById('cfgMonthlyBudget').value) || 0))
      : "",
    categoryBudgets: (function() {
      const cb = {};
      document.querySelectorAll('#categoryBudgetList [data-cat-budget]').forEach(row => {
        const c = row.getAttribute('data-cat-budget');
        const v = parseFloat(row.querySelector('.cat-budget-val').value);
        if (c && isFinite(v) && v > 0) cb[c] = v;
      });
      return JSON.stringify(cb);
    })()
  };

  // ⚡ 樂觀即時套用並寫入本地備份（零等待、絕唔會彈返舊背景！）
  saveLocalBgOverride({
    bgPhotoDesktop: newConfig.bgPhotoDesktop,
    bgPosition: newConfig.bgPosition,
    bgSizeMode: newConfig.bgSizeMode,
    bgScale: newConfig.bgScale,
    bgRepeat: newConfig.bgRepeat,
    appIcon: newConfig.appIcon,
    fxMarkupPct: newConfig.fxMarkupPct
  });
  configData = Object.assign({}, configData, newConfig);
  saveDashboardCache({ expenses: allData, ranges: savedRanges, config: configData, pending: pendingList, recurring: recurringList });
  applyConfig();
  applyFxMarkupToRates();
  updateDashboard();
  toggleSettingView();
  showToast('✅ 設定已即時套用', 'success');

  // 排隊送去背景寫入 Google Sheet Config
  enqueueBgSync({ type: 'saveConfig', payload: newConfig });
}

// ==========================================
// 🔁 固定帳單排程 UI 管理
// ==========================================
function renderRecurringSettingsList() {
  const box = document.getElementById('recurringRulesList');
  if (!box) return;
  if (!Array.isArray(recurringList) || recurringList.length === 0) {
    box.innerHTML = '<div style="font-size:12px; color:var(--text-muted); padding:6px 2px;">暫未設定固定帳單（可喺下方新增供樓、保險、Netflix、家用等）。</div>';
    return;
  }
  box.innerHTML = recurringList.map(r => {
    const safeId = escapeHtml(r.id).replace(/'/g, '&#39;');
    const statusText = r.enabled ? `每月 ${r.dayOfMonth} 號` : '已暫停';
    const lastRun = r.lastRunYm ? ` · 上次 ${escapeHtml(r.lastRunYm)}` : '';
    return `
      <div class="recurring-row" style="opacity:${r.enabled ? '1' : '0.55'};">
        <div class="recurring-row-info">
          <div class="recurring-row-title">${escapeHtml(r.name)} · ${escapeHtml(r.currency)} ${Number(r.amount || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}</div>
          <div class="recurring-row-meta">${statusText} · ${escapeHtml(r.category)} · ${escapeHtml(r.payment)}${lastRun}</div>
        </div>
        <button type="button" class="btn-action" style="padding:5px 9px; font-size:11.5px; border-radius:9px;" onclick="toggleRecurringRuleUI('${safeId}')">${r.enabled ? '暫停' : '啟用'}</button>
        <button type="button" class="pay-del-btn" onclick="deleteRecurringRuleUI('${safeId}')" title="刪除">✕</button>
      </div>
    `;
  }).join('');
}

function addRecurringRuleUI() {
  const name = (document.getElementById('recName').value || '').trim();
  const dayOfMonth = Math.max(1, Math.min(31, parseInt(document.getElementById('recDay').value, 10) || 1));
  const currency = document.getElementById('recCurrency').value || 'HKD';
  const amount = parseFloat(document.getElementById('recAmount').value);
  const category = document.getElementById('recCategory').value || '其它';
  const payment = document.getElementById('recPayment').value || 'CreditCard';
  const note = (document.getElementById('recNote').value || '').trim();

  if (!name || !isFinite(amount) || amount === 0) {
    showToast('⚠️ 請填寫固定帳單名稱及有效金額', 'warn');
    return;
  }
  const rule = {
    id: 'rec-' + (window.WowStorage ? window.WowStorage.generateUuid().slice(0, 8) : Date.now()),
    name, dayOfMonth, currency, amount, category, payment, note, enabled: true, lastRunYm: ''
  };
  recurringList.push(rule);
  renderRecurringSettingsList();
  document.getElementById('recName').value = '';
  document.getElementById('recAmount').value = '';
  document.getElementById('recNote').value = '';
  showSyncPill('🔄 正在儲存固定帳單…', 0);

  google.script.run
    .withFailureHandler(err => {
      showSyncPill('⚠️ 固定帳單儲存失敗', 2500);
      showToast('⚠️ 儲存失敗：' + err.message, 'warn');
    })
    .withSuccessHandler(res => {
      if (res && res.status === 'Success') {
        if (Array.isArray(res.recurring)) recurringList = res.recurring;
        saveDashboardCache({ expenses: allData, ranges: savedRanges, config: configData, pending: pendingList, recurring: recurringList });
        renderRecurringSettingsList();
        showSyncPill('✅ 已儲存固定帳單', 1800);
      } else {
        showSyncPill('⚠️ 儲存失敗', 2500);
      }
    })
    .saveRecurringRule(rule);
}

function toggleRecurringRuleUI(ruleId) {
  const target = recurringList.find(r => r.id === ruleId);
  if (!target) return;
  target.enabled = !target.enabled;
  renderRecurringSettingsList();
  google.script.run
    .withSuccessHandler(res => {
      if (res && res.status === 'Success' && Array.isArray(res.recurring)) {
        recurringList = res.recurring;
        saveDashboardCache({ expenses: allData, ranges: savedRanges, config: configData, pending: pendingList, recurring: recurringList });
        renderRecurringSettingsList();
      }
    })
    .saveRecurringRule(target);
}

async function deleteRecurringRuleUI(ruleId) {
  const target = recurringList.find(r => r.id === ruleId);
  if (!target) return;
  const ok = await showIosConfirm({
    title: '刪除固定帳單？',
    message: `${target.name}（每月 ${target.dayOfMonth} 號 · ${target.currency} ${target.amount}）`,
    cancelText: '取消',
    confirmText: '刪除',
    destructive: true
  });
  if (!ok) return;
  recurringList = recurringList.filter(r => r.id !== ruleId);
  renderRecurringSettingsList();
  google.script.run
    .withSuccessHandler(res => {
      if (res && res.status === 'Success' && Array.isArray(res.recurring)) {
        recurringList = res.recurring;
        saveDashboardCache({ expenses: allData, ranges: savedRanges, config: configData, pending: pendingList, recurring: recurringList });
        renderRecurringSettingsList();
      }
    })
    .deleteRecurringRule(ruleId);
}

function runDueRecurringNow() {
  showSyncPill('🔄 正在檢查本月到期固定帳單…', 0);
  google.script.run
    .withFailureHandler(err => {
      showSyncPill('⚠️ 檢查失敗', 2500);
      showToast('⚠️ 檢查失敗：' + err.message, 'warn');
    })
    .withSuccessHandler(res => {
      if (res && res.status === 'Success') {
        showSyncPill('✅ ' + (res.message || '完成'), 2500);
        showToast('✅ ' + (res.message || '完成'), 'success');
        if (res.data) handleDataResponse({ status: 'Success', data: res.data });
      } else {
        showSyncPill('⚠️ 檢查失敗', 2500);
        showToast('⚠️ ' + (res ? res.message : '未知錯誤'), 'warn');
      }
    })
    .runDueRecurringTransactions();
}

function enableDailyRecurringSchedule() {
  showSyncPill('🔄 正在啟用每日自動排程…', 0);
  google.script.run
    .withFailureHandler(err => {
      showSyncPill('⚠️ 啟用失敗', 2500);
      showToast('⚠️ 啟用失敗：' + err.message, 'warn');
    })
    .withSuccessHandler(res => {
      if (res && res.status === 'Success') {
        showSyncPill('✅ 已啟用每日排程', 2200);
        showToast(res.message || '✅ 已啟用每日 08:00 自動入帳', 'success');
      } else {
        showSyncPill('⚠️ 啟用失敗', 2500);
        showToast('⚠️ ' + (res ? res.message : '未知錯誤'), 'warn');
      }
    })
    .setupDailyRecurringTrigger();
}

function enableSheetChangeSync() {
  showSyncPill('🔄 啟用表單改動偵測…', 0);
  google.script.run
    .withFailureHandler(err => {
      showSyncPill('⚠️ 啟用失敗', 2500);
      showToast('⚠️ 無法啟用：' + (err && err.message ? err.message : '請先部署最新 GAS'), 'warn');
    })
    .withSuccessHandler(res => {
      if (res && res.status === 'Success') {
        showSyncPill('✅ 已啟用表單偵測', 2200);
        showToast(res.message || '✅ 已啟用表單改動即時偵測（含右鍵刪行）', 'success');
      } else {
        showSyncPill('⚠️ 啟用失敗', 2500);
        showToast('⚠️ ' + (res ? res.message : '未知錯誤'), 'warn');
      }
    })
    .setupSheetChangeTrigger();
}


function initPullToRefresh() {
  let startY = 0;
  let pulling = false;
  let ready = false;
  const ptr = document.getElementById('ptrIndicator');
  if (!ptr) return;

  document.addEventListener('touchstart', function(e) {
    if (window.__isDraggingMascot) return;
    if (e.target && e.target.closest && e.target.closest('#pendingMascotFab, #moreMenuOverlay, #ymWheelOverlay, #bgCropModal')) return;
    if (window.scrollY <= 2 && e.touches && e.touches.length === 1) {
      startY = e.touches[0].clientY;
      pulling = true;
      ready = false;
    }
  }, { passive: true });

  document.addEventListener('touchmove', function(e) {
    if (window.__isDraggingMascot) {
      pulling = false;
      ready = false;
      ptr.classList.remove('visible');
      return;
    }
    if (!pulling || !e.touches || e.touches.length !== 1) return;
    const dy = e.touches[0].clientY - startY;
    if (dy > 24 && window.scrollY <= 2) {
      ptr.classList.add('visible');
      if (dy > 72) {
        ready = true;
        ptr.innerText = '🔄 放手立即更新';
      } else {
        ready = false;
        ptr.innerText = '↓ 下拉更新';
      }
    } else if (dy <= 0) {
      ptr.classList.remove('visible');
      ready = false;
    }
  }, { passive: true });

  document.addEventListener('touchend', function() {
    if (!pulling) return;
    pulling = false;
    ptr.classList.remove('visible');
    if (ready) {
      loadData(function() {
        showToast('✅ 已強制全量更新', 'success');
      }, { forceFull: true, manual: true });
    }
    ready = false;
  }, { passive: true });
}

function applyConfig() {
  configData = mergeLocalBgOverride(configData || {});
  refreshParsedConfig();
  if (typeof applyFxMarkupToRates === 'function') applyFxMarkupToRates();
  if (configData.title) {
    document.getElementById('mainHeaderTitle').innerText = configData.title;
    const dsBrand = document.getElementById('dsBrandTitle');
    if (dsBrand) dsBrand.innerText = configData.title;
  }
  const dsTravelPill = document.getElementById('dsTravelPill');
  const dsTravelVal = document.getElementById('dsTravelVal');
  if (dsTravelPill && dsTravelVal) {
    const tOn = String(configData.travelMode || '').toLowerCase() === 'true';
    const tCur = (configData.travelCurrency || 'JPY').toUpperCase();
    dsTravelPill.classList.toggle('travel-on', tOn);
    dsTravelVal.innerText = tOn ? `${tCur} 開啟中` : '關閉';
  }


  
  // 🎯 套用 App Icon 與 PWA Manifest 設定
  if (configData.appIcon) {
    updateAppIconAndManifest(configData.appIcon, configData.title);
  }


  if (configData.titleFontSize) {
    document.getElementById('mainHeaderTitle').style.fontSize = configData.titleFontSize + 'px';
  }
  if (configData.widgetFontScale) {
    document.documentElement.style.setProperty('--font-scale', configData.widgetFontScale);
  }
  applyBgStyles(
    configData.bgPhoto || "",
    configData.bgSizeMode || "cover",
    configData.bgScale || "100",
    configData.bgRepeat || "no-repeat",
    configData.bgPosition || "center",
    configData.bgPhotoDesktop || ""
  );
  let bgTrans = parseFloat(configData.bgTransparency) / 100;
  if (!isNaN(bgTrans)) {
    document.documentElement.style.setProperty('--bg-overlay-alpha', String(Math.max(0, Math.min(1, bgTrans))));
  }

  let widgetTrans = parseFloat(configData.widgetTransparency) / 100;
  if (!isNaN(widgetTrans)) {
    document.documentElement.style.setProperty('--card-alpha', String(Math.max(0.2, Math.min(1, widgetTrans))));
  }


  if (configData.monthlyCardColor) {
    document.getElementById('cardMonthly').style.background = configData.monthlyCardColor;
    // 🎨 品牌主色統一：將按鈕、底部 ＋ 掣、日曆今日外框自動同步為月卡主色
    if (configData.monthlyCardColor.startsWith('#')) {
      document.documentElement.style.setProperty('--primary', configData.monthlyCardColor);
      document.documentElement.style.setProperty('--primary-light', configData.monthlyCardColor + '22');
    }
  }
  if (configData.yearlyCardColor) document.getElementById('cardYearlyAvg').style.background = configData.yearlyCardColor;
  if (configData.calendarAmountColor) {
    document.documentElement.style.setProperty('--calendar-amount-color', configData.calendarAmountColor);
  }
  if (configData.waterFillColor) {
    document.documentElement.style.setProperty('--water-fill-color', configData.waterFillColor);
    
    // 自動換算 RGBA 漸變，讓水色完美呈現 Smooth Fade
    let hex = configData.waterFillColor;
    let r = parseInt(hex.slice(1,3), 16) || 79;
    let g = parseInt(hex.slice(3,5), 16) || 70;
    let b = parseInt(hex.slice(5,7), 16) || 229;
    
    let dynamicGradient = `linear-gradient(to top, rgba(${r}, ${g}, ${b}, 0.32) 0%, rgba(${r}, ${g}, ${b}, 0.16) 55%, rgba(${r}, ${g}, ${b}, 0) 100%)`;
    document.documentElement.style.setProperty('--dynamic-water-gradient', dynamicGradient);
  }
}


// ==========================================
// 🎯 手勢與 Radial Menu 互動邏輯（精準向右拉即刻觸發）
// ==========================================


// 🎯 靈敏的向右滑動手勢
// 🎯 靈敏且穩定的向右滑動手勢
let touchStartX = 0;
let touchStartY = 0;
let isSwiping = false;


function setupGestures() {
  // 1. 綁定在 Month Total 卡片
  const monthTotalCard = document.getElementById('cardMonthly');
  if (monthTotalCard) {
    bindDirectSwipeGesture(monthTotalCard, function() {
      openMonthGridMenu();
    });
  }


  // 2. 綁定在主圖表卡片
  const mainChartCard = document.getElementById('mainChartPanel');
  if (mainChartCard) {
    bindDirectSwipeGesture(mainChartCard, function() {
      openChartGridMenu();
    });
  }


  // 3. 🎯 綁定在日曆卡片：向右滑動切換「日曆 ⇄ 每日金額趨勢圖」
  const calendarCard = document.getElementById('calendarView');
  if (calendarCard) {
    bindDirectSwipeGesture(calendarCard, function() {
      toggleDailyTrendView();
      if (navigator.vibrate) navigator.vibrate(35);
    });
  }
  
  // 同樣讓趨勢圖卡片也支援向右滑動切換返日曆
  const trendCard = document.getElementById('dailyTrendViewCard');
  if (trendCard) {
    bindDirectSwipeGesture(trendCard, function() {
      toggleDailyTrendView();
      if (navigator.vibrate) navigator.vibrate(35);
    });
  }
}


function bindDirectSwipeGesture(element, onSwipeRight) {
  element.addEventListener('touchstart', function(e) {
    if (e.touches && e.touches.length > 0) {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      isSwiping = true;
    }
  }, { passive: true });


  element.addEventListener('touchmove', function(e) {
    if (!isSwiping) return;
    if (!e.touches || e.touches.length === 0) return;
    
    let currentX = e.touches[0].clientX;
    let currentY = e.touches[0].clientY;
    let diffX = currentX - touchStartX;
    let diffY = currentY - touchStartY;


    // 當向右滑動超過 30px，且上下晃動小於 40px 時，立刻觸發！
    if (diffX > 80 && Math.abs(diffY) < 40) {
      isSwiping = false;
      if (navigator.vibrate) navigator.vibrate(35); // 震動回饋
      onSwipeRight();
    }
  }, { passive: true });


  element.addEventListener('touchend', function() {
    isSwiping = false;
  });
}


// 🗓️ 1-12月 3x4 網格選單
// 🗓️ 1-12月 3x4 網格選單（加入 ontouchstart 確保一按即切換）
function openMonthGridMenu() {
  const overlay = document.getElementById('radialMenuOverlay');
  const container = document.getElementById('radialContainer');
  if (!overlay || !container) return;


  const currentMonth = parseInt(document.getElementById('monthSelect').value) || 1;
  const monthNames = ['Jan 1月', 'Feb 2月', 'Mar 3月', 'Apr 4月', 'May 5月', 'Jun 6月', 'Jul 7月', 'Aug 8月', 'Sep 9月', 'Oct 10月', 'Nov 11月', 'Dec 12月'];


  let html = `<div class="radial-header" style="display:flex; align-items:center; justify-content:center; gap:7px;"><svg class="sf-ico" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M8 2v4M16 2v4M3 10h18"/></svg><span>選擇月份</span></div><div class="grid-options-3x4">`;
  
  for (let m = 1; m <= 12; m++) {
    let isSel = m === currentMonth ? 'selected' : '';
    // 同時綁定 ontouchstart 同 onclick，確保手機上點擊 / 觸摸第一下即刻生效！
    html += `<div class="grid-btn ${isSel}" ontouchstart="selectMonth(${m}); event.preventDefault();" onclick="selectMonth(${m})">
               <span style="font-size:16px; font-weight:800;">${m}月</span>
               <span style="font-size:10px; opacity:0.75;">${monthNames[m-1].split(' ')[0]}</span>
             </div>`;
  }
  html += `</div>`;
  container.innerHTML = html;
  overlay.classList.add('active');
}


function selectMonth(m) {
  document.getElementById('monthSelect').value = m;
  
  const overlay = document.getElementById('radialMenuOverlay');
  if (overlay) overlay.classList.remove('active');
  
  onMonthChange(); // 觸發你原本的切換與更新邏輯
}


// 📊 主圖表類型 3x2 網格選單（加入 ontouchstart 確保一按即切換）
function openChartGridMenu() {
  const overlay = document.getElementById('radialMenuOverlay');
  const container = document.getElementById('radialContainer');
  if (!overlay || !container) return;


  const chartOptions = [
    { mode: 'pie', icon: '<svg class="sf-ico" style="width:22px;height:22px;" viewBox="0 0 24 24"><path d="M21.21 15.89A10 10 0 1 1 8 2.83"/><path d="M22 12A10 10 0 0 0 12 2v10z"/></svg>', name: '分類佔比' },
    { mode: 'bar', icon: '<svg class="sf-ico" style="width:22px;height:22px;" viewBox="0 0 24 24"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="16" y2="12"/><line x1="4" y1="18" x2="12" y2="18"/></svg>', name: '分類排行' },
    { mode: 'sunsat', icon: '<svg class="sf-ico" style="width:22px;height:22px;" viewBox="0 0 24 24"><rect x="4" y="13" width="3" height="7" rx="1"/><rect x="10.5" y="7" width="3" height="13" rx="1"/><rect x="17" y="10" width="3" height="10" rx="1"/></svg>', name: '星期趨勢' },
    { mode: 'payment', icon: '<svg class="sf-ico" style="width:22px;height:22px;" viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2.5"/><line x1="2" y1="10" x2="22" y2="10"/></svg>', name: '支付方式' },
    { mode: 'currency', icon: '<svg class="sf-ico" style="width:22px;height:22px;" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .9-3 2s1.3 1.8 3 2 3 .9 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5"/><line x1="12" y1="6" x2="12" y2="18"/></svg>', name: '貨幣分佈' }
  ];


  let html = `<div class="radial-header" style="display:flex; align-items:center; justify-content:center; gap:7px;"><svg class="sf-ico" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg><span>選擇圖表</span></div><div class="grid-options-3x4" style="grid-template-columns: repeat(2, 1fr);">`;
  
  chartOptions.forEach(opt => {
    let isSel = currentMainChartMode === opt.mode ? 'selected' : '';
    // 同時綁定 ontouchstart 同 onclick，確保手機上第一下點擊 / 觸摸即刻生效！
    html += `<div class="grid-btn ${isSel}" ontouchstart="selectChartMode('${opt.mode}'); event.preventDefault();" onclick="selectChartMode('${opt.mode}')">
               <span style="display:inline-flex; align-items:center; justify-content:center;">${opt.icon}</span>
               <span style="font-size:12.5px; font-weight:650; margin-top:4px;">${opt.name}</span>
             </div>`;
  });
  html += `</div>`;
  container.innerHTML = html;
  overlay.classList.add('active');
}


function selectChartMode(mode) {
  currentMainChartMode = mode;
  selectedFilterValue = null;
  selectedWeekdayFilter = null;
  
  const overlay = document.getElementById('radialMenuOverlay');
  if (overlay) overlay.classList.remove('active');
  
  updateDashboard();
}


// 點擊選單以外的背景即取消
// 點擊或觸摸選單以外的背景即刻取消（一次即得）
function closeRadialMenu(e) {
  // 確保是點擊到 overlay 背景本身，而不是裏面的容器
  if (e.target.id === 'radialMenuOverlay') {
    e.preventDefault(); // 防止手機端滑鼠/觸控雙重觸發延遲
    document.getElementById('radialMenuOverlay').classList.remove('active');
  }
}


// 選擇月份後切換
function selectMonthFromRadial(month) {
  document.getElementById('monthSelect').value = month;
  document.getElementById('radialMenuOverlay').classList.remove('active');
  onMonthChange();
}


function escapeHtml(text) {
  return String(text === null || text === undefined ? '' : text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

let cropImg = new Image();
let cropState = { scale: 1, x: 0, y: 0 };
let originalImgWidth = 0;
let originalImgHeight = 0;
let cropTarget = 'mobile';


// 1. 當用戶選取檔案或貼上圖片時，開啟裁剪視窗（支援 mobile 直度 / desktop 16:9 橫度）
function openCropModal(imgSrc, target) {
  cropTarget = (target === 'desktop') ? 'desktop' : 'mobile';
  const modalCard = document.getElementById('bgCropModalCard');
  const titleEl = document.getElementById('cropModalTitle');
  const viewport = document.getElementById('cropViewport');
  if (cropTarget === 'desktop') {
    if (modalCard) modalCard.style.maxWidth = '540px';
    if (titleEl) titleEl.innerText = '💻 裁剪電腦版背景（16:9 橫度比例）';
    if (viewport) {
      viewport.style.width = '100%';
      viewport.style.height = '220px';
      viewport.style.aspectRatio = '16 / 9';
    }
  } else {
    if (modalCard) modalCard.style.maxWidth = '360px';
    if (titleEl) titleEl.innerText = '📱 裁剪手機版背景（9:18 直度比例）';
    if (viewport) {
      viewport.style.width = '210px';
      viewport.style.height = '400px';
      viewport.style.aspectRatio = '';
    }
  }

  cropImg.crossOrigin = "anonymous";
  cropImg.onload = function() {
    originalImgWidth = cropImg.width;
    originalImgHeight = cropImg.height;
    
    // 初始化滑桿數值
    cropState.scale = 1.0;
    cropState.x = 0;
    cropState.y = 0;
    document.getElementById('cropZoomRange').value = 1.0;
    document.getElementById('cropPanXRange').value = 0;
    document.getElementById('cropPanYRange').value = 0;
    
    document.getElementById('bgCropModal').style.display = 'flex';
    requestAnimationFrame(() => drawCropCanvas());
  };
  cropImg.src = imgSrc;
}


function closeCropModal() {
  document.getElementById('bgCropModal').style.display = 'none';
}


// 2. 即時更新畫布預覽
function updateCropTransform() {
  cropState.scale = parseFloat(document.getElementById('cropZoomRange').value);
  cropState.x = parseInt(document.getElementById('cropPanXRange').value);
  cropState.y = parseInt(document.getElementById('cropPanYRange').value);
  drawCropCanvas();
}


function drawCropCanvas() {
  const canvas = document.getElementById('cropCanvas');
  const viewport = document.getElementById('cropViewport');
  const ctx = canvas.getContext('2d');
  
  // 設定畫布大小與預覽框一致
  canvas.width = viewport.clientWidth || (cropTarget === 'desktop' ? 480 : 210);
  canvas.height = viewport.clientHeight || (cropTarget === 'desktop' ? 270 : 400);
  
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  
  // 預設使用 Cover 填滿比例，縮放 1.0 即無黑邊，亦可縮小或拖曳微調
  let baseScale = Math.max(canvas.width / originalImgWidth, canvas.height / originalImgHeight);
  let currentScale = baseScale * cropState.scale;
  
  let drawWidth = originalImgWidth * currentScale;
  let drawHeight = originalImgHeight * currentScale;
  
  let drawX = (canvas.width - drawWidth) / 2 + cropState.x;
  let drawY = (canvas.height - drawHeight) / 2 + cropState.y;
  
  ctx.drawImage(cropImg, drawX, drawY, drawWidth, drawHeight);
}


// 3. 高清輸出裁剪結果（手機 720x1380 / 電腦 1600x900）並上載至 Google Drive
function confirmCropImage() {
  const previewCanvas = document.getElementById('cropCanvas');
  const isDesk = (cropTarget === 'desktop');
  const outW = isDesk ? 1600 : 720;
  const outH = isDesk ? 900 : 1380;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const octx = outCanvas.getContext('2d');
  octx.fillStyle = '#0f172a';
  octx.fillRect(0, 0, outW, outH);

  // 按預覽畫布與輸出畫布嘅等比放大重繪原圖，確保電腦大螢幕都極致清晰！
  const ratioX = outW / (previewCanvas.width || 1);
  const ratioY = outH / (previewCanvas.height || 1);
  const baseScale = Math.max(previewCanvas.width / originalImgWidth, previewCanvas.height / originalImgHeight);
  const currentScale = baseScale * cropState.scale;
  const drawW = originalImgWidth * currentScale * ratioX;
  const drawH = originalImgHeight * currentScale * ratioY;
  const drawX = (outW - drawW) / 2 + (cropState.x * ratioX);
  const drawY = (outH - drawH) / 2 + (cropState.y * ratioY);
  octx.drawImage(cropImg, drawX, drawY, drawW, drawH);

  let croppedDataUrl = outCanvas.toDataURL('image/jpeg', 0.88);
  let base64Data = croppedDataUrl.split(',')[1];
  let fileName = isDesk ? 'dashboard_bg_desktop_16x9.jpg' : 'dashboard_bg_mobile_cropped.jpg';

  // ⚡ 0ms 立即關閉裁剪窗並先套用高清預覽，完全唔鎖畫面！
  closeCropModal();
  setBgPreviewDevice(isDesk ? 'desktop' : 'mobile');
  const bgLayer = document.getElementById('bgImageLayer');
  const stage = document.getElementById('bgPreviewStage');
  if (stage) stage.style.backgroundImage = `url('${croppedDataUrl}')`;
  if (bgLayer && ((isDesk && window.innerWidth >= 1024) || (!isDesk && window.innerWidth < 1024))) {
    bgLayer.style.backgroundImage = `url('${croppedDataUrl}')`;
  }
  showSyncPill(isDesk ? '🔄 正在背景上傳並儲存電腦 16:9 背景…' : '🔄 正在背景上傳並儲存手機背景…', 0);

  google.script.run
    .withFailureHandler(err => {
      showSyncPill('⚠️ 裁剪背景上載失敗', 2500);
      showToast('⚠️ 裁剪上載失敗：' + err.message, 'warn');
    })
    .withSuccessHandler(res => {
      if (res && res.status === "Success") {
        const targetInput = document.getElementById(isDesk ? 'cfgBgPhotoDesktop' : 'cfgBgPhoto');
        if (targetInput) targetInput.value = res.url;
        if (isDesk) {
          configData.bgPhotoDesktop = res.url;
          saveLocalBgOverride({ bgPhotoDesktop: res.url });
        } else {
          configData.bgPhoto = res.url;
        }
        saveDashboardCache({ expenses: allData, ranges: savedRanges, config: configData, pending: pendingList });
        updateBgLivePreview();

        // ⚡ 自動排隊寫入 Google Sheet Config，完全唔使再撳 Save 等多一次！
        const patchCfg = Object.assign({}, configData);
        enqueueBgSync({ type: 'saveConfig', payload: patchCfg });
        showToast(isDesk ? '✅ 電腦版 16:9 背景已自動儲存！' : '✅ 手機版背景已自動儲存！', 'success');
      } else {
        showSyncPill('⚠️ 裁剪背景上載失敗', 2500);
        showToast('⚠️ 上載失敗：' + (res ? res.message : '未知錯誤'), 'warn');
      }
    })
    .uploadImageToDrive(base64Data, 'image/jpeg', fileName);
}


// 🎯 強制將上傳圖片壓縮轉化為 iOS 專用的 180x180 PNG 正方形 App Icon，並即時緩存 Data URI 供 Safari 加入主畫面使用
function handleAppIconUpload(input) {
  if (input.files && input.files[0]) {
    let file = input.files[0];
    let reader = new FileReader();
    
    logStatus("Processing iOS App Icon...", 30);
    document.getElementById('loadingOverlay').classList.add('active');


    reader.onload = function(e) {
      let img = new Image();
      img.onload = function() {
        // 建構 180x180 正方形 Canvas (iOS Apple Touch Icon 標準規格)
        let canvas = document.createElement('canvas');
        canvas.width = 180;
        canvas.height = 180;
        let ctx = canvas.getContext('2d');


        // 滿版置中裁切繪製正方形圖片
        let minSide = Math.min(img.width, img.height);
        let sx = (img.width - minSide) / 2;
        let sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, 180, 180);


        // 轉成純正 PNG Data URI 與 Base64
        let pngDataUrl = canvas.toDataURL('image/png');
        let pngBase64 = pngDataUrl.split(',')[1];

        // ⚡ 即時存入本地供 iOS Safari「加入主畫面」秒讀，免跨域延遲
        try { localStorage.setItem('wow_custom_icon_data_v1', pngDataUrl); } catch (err) {}
        const prev = document.getElementById('cfgAppIconPreview');
        if (prev) prev.src = pngDataUrl;
        const currentTitle = document.getElementById('cfgTitle').value.trim();
        updateAppIconAndManifest(pngDataUrl, currentTitle);

        google.script.run
          .withFailureHandler(err => {
            document.getElementById('loadingOverlay').classList.remove('active');
            showToast('⚠️ 雲端備份失敗，但本地 Icon 已套用', 'warn');
          })
          .withSuccessHandler(res => {
            document.getElementById('loadingOverlay').classList.remove('active');
            if (res && res.status === "Success") {
              const inp = document.getElementById('cfgAppIcon');
              if (inp) inp.value = res.url;
              updateAppIconAndManifest(pngDataUrl, currentTitle);
              showToast('✅ App Icon 已優化為 180×180！記得按 Save Settings', 'success');
            } else {
              showToast('⚠️ 雲端備份失敗，但本地 Icon 已套用', 'warn');
            }
          })
          .uploadImageToDrive(pngBase64, "image/png", "app_icon_180.png");
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }
}


// 動態更新全部 iOS Touch Icon 與 PWA Web Manifest
function updateAppIconAndManifest(iconUrl, appTitle) {
  if (!iconUrl) return;
  const isDataOrRelative = iconUrl.startsWith('data:') || iconUrl.startsWith('./') || iconUrl.startsWith('/');
  const parsedUrl = isDataOrRelative ? iconUrl : (iconUrl.includes('imgur.com') ? iconUrl : parseDriveLink(iconUrl));

  // 優先使用本地 180x180 Data URI 供 Safari 直接讀取，無 CORS 問題
  let effectiveIcon = parsedUrl;
  if (!isDataOrRelative) {
    try {
      const cached = localStorage.getItem('wow_custom_icon_data_v1');
      if (cached) effectiveIcon = cached;
    } catch (e) {}
  }

  // 1. 更新全部 Apple Touch Icon 與 Favicon
  ['appAppleIcon', 'appAppleIcon180', 'appAppleIconPre', 'appFavicon'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.href = effectiveIcon;
  });

  // 2. 更新 App 標題
  const titleVal = appTitle || "知止記帳";
  const appleTitleMeta = document.getElementById('appleAppTitle');
  if (appleTitleMeta) appleTitleMeta.content = titleVal;
  document.title = titleVal;

  // 3. 動態建構 PWA Web Manifest
  const manifestObj = {
    name: titleVal,
    short_name: titleVal,
    start_url: window.location.href,
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: (configData && configData.monthlyCardColor && configData.monthlyCardColor.startsWith('#')) ? configData.monthlyCardColor : "#d38301",
    icons: [
      {
        src: effectiveIcon,
        sizes: "180x180 192x192 512x512",
        type: "image/png",
        purpose: "any maskable"
      }
    ]
  };

  const blob = new Blob([JSON.stringify(manifestObj)], { type: 'application/json' });
  if (window.__lastManifestBlobUrl) {
    try { URL.revokeObjectURL(window.__lastManifestBlobUrl); } catch (e) {}
  }
  const manifestURL = URL.createObjectURL(blob);
  window.__lastManifestBlobUrl = manifestURL;
  const manifestLink = document.getElementById('pwaManifestLink');
  if (manifestLink) manifestLink.href = manifestURL;
}
