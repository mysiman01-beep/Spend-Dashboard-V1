/**
 * 知止 (ZhiZhi) v1.6.0 — js/transactions.js
 * Data loading, FX rates, pending inbox, add/edit/delete transactions, 5s undo delete & CSV backup.
 */

function renderPendingBanner() {
  const banner = document.getElementById('pendingBanner');
  const badge = document.getElementById('pendingTabBadge');
  const mascotBadge = document.getElementById('pendingMascotBadge');
  const morePill = document.getElementById('morePendingCountPill');
  const sec = document.getElementById('pendingSection');
  const count = (pendingList && pendingList.length) ? pendingList.length : 0;
  const countText = count > 99 ? '99+' : String(count);

  if (badge) {
    badge.innerText = countText;
    badge.classList.toggle('show', count > 0);
  }
  if (mascotBadge) {
    mascotBadge.innerText = countText;
  }
  if (morePill) {
    morePill.innerText = countText;
    morePill.classList.toggle('show', count > 0);
  }
  const dsBadge = document.getElementById('dsPendingBadge');
  if (dsBadge) {
    dsBadge.innerText = countText;
    dsBadge.classList.toggle('show', count > 0);
  }

  if (banner) {
    banner.classList.remove('show');
  }

  if (typeof syncPendingMascotVisibility === 'function') {
    syncPendingMascotVisibility();
  }

  if (sec && (sec.classList.contains('active') || currentBottomTab === 'pending')) {
    renderPendingList();
  }
}

function togglePendingSection() {
  const sec = document.getElementById('pendingSection');
  if (!sec) return;
  const isOpen = sec.classList.contains('active');
  if (!isOpen) {
    renderPendingList();
    sec.classList.add('active');
  } else {
    sec.classList.remove('active');
  }
}

function selectPendingPay(idx, payVal, btnEl) {
  const hiddenInput = document.getElementById('pPay-' + idx);
  if (hiddenInput) hiddenInput.value = payVal;
  const wrap = document.getElementById('pPayPills-' + idx);
  if (wrap) {
    wrap.querySelectorAll('.pending-pay-pill').forEach(b => b.classList.remove('active'));
  }
  if (btnEl) btnEl.classList.add('active');
}

function onPendingCurrencyChange(idx) {
  const curEl = document.getElementById('pCur-' + idx);
  const rateEl = document.getElementById('pRate-' + idx);
  const trayEl = document.getElementById('pFxTray-' + idx);
  if (!curEl || !rateEl) return;
  const cur = curEl.value || 'HKD';
  const resolvedRate = getEffectiveRateForCurrency(cur);
  rateEl.value = resolvedRate;
  if (trayEl) trayEl.classList.toggle('show', cur !== 'HKD');
  updatePendingHkdPreview(idx);
}

function updatePendingHkdPreview(idx) {
  const curEl = document.getElementById('pCur-' + idx);
  const amtEl = document.getElementById('pAmt-' + idx);
  const rateEl = document.getElementById('pRate-' + idx);
  const prevEl = document.getElementById('pHkdPrev-' + idx);
  if (!curEl || !amtEl || !rateEl || !prevEl) return;
  const amt = parseFloat(amtEl.value) || 0;
  const rate = curEl.value === 'HKD' ? 1 : (parseFloat(rateEl.value) || getEffectiveRateForCurrency(curEl.value));
  const hkd = roundMoney(amt * rate);
  const fmt = Math.abs(hkd).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  prevEl.innerText = hkd < 0 ? `≈ +HK$ ${fmt}` : `≈ HK$ ${fmt}`;
}

function renderPendingList() {
  const container = document.getElementById('pendingListContainer');
  if (!container) return;
  if (!pendingList || pendingList.length === 0) {
    container.innerHTML = '<div style="text-align:center; color:var(--text-muted); padding:20px 12px; font-size:13px;">全部待處理交易已清空</div>';
    return;
  }

  const activeCats = getActiveCategoryKeys();
  const activePays = getActivePaymentKeys();
  let html = '';

  pendingList.forEach((p, idx) => {
    const safeId = escapeHtml(p.pendingId);
    let catOpts = `<option value="">-- 請揀用途分類 --</option>`;
    activeCats.forEach(c => {
      const info = getCategoryInfo(c);
      const emo = isDriveImageUrl(info.emoji) ? (info.defaultEmoji || '🏷️') : info.emoji;
      catOpts += `<option value="${escapeHtml(c)}" ${p.category === c ? 'selected' : ''}>${emo} ${escapeHtml(c)}</option>`;
    });

    const selectedPay = p.payment || 'CreditCard';
    const payChoices = activePays.includes(selectedPay) ? activePays : activePays.concat([selectedPay]);
    // 將目前選中嘅支付方式排喺最前面，方便一眼睇到真 Logo
    const orderedPays = [selectedPay].concat(payChoices.filter(x => x !== selectedPay));
    const payPillsHtml = orderedPays.map(pay => {
      const info = getPaymentInfo(pay);
      const isSel = pay === selectedPay;
      const safePayJs = escapeHtml(pay).replace(/'/g, "\\'");
      return `<button type="button" class="pending-pay-pill${isSel ? ' active' : ''}" onclick="selectPendingPay(${idx}, '${safePayJs}', this)">${renderIconHtml(info.emoji)}<span>${escapeHtml(pay)}</span></button>`;
    }).join('');

    const curVal = p.currency || 'HKD';
    const curChoices = SUPPORTED_CURRENCIES.includes(curVal) ? SUPPORTED_CURRENCIES : SUPPORTED_CURRENCIES.concat([curVal]);
    const initialRate = curVal === 'HKD'
      ? 1
      : ((p.rate && Number(p.rate) > 0 && Number(p.rate) !== 1) ? Number(p.rate) : getEffectiveRateForCurrency(curVal));
    const initHkd = roundMoney((Number(p.origAmount) || 0) * initialRate);
    const initHkdFmt = Math.abs(initHkd).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

    html += `
      <div class="pending-card" id="pcard-${idx}">
        <div class="pending-card-top">
          <span>${escapeHtml(p.dateStr)} ${escapeHtml(p.timeStr)}</span>
          <span class="pending-reason">${escapeHtml(p.reason || '待確認')}</span>
        </div>
        <div class="pending-grid">
          <div>
            <select id="pCur-${idx}" onchange="onPendingCurrencyChange(${idx})">
              ${curChoices.map(cur => `<option value="${escapeHtml(cur)}" ${curVal === cur ? 'selected' : ''}>${escapeHtml(cur)}</option>`).join('')}
            </select>
          </div>
          <div>
            <input type="number" step="any" id="pAmt-${idx}" value="${p.origAmount}" placeholder="金額" oninput="updatePendingHkdPreview(${idx})">
          </div>
        </div>
        <div class="ios-fx-tray${curVal !== 'HKD' ? ' show' : ''}" id="pFxTray-${idx}" style="margin-bottom:8px; padding:8px 10px;">
          <div class="ios-fx-row">
            <span>匯率</span>
            <input type="number" id="pRate-${idx}" value="${initialRate}" step="any" oninput="updatePendingHkdPreview(${idx})">
            <span class="ios-fx-hkd-preview" id="pHkdPrev-${idx}">${initHkd < 0 ? '≈ +HK$ ' : '≈ HK$ '}${initHkdFmt}</span>
          </div>
        </div>
        <div style="margin-bottom:8px;">
          <select id="pCat-${idx}" style="border-color:${p.category ? '#e2e8f0' : '#f59e0b'};">${catOpts}</select>
        </div>
        <div class="pending-pay-pills" id="pPayPills-${idx}">${payPillsHtml}</div>
        <input type="hidden" id="pPay-${idx}" value="${escapeHtml(selectedPay)}">
        <div style="margin-bottom:6px;">
          <input type="text" id="pNote-${idx}" value="${escapeHtml(p.note)}" placeholder="備注（商戶 / 詳情）">
        </div>
        ${p.cardName ? `<div style="margin-bottom:6px;"><input type="text" id="pCard-${idx}" value="${escapeHtml(p.cardName)}" placeholder="發卡銀行 / 信用卡（選填）" style="font-size:12px;"></div>` : `<input type="hidden" id="pCard-${idx}" value="">`}
        <input type="hidden" id="pDate-${idx}" value="${escapeHtml(p.dateStr)}">
        <input type="hidden" id="pTime-${idx}" value="${escapeHtml(p.timeStr)}">
        <div class="pending-actions">
          <button type="button" class="btn-action primary" style="flex:2; justify-content:center; border-radius:11px;" onclick="confirmPendingItem('${safeId}', ${idx})">確認入帳</button>
          <button type="button" class="btn-action danger" style="flex:1; justify-content:center; border-radius:11px;" onclick="dismissPendingItem('${safeId}')">忽略</button>
        </div>
      </div>
    `;
  });
  container.innerHTML = html;
}


function confirmPendingItem(pendingId, idx) {
  const cat = document.getElementById('pCat-' + idx).value;
  const amt = parseFloat(document.getElementById('pAmt-' + idx).value);
  if (!cat) {
    showToast('⚠️ 請先揀選用途分類', 'warn');
    document.getElementById('pCat-' + idx).focus();
    return;
  }
  if (!isFinite(amt) || amt === 0) {
    showToast('⚠️ 請輸入有效金額', 'warn');
    return;
  }
  const cur = document.getElementById('pCur-' + idx).value;
  let rate = parseFloat(document.getElementById('pRate-' + idx).value) || 1;
  if (cur === 'HKD') rate = 1;
  else if (rate === 1 && cur !== 'Others') rate = getEffectiveRateForCurrency(cur);

  const dateStr = document.getElementById('pDate-' + idx).value;
  const timeStr = document.getElementById('pTime-' + idx).value;
  const payVal = document.getElementById('pPay-' + idx).value;
  const noteVal = document.getElementById('pNote-' + idx).value.trim();
  const cardEl = document.getElementById('pCard-' + idx);
  const cardVal = (payVal === 'CreditCard' && cardEl) ? cardEl.value.trim() : '';
  const newTxId = window.WowStorage ? window.WowStorage.generateUuid() : ('tx-' + Date.now());

  const txData = {
    pendingId: pendingId,
    txId: newTxId,
    date: dateStr,
    time: timeStr,
    currency: cur,
    amount: amt,
    rate: rate,
    category: cat,
    payment: payVal,
    note: noteVal,
    cardName: cardVal
  };

  // ⚡ 樂觀即時更新 UI（唔鎖畫面，可即刻繼續處理下一張單）
  pendingList = pendingList.filter(p => p.pendingId !== pendingId);
  const dParts = String(dateStr || '').split('-');
  allData.push({
    rowIndex: -Date.now(),
    txId: newTxId,
    dateStr: dateStr,
    year: parseInt(dParts[0], 10) || new Date().getFullYear(),
    month: parseInt(dParts[1], 10) || (new Date().getMonth() + 1),
    day: parseInt(dParts[2], 10) || new Date().getDate(),
    timeStr: timeStr || '00:00',
    currency: cur,
    origAmount: amt,
    amount: roundMoney(amt * rate),
    category: cat,
    payment: payVal,
    rate: rate,
    note: noteVal,
    cardName: cardVal
  });
  saveDashboardCache({ expenses: allData, ranges: savedRanges, config: configData, pending: pendingList });
  renderPendingList();
  renderPendingBanner();

  // 排隊送去持久化 Outbox 背景寫入 Google Sheet（含 keepalive/beacon，可直接關閉 App）
  enqueueBgSync({ type: 'approve', payload: txData });
  showToast('✅ 已入帳！背景同步中，可直接關閉', 'success');
}

function showIosConfirm(opts) {
  return new Promise(resolve => {
    const backdrop = document.getElementById('iosConfirmBackdrop');
    const titleEl = document.getElementById('iosConfirmTitle');
    const msgEl = document.getElementById('iosConfirmMsg');
    const cancelBtn = document.getElementById('iosConfirmCancel');
    const okBtn = document.getElementById('iosConfirmOk');
    if (!backdrop || !cancelBtn || !okBtn) {
      resolve(window.confirm((opts && opts.title ? opts.title + '\n' : '') + (opts && opts.message || '')));
      return;
    }
    titleEl.textContent = (opts && opts.title) || '確定要執行？';
    msgEl.textContent = (opts && opts.message) || '';
    msgEl.style.display = msgEl.textContent ? '' : 'none';
    cancelBtn.textContent = (opts && opts.cancelText) || '取消';
    okBtn.textContent = (opts && opts.confirmText) || '確定';
    okBtn.classList.toggle('destructive', opts && opts.destructive !== false);

    const cleanup = (result) => {
      backdrop.classList.remove('show');
      cancelBtn.onclick = null;
      okBtn.onclick = null;
      backdrop.onclick = null;
      resolve(result);
    };
    cancelBtn.onclick = () => cleanup(false);
    okBtn.onclick = () => cleanup(true);
    backdrop.onclick = (e) => {
      if (e.target === backdrop) cleanup(false);
    };
    backdrop.classList.add('show');
  });
}

async function dismissPendingItem(pendingId) {
  const target = (pendingList || []).find(p => p.pendingId === pendingId);
  const summaryLine = target
    ? `${target.currency || 'HKD'} ${target.amount || 0}${target.note ? ' · ' + target.note : (target.payment ? ' · ' + target.payment : '')}`
    : '';
  const confirmed = await showIosConfirm({
    title: '確定忽略呢筆記錄？',
    message: (summaryLine ? summaryLine + '\n' : '') + '忽略後會從待處理清單移除，唔會寫入帳單。',
    cancelText: '取消',
    confirmText: '忽略',
    destructive: true
  });
  if (!confirmed) return;

  // ⚡ 樂觀即時從畫面移除（唔鎖畫面，可即刻繼續處理下一張單或直接關閉 App）
  pendingList = pendingList.filter(p => p.pendingId !== pendingId);
  saveDashboardCache({ expenses: allData, ranges: savedRanges, config: configData, pending: pendingList });
  renderPendingList();
  renderPendingBanner();

  // 排隊送去背景刪除 Pending 行（含 keepalive/beacon，可直接關閉 App）
  enqueueBgSync({ type: 'dismiss', payload: pendingId });
  showToast('✅ 已忽略！背景同步中，可直接關閉', 'success');
}


let rawMidExchangeRates = {};
function getFxMarkupPct() {
  const v = parseFloat(configData && configData.fxMarkupPct !== undefined && configData.fxMarkupPct !== "" ? configData.fxMarkupPct : 2);
  return (isFinite(v) && v >= 0) ? v : 2;
}

function applyFxMarkupToRates() {
  const pct = getFxMarkupPct();
  const mult = 1 + pct / 100;
  const statusEl = document.getElementById('rateStatus');
  exchangeRates['HKD'] = 1;
  Object.keys(rawMidExchangeRates).forEach(cur => {
    if (cur === 'HKD') exchangeRates['HKD'] = 1;
    else exchangeRates[cur] = Number((rawMidExchangeRates[cur] * mult).toFixed(4));
  });
  if (statusEl && Object.keys(rawMidExchangeRates).length > 0) {
    statusEl.innerText = pct > 0 ? `(✅ 即時匯率 +${pct}%)` : '(✅ 即時匯率)';
  }
}

const SUPPORTED_CURRENCIES = ['HKD', 'CNY', 'JPY', 'TWD', 'USD', 'EUR', 'GBP', 'KRW', 'THB', 'SGD', 'AUD', 'CAD', 'NZD', 'MOP', 'MYR', 'CHF', 'Others'];
const DEFAULT_FALLBACK_RATES = {
  HKD: 1, CNY: 1.08, JPY: 0.052, TWD: 0.24, USD: 7.8, EUR: 8.4,
  GBP: 9.8, KRW: 0.0056, THB: 0.22, SGD: 5.8, AUD: 5.1, CAD: 5.6,
  NZD: 4.6, MOP: 0.97, MYR: 1.75, CHF: 8.8, Others: 1
};

function roundMoney(val) {
  return Math.round(((Number(val) || 0) + Number.EPSILON) * 100) / 100;
}

function parseLocalDate(dateStr) {
  if (!dateStr) return new Date(NaN);
  const parts = String(dateStr).trim().split(/[-/]/);
  if (parts.length >= 3) {
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    const d = parseInt(parts[2], 10);
    if (isFinite(y) && isFinite(m) && isFinite(d)) {
      return new Date(y, m - 1, d);
    }
  }
  return new Date(dateStr);
}

function getEffectiveRateForCurrency(cur) {
  const code = String(cur || 'HKD').trim().toUpperCase();
  if (code === 'HKD') return 1;
  if (exchangeRates[code] && exchangeRates[code] > 0) return exchangeRates[code];
  const base = DEFAULT_FALLBACK_RATES[code] || 1;
  const pct = getActiveFxMarkupPct();
  return Number((base * (1 + pct / 100)).toFixed(6));
}

async function loadCachedRatesSWR() {
  if (!window.WowStorage) return;
  try {
    const cached = await window.WowStorage.loadRates();
    if (cached && cached.rates && Object.keys(cached.rates).length > 0) {
      rawMidExchangeRates = Object.assign({ HKD: 1 }, cached.rates);
      applyFxMarkupToRates();
    }
  } catch (e) {}
}

function fetchLiveExchangeRates() {
  if (navigator.onLine === false) return;
  fetch('https://open.er-api.com/v6/latest/HKD')
    .then(res => res.json())
    .then(data => {
      if (data && data.rates) {
        rawMidExchangeRates = { HKD: 1 };
        Object.keys(data.rates).forEach(cur => {
          const r = data.rates[cur];
          if (cur !== 'HKD' && typeof r === 'number' && r > 0) {
            rawMidExchangeRates[cur] = 1 / r;
          }
        });
        applyFxMarkupToRates();
        if (window.WowStorage) {
          window.WowStorage.saveRates(rawMidExchangeRates, Date.now()).catch(function(){});
        }
      }
    }).catch(e => {});
}

function getKnownCreditCards() {
  const counts = {};
  (allData || []).forEach(d => {
    if (d.cardName && String(d.cardName).trim()) {
      const k = String(d.cardName).trim();
      counts[k] = (counts[k] || 0) + 1;
    }
  });
  const used = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
  const defaults = ['AEON', 'HSBC', 'Mox', 'Hang Seng', 'Citi', 'SCB', 'DBS', 'BOCHK'];
  return Array.from(new Set([...used, ...defaults])).slice(0, 10);
}

function syncCardNameTray(payVal, explicitCard) {
  const wrap = document.getElementById('txCardNameWrap');
  const inp = document.getElementById('txCardName');
  const chipsEl = document.getElementById('txCardChips');
  if (!wrap) return;
  const isCC = String(payVal || '').trim() === 'CreditCard';
  wrap.classList.toggle('show', isCC);
  if (explicitCard !== undefined && inp) {
    inp.value = explicitCard || '';
  }
  if (isCC && chipsEl) {
    const curVal = inp ? inp.value.trim() : '';
    const cards = getKnownCreditCards();
    chipsEl.innerHTML = cards.map(c => {
      const active = curVal && curVal.toLowerCase() === c.toLowerCase() ? ' active' : '';
      const safeAttr = escapeHtml(c).replace(/'/g, '&#39;');
      return `<button type="button" class="tx-card-chip${active}" data-card="${escapeHtml(c)}" onclick="pickFormCardName('${safeAttr}', this)">${escapeHtml(c)}</button>`;
    }).join('');
  }
}

function pickFormCardName(cardVal, btnEl) {
  const inp = document.getElementById('txCardName');
  const chipsEl = document.getElementById('txCardChips');
  if (!inp) return;
  const isSame = inp.value.trim().toLowerCase() === String(cardVal).toLowerCase();
  inp.value = isSame ? '' : cardVal;
  if (chipsEl) {
    chipsEl.querySelectorAll('.tx-card-chip').forEach(b => b.classList.remove('active'));
  }
  if (!isSame && btnEl) btnEl.classList.add('active');
}

function highlightMatchingCardChip(val) {
  const chipsEl = document.getElementById('txCardChips');
  if (!chipsEl) return;
  const norm = String(val || '').trim().toLowerCase();
  chipsEl.querySelectorAll('.tx-card-chip').forEach(b => {
    b.classList.toggle('active', norm !== '' && (b.getAttribute('data-card') || '').toLowerCase() === norm);
  });
}

function renderFormPaymentPills(selectedPay, selectedCard) {
  const container = document.getElementById('txPaymentPills');
  const hiddenInput = document.getElementById('txPayment');
  const activePays = getActivePaymentKeys();
  const payList = activePays.slice();
  if (selectedPay && !payList.includes(selectedPay)) {
    payList.push(selectedPay);
  }
  const chosen = selectedPay || (payList.includes('Octopus') ? 'Octopus' : (payList[0] || 'Octopus'));
  if (hiddenInput) hiddenInput.value = chosen;
  if (container) {
    container.innerHTML = payList.map(pay => {
      const info = getPaymentInfo(pay);
      const isRemoved = !activePays.includes(pay);
      const activeCls = pay === chosen ? ' active' : '';
      const safePayAttr = escapeHtml(pay).replace(/'/g, '&#39;');
      return `<button type="button" class="pending-pay-pill${activeCls}" data-pay="${escapeHtml(pay)}" onclick="selectFormPayment('${safePayAttr}', this)">${renderIconHtml(info.emoji)}<span>${escapeHtml(pay)}${isRemoved ? ' (已移除)' : ''}</span></button>`;
    }).join('');
  }
  syncCardNameTray(chosen, selectedCard !== undefined ? selectedCard : '');
}

function selectFormPayment(payVal, btnEl) {
  const hiddenInput = document.getElementById('txPayment');
  if (hiddenInput) hiddenInput.value = payVal;
  const wrap = document.getElementById('txPaymentPills');
  if (wrap) {
    wrap.querySelectorAll('.pending-pay-pill').forEach(b => b.classList.remove('active'));
  }
  if (btnEl) btnEl.classList.add('active');
  syncCardNameTray(payVal);
}

function initAddTxDefaults() {
  const now = new Date();
  document.getElementById('editRowIndex').value = "";
  const editTxIdEl = document.getElementById('editTxId');
  if (editTxIdEl) editTxIdEl.value = "";
  setTxType('expense');
  document.getElementById('txDate').value = now.toISOString().split('T')[0];
  document.getElementById('txTime').value = now.toTimeString().slice(0,5);
  document.getElementById('txCurrency').value = "HKD";
  document.getElementById('txOrigAmount').value = "";
  document.getElementById('txRate').value = "1";
  document.getElementById('txHkdAmount').value = "";
  document.getElementById('txNote').value = "";
  document.getElementById('formTitle').innerHTML = `<svg class="sf-ico" viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg><span>新增記帳</span>`;
  updateFxTrayVisibility();
  document.getElementById('submitBtn').innerText = "儲存記錄";

  // 類別下拉選單（支援自訂增減 + 安全過濾）
  const catSelect = document.getElementById('txCategory');
  const activeCats = getActiveCategoryKeys();
  let catHtml = '';
  activeCats.forEach(cat => {
    let info = getCategoryInfo(cat);
    let displayEmoji = isDriveImageUrl(info.emoji) ? (info.defaultEmoji || '🏷️') : info.emoji;
    catHtml += `<option value="${escapeHtml(cat)}">${displayEmoji} ${escapeHtml(cat)}</option>`;
  });
  catSelect.innerHTML = catHtml;
  if (activeCats.includes('飲食')) catSelect.value = '飲食';
  else if (activeCats.length > 0) catSelect.value = activeCats[0];

  // 付款方式真實 Logo Pills（支援自訂增減 + 真實八達通/信用卡 Logo）
  const activePays = getActivePaymentKeys();
  const defaultPay = activePays.includes('Octopus') ? 'Octopus' : (activePays.includes('Alipay') ? 'Alipay' : (activePays[0] || 'Octopus'));
  renderFormPaymentPills(defaultPay);
}


function getExpenseYm_(exp) {
  if (!exp) return '';
  const y = parseInt(exp.year, 10);
  const m = parseInt(exp.month, 10);
  if (y > 0 && m >= 1 && m <= 12) {
    return `${y}-${String(m).padStart(2, '0')}`;
  }
  const s = String(exp.dateStr || '');
  const match = s.match(/(\d{4})[\-\/](\d{1,2})/);
  if (match) return `${match[1]}-${String(parseInt(match[2], 10)).padStart(2, '0')}`;
  return '';
}

function handleDataResponse(res) {
  if (res && res.status === "Success" && res.data) {
    allData = res.data.expenses || [];
    savedRanges = hydrateSavedRangesMeta_(res.data.ranges || []);
    configData = res.data.config || {};
    pendingList = res.data.pending || [];
    if (Array.isArray(res.data.recurring)) recurringList = res.data.recurring;
    const incomingMeta = res.data.syncMeta || res.syncMeta || null;
    if (incomingMeta && incomingMeta.fullUid) {
      currentSyncMeta = {
        fullUid: incomingMeta.fullUid,
        archiveUid: incomingMeta.archiveUid || '',
        archiveYm: incomingMeta.archiveYm || '',
        lastFullSyncAt: Date.now()
      };
    }
    saveDashboardCache({
      expenses: allData,
      ranges: savedRanges,
      config: configData,
      pending: pendingList,
      recurring: recurringList,
      syncMeta: currentSyncMeta
    });
    applyConfig();
    initSelectors();
    initAddTxDefaults();
    renderPendingBanner();
    updateDashboard();
    document.getElementById('loadingOverlay').classList.remove('active');
  }
}


async function loadData(callback, opts) {
  const syncPill = document.getElementById('syncStatusPill');
  const isManual = Boolean(opts && opts.manual);
  const cached = await loadDashboardCacheAsync();
  const hasCache = Boolean(cached && Array.isArray(cached.expenses));

  if (hasCache) {
    // ⚡ 秒開快取（IndexedDB 優先）：即時用上次資料渲染，完全離線都用得
    try {
      allData = cached.expenses || [];
      savedRanges = hydrateSavedRangesMeta_(cached.ranges || []);
      configData = cached.config || {};
      pendingList = cached.pending || [];
      if (Array.isArray(cached.recurring)) recurringList = cached.recurring;
      if (cached.syncMeta && cached.syncMeta.fullUid) {
        currentSyncMeta = {
          fullUid: cached.syncMeta.fullUid || '',
          archiveUid: cached.syncMeta.archiveUid || '',
          archiveYm: cached.syncMeta.archiveYm || '',
          lastFullSyncAt: cached.syncMeta.lastFullSyncAt || cached.lastFullSyncAt || 0
        };
      }
      applyConfig();
      initSelectors();
      initAddTxDefaults();
      renderPendingBanner();
      updateDashboard();
      document.getElementById('loadingOverlay').classList.remove('active');
      // 🔇 只有手動重新整理時先彈「同步中」；平時開 App 背景靜默核對 UID，唔騷擾畫面
      if (isManual && syncPill && navigator.onLine !== false) {
        syncPill.innerText = '🔄 強制同步全量資料中…';
        syncPill.classList.add('show');
      }
    } catch (e) {}
  } else {
    logStatus("Connecting to Google Cloud...", 25);
  }

  // 📴 離線模式：直接使用本機快取，不強行呼叫雲端
  if (navigator.onLine === false) {
    if (syncPill) syncPill.classList.remove('show');
    if (hasCache) {
      if (isManual) showToast('📴 離線模式：已載入本機快取', 'warn');
      if (callback) callback();
    } else {
      logStatus("Offline (no local cache yet)", 100);
      document.getElementById('loadingOverlay').classList.remove('active');
      showToast('📴 目前離線，連線後將自動載入', 'warn');
    }
    return;
  }

  // 🛡️ Anti-Overwrite Guard：如果 Outbox 仲有未同步寫入，先排空 Outbox，避免雲端舊資料覆蓋本機新記帳
  if (!(opts && opts.skipOutboxWait) && window.WowSync) {
    try {
      if (await window.WowSync.hasPendingWork()) {
        const drainRes = await window.WowSync.drain({ retryFailed: false });
        if (drainRes && drainRes.remaining > 0) {
          if (callback) callback();
          return;
        }
      }
    } catch (e) {}
  }

  // ⚡ A+B 自然月雙層 UID 智慧請求（手動刷新 / 超過 7 日安全自檢 / 本地快取不完整 → 強制 Level 2 全量）
  const forceFull = Boolean(opts && opts.forceFull);
  const lastFullAt = (currentSyncMeta && currentSyncMeta.lastFullSyncAt) ? currentSyncMeta.lastFullSyncAt : 0;
  const expiredFullTtl = !lastFullAt || (Date.now() - lastFullAt >= FULL_SYNC_TTL_MS);
  const canUseUidSync = !forceFull && hasCache && allData.length > 0 && !expiredFullTtl
    && Boolean(currentSyncMeta && currentSyncMeta.fullUid && currentSyncMeta.archiveYm);

  const syncReq = canUseUidSync
    ? {
        fullUid: currentSyncMeta.fullUid,
        archiveUid: currentSyncMeta.archiveUid || '',
        archiveYm: currentSyncMeta.archiveYm,
        forceFull: false
      }
    : { forceFull: true };

  google.script.run
    .withFailureHandler(err => {
      if (syncPill && !syncPill.classList.contains('has-failed')) syncPill.classList.remove('show');
      if (!hasCache) {
        logStatus("ERROR: " + err.message, 100);
        alert("Load Failed: " + err.message);
        setTimeout(() => document.getElementById('loadingOverlay').classList.remove('active'), 1500);
      } else if (isManual) {
        showToast('⚠️ 雲端同步暫時失敗，已保留本機資料', 'warn');
      }
    })
    .withSuccessHandler(function(result) {
      if (syncPill && !syncPill.classList.contains('has-failed')) syncPill.classList.remove('show');
      if (!hasCache) logStatus("Data received from server!", 60);
      try {
        if (!result || result.status === "Error") {
          throw new Error(result ? result.message : "Empty result");
        }

        // ⚡ Level 0：全表無改動 → 0 讀表、0 提示、0 重繪，完全靜默秒過！
        if (result.notModified === true) {
          if (result.syncMeta && result.syncMeta.fullUid) {
            currentSyncMeta = {
              fullUid: result.syncMeta.fullUid,
              archiveUid: result.syncMeta.archiveUid || currentSyncMeta.archiveUid || '',
              archiveYm: result.syncMeta.archiveYm || currentSyncMeta.archiveYm || '',
              lastFullSyncAt: currentSyncMeta.lastFullSyncAt || Date.now()
            };
          }
          if (callback) callback();
          return;
        }

        // ⚡ Level 1：僅本月熱資料更新 → 保留本地冷封存（< hotSinceYm）並無縫併入本月最新帳目
        if (result.deltaOnly === true && result.hotSinceYm) {
          const hotSinceYm = String(result.hotSinceYm);
          const coldExpenses = (allData || []).filter(d => {
            const ym = getExpenseYm_(d);
            return ym && ym < hotSinceYm;
          });
          allData = coldExpenses.concat(result.expenses || []);
          savedRanges = hydrateSavedRangesMeta_(result.ranges || []);
          configData = result.config || {};
          pendingList = result.pending || [];
          if (Array.isArray(result.recurring)) recurringList = result.recurring;
          if (result.syncMeta && result.syncMeta.fullUid) {
            currentSyncMeta = {
              fullUid: result.syncMeta.fullUid,
              archiveUid: result.syncMeta.archiveUid || currentSyncMeta.archiveUid || '',
              archiveYm: result.syncMeta.archiveYm || hotSinceYm,
              lastFullSyncAt: currentSyncMeta.lastFullSyncAt || Date.now()
            };
          }
          saveDashboardCache({
            expenses: allData,
            ranges: savedRanges,
            config: configData,
            pending: pendingList,
            recurring: recurringList,
            syncMeta: currentSyncMeta
          });
          if (hasCache && !isManual) showSyncPill('✅ 已同步本月最新', 1500);
        } else {
          // 📦 Level 2：完整全量同步（亦 100% 向下相容舊版無 syncMeta 之 GAS）
          allData = result.expenses || [];
          savedRanges = hydrateSavedRangesMeta_(result.ranges || []);
          configData = result.config || {};
          pendingList = result.pending || [];
          if (Array.isArray(result.recurring)) recurringList = result.recurring;
          if (result.syncMeta && result.syncMeta.fullUid) {
            currentSyncMeta = {
              fullUid: result.syncMeta.fullUid,
              archiveUid: result.syncMeta.archiveUid || '',
              archiveYm: result.syncMeta.archiveYm || '',
              lastFullSyncAt: Date.now()
            };
          } else {
            currentSyncMeta = { fullUid: '', archiveUid: '', archiveYm: '', lastFullSyncAt: Date.now() };
          }
          saveDashboardCache({
            expenses: allData,
            ranges: savedRanges,
            config: configData,
            pending: pendingList,
            recurring: recurringList,
            syncMeta: currentSyncMeta
          });
        }

        applyConfig();
        initSelectors();
        initAddTxDefaults();
        renderPendingBanner();
        updateDashboard();

        if (!hasCache) {
          logStatus("Complete!", 100);
          setTimeout(() => {
            document.getElementById('loadingOverlay').classList.remove('active');
          }, 300);
        }
        if (callback) callback();
      } catch (e) {
        if (!hasCache) {
          logStatus("PARSE ERROR: " + e.message, 100);
          alert("Error: " + e.message);
          document.getElementById('loadingOverlay').classList.remove('active');
        }
      }
    }).getAllDashboardData(syncReq);
}


function refreshData() { 
  const icon = document.getElementById('refreshIcon');
  if (icon) icon.classList.add('spinning');
  
  loadData(function() {
    if (icon) icon.classList.remove('spinning');
  }, { forceFull: true, manual: true }); 
}


function initSelectors() {
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1;
  
  const years = [...new Set(allData.map(d => d.year))];
  if(!years.includes(currentYear)) years.push(currentYear);
  years.sort((a,b) => b-a);


  const yearSelect = document.getElementById('yearSelect');
  const monthSelect = document.getElementById('monthSelect');
  
  const prevY = yearSelect.value || currentYear;
  const prevM = monthSelect.value || currentMonth;


  yearSelect.innerHTML = years.map(y => `<option value="${y}" ${y==prevY?'selected':''}>${y}</option>`).join('');
  
  const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  let monthsHtml = `<option value="ALL">All Year (${currentYear})</option>`;
  for(let m=1; m<=12; m++) {
    monthsHtml += `<option value="${m}" ${m==prevM?'selected':''}>${monthNames[m-1]}</option>`;
  }
  monthSelect.innerHTML = monthsHtml;


  const savedSelect = document.getElementById('savedRangeSelect');
  if (savedSelect) {
    let savedHtml = `<option value="">選擇已儲存的日期區間…</option>`;
    savedRanges.forEach((r, idx) => {
      savedHtml += `<option value="${idx}">${r.name}（${r.startDate} ~ ${r.endDate}）</option>`;
    });
    savedSelect.innerHTML = savedHtml;
  }
  const rangeSec = document.getElementById('rangeSection');
  if (rangeSec && rangeSec.classList.contains('active') && typeof renderRangeTab === 'function') {
    renderRangeTab();
  }
}


function toggleRangePanel() {
  if (typeof switchBottomTab === 'function') {
    switchBottomTab('range');
  }
}


function toggleAddTxView() {
  const formSec = document.getElementById('formSection');
  const settingSec = document.getElementById('settingSection');
  const rangeSec = document.getElementById('rangeSection');
  const arb = document.getElementById('activeRangeBar');
  const mainView = document.getElementById('mainDashboardView');
  const sumGrid = document.getElementById('summaryGrid');
  const addBtn = document.getElementById('addTxBtn');
  const backdrop = document.getElementById('desktopFormBackdrop');
  const isDesktop = window.innerWidth >= 1024;
  const isVisible = formSec.classList.contains('active');


  if (!isVisible) {
    settingSec.classList.remove('active');
    if (!isDesktop) {
      if (rangeSec) rangeSec.classList.remove('active');
      if (arb) arb.classList.remove('show');
    }
    initAddTxDefaults();
    formSec.classList.add('active');
    if (isDesktop) {
      if (backdrop) backdrop.classList.add('show');
    } else {
      mainView.style.display = 'none';
      sumGrid.style.display = 'none';
    }
    addBtn.classList.add('active');
    addBtn.innerText = '✕';
    if (typeof showBottomTabBar === 'function') showBottomTabBar();
    if (typeof updateBottomTabActive === 'function') updateBottomTabActive('add');
  } else {
    formSec.classList.remove('active');
    if (backdrop) backdrop.classList.remove('show');
    mainView.style.display = 'block';
    sumGrid.style.display = 'grid';
    addBtn.classList.remove('active');
    addBtn.innerText = '➕';
    if (typeof showBottomTabBar === 'function') showBottomTabBar();
    if (typeof updateBottomTabActive === 'function') updateBottomTabActive(currentBottomTab);
    updateDashboard();
    applyBottomTabVisibility();
  }
  if (typeof syncPendingMascotVisibility === 'function') {
    syncPendingMascotVisibility();
  }
}


function updateFxTrayVisibility() {
  const curr = document.getElementById('txCurrency') ? document.getElementById('txCurrency').value : 'HKD';
  const tray = document.getElementById('txFxTray');
  if (tray) tray.classList.toggle('show', curr !== 'HKD');
}

function onCurrencyChange() {
  const curr = document.getElementById('txCurrency').value;
  const rateInput = document.getElementById('txRate');
  rateInput.value = getEffectiveRateForCurrency(curr);
  updateFxTrayVisibility();
  calculateHkd();
}


function calculateHkd() {
  const rawStr = String(document.getElementById('txOrigAmount').value || '').trim();
  const evaluated = evaluateAmountExpr(rawStr);
  const orig = isFinite(evaluated) ? Math.abs(evaluated) : 0;
  const hintEl = document.getElementById('mathEvalHint');
  if (hintEl) {
    const isExpr = rawStr && !/^[+-]?\d+(?:\.\d+)?$/.test(rawStr);
    if (isExpr && isFinite(evaluated)) {
      hintEl.textContent = `= ${orig.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
      hintEl.classList.add('show');
    } else {
      hintEl.textContent = '';
      hintEl.classList.remove('show');
    }
  }
  const rate = parseFloat(document.getElementById('txRate').value) || 1;
  const sign = (document.getElementById('txType') && document.getElementById('txType').value === 'refund') ? -1 : 1;
  const hkdNum = roundMoney(sign * orig * rate);
  const hkdVal = hkdNum.toFixed(1);
  const hkdInput = document.getElementById('txHkdAmount');
  if (hkdInput) hkdInput.value = hkdVal;
  const prevEl = document.getElementById('txHkdPreviewText');
  if (prevEl) {
    const absFmt = Math.abs(hkdNum).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    prevEl.innerText = sign < 0 ? `≈ +HK$ ${absFmt}` : `≈ HK$ ${absFmt}`;
  }
  updateFxTrayVisibility();
}


async function submitTransaction(forceFlag) {
  const editRowIndex = document.getElementById('editRowIndex').value;
  const editTxIdEl = document.getElementById('editTxId');
  const editTxId = editTxIdEl ? editTxIdEl.value.trim() : '';
  const parsedRowIndex = editRowIndex !== '' ? parseInt(editRowIndex, 10) : null;
  const isEdit = Boolean(editTxId || (parsedRowIndex !== null && !isNaN(parsedRowIndex)));
  const date = document.getElementById('txDate').value;
  const time = document.getElementById('txTime').value || '00:00';
  const currency = document.getElementById('txCurrency').value;
  const rawAmount = evaluateAmountExpr(document.getElementById('txOrigAmount').value);
  const isRefund = (document.getElementById('txType') && document.getElementById('txType').value === 'refund');
  const amount = isFinite(rawAmount) ? (isRefund ? -Math.abs(rawAmount) : Math.abs(rawAmount)) : '';
  const rate = parseFloat(document.getElementById('txRate').value) || 1;
  const category = document.getElementById('txCategory').value;
  const payment = document.getElementById('txPayment').value;
  const cardNameEl = document.getElementById('txCardName');
  const cardName = (payment === 'CreditCard' && cardNameEl) ? cardNameEl.value.trim() : '';
  const note = document.getElementById('txNote').value.trim();

  if (!date || amount === '' || amount === 0) {
    showToast('⚠️ 請填寫日期及金額', 'warn');
    return;
  }

  let dupConfirmed = false;
  // ⚡ 新增時先於本地即時檢查重複紀錄（零等待）
  if (!isEdit && !forceFlag) {
    const dup = (allData || []).find(d =>
      d.dateStr === date &&
      String(d.currency || 'HKD').toUpperCase() === String(currency || 'HKD').toUpperCase() &&
      Math.abs((parseFloat(d.origAmount) || 0) - amount) < 0.005 &&
      String(d.payment || '').trim() === String(payment || '').trim()
    );
    if (dup) {
      const ok = await showIosConfirm({
        title: '偵測到疑似重複紀錄',
        message: `${date} 已經有一筆相同紀錄：\n${currency} ${amount} · ${payment}\n確定要重複寫入嗎？`,
        cancelText: '取消',
        confirmText: '照樣寫入',
        destructive: false
      });
      if (!ok) return;
      dupConfirmed = true;
    }
  }

  const dParts = String(date).split('-');
  const year = parseInt(dParts[0], 10) || 2026;
  const month = parseInt(dParts[1], 10) || 1;
  const day = parseInt(dParts[2], 10) || 1;
  const hkdAmount = roundMoney(amount * rate);
  let finalTxId = editTxId;

  // ⚡ 樂觀即時更新本地畫面（唔鎖畫面，離線亦可即時新增／修改）
  if (isEdit) {
    const target = (editTxId && allData.find(d => d.txId === editTxId))
      || (parsedRowIndex !== null ? allData.find(d => d.rowIndex === parsedRowIndex) : null);
    if (target) {
      if (!finalTxId) {
        finalTxId = target.txId || (window.WowStorage ? window.WowStorage.generateUuid() : ('tx-' + Date.now()));
      }
      target.txId = finalTxId;
      target.dateStr = date;
      target.year = year;
      target.month = month;
      target.day = day;
      target.timeStr = time;
      target.currency = currency;
      target.origAmount = amount;
      target.amount = hkdAmount;
      target.category = category;
      target.payment = payment;
      target.rate = rate;
      target.note = note;
      target.cardName = cardName;
    }
  } else {
    finalTxId = window.WowStorage ? window.WowStorage.generateUuid() : ('tx-' + Date.now());
    allData.push({
      rowIndex: -Date.now(),
      txId: finalTxId,
      dateStr: date,
      year: year,
      month: month,
      day: day,
      timeStr: time,
      currency: currency,
      origAmount: amount,
      amount: hkdAmount,
      category: category,
      payment: payment,
      rate: rate,
      note: note,
      cardName: cardName
    });
  }

  saveDashboardCache({ expenses: allData, ranges: savedRanges, config: configData, pending: pendingList, recurring: recurringList });
  toggleAddTxView();

  const txData = {
    txId: finalTxId,
    rowIndex: (parsedRowIndex && parsedRowIndex > 0) ? parsedRowIndex : null,
    isEdit: isEdit,
    date, time, currency, amount, rate, category, payment, note, cardName,
    force: Boolean(forceFlag || dupConfirmed)
  };
  enqueueBgSync({ type: 'saveTx', payload: txData });
  showToast(isEdit ? '✅ 已更新！背景同步中，可直接關閉' : '✅ 已記帳！背景同步中，可直接關閉', 'success');
}


function editRecord(rowIndex, txId) {
  const item = (txId && allData.find(d => d.txId === txId))
    || allData.find(d => d.rowIndex === rowIndex);
  if (!item) return;

  document.getElementById('editRowIndex').value = item.rowIndex;
  const editTxIdEl = document.getElementById('editTxId');
  if (editTxIdEl) editTxIdEl.value = item.txId || '';
  setTxType(item.origAmount < 0 || item.amount < 0 ? 'refund' : 'expense');
  document.getElementById('txDate').value = item.dateStr;
  document.getElementById('txTime').value = item.timeStr;
  document.getElementById('txCurrency').value = item.currency;
  document.getElementById('txOrigAmount').value = Math.abs(item.origAmount);
  document.getElementById('txRate').value = item.rate;

  // 如果舊紀錄用嘅分類已被移除，暫時加返入下拉選單以免編輯時遺失
  const catSelect = document.getElementById('txCategory');
  if (item.category && !Array.from(catSelect.options).some(o => o.value === item.category)) {
    const cOpt = document.createElement('option');
    cOpt.value = item.category;
    cOpt.textContent = '🏷️ ' + item.category + ' (已移除)';
    catSelect.appendChild(cOpt);
  }
  catSelect.value = item.category;

  // 付款方式真實 Logo Pills + 若為 CreditCard 同步顯示發卡銀行細項
  renderFormPaymentPills(item.payment, item.cardName || '');
  document.getElementById('txNote').value = item.note || "";
  calculateHkd();

  document.getElementById('formTitle').innerHTML = `<svg class="sf-ico" viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg><span>編輯記錄</span>`;
  updateFxTrayVisibility();
  document.getElementById('submitBtn').innerText = "更新記錄";
  
  const formSec = document.getElementById('formSection');
  const settingSec = document.getElementById('settingSection');
  const mainView = document.getElementById('mainDashboardView');
  const sumGrid = document.getElementById('summaryGrid');
  const addBtn = document.getElementById('addTxBtn');


  const backdrop = document.getElementById('desktopFormBackdrop');
  settingSec.classList.remove('active');
  formSec.classList.add('active');
  if (window.innerWidth >= 1024) {
    if (backdrop) backdrop.classList.add('show');
  } else {
    mainView.style.display = 'none';
    sumGrid.style.display = 'none';
  }
  addBtn.classList.add('active');
  addBtn.innerText = '✕';
}


function onMonthChange() {
  isRangeMode = false;
  activeRange = null;
  selectedFilterValue = null;
  selectedWeekdayFilter = null;
  const rp = document.getElementById('rangePanel');
  const rb = document.getElementById('rangeBtn');
  if (rp) rp.classList.remove('active');
  if (rb) rb.classList.remove('active');
  selectedDay = null;
  activeStatMode = 'monthly';
  updateDashboard();
}


function onYearChange() {
  selectedDay = null;
  selectedFilterValue = null;
  selectedWeekdayFilter = null;
  activeStatMode = 'monthly';
  updateDashboard();
}


function onSavedRangeSelect() {
  const sel = document.getElementById('savedRangeSelect');
  if (!sel) return;
  const idx = sel.value;
  if (idx === "") return;
  const range = savedRanges[parseInt(idx, 10)];
  if (range) {
    applyRangeAndOpenOverview(range.startDate, range.endDate, range.name, range.sheetRow, parseInt(idx, 10));
  }
}


function onCustomDateChange() {
  updateRangeTabLivePreview();
}


// ==========================================
// 📅 專屬「自訂區間」分頁：本日快速選取 + Apple 多彩分類管理 + 剔除無關帳單 (v1.14.0)
// ==========================================
const RANGE_META_STORAGE_KEY = 'wow_range_meta_v1';
const RANGE_GROUP_DEFS_STORAGE_KEY = 'wow_range_group_defs_v1';
const APPLE_RANGE_GROUP_PALETTE = [
  '#007AFF', // Apple System Blue
  '#FF2D55', // Apple System Pink
  '#00A3A3', // Apple Teal
  '#FF9500', // Apple System Orange
  '#5856D6', // Apple System Indigo
  '#34C759', // Apple System Green
  '#AF52DE', // Apple System Purple
  '#E11D48', // Apple Rose
  '#0284C7', // Apple Sky
  '#64748B'  // Apple Slate
];
const DEFAULT_RANGE_GROUP_DEFS = [
  { name: '北上玩', color: '#007AFF' },
  { name: '日本旅行', color: '#FF2D55' },
  { name: '旅遊', color: '#00A3A3' },
  { name: '聚餐', color: '#FF9500' }
];
let activeRangeGroupFilter = 'ALL';
let rangeEditorState = { savedIdx: -1, excludedSet: new Set() };
let rgmNewColor = APPLE_RANGE_GROUP_PALETTE[0];

function isValidHexColor_(c) {
  return typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c.trim());
}

function pickNextAppleRangeColor_(defs) {
  const used = new Set((defs || []).map(d => String(d.color || '').toUpperCase()));
  for (let i = 0; i < APPLE_RANGE_GROUP_PALETTE.length; i++) {
    if (!used.has(APPLE_RANGE_GROUP_PALETTE[i].toUpperCase())) return APPLE_RANGE_GROUP_PALETTE[i];
  }
  return APPLE_RANGE_GROUP_PALETTE[(defs ? defs.length : 0) % APPLE_RANGE_GROUP_PALETTE.length];
}

function hashRangeGroupColor_(name) {
  const str = String(name || '').trim();
  if (!str) return APPLE_RANGE_GROUP_PALETTE[0];
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) - h + str.charCodeAt(i)) | 0;
  }
  return APPLE_RANGE_GROUP_PALETTE[Math.abs(h) % APPLE_RANGE_GROUP_PALETTE.length];
}

function parseRangeGroupDefsJson_(raw) {
  if (!raw) return null;
  try {
    const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(arr)) return null;
    const seen = new Set();
    const cleaned = [];
    arr.forEach(item => {
      if (!item) return;
      const name = String(typeof item === 'string' ? item : (item.name || '')).trim();
      if (!name || seen.has(name)) return;
      seen.add(name);
      const col = (typeof item === 'object' && isValidHexColor_(item.color))
        ? item.color.trim()
        : hashRangeGroupColor_(name);
      cleaned.push({ name, color: col });
    });
    return cleaned;
  } catch (e) {
    return null;
  }
}

function getRangeGroupDefs_() {
  let defs = null;
  try {
    const rawLocal = localStorage.getItem(RANGE_GROUP_DEFS_STORAGE_KEY);
    if (rawLocal !== null) defs = parseRangeGroupDefsJson_(rawLocal);
  } catch (e) {}

  if (!defs && typeof configData === 'object' && configData && configData.rangeGroupDefs) {
    const cloudDefs = parseRangeGroupDefsJson_(configData.rangeGroupDefs);
    if (cloudDefs && cloudDefs.length > 0) defs = cloudDefs;
  }

  if (!defs) {
    defs = DEFAULT_RANGE_GROUP_DEFS.map(d => ({ name: d.name, color: d.color }));
  }

  // 自動納入 savedRanges 入面已有但未登記嘅分類標籤，並配予不同 Apple 色彩
  const existing = new Set(defs.map(d => d.name));
  (savedRanges || []).forEach(r => {
    const g = String(r.group || '').trim();
    if (g && !existing.has(g)) {
      existing.add(g);
      defs.push({ name: g, color: pickNextAppleRangeColor_(defs) });
    }
  });
  return defs;
}

function saveRangeGroupDefs_(defs, syncCloud = true) {
  const clean = [];
  const seen = new Set();
  (defs || []).forEach(item => {
    if (!item) return;
    const name = String(item.name || '').trim();
    if (!name || seen.has(name)) return;
    seen.add(name);
    clean.push({
      name,
      color: isValidHexColor_(item.color) ? item.color.trim() : pickNextAppleRangeColor_(clean)
    });
  });
  const jsonStr = JSON.stringify(clean);
  try { localStorage.setItem(RANGE_GROUP_DEFS_STORAGE_KEY, jsonStr); } catch (e) {}
  if (typeof configData === 'object' && configData) {
    configData.rangeGroupDefs = jsonStr;
  }
  saveDashboardCache({ expenses: allData, ranges: savedRanges, config: configData, pending: pendingList, recurring: recurringList });
  if (syncCloud && typeof enqueueBgSync === 'function') {
    enqueueBgSync({ type: 'saveConfig', payload: { rangeGroupDefs: jsonStr } });
  }
  return clean;
}

function ensureRangeGroupRegistered_(groupName) {
  const g = String(groupName || '').trim();
  if (!g) return;
  const defs = getRangeGroupDefs_();
  if (!defs.some(d => d.name === g)) {
    defs.push({ name: g, color: pickNextAppleRangeColor_(defs) });
    saveRangeGroupDefs_(defs, true);
  }
}

function getRangeGroupColor(groupName) {
  const g = String(groupName || '').trim();
  if (!g) return APPLE_RANGE_GROUP_PALETTE[0];
  const defs = getRangeGroupDefs_();
  const found = defs.find(d => d.name === g);
  return found ? found.color : hashRangeGroupColor_(g);
}

function getRangeMetaKey_(r) {
  if (!r) return '';
  const s = r.startDate || r.start || '';
  const e = r.endDate || r.end || '';
  const n = r.name || '';
  return `${s}|${e}|${n}`;
}

function loadLocalRangeMetaMap_() {
  try {
    const raw = localStorage.getItem(RANGE_META_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (e) {}
  return {};
}

function saveLocalRangeMetaMap_(map) {
  try { localStorage.setItem(RANGE_META_STORAGE_KEY, JSON.stringify(map || {})); } catch (e) {}
}

function saveLocalRangeMetaEntry_(r, oldKey) {
  if (!r) return;
  const map = loadLocalRangeMetaMap_();
  const newKey = getRangeMetaKey_(r);
  if (oldKey && oldKey !== newKey && map[oldKey]) {
    delete map[oldKey];
  }
  const cleanGroup = String(r.group || '').trim();
  const cleanExcl = Array.isArray(r.excludedIds) ? Array.from(new Set(r.excludedIds.filter(Boolean))) : [];
  if (cleanGroup || cleanExcl.length > 0) {
    map[newKey] = { group: cleanGroup, excludedIds: cleanExcl };
  } else {
    delete map[newKey];
  }
  saveLocalRangeMetaMap_(map);
}

function hydrateSavedRangesMeta_(ranges) {
  const localMap = loadLocalRangeMetaMap_();
  let localDirty = false;
  const out = (ranges || []).map(r => {
    const copy = Object.assign({}, r);
    const key = getRangeMetaKey_(copy);
    const hasCloudGroup = typeof copy.group === 'string' && copy.group.trim() !== '';
    const hasCloudExcl = Array.isArray(copy.excludedIds) && copy.excludedIds.length > 0;
    const loc = localMap[key];

    if (hasCloudGroup || hasCloudExcl) {
      copy.group = String(copy.group || '').trim();
      copy.excludedIds = Array.isArray(copy.excludedIds) ? Array.from(new Set(copy.excludedIds.filter(Boolean))) : [];
      localMap[key] = { group: copy.group, excludedIds: copy.excludedIds };
      localDirty = true;
    } else if (loc) {
      copy.group = String(loc.group || '').trim();
      copy.excludedIds = Array.isArray(loc.excludedIds) ? Array.from(new Set(loc.excludedIds.filter(Boolean))) : [];
    } else {
      copy.group = String(copy.group || '').trim();
      copy.excludedIds = Array.isArray(copy.excludedIds) ? copy.excludedIds.filter(Boolean) : [];
    }
    return copy;
  });
  if (localDirty) saveLocalRangeMetaMap_(localMap);
  return out;
}

function getRangeTxKey(d) {
  if (!d) return '';
  if (d.txId && String(d.txId).trim()) return String(d.txId).trim();
  const amt = Number(d.amount || 0).toFixed(2);
  return `fb:${d.dateStr || ''}|${d.timeStr || ''}|${amt}|${d.category || ''}|${String(d.note || '').trim().slice(0, 24)}`;
}

function filterDataForRange(dataList, rangeObj) {
  if (!Array.isArray(dataList) || !rangeObj) return [];
  const start = rangeObj.startDate || rangeObj.start || '';
  const end = rangeObj.endDate || rangeObj.end || '';
  if (!start || !end) return [];
  const exclList = Array.isArray(rangeObj.excludedIds) ? rangeObj.excludedIds : [];
  const exclSet = exclList.length > 0 ? new Set(exclList) : null;
  return dataList.filter(d => {
    if (!d || d.dateStr < start || d.dateStr > end) return false;
    if (exclSet) {
      const k = getRangeTxKey(d);
      if (exclSet.has(k) || (d.txId && exclSet.has(String(d.txId)))) return false;
    }
    return true;
  });
}

function findActiveSavedRangeIndex_() {
  if (!activeRange || !Array.isArray(savedRanges) || savedRanges.length === 0) return -1;
  if (typeof activeRange.savedIdx === 'number' && activeRange.savedIdx >= 0 && savedRanges[activeRange.savedIdx]) {
    const cand = savedRanges[activeRange.savedIdx];
    if (cand.startDate === activeRange.start && cand.endDate === activeRange.end && cand.name === activeRange.name) {
      return activeRange.savedIdx;
    }
  }
  if (activeRange.sheetRow && activeRange.sheetRow > 0) {
    const byRow = savedRanges.findIndex(r => r.sheetRow === activeRange.sheetRow);
    if (byRow >= 0) return byRow;
  }
  return savedRanges.findIndex(r =>
    r.startDate === activeRange.start && r.endDate === activeRange.end && r.name === activeRange.name
  );
}

function formatRangeDateYmd_(d) {
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function computeRangeStats_(startDate, endDate, excludedIds) {
  const matched = filterDataForRange(allData || [], { startDate, endDate, excludedIds: excludedIds || [] });
  let total = 0;
  const catMap = {};
  matched.forEach(d => {
    const amt = Number(d.amount) || 0;
    total += amt;
    if (amt > 0) {
      const cat = d.category || '其他';
      catMap[cat] = (catMap[cat] || 0) + amt;
    }
  });
  const sD = parseLocalDate(startDate);
  const eD = parseLocalDate(endDate);
  const days = Math.max(1, Math.round((eD - sD) / 86400000) + 1);
  const dailyAvg = total / days;
  const grossPos = Object.values(catMap).reduce((s, v) => s + v, 0) || 1;
  const topCats = Object.keys(catMap)
    .map(cat => ({ cat, amount: catMap[cat], pct: Math.round((catMap[cat] / grossPos) * 100) }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 2);
  return { total, count: matched.length, days, dailyAvg, topCats };
}

function pickRangeGroupChip(inputId, groupText) {
  const inp = document.getElementById(inputId);
  if (!inp) return;
  inp.value = (inp.value.trim() === groupText) ? '' : groupText;
  const chipsContainerId = inputId === 'reGroupInput' ? 'reGroupChips' : 'rangeGroupChipsRow';
  renderRangeGroupChips_(chipsContainerId, inputId);
}

function syncRangeGroupInputChips(containerId, inputId) {
  renderRangeGroupChips_(containerId, inputId);
}

function renderRangeGroupChips_(containerId, inputId) {
  const box = document.getElementById(containerId);
  const inp = document.getElementById(inputId);
  if (!box) return;
  const curVal = inp ? inp.value.trim() : '';
  const defs = getRangeGroupDefs_();
  const chipsHtml = defs.map((def, idx) => {
    const isAct = curVal === def.name;
    return `<button type="button" class="range-group-chip${isAct ? ' active' : ''}" style="--rg-c:${escapeHtml(def.color)}" data-group-idx="${idx}" onclick="pickRangeGroupChip('${inputId}', this.dataset.groupVal)" data-group-val="${escapeHtml(def.name)}"><span class="rg-dot"></span>${escapeHtml(def.name)}</button>`;
  }).join('');
  const manageChipHtml = `<button type="button" class="range-group-chip rg-chip-edit" onclick="openRangeGroupManagerModal()">＋ 管理分類</button>`;
  box.innerHTML = chipsHtml + manageChipHtml;
}

function setRangeGroupFilter(groupVal) {
  activeRangeGroupFilter = groupVal || 'ALL';
  renderRangeTab();
}

// ==========================================
// 🎨 Apple 風格「管理區間分類」視窗（新增／改名／換色／移除）
// ==========================================
function openRangeGroupManagerModal() {
  const defs = getRangeGroupDefs_();
  rgmNewColor = pickNextAppleRangeColor_(defs);
  const inp = document.getElementById('rgmNewName');
  if (inp) inp.value = '';
  renderRangeGroupManagerModal_();
  const overlay = document.getElementById('rangeGroupMgrOverlay');
  if (overlay) overlay.classList.add('open');
}

function closeRangeGroupManagerModal() {
  const overlay = document.getElementById('rangeGroupMgrOverlay');
  if (overlay) overlay.classList.remove('open');
  renderRangeGroupChips_('rangeGroupChipsRow', 'rangeGroupInput');
  const reOverlay = document.getElementById('rangeEditorOverlay');
  if (reOverlay && reOverlay.classList.contains('open')) {
    renderRangeGroupChips_('reGroupChips', 'reGroupInput');
  }
}

function selectNewRangeGroupColor(hex) {
  if (!isValidHexColor_(hex)) return;
  rgmNewColor = hex;
  renderRangeGroupManagerModal_();
}

function renderSwatchRowHtml_(activeHex, onPickFnName, idxArg) {
  const normActive = String(activeHex || '').toUpperCase();
  const swatches = APPLE_RANGE_GROUP_PALETTE.map(hex => {
    const isAct = hex.toUpperCase() === normActive;
    const call = idxArg === null
      ? `${onPickFnName}('${hex}')`
      : `${onPickFnName}(${idxArg}, '${hex}')`;
    return `<button type="button" class="rgm-swatch${isAct ? ' active' : ''}" style="--sw-c:${hex}" onclick="${call}" aria-label="選擇顏色 ${hex}"></button>`;
  }).join('');
  const customCall = idxArg === null
    ? `${onPickFnName}(this.value)`
    : `${onPickFnName}(${idxArg}, this.value)`;
  const isCustom = !APPLE_RANGE_GROUP_PALETTE.some(h => h.toUpperCase() === normActive);
  const customStyle = isCustom ? ` style="background:${escapeHtml(activeHex)}; border-style:solid; border-color:${escapeHtml(activeHex)}; color:#fff;"` : '';
  return `${swatches}<label class="rgm-color-picker-wrap"${customStyle} title="自訂顏色">+<input type="color" value="${escapeHtml(isValidHexColor_(activeHex) ? activeHex : '#007AFF')}" onchange="${customCall}"></label>`;
}

function renderRangeGroupManagerModal_() {
  const newSwatchesEl = document.getElementById('rgmNewSwatches');
  const listEl = document.getElementById('rgmList');
  if (newSwatchesEl) {
    newSwatchesEl.innerHTML = renderSwatchRowHtml_(rgmNewColor, 'selectNewRangeGroupColor', null);
  }
  if (!listEl) return;

  const defs = getRangeGroupDefs_();
  if (defs.length === 0) {
    listEl.innerHTML = `<div style="text-align:center; padding:22px 10px; font-size:12.5px; color:var(--text-muted);">暫時未有分類，可以喺上方新增第一個分類</div>`;
    return;
  }

  listEl.innerHTML = defs.map((def, idx) => {
    const usedCnt = (savedRanges || []).filter(r => String(r.group || '').trim() === def.name).length;
    return `
      <div class="rgm-item" style="--rg-c:${escapeHtml(def.color)}">
        <div class="rgm-item-top">
          <span class="rg-dot"></span>
          <input type="text" class="rgm-item-name" value="${escapeHtml(def.name)}" onchange="renameRangeGroupDef(${idx}, this.value)" aria-label="分類名稱">
          <span class="rgm-item-cnt">${usedCnt} 個區間</span>
          <button type="button" class="rgm-del-btn" onclick="deleteRangeGroupDef(${idx})" title="移除分類" aria-label="移除分類">
            <svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
          </button>
        </div>
        <div class="rgm-swatch-row">${renderSwatchRowHtml_(def.color, 'updateRangeGroupColor', idx)}</div>
      </div>
    `;
  }).join('');
}

function addNewRangeGroupDef() {
  const inp = document.getElementById('rgmNewName');
  const name = (inp ? inp.value : '').trim();
  if (!name) {
    showToast('⚠️ 請輸入新分類名稱', 'warn');
    return;
  }
  const defs = getRangeGroupDefs_();
  if (defs.some(d => d.name === name)) {
    showToast(`⚠️ 分類「${name}」已經存在`, 'warn');
    return;
  }
  defs.push({ name, color: isValidHexColor_(rgmNewColor) ? rgmNewColor : pickNextAppleRangeColor_(defs) });
  saveRangeGroupDefs_(defs, true);
  if (inp) inp.value = '';
  rgmNewColor = pickNextAppleRangeColor_(defs);
  renderRangeGroupManagerModal_();
  renderRangeTab();
  const reOverlay = document.getElementById('rangeEditorOverlay');
  if (reOverlay && reOverlay.classList.contains('open')) {
    renderRangeGroupChips_('reGroupChips', 'reGroupInput');
  }
  showToast(`✅ 已新增分類「${name}」`, 'success');
}

function renameRangeGroupDef(idx, rawNewName) {
  const defs = getRangeGroupDefs_();
  const target = defs[idx];
  if (!target) return;
  const oldName = target.name;
  const newName = String(rawNewName || '').trim();
  if (!newName) {
    showToast('⚠️ 分類名稱不可留空', 'warn');
    renderRangeGroupManagerModal_();
    return;
  }
  if (newName === oldName) return;
  if (defs.some((d, i) => i !== idx && d.name === newName)) {
    showToast(`⚠️ 分類「${newName}」已經存在`, 'warn');
    renderRangeGroupManagerModal_();
    return;
  }

  defs[idx] = { name: newName, color: target.color };

  // 同步更新所有使用舊分類名稱嘅已儲存區間同當前篩選狀態
  let affected = 0;
  (savedRanges || []).forEach(r => {
    if (String(r.group || '').trim() === oldName) {
      r.group = newName;
      saveLocalRangeMetaEntry_(r);
      affected++;
      if (typeof enqueueBgSync === 'function') {
        enqueueBgSync({
          type: 'updateRange',
          payload: {
            sheetRow: r.sheetRow,
            name: r.name,
            startDate: r.startDate,
            endDate: r.endDate,
            group: r.group,
            excludedIds: Array.isArray(r.excludedIds) ? r.excludedIds : []
          }
        });
      }
    }
  });
  if (activeRange && String(activeRange.group || '').trim() === oldName) {
    activeRange.group = newName;
  }
  if (activeRangeGroupFilter === oldName) {
    activeRangeGroupFilter = newName;
  }
  const builderInp = document.getElementById('rangeGroupInput');
  if (builderInp && builderInp.value.trim() === oldName) builderInp.value = newName;
  const reInp = document.getElementById('reGroupInput');
  if (reInp && reInp.value.trim() === oldName) reInp.value = newName;

  saveRangeGroupDefs_(defs, true);
  renderRangeGroupManagerModal_();
  renderRangeTab();
  if (isRangeMode) updateDashboard();
  showToast(affected > 0 ? `✅ 已改名為「${newName}」並同步 ${affected} 個區間` : `✅ 已改名為「${newName}」`, 'success');
}

function updateRangeGroupColor(idx, hex) {
  if (!isValidHexColor_(hex)) return;
  const defs = getRangeGroupDefs_();
  if (!defs[idx]) return;
  defs[idx] = { name: defs[idx].name, color: hex };
  saveRangeGroupDefs_(defs, true);
  renderRangeGroupManagerModal_();
  renderRangeTab();
  const reOverlay = document.getElementById('rangeEditorOverlay');
  if (reOverlay && reOverlay.classList.contains('open')) {
    renderRangeGroupChips_('reGroupChips', 'reGroupInput');
  }
  if (isRangeMode) updateDashboard();
}

async function deleteRangeGroupDef(idx) {
  const defs = getRangeGroupDefs_();
  const target = defs[idx];
  if (!target) return;
  const usedCnt = (savedRanges || []).filter(r => String(r.group || '').trim() === target.name).length;
  const confirmed = await showIosConfirm({
    title: `移除分類「${target.name}」？`,
    message: usedCnt > 0
      ? `會有 ${usedCnt} 個區間轉為「未分類」，原本嘅區間同帳單全部保留。`
      : '只會移除此分類標籤，唔會影響任何帳單。',
    cancelText: '取消',
    confirmText: '移除',
    destructive: true
  });
  if (!confirmed) return;

  const delName = target.name;
  defs.splice(idx, 1);

  (savedRanges || []).forEach(r => {
    if (String(r.group || '').trim() === delName) {
      r.group = '';
      saveLocalRangeMetaEntry_(r);
      if (typeof enqueueBgSync === 'function') {
        enqueueBgSync({
          type: 'updateRange',
          payload: {
            sheetRow: r.sheetRow,
            name: r.name,
            startDate: r.startDate,
            endDate: r.endDate,
            group: '',
            excludedIds: Array.isArray(r.excludedIds) ? r.excludedIds : []
          }
        });
      }
    }
  });
  if (activeRange && String(activeRange.group || '').trim() === delName) {
    activeRange.group = '';
  }
  if (activeRangeGroupFilter === delName) {
    activeRangeGroupFilter = 'ALL';
  }
  const builderInp = document.getElementById('rangeGroupInput');
  if (builderInp && builderInp.value.trim() === delName) builderInp.value = '';
  const reInp = document.getElementById('reGroupInput');
  if (reInp && reInp.value.trim() === delName) reInp.value = '';

  saveRangeGroupDefs_(defs, true);
  renderRangeGroupManagerModal_();
  renderRangeTab();
  if (isRangeMode) updateDashboard();
  showToast(`✅ 已移除分類「${delName}」`, 'success');
}

function initRangeTab() {
  const startEl = document.getElementById('startDateInput');
  const endEl = document.getElementById('endDateInput');
  const noteEl = document.getElementById('rangeNoteInput');
  if (isRangeMode && activeRange && activeRange.start && activeRange.end) {
    if (startEl) startEl.value = activeRange.start;
    if (endEl) endEl.value = activeRange.end;
    if (noteEl && !noteEl.value.trim()) noteEl.value = activeRange.name || '';
  } else if (startEl && endEl && (!startEl.value || !endEl.value)) {
    const now = new Date();
    const s = new Date(now);
    s.setDate(now.getDate() - 6);
    startEl.value = formatRangeDateYmd_(s);
    endEl.value = formatRangeDateYmd_(now);
  }
  renderRangeTab();
}

function updateRangeTabLivePreview() {
  const startEl = document.getElementById('startDateInput');
  const endEl = document.getElementById('endDateInput');
  const totalEl = document.getElementById('rlpTotal');
  const metaEl = document.getElementById('rlpMeta');
  if (!startEl || !endEl || !totalEl || !metaEl) return;

  const s = startEl.value;
  const e = endEl.value;
  if (!s || !e) {
    totalEl.innerText = 'HK$ 0.0';
    metaEl.innerText = '請選擇開始及結束日期';
    return;
  }
  if (s > e) {
    totalEl.innerText = '—';
    metaEl.innerText = '⚠️ 開始日期不可遲於結束日期';
    return;
  }

  const st = computeRangeStats_(s, e, []);
  const masked = (typeof isPrivacyMasked === 'function' && isPrivacyMasked());
  const fmtAmt = n => Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  totalEl.innerText = masked
    ? 'HK$••••'
    : (st.total < 0 ? `+HK$ ${fmtAmt(st.total)}` : `HK$ ${fmtAmt(st.total)}`);

  const avgText = masked ? '$•••/日' : `$${fmtAmt(st.dailyAvg)}/日`;
  const topText = st.topCats.length > 0 ? ` · 最高：${st.topCats[0].cat} ${st.topCats[0].pct}%` : '';
  metaEl.innerText = `共 ${st.days} 日 · 日均 ${avgText} · ${st.count} 筆${topText}`;
}

let currentRangeTabCards = [];

function openRangeCardByIdx(cardIdx) {
  const c = currentRangeTabCards[cardIdx];
  if (!c) return;
  applyRangeAndOpenOverview(c.startDate, c.endDate, c.name, c.sheetRow, c.origIdx);
}

function exportRangeCardByIdx(cardIdx) {
  const c = currentRangeTabCards[cardIdx];
  if (!c) return;
  if (typeof exportRangeCardToPng === 'function') {
    exportRangeCardToPng(c.startDate, c.endDate, c.name, c.origIdx);
  }
}

function renderRangeTab() {
  updateRangeTabLivePreview();
  renderRangeGroupChips_('rangeGroupChipsRow', 'rangeGroupInput');

  const listEl = document.getElementById('rangeSummaryCardsList');
  const countEl = document.getElementById('rangeSummaryCount');
  const filterBarEl = document.getElementById('rangeGroupFilterBar');
  const rollupEl = document.getElementById('rangeGroupRollup');
  if (!listEl) return;

  const masked = (typeof isPrivacyMasked === 'function' && isPrivacyMasked());
  const fmtAmt = n => Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  let allSavedCards = [];
  if (savedRanges && savedRanges.length > 0) {
    allSavedCards = savedRanges.map((r, origIdx) => ({
      name: r.name,
      startDate: r.startDate,
      endDate: r.endDate,
      group: String(r.group || '').trim(),
      excludedIds: Array.isArray(r.excludedIds) ? r.excludedIds : [],
      sheetRow: r.sheetRow,
      origIdx,
      isDynamic: false
    })).sort((a, b) => String(b.endDate || '').localeCompare(String(a.endDate || '')));
  }

  // 🏷️ 分類篩選列 + 群組累計摘要（Apple 系統色系）
  const uniqueGroups = [];
  let hasUngrouped = false;
  allSavedCards.forEach(c => {
    if (c.group) {
      if (!uniqueGroups.includes(c.group)) uniqueGroups.push(c.group);
    } else {
      hasUngrouped = true;
    }
  });

  if (activeRangeGroupFilter !== 'ALL' && activeRangeGroupFilter !== '__UNGROUPED__' && !uniqueGroups.includes(activeRangeGroupFilter)) {
    activeRangeGroupFilter = 'ALL';
  }

  if (filterBarEl) {
    if (uniqueGroups.length > 0) {
      let pillsHtml = `<button type="button" class="rg-filter-pill${activeRangeGroupFilter === 'ALL' ? ' active' : ''}" onclick="setRangeGroupFilter('ALL')">全部 (${allSavedCards.length})</button>`;
      uniqueGroups.forEach(g => {
        const cnt = allSavedCards.filter(c => c.group === g).length;
        const gColor = getRangeGroupColor(g);
        pillsHtml += `<button type="button" class="rg-filter-pill${activeRangeGroupFilter === g ? ' active' : ''}" style="--rg-c:${escapeHtml(gColor)}" data-group-val="${escapeHtml(g)}" onclick="setRangeGroupFilter(this.dataset.groupVal)"><span class="rg-dot"></span>${escapeHtml(g)} (${cnt})</button>`;
      });
      if (hasUngrouped) {
        const uCnt = allSavedCards.filter(c => !c.group).length;
        pillsHtml += `<button type="button" class="rg-filter-pill${activeRangeGroupFilter === '__UNGROUPED__' ? ' active' : ''}" onclick="setRangeGroupFilter('__UNGROUPED__')">未分類 (${uCnt})</button>`;
      }
      filterBarEl.innerHTML = pillsHtml;
      filterBarEl.classList.add('show');
    } else {
      filterBarEl.innerHTML = '';
      filterBarEl.classList.remove('show');
    }
  }

  let cards = [];
  if (allSavedCards.length > 0) {
    if (activeRangeGroupFilter === 'ALL') cards = allSavedCards;
    else if (activeRangeGroupFilter === '__UNGROUPED__') cards = allSavedCards.filter(c => !c.group);
    else cards = allSavedCards.filter(c => c.group === activeRangeGroupFilter);

    if (countEl) {
      countEl.innerText = activeRangeGroupFilter === 'ALL'
        ? `共 ${cards.length} 個已儲存區間`
        : `顯示 ${cards.length} / ${allSavedCards.length} 個區間`;
    }
  } else {
    const now = new Date();
    const d7 = new Date(now); d7.setDate(now.getDate() - 6);
    const d30 = new Date(now); d30.setDate(now.getDate() - 29);
    const todayStr = formatRangeDateYmd_(now);
    cards = [
      { name: '最近 7 日', startDate: formatRangeDateYmd_(d7), endDate: todayStr, group: '', excludedIds: [], sheetRow: null, origIdx: -1, isDynamic: true },
      { name: '最近 30 日', startDate: formatRangeDateYmd_(d30), endDate: todayStr, group: '', excludedIds: [], sheetRow: null, origIdx: -1, isDynamic: true }
    ];
    if (countEl) countEl.innerText = '快速近期摘要（儲存區間後可自由分類及剔除無關帳單）';
  }

  // 📊 當揀咗特定分類標籤，顯示整個分類嘅彩色累計總覽！
  if (rollupEl) {
    if (activeRangeGroupFilter !== 'ALL' && cards.length > 0 && !cards[0].isDynamic) {
      let grpTotal = 0;
      let grpTxCount = 0;
      let grpDays = 0;
      cards.forEach(c => {
        const st = computeRangeStats_(c.startDate, c.endDate, c.excludedIds);
        grpTotal += st.total;
        grpTxCount += st.count;
        grpDays += st.days;
      });
      const isNamedGroup = activeRangeGroupFilter !== '__UNGROUPED__';
      const grpLabel = isNamedGroup ? activeRangeGroupFilter : '未分類區間';
      if (isNamedGroup) {
        rollupEl.style.setProperty('--rg-c', getRangeGroupColor(activeRangeGroupFilter));
      } else {
        rollupEl.style.removeProperty('--rg-c');
      }
      const grpTotalStr = masked
        ? 'HK$••••'
        : (grpTotal < 0 ? `+HK$ ${fmtAmt(grpTotal)}` : `HK$ ${fmtAmt(grpTotal)}`);
      rollupEl.innerHTML = `
        <div class="rgr-left">
          <span class="rgr-title">${isNamedGroup ? '<span class="rg-dot"></span>' : ''}${escapeHtml(grpLabel)} 累計總覽</span>
          <span class="rgr-sub">共 ${cards.length} 個區間 · 合計 ${grpDays} 日 · ${grpTxCount} 筆消費</span>
        </div>
        <div class="rgr-total">${grpTotalStr}</div>
      `;
      rollupEl.classList.add('show');
    } else {
      rollupEl.innerHTML = '';
      rollupEl.style.removeProperty('--rg-c');
      rollupEl.classList.remove('show');
    }
  }

  currentRangeTabCards = cards;

  listEl.innerHTML = cards.map((c, cardIdx) => {
    const st = computeRangeStats_(c.startDate, c.endDate, c.excludedIds);
    const isAct = Boolean(isRangeMode && activeRange && activeRange.start === c.startDate && activeRange.end === c.endDate && activeRange.name === c.name);
    const exclCnt = Array.isArray(c.excludedIds) ? c.excludedIds.length : 0;
    const gColor = c.group ? getRangeGroupColor(c.group) : '';
    const amtStr = masked
      ? 'HK$••••'
      : (st.total < 0 ? `+HK$ ${fmtAmt(st.total)}` : `HK$ ${fmtAmt(st.total)}`);
    const avgStr = masked ? '$•••/日' : `$${fmtAmt(st.dailyAvg)}/日`;
    const catPills = st.topCats.length > 0
      ? st.topCats.map(tc => `<span class="rsc-cat-pill">${escapeHtml(tc.cat)} ${tc.pct}%</span>`).join('')
      : `<span class="rsc-cat-pill">暫無消費紀錄</span>`;

    return `
      <div class="range-summary-card${isAct ? ' is-active-range' : ''}${c.group ? ' has-group' : ''}"${c.group ? ` style="--rg-c:${escapeHtml(gColor)}"` : ''}>
        <div class="rsc-main" onclick="openRangeCardByIdx(${cardIdx})">
          <div class="rsc-left">
            <div class="rsc-title-row">
              <span class="rsc-title">${escapeHtml(c.name)}</span>
              ${c.group ? `<span class="rsc-group-badge" style="--rg-c:${escapeHtml(gColor)}"><span class="rg-dot"></span>${escapeHtml(c.group)}</span>` : ''}
              ${isAct ? '<span class="rsc-tag">檢視中</span>' : (c.isDynamic ? '<span class="rsc-tag">近期速覽</span>' : '')}
              ${exclCnt > 0 ? `<span class="rsc-excl-badge">已剔除 ${exclCnt} 筆</span>` : ''}
            </div>
            <div class="rsc-dates">${escapeHtml(c.startDate)} ~ ${escapeHtml(c.endDate)} · ${st.days} 日</div>
            <div class="rsc-cats">${catPills}</div>
          </div>
          <div class="rsc-right">
            <div class="rsc-amount">${amtStr}</div>
            <div class="rsc-sub">${avgStr} · ${st.count} 筆</div>
          </div>
        </div>
        <div class="rsc-footer">
          <button type="button" class="rsc-foot-btn primary" onclick="openRangeCardByIdx(${cardIdx})">
            <svg viewBox="0 0 24 24"><path d="M21 12A9 9 0 1 1 12 3v9z"/><path d="M15.5 3.6A9 9 0 0 1 20.4 8.5H15.5z"/></svg>
            <span>查看</span>
          </button>
          ${!c.isDynamic ? `
          <button type="button" class="rsc-foot-btn" onclick="openRangeEditorModal(${c.origIdx})">
            <svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
            <span>編輯 / 剔單</span>
          </button>` : ''}
          <button type="button" class="rsc-foot-btn" onclick="exportRangeCardByIdx(${cardIdx})">
            <svg viewBox="0 0 24 24"><path d="M12 3v12"/><polyline points="8 7 12 3 16 7"/><path d="M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/></svg>
            <span>PNG</span>
          </button>
          ${!c.isDynamic ? `
          <button type="button" class="rsc-foot-btn danger" onclick="deleteSavedRangeByIndex(${c.origIdx})">
            <svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
            <span>刪除</span>
          </button>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

function applyRangeAndOpenOverview(start, end, name, sheetRow, savedIdx) {
  if (!start || !end) {
    showToast('⚠️ 請先選擇開始及結束日期', 'warn');
    return;
  }
  if (start > end) {
    showToast('⚠️ 開始日期不可遲於結束日期', 'warn');
    return;
  }
  const finalName = (name && String(name).trim()) ? String(name).trim() : `${start} ~ ${end}`;
  const validIdx = (typeof savedIdx === 'number' && savedIdx >= 0 && savedRanges[savedIdx]) ? savedIdx : -1;
  const savedObj = validIdx >= 0 ? savedRanges[validIdx] : null;
  isRangeMode = true;
  activeRange = {
    start,
    end,
    name: finalName,
    sheetRow: sheetRow || (savedObj ? savedObj.sheetRow : null),
    savedIdx: validIdx,
    group: savedObj ? (savedObj.group || '') : '',
    excludedIds: savedObj && Array.isArray(savedObj.excludedIds) ? savedObj.excludedIds.slice() : []
  };
  selectedDay = null;
  selectedFilterValue = null;
  selectedWeekdayFilter = null;
  activeStatMode = 'monthly';
  if (typeof switchBottomTab === 'function') {
    switchBottomTab('overview');
  }
  updateDashboard();
  showToast(`📅 已切換至「${finalName}」`, 'success');
}

function applyCurrentRangeAndView() {
  const start = document.getElementById('startDateInput')?.value || '';
  const end = document.getElementById('endDateInput')?.value || '';
  const note = (document.getElementById('rangeNoteInput')?.value || '').trim();
  const label = note || (start && end ? `${start} ~ ${end}` : '自訂區間');
  applyRangeAndOpenOverview(start, end, label, null, -1);
}

function exitRangeModeToMonth() {
  isRangeMode = false;
  activeRange = null;
  selectedDay = null;
  selectedFilterValue = null;
  selectedWeekdayFilter = null;
  activeStatMode = 'monthly';
  updateDashboard();
  showToast('📅 已返回月份檢視', 'success');
}

// ==========================================
// ✏️ 編輯已儲存區間：分類標籤 + 剔除／恢復區間內無關帳單
// ==========================================
let rangeEditorTxKeys = [];

function openRangeEditorModal(savedIdx) {
  const range = savedRanges[savedIdx];
  if (!range) return;
  rangeEditorState = {
    savedIdx,
    excludedSet: new Set(Array.isArray(range.excludedIds) ? range.excludedIds : [])
  };
  const nameEl = document.getElementById('reNameInput');
  const groupEl = document.getElementById('reGroupInput');
  if (nameEl) nameEl.value = range.name || '';
  if (groupEl) groupEl.value = range.group || '';
  renderRangeGroupChips_('reGroupChips', 'reGroupInput');
  renderRangeEditorTxList_();

  const overlay = document.getElementById('rangeEditorOverlay');
  if (overlay) overlay.classList.add('open');
}

function openActiveRangeEditor() {
  const idx = findActiveSavedRangeIndex_();
  if (idx < 0) {
    showToast('💡 請先於「自訂區間」儲存此區間，即可編輯分類同剔除無關帳單', 'warn');
    return;
  }
  openRangeEditorModal(idx);
}

function closeRangeEditorModal() {
  const overlay = document.getElementById('rangeEditorOverlay');
  if (overlay) overlay.classList.remove('open');
}

function renderRangeEditorTxList_() {
  const range = savedRanges[rangeEditorState.savedIdx];
  const listEl = document.getElementById('reTxList');
  const metaEl = document.getElementById('reLiveMeta');
  const totalEl = document.getElementById('reLiveTotal');
  const restoreBtn = document.getElementById('reRestoreAllBtn');
  if (!range || !listEl) return;

  const rawMatched = (allData || [])
    .filter(d => d.dateStr >= range.startDate && d.dateStr <= range.endDate)
    .sort((a, b) => (b.dateStr + ' ' + (b.timeStr || '')).localeCompare(a.dateStr + ' ' + (a.timeStr || '')));

  let includedCount = 0;
  let excludedCount = 0;
  let includedTotal = 0;
  rangeEditorTxKeys = [];

  const masked = (typeof isPrivacyMasked === 'function' && isPrivacyMasked());
  const fmtAmt = n => Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  if (rawMatched.length === 0) {
    listEl.innerHTML = `<div style="text-align:center; padding:22px 10px; font-size:12.5px; color:var(--text-muted);">呢段日期暫無消費紀錄</div>`;
  } else {
    listEl.innerHTML = rawMatched.map((d, rowIdx) => {
      const txKey = getRangeTxKey(d);
      rangeEditorTxKeys.push(txKey);
      const isExcl = rangeEditorState.excludedSet.has(txKey) || (d.txId && rangeEditorState.excludedSet.has(String(d.txId)));
      const amt = Number(d.amount) || 0;
      if (isExcl) {
        excludedCount++;
      } else {
        includedCount++;
        includedTotal += amt;
      }
      const title = (d.note && String(d.note).trim()) ? d.note : (d.category || '未分類');
      const amtText = masked ? '$••••' : (amt < 0 ? `+$${fmtAmt(amt)}` : `$${fmtAmt(amt)}`);
      return `
        <div class="re-tx-row${isExcl ? ' is-excluded' : ''}" onclick="toggleRangeEditorTx(${rowIdx})">
          <span class="re-tx-check">${isExcl ? '' : '✓'}</span>
          <div class="re-tx-mid">
            <div class="re-tx-name">${escapeHtml(title)}</div>
            <div class="re-tx-sub">${escapeHtml(d.dateStr)} ${escapeHtml(d.timeStr || '')} · ${escapeHtml(d.category || '其他')} · ${escapeHtml(d.payment || '')}</div>
          </div>
          <div class="re-tx-amt">${amtText}</div>
        </div>
      `;
    }).join('');
  }

  if (metaEl) {
    metaEl.innerText = excludedCount > 0
      ? `計入 ${includedCount} 筆 · 已剔除 ${excludedCount} 筆`
      : `共 ${includedCount} 筆全部計入`;
  }
  if (totalEl) {
    totalEl.innerText = masked
      ? 'HK$••••'
      : (includedTotal < 0 ? `+HK$ ${fmtAmt(includedTotal)}` : `HK$ ${fmtAmt(includedTotal)}`);
  }
  if (restoreBtn) {
    restoreBtn.style.display = excludedCount > 0 ? 'inline-block' : 'none';
  }
}

function toggleRangeEditorTx(rowIdx) {
  const key = rangeEditorTxKeys[rowIdx];
  if (!key) return;
  if (rangeEditorState.excludedSet.has(key)) {
    rangeEditorState.excludedSet.delete(key);
  } else {
    rangeEditorState.excludedSet.add(key);
  }
  renderRangeEditorTxList_();
}

function restoreAllRangeEditorTxs() {
  rangeEditorState.excludedSet.clear();
  renderRangeEditorTxList_();
}

function saveRangeEditorChanges() {
  const idx = rangeEditorState.savedIdx;
  const range = savedRanges[idx];
  if (!range) return;

  const newName = (document.getElementById('reNameInput')?.value || '').trim() || range.name;
  const newGroup = (document.getElementById('reGroupInput')?.value || '').trim();
  const newExcluded = Array.from(rangeEditorState.excludedSet);
  const oldKey = getRangeMetaKey_(range);

  const wasActive = Boolean(isRangeMode && activeRange && findActiveSavedRangeIndex_() === idx);

  range.name = newName;
  range.group = newGroup;
  range.excludedIds = newExcluded;
  if (newGroup) ensureRangeGroupRegistered_(newGroup);
  saveLocalRangeMetaEntry_(range, oldKey);

  if (wasActive && activeRange) {
    activeRange.name = newName;
    activeRange.group = newGroup;
    activeRange.excludedIds = newExcluded.slice();
    activeRange.savedIdx = idx;
  }

  saveDashboardCache({ expenses: allData, ranges: savedRanges, config: configData, pending: pendingList, recurring: recurringList });
  initSelectors();
  renderRangeTab();
  if (wasActive) updateDashboard();
  closeRangeEditorModal();

  enqueueBgSync({
    type: 'updateRange',
    payload: {
      sheetRow: range.sheetRow,
      name: range.name,
      startDate: range.startDate,
      endDate: range.endDate,
      group: range.group,
      excludedIds: range.excludedIds
    }
  });
  showToast('✅ 已更新區間！背景同步中，可直接關閉', 'success');
}

function excludeTxFromActiveRange(rowIndex, txId) {
  if (!isRangeMode || !activeRange) return;
  const item = (txId && allData.find(d => d.txId === txId))
    || allData.find(d => d.rowIndex === rowIndex);
  if (!item) return;

  const key = getRangeTxKey(item);
  if (!Array.isArray(activeRange.excludedIds)) activeRange.excludedIds = [];
  if (!activeRange.excludedIds.includes(key)) {
    activeRange.excludedIds.push(key);
  }

  const savedIdx = findActiveSavedRangeIndex_();
  if (savedIdx >= 0 && savedRanges[savedIdx]) {
    const r = savedRanges[savedIdx];
    r.excludedIds = activeRange.excludedIds.slice();
    saveLocalRangeMetaEntry_(r);
    saveDashboardCache({ expenses: allData, ranges: savedRanges, config: configData, pending: pendingList, recurring: recurringList });
    enqueueBgSync({
      type: 'updateRange',
      payload: {
        sheetRow: r.sheetRow,
        name: r.name,
        startDate: r.startDate,
        endDate: r.endDate,
        group: r.group || '',
        excludedIds: r.excludedIds
      }
    });
  }

  updateDashboard();
  const rangeSec = document.getElementById('rangeSection');
  if (rangeSec && rangeSec.classList.contains('active')) renderRangeTab();
  showToast(`✅ 已從「${activeRange.name}」剔除此帳單（點「編輯 / 剔單」可隨時恢復）`, 'success');
}


function handleSaveDateRange() {
  const nameInput = document.getElementById('rangeNoteInput');
  const groupInput = document.getElementById('rangeGroupInput');
  const name = nameInput ? nameInput.value.trim() : '';
  const group = groupInput ? groupInput.value.trim() : '';
  const startDate = document.getElementById('startDateInput')?.value || '';
  const endDate = document.getElementById('endDateInput')?.value || '';
  if (!name || !startDate || !endDate) {
    showToast('⚠️ 請輸入區間名稱及起止日期', 'warn');
    return;
  }
  if (startDate > endDate) {
    showToast('⚠️ 開始日期不可遲於結束日期', 'warn');
    return;
  }

  // ⚡ 樂觀即時寫入本地清單 + 排入持久化 Outbox
  const tempRow = -Date.now();
  const newRange = { sheetRow: tempRow, name, startDate, endDate, group, excludedIds: [] };
  savedRanges.push(newRange);
  if (group) ensureRangeGroupRegistered_(group);
  saveLocalRangeMetaEntry_(newRange);
  if (nameInput) nameInput.value = '';
  if (groupInput) groupInput.value = '';
  saveDashboardCache({ expenses: allData, ranges: savedRanges, config: configData, pending: pendingList, recurring: recurringList });
  initSelectors();
  renderRangeTab();
  showToast('✅ 已儲存日期區間！背景同步中，可直接關閉', 'success');

  enqueueBgSync({ type: 'saveRange', payload: { name, startDate, endDate, group, excludedIds: [] } });
}


async function deleteSavedRangeByIndex(numIdx) {
  const range = savedRanges[numIdx];
  if (!range) return;
  const confirmed = await showIosConfirm({
    title: '確定刪除此日期區間？',
    message: `${range.name}\n（${range.startDate} ~ ${range.endDate}）`,
    cancelText: '取消',
    confirmText: '刪除',
    destructive: true
  });
  if (!confirmed) return;

  // ⚡ 樂觀即時從畫面移除 + 排入持久化 Outbox
  const delKey = getRangeMetaKey_(range);
  const localMap = loadLocalRangeMetaMap_();
  if (localMap[delKey]) {
    delete localMap[delKey];
    saveLocalRangeMetaMap_(localMap);
  }
  savedRanges.splice(numIdx, 1);
  if (range.sheetRow && range.sheetRow > 0) {
    savedRanges.forEach(r => {
      if (r.sheetRow && r.sheetRow > range.sheetRow) r.sheetRow -= 1;
    });
  }
  if (isRangeMode && activeRange && activeRange.start === range.startDate && activeRange.end === range.endDate && activeRange.name === range.name) {
    isRangeMode = false;
    activeRange = null;
  }
  saveDashboardCache({ expenses: allData, ranges: savedRanges, config: configData, pending: pendingList, recurring: recurringList });
  initSelectors();
  renderRangeTab();
  updateDashboard();
  showToast('✅ 已刪除日期區間', 'success');

  if (range.sheetRow && range.sheetRow > 0) {
    enqueueBgSync({ type: 'deleteRange', payload: range.sheetRow });
  }
}

async function handleDeleteDateRange() {
  const sel = document.getElementById('savedRangeSelect');
  if (!sel || sel.value === "") {
    showToast('⚠️ 請先選擇要刪除的已儲存區間', 'warn');
    return;
  }
  await deleteSavedRangeByIndex(parseInt(sel.value, 10));
}


function resetFilter() {
  selectedFilterValue = null;
  selectedWeekdayFilter = null;
  updateDashboard();
}


function cycleMainChartType() {
  selectedFilterValue = null;
  selectedWeekdayFilter = null;
  
  // 按照你的要求重新排列順序：pie -> bar -> sunsat -> payment -> currency -> pie
  if (currentMainChartMode === 'pie') {
    currentMainChartMode = 'bar';
  } else if (currentMainChartMode === 'bar') {
    currentMainChartMode = 'sunsat';
  } else if (currentMainChartMode === 'sunsat') {
    currentMainChartMode = 'payment';
  } else if (currentMainChartMode === 'payment') {
    currentMainChartMode = 'currency';
  } else {
    currentMainChartMode = 'pie';
  }
  
  updateDashboard();
}


function handleStatClick(mode) {
  activeStatMode = mode;
  selectedDay = null;
  selectedFilterValue = null;
  selectedWeekdayFilter = null;
  updateDashboard();
}


let lastTxListSourceData = [];
function renderTransactionListOnly() {
  let displayData = Array.isArray(lastTxListSourceData) ? lastTxListSourceData : [];

  // 🔍 關鍵字搜尋過濾（只局部重繪明細列表，唔觸發日曆同圖表重繪！）
  if (txSearchQuery) {
    const q = txSearchQuery.toLowerCase();
    const searchPool = txSearchAllMonths ? allData : displayData;
    displayData = searchPool.filter(d =>
      (d.note || '').toLowerCase().includes(q) ||
      (d.category || '').toLowerCase().includes(q) ||
      (d.payment || '').toLowerCase().includes(q) ||
      (d.cardName || '').toLowerCase().includes(q) ||
      (d.currency || '').toLowerCase().includes(q) ||
      (d.dateStr || '').toLowerCase().includes(q) ||
      String(d.amount).includes(q) ||
      String(d.origAmount).includes(q)
    );
  } else {
    displayData = displayData.slice();
  }


  const sortMode = document.getElementById('txSortSelect').value;
  displayData.sort((a, b) => {
    if (sortMode === 'date-desc') return (b.dateStr + b.timeStr).localeCompare(a.dateStr + a.timeStr);
    if (sortMode === 'date-asc') return (a.dateStr + a.timeStr).localeCompare(b.dateStr + b.timeStr);
    if (sortMode === 'amount-desc') return b.amount - a.amount;
    if (sortMode === 'amount-asc') return a.amount - b.amount;
    return 0;
  });


  const limitVal = document.getElementById('txLimitSelect').value;
  let renderData = displayData;
  if (limitVal !== 'ALL' && displayData.length > parseInt(limitVal)) {
    renderData = displayData.slice(0, parseInt(limitVal));
  }


  const detailList = document.getElementById('detailList');
  const totalAmt = displayData.reduce((sum, d) => sum + d.amount, 0);
  const listTitleEl = document.getElementById('detailListTitle');
  if (listTitleEl) {
    listTitleEl.innerHTML = txSearchQuery
      ? `<svg class="sf-ico" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7.5"/><line x1="20.5" y1="20.5" x2="16.4" y2="16.4"/></svg><span>搜尋結果</span><span class="tx-count-pill">${displayData.length} 筆</span>`
      : `<svg class="sf-ico" viewBox="0 0 24 24"><line x1="8" y1="6" x2="20" y2="6"/><line x1="8" y1="12" x2="20" y2="12"/><line x1="8" y1="18" x2="20" y2="18"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg><span>消費明細</span><span class="tx-count-pill">${displayData.length} 筆</span>`;
  }
  const detailTotalEl = document.getElementById('detailTotalAmount');
  if (detailTotalEl) {
    const isFilteredSub = Boolean(txSearchQuery || selectedDay !== null || selectedFilterValue || selectedWeekdayFilter !== null);
    if (isFilteredSub) {
      detailTotalEl.innerText = totalAmt < 0
        ? `+$${Math.abs(totalAmt).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`
        : `$${totalAmt.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;
      detailTotalEl.style.display = '';
    } else {
      detailTotalEl.style.display = 'none';
    }
  }

  if (renderData.length === 0) {
    detailList.innerHTML = `<div class="tx-empty-state">暫無符合條件嘅記錄</div>`;
    return;
  }

  const isDateSorted = (sortMode === 'date-desc' || sortMode === 'date-asc');
  const weekdayZh = ['日', '一', '二', '三', '四', '五', '六'];
  const nowDate = new Date();
  const pad2 = n => String(n).padStart(2, '0');
  const todayIso = `${nowDate.getFullYear()}-${pad2(nowDate.getMonth() + 1)}-${pad2(nowDate.getDate())}`;
  const yestDate = new Date(nowDate.getTime() - 86400000);
  const yesterdayIso = `${yestDate.getFullYear()}-${pad2(yestDate.getMonth() + 1)}-${pad2(yestDate.getDate())}`;

  const formatCurrencyPill = (curr, origAbs, isRefund) => {
    const symMap = { JPY: '¥', CNY: '¥', USD: 'US$', EUR: '€', GBP: '£', TWD: 'NT$', KRW: '₩' };
    const sym = symMap[curr] || (curr + ' ');
    const formatted = Number(origAbs).toLocaleString('en-US', {
      minimumFractionDigits: (curr === 'JPY' || curr === 'KRW') ? 0 : 1,
      maximumFractionDigits: (curr === 'JPY' || curr === 'KRW') ? 0 : 1
    });
    return `${isRefund ? '+' : ''}${sym}${formatted}`;
  };

  const renderTxRowHtml = (item) => {
    const catInfo = getCategoryInfo(item.category);
    const isRefund = item.amount < 0;
    const absHkdNum = Math.abs(item.amount);
    const absHkdStr = absHkdNum.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const absOrigNum = Math.abs(item.origAmount);
    const isForeign = item.currency && item.currency !== 'HKD';
    const foreignPill = isForeign ? formatCurrencyPill(item.currency, absOrigNum, isRefund) : '';

    const timeLabel = isDateSorted
      ? (item.timeStr || '')
      : `${txSearchAllMonths && txSearchQuery ? item.dateStr : item.dateStr.slice(5)}${item.timeStr ? ' ' + item.timeStr : ''}`;

    const hasNote = !!(item.note && String(item.note).trim());
    const hasCard = !!(item.cardName && String(item.cardName).trim());
    const primaryTitle = hasNote ? escapeHtml(String(item.note).trim()) : escapeHtml(item.category);
    const metaParts = [];
    if (hasNote) metaParts.push(escapeHtml(item.category));
    if (item.payment) {
      metaParts.push(hasCard ? `${escapeHtml(item.payment)}<span class="tx-card-pill">${escapeHtml(String(item.cardName).trim())}</span>` : escapeHtml(item.payment));
    }
    if (timeLabel) metaParts.push(escapeHtml(timeLabel));
    const metaLine = metaParts.join(' · ');

    const drawerMetaLines = [];
    if (hasCard) {
      drawerMetaLines.push(`<div>發卡銀行：<strong>${escapeHtml(String(item.cardName).trim())}</strong></div>`);
    }
    if (isForeign) {
      drawerMetaLines.push(`<div>外幣原額：<strong>${escapeHtml(item.currency)} ${absOrigNum.toLocaleString('en-US', { maximumFractionDigits: 2 })}</strong>（匯率 <strong>${item.rate}</strong>）</div>`);
    }
    if (hasNote) {
      drawerMetaLines.push(`<div>備注：<strong>${escapeHtml(String(item.note).trim())}</strong></div>`);
    }

    return `
      <div class="tx-row" onclick="toggleDrawer(${item.rowIndex})">
        <div class="tx-row-main">
          <div class="tx-avatar" style="background:${catInfo.color}20; color:${catInfo.color};">${renderIconHtml(catInfo.emoji)}</div>
          <div class="tx-mid">
            <div class="tx-title-line">
              <span class="tx-title">${primaryTitle}</span>
              ${isRefund ? '<span class="tx-refund-pill">退款/收入</span>' : ''}
            </div>
            <div class="tx-meta">${metaLine}</div>
          </div>
          <div class="tx-amt-col">
            <span class="tx-amt${isRefund ? ' is-refund' : ''}">${isRefund ? '+$' : '$'}${absHkdStr}</span>
            ${foreignPill ? `<span class="tx-fx-pill">${foreignPill}</span>` : ''}
          </div>
        </div>
        <div class="tx-drawer" id="drawer-${item.rowIndex}">
          ${drawerMetaLines.length ? `<div class="tx-drawer-meta">${drawerMetaLines.join('')}</div>` : ''}
          <div class="tx-drawer-actions">
            ${(isRangeMode && activeRange) ? `
            <button class="tx-btn-exclude" onclick="event.stopPropagation(); excludeTxFromActiveRange(${item.rowIndex}, '${escapeHtml(item.txId || '')}')">
              <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><line x1="8" y1="12" x2="16" y2="12"/></svg>
              <span>剔出區間</span>
            </button>` : ''}
            <button class="tx-btn-edit" onclick="event.stopPropagation(); editRecord(${item.rowIndex}, '${escapeHtml(item.txId || '')}')">
              <svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
              <span>編輯</span>
            </button>
            <button class="tx-btn-del" onclick="event.stopPropagation(); confirmDelete(${item.rowIndex}, '${escapeHtml(item.txId || '')}')">
              <svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
              <span>刪除</span>
            </button>
          </div>
        </div>
      </div>
    `;
  };

  let listHtml = '';
  if (isDateSorted) {
    const groups = [];
    const groupMap = {};
    renderData.forEach(item => {
      if (!groupMap[item.dateStr]) {
        groupMap[item.dateStr] = { dateStr: item.dateStr, items: [], sum: 0 };
        groups.push(groupMap[item.dateStr]);
      }
      groupMap[item.dateStr].items.push(item);
      groupMap[item.dateStr].sum += item.amount;
    });

    groups.forEach(g => {
      const dObj = new Date(g.dateStr + 'T00:00:00');
      const wd = isNaN(dObj.getTime()) ? '' : ` (${weekdayZh[dObj.getDay()]})`;
      const dParts = g.dateStr.split('-');
      const baseDateLabel = dParts.length === 3
        ? `${txSearchAllMonths && txSearchQuery ? dParts[0] + '年' : ''}${parseInt(dParts[1], 10)}月${parseInt(dParts[2], 10)}日${wd}`
        : g.dateStr;
      const dateLabel = g.dateStr === todayIso
        ? `今天 · ${baseDateLabel}`
        : (g.dateStr === yesterdayIso ? `昨天 · ${baseDateLabel}` : baseDateLabel);

      const sumFmt = Math.abs(g.sum).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
      const sumHtml = g.sum < 0
        ? `<span class="tx-date-head-sum is-refund">+$${sumFmt}</span>`
        : `<span class="tx-date-head-sum">$${sumFmt}</span>`;

      listHtml += `
        <div class="tx-date-section">
          <div class="tx-date-head">
            <span class="tx-date-head-label">${dateLabel}</span>
            ${sumHtml}
          </div>
          <div class="tx-group-card">
            ${g.items.map(renderTxRowHtml).join('')}
          </div>
        </div>
      `;
    });
  } else {
    listHtml = `<div class="tx-group-card">${renderData.map(renderTxRowHtml).join('')}</div>`;
  }

  detailList.innerHTML = listHtml;


}


function toggleDrawer(rowIndex) {
  const drawer = document.getElementById(`drawer-${rowIndex}`);
  if (drawer) drawer.classList.toggle('active');
}


// ↩️ 5 秒刪除復原引擎（延遲 5 秒先送入 Outbox，期內撳「復原」零損耗還原）
let pendingUndoDelete = null;

function hideUndoToastBar() {
  const bar = document.getElementById('undoToastBar');
  if (bar) bar.classList.remove('show');
}

function flushPendingUndoDelete(commit) {
  if (!pendingUndoDelete) return;
  const job = pendingUndoDelete;
  pendingUndoDelete = null;
  if (job.timer) clearTimeout(job.timer);
  hideUndoToastBar();
  if (commit) {
    enqueueBgSync({ type: 'deleteTx', payload: job.deletePayload });
  }
}

function undoLastDelete() {
  if (!pendingUndoDelete) return;
  const job = pendingUndoDelete;
  pendingUndoDelete = null;
  if (job.timer) clearTimeout(job.timer);
  hideUndoToastBar();

  // 還原先前遞減過嘅 rowIndex，再將原紀錄插回 allData
  if (job.targetRow > 0) {
    allData.forEach(d => {
      if (d.rowIndex >= job.targetRow) d.rowIndex += 1;
    });
  }
  allData.push(job.item);
  saveDashboardCache({ expenses: allData, ranges: savedRanges, config: configData, pending: pendingList, recurring: recurringList });
  updateDashboard();
  showToast('↩️ 已復原該筆紀錄', 'success');
}

function confirmDelete(rowIndex, txId) {
  const item = (txId && (allData || []).find(d => d.txId === txId))
    || (allData || []).find(d => d.rowIndex === rowIndex);
  if (!item) return;

  // 若上一筆仲喺 5 秒倒數內，先即刻提交上一筆
  if (pendingUndoDelete) {
    flushPendingUndoDelete(true);
  }

  const targetRow = item.rowIndex;
  const targetTxId = item.txId || txId || '';
  const deletePayload = {
    txId: targetTxId,
    rowIndex: targetRow > 0 ? targetRow : null,
    fingerprint: window.WowStorage ? window.WowStorage.makeTxFingerprint(item) : ''
  };

  // ⚡ 樂觀即時從畫面移除
  allData = allData.filter(d => {
    if (targetTxId && d.txId) return d.txId !== targetTxId;
    return d.rowIndex !== targetRow;
  });
  if (targetRow > 0) {
    allData.forEach(d => {
      if (d.rowIndex > targetRow) d.rowIndex -= 1;
    });
  }
  saveDashboardCache({ expenses: allData, ranges: savedRanges, config: configData, pending: pendingList, recurring: recurringList });
  updateDashboard();

  // 顯示 5 秒 Undo 復原條
  const labelTxt = `${item.note || item.category || '紀錄'} ${item.currency || 'HKD'} ${Math.abs(item.origAmount || 0)}`;
  const msgEl = document.getElementById('undoToastMsg');
  const barEl = document.getElementById('undoToastBar');
  if (msgEl) msgEl.textContent = `已刪除：${labelTxt}`;
  if (barEl) barEl.classList.add('show');

  const timer = setTimeout(() => {
    flushPendingUndoDelete(true);
  }, 5000);

  pendingUndoDelete = {
    item: Object.assign({}, item),
    targetRow: targetRow,
    deletePayload: deletePayload,
    timer: timer
  };
}

// 📥 一鍵匯出全帳本 CSV 備份（UTF-8 BOM，Excel / Numbers 直接開唔亂碼）
async function exportAllCsvBackup() {
  const rows = (allData || []).slice().sort((a, b) => (b.dateStr + (b.timeStr || '')).localeCompare(a.dateStr + (a.timeStr || '')));
  if (rows.length === 0) {
    showToast('⚠️ 暫無帳單資料可匯出', 'warn');
    return;
  }
  const ok = await showIosConfirm({
    title: '匯出 CSV 完整備份',
    message: `即將把全部 ${rows.length} 筆記帳紀錄下載為 UTF-8 CSV 檔案（可用 Excel / Numbers 開啟），確定要匯出嗎？`,
    confirmText: '立即匯出',
    cancelText: '取消',
    destructive: false
  });
  if (!ok) return;
  const csvCell = (val) => {
    const s = val === null || val === undefined ? '' : String(val);
    return /[",\n\r]/.test(s) ? ('"' + s.replace(/"/g, '""') + '"') : s;
  };
  const headers = ['日期', '時間', '貨幣', '原幣金額', '匯率', '港幣金額', '用途分類', '支付方式', '發卡銀行', '備注', 'txId'];
  const lines = [headers.map(csvCell).join(',')];
  rows.forEach(d => {
    lines.push([
      d.dateStr || '',
      d.timeStr || '',
      d.currency || 'HKD',
      d.origAmount !== undefined ? d.origAmount : d.amount,
      d.rate || 1,
      d.amount !== undefined ? d.amount : 0,
      d.category || '',
      d.payment || '',
      d.cardName || '',
      d.note || '',
      d.txId || ''
    ].map(csvCell).join(','));
  });
  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const todayTag = new Date().toISOString().slice(0, 10);
  const fileName = `知止帳本備份_${todayTag}.csv`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  showToast(`✅ 已匯出 ${rows.length} 筆帳單 CSV 備份`, 'success');
}
