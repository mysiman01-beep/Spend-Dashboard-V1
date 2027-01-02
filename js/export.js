/**
 * 知止 (ZhiZhi) v1.6.0 — js/export.js
 * High-res Canvas expense report export & native share studio.
 */

function selectExportTheme(theme, cardEl) {
  const sel = document.getElementById('exportThemeSelect');
  if (sel) sel.value = theme;
  document.querySelectorAll('#exportThemeCards .ios-theme-card').forEach(c => c.classList.remove('active'));
  if (cardEl) cardEl.classList.add('active');
}


// ==========================================
// 📤 高清報表圖片匯出工作室 (Pure Canvas 2D)
// ==========================================
function initExportPanel() {
  const sel = document.getElementById('exportScopeSelect');
  if (!sel) return;
  const prevVal = sel.value;
  let html = `<option value="current">📅 當前顯示月份 / 年份</option>`;
  if (savedRanges && savedRanges.length > 0) {
    savedRanges.forEach((r, idx) => {
      html += `<option value="range_${idx}">🔖 ${escapeHtml(r.name)} (${escapeHtml(r.startDate)} ~ ${escapeHtml(r.endDate)})</option>`;
    });
  }
  html += `<option value="custom">🗓️ 自訂日期區間</option>`;
  sel.innerHTML = html;
  if (prevVal && Array.from(sel.options).some(o => o.value === prevVal)) {
    sel.value = prevVal;
  }
  onExportScopeChange();
}

function onExportScopeChange() {
  const val = document.getElementById('exportScopeSelect').value;
  const customBox = document.getElementById('exportCustomDates');
  const titleInput = document.getElementById('exportTitleInput');
  customBox.style.display = (val === 'custom') ? 'block' : 'none';

  if (val === 'current') {
    const y = document.getElementById('yearSelect').value;
    const m = document.getElementById('monthSelect').value;
    if (isRangeMode && activeRange) {
      titleInput.value = activeRange.name;
    } else {
      titleInput.value = (m === 'ALL') ? `${y}年 全年消費總結` : `${y}年${parseInt(m, 10)}月 消費總結`;
    }
  } else if (val.startsWith('range_')) {
    const idx = parseInt(val.replace('range_', ''), 10);
    const r = savedRanges[idx];
    if (r) titleInput.value = r.name;
  } else if (val === 'custom') {
    const now = new Date();
    if (!document.getElementById('exportEndDate').value) {
      document.getElementById('exportEndDate').value = now.toISOString().split('T')[0];
    }
    if (!document.getElementById('exportStartDate').value) {
      const d7 = new Date(now.getTime() - 6 * 86400000);
      document.getElementById('exportStartDate').value = d7.toISOString().split('T')[0];
    }
    if (!titleInput.value) titleInput.value = '自訂日期消費報表';
  }
}

function drawRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function truncateCanvasText(ctx, text, maxWidth) {
  let s = String(text || '');
  if (ctx.measureText(s).width <= maxWidth) return s;
  while (s.length > 1 && ctx.measureText(s + '…').width > maxWidth) {
    s = s.slice(0, -1);
  }
  return s + '…';
}

function generateExportImage() {
  const scope = document.getElementById('exportScopeSelect').value;
  let targetData = [];
  let dateRangeLabel = '';

  if (scope === 'current') {
    const year = parseInt(document.getElementById('yearSelect').value, 10);
    const monthVal = document.getElementById('monthSelect').value;
    if (isRangeMode && activeRange) {
      targetData = (typeof filterDataForRange === 'function')
        ? filterDataForRange(allData, activeRange)
        : allData.filter(d => d.dateStr >= activeRange.start && d.dateStr <= activeRange.end);
      dateRangeLabel = `${activeRange.start} ~ ${activeRange.end}`;
    } else if (monthVal === 'ALL') {
      targetData = allData.filter(d => d.year === year);
      dateRangeLabel = `${year}-01-01 ~ ${year}-12-31`;
    } else {
      const m = parseInt(monthVal, 10);
      targetData = allData.filter(d => d.year === year && d.month === m);
      dateRangeLabel = `${year}年${m}月`;
    }
  } else if (scope.startsWith('range_')) {
    const idx = parseInt(scope.replace('range_', ''), 10);
    const r = savedRanges[idx];
    if (!r) return;
    targetData = (typeof filterDataForRange === 'function')
      ? filterDataForRange(allData, r)
      : allData.filter(d => d.dateStr >= r.startDate && d.dateStr <= r.endDate);
    dateRangeLabel = `${r.startDate} ~ ${r.endDate}`;
  } else if (scope === 'custom') {
    const sDate = document.getElementById('exportStartDate').value;
    const eDate = document.getElementById('exportEndDate').value;
    if (!sDate || !eDate) {
      showToast('⚠️ 請先選擇開始及結束日期', 'warn');
      return;
    }
    targetData = allData.filter(d => d.dateStr >= sDate && d.dateStr <= eDate);
    dateRangeLabel = `${sDate} ~ ${eDate}`;
  }

  if (targetData.length === 0) {
    showToast('⚠️ 所選範圍未有消費紀錄', 'warn');
    return;
  }

  targetData = targetData.slice().sort((a, b) => (b.dateStr + b.timeStr).localeCompare(a.dateStr + a.timeStr));

  const includeCats = document.getElementById('expIncludeCats').checked;
  const includePays = document.getElementById('expIncludePays').checked;
  const includeItems = document.getElementById('expIncludeItems').checked;
  const showAllItems = document.getElementById('expAllItems').checked;
  const themeMode = document.getElementById('exportThemeSelect').value;
  const reportTitle = (document.getElementById('exportTitleInput').value || '').trim() || '消費報表';
  const appTitle = configData.title || '💸知止';

  // 統計數據
  let netTotal = 0, grossSpend = 0, refundTotal = 0;
  const catMap = {}, payMap = {}, daySet = new Set();
  targetData.forEach(d => {
    netTotal += d.amount;
    if (d.amount >= 0) grossSpend += d.amount;
    else refundTotal += Math.abs(d.amount);
    catMap[d.category] = (catMap[d.category] || 0) + d.amount;
    payMap[d.payment] = (payMap[d.payment] || 0) + d.amount;
    daySet.add(d.dateStr);
  });
  const avgPerDay = netTotal / (daySet.size || 1);
  const sortedCats = Object.keys(catMap).map(k => ({ name: k, val: catMap[k] })).sort((a, b) => b.val - a.val);
  const sortedPays = Object.keys(payMap).map(k => ({ name: k, val: payMap[k] })).sort((a, b) => b.val - a.val);

  const itemsToDraw = includeItems ? (showAllItems ? targetData : targetData.slice(0, 18)) : [];
  const omittedCount = includeItems ? Math.max(0, targetData.length - itemsToDraw.length) : 0;

  // 主題配色
  let accentHex = (configData.monthlyCardColor && configData.monthlyCardColor.startsWith('#')) ? configData.monthlyCardColor : '#d38301';
  const theme = themeMode === 'dark'
    ? { bg: '#0f172a', card: '#1e293b', border: '#334155', text: '#f8fafc', muted: '#94a3b8', hero1: '#1e293b', hero2: '#334155', heroText: '#ffffff', rowDiv: '#334155', pillBg: '#0f172a' }
    : (themeMode === 'clean'
      ? { bg: '#f8fafc', card: '#ffffff', border: '#e2e8f0', text: '#0f172a', muted: '#64748b', hero1: '#1e293b', hero2: '#475569', heroText: '#ffffff', rowDiv: '#f1f5f9', pillBg: '#f1f5f9' }
      : { bg: '#f8fafc', card: '#ffffff', border: '#e2e8f0', text: '#1e293b', muted: '#64748b', hero1: accentHex, hero2: '#474747', heroText: '#ffffff', rowDiv: '#f1f5f9', pillBg: '#f8fafc' });

  // 動態計算畫布總高度
  const W = 1080;
  const PAD = 48;
  const CW = W - PAD * 2;
  let H = PAD + 310 + 28; // Hero card
  const topCats = sortedCats.slice(0, 8);
  if (includeCats && topCats.length > 0) H += 92 + topCats.length * 64 + 28;
  if (includePays && sortedPays.length > 0) H += 92 + Math.ceil(sortedPays.length / 2) * 58 + 28;
  if (includeItems && itemsToDraw.length > 0) {
    const uniqDates = new Set(itemsToDraw.map(x => x.dateStr)).size;
    H += 92 + uniqDates * 46 + itemsToDraw.length * 76 + (omittedCount > 0 ? 48 : 0) + 28;
  }
  H += 64; // Footer

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const FONT = '-apple-system, BlinkMacSystemFont, "PingFang HK", "Noto Sans TC", sans-serif';

  // 背景
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, W, H);

  let y = PAD;

  // === 1. HERO HEADER CARD ===
  const heroH = 310;
  drawRoundRect(ctx, PAD, y, CW, heroH, 32);
  const grad = ctx.createLinearGradient(PAD, y, PAD + CW, y + heroH);
  grad.addColorStop(0, theme.hero1);
  grad.addColorStop(1, theme.hero2);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = `600 26px ${FONT}`;
  ctx.fillText(appTitle + '  ·  消費報表', PAD + 42, y + 60);

  ctx.fillStyle = theme.heroText;
  ctx.font = `800 42px ${FONT}`;
  ctx.fillText(truncateCanvasText(ctx, reportTitle, CW - 84), PAD + 42, y + 118);

  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = `500 24px ${FONT}`;
  ctx.fillText('📅 ' + dateRangeLabel, PAD + 42, y + 158);

  ctx.fillStyle = theme.heroText;
  ctx.font = `800 64px ${FONT}`;
  const netStr = (netTotal < 0 ? '+HK$ ' : 'HK$ ') + Math.abs(netTotal).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  ctx.fillText(netStr, PAD + 42, y + 236);

  // 統計膠囊
  const statPills = [
    `共 ${targetData.length} 筆`,
    `日均 HK$${avgPerDay.toFixed(1)}`
  ];
  if (refundTotal > 0) statPills.push(`含退款 +HK$${refundTotal.toFixed(1)}`);
  let px = PAD + 42;
  ctx.font = `600 22px ${FONT}`;
  statPills.forEach(text => {
    const tw = ctx.measureText(text).width + 32;
    drawRoundRect(ctx, px, y + 256, tw, 38, 19);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, px + 16, y + 282);
    px += tw + 12;
  });

  y += heroH + 28;

  // === 2. CATEGORY BREAKDOWN ===
  if (includeCats && topCats.length > 0) {
    const cardH = 92 + topCats.length * 64;
    drawRoundRect(ctx, PAD, y, CW, cardH, 28);
    ctx.fillStyle = theme.card;
    ctx.fill();
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = theme.text;
    ctx.font = `700 30px ${FONT}`;
    ctx.fillText('🏷️ 分類消費排行', PAD + 36, y + 54);

    const baseAmt = grossSpend > 0 ? grossSpend : (Math.abs(netTotal) || 1);
    const maxCatVal = Math.max(...topCats.map(c => Math.max(0, c.val)), 1);
    let cy = y + 92;

    topCats.forEach(c => {
      const info = getCategoryInfo(c.name);
      const cleanEmoji = getChartCleanEmoji(info.emoji, '🏷️');
      const pct = Math.max(0, (c.val / baseAmt) * 100).toFixed(1);

      ctx.fillStyle = theme.text;
      ctx.font = `600 25px ${FONT}`;
      ctx.fillText(`${cleanEmoji} ${c.name}`, PAD + 36, cy + 20);

      const amtText = (c.val < 0 ? '+$' : '$') + Math.abs(c.val).toFixed(1) + `  (${pct}%)`;
      ctx.textAlign = 'right';
      ctx.fillStyle = c.val < 0 ? '#10b981' : theme.text;
      ctx.font = `700 24px ${FONT}`;
      ctx.fillText(amtText, PAD + CW - 36, cy + 20);
      ctx.textAlign = 'left';

      // 進度條底軌
      const barW = CW - 72;
      drawRoundRect(ctx, PAD + 36, cy + 32, barW, 14, 7);
      ctx.fillStyle = theme.rowDiv;
      ctx.fill();

      const fillW = Math.max(12, Math.min(barW, (Math.max(0, c.val) / maxCatVal) * barW));
      drawRoundRect(ctx, PAD + 36, cy + 32, fillW, 14, 7);
      ctx.fillStyle = (info.color && info.color.startsWith('#')) ? info.color : accentHex;
      ctx.fill();

      cy += 64;
    });

    y += cardH + 28;
  }

  // === 3. PAYMENT METHODS ===
  if (includePays && sortedPays.length > 0) {
    const rowsCount = Math.ceil(sortedPays.length / 2);
    const cardH = 92 + rowsCount * 58;
    drawRoundRect(ctx, PAD, y, CW, cardH, 28);
    ctx.fillStyle = theme.card;
    ctx.fill();
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = theme.text;
    ctx.font = `700 30px ${FONT}`;
    ctx.fillText('💳 支付方式分佈', PAD + 36, y + 54);

    const colW = (CW - 72 - 18) / 2;
    sortedPays.forEach((p, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const bx = PAD + 36 + col * (colW + 18);
      const by = y + 82 + row * 58;
      const info = getPaymentInfo(p.name);

      drawRoundRect(ctx, bx, by, colW, 46, 14);
      ctx.fillStyle = theme.pillBg;
      ctx.fill();
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(bx + 22, by + 23, 7, 0, Math.PI * 2);
      ctx.fillStyle = (info.color && info.color.startsWith('#')) ? info.color : '#64748b';
      ctx.fill();

      ctx.fillStyle = theme.text;
      ctx.font = `600 22px ${FONT}`;
      ctx.fillText(truncateCanvasText(ctx, p.name, colW - 180), bx + 40, by + 30);

      ctx.textAlign = 'right';
      ctx.fillStyle = p.val < 0 ? '#10b981' : theme.text;
      ctx.font = `700 22px ${FONT}`;
      ctx.fillText((p.val < 0 ? '+$' : '$') + Math.abs(p.val).toFixed(1), bx + colW - 18, by + 30);
      ctx.textAlign = 'left';
    });

    y += cardH + 28;
  }

  // === 4. ITEMIZED TRANSACTIONS ===
  if (includeItems && itemsToDraw.length > 0) {
    const uniqDates = new Set(itemsToDraw.map(x => x.dateStr)).size;
    const cardH = 92 + uniqDates * 46 + itemsToDraw.length * 76 + (omittedCount > 0 ? 48 : 0);
    drawRoundRect(ctx, PAD, y, CW, cardH, 28);
    ctx.fillStyle = theme.card;
    ctx.fill();
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = theme.text;
    ctx.font = `700 30px ${FONT}`;
    ctx.fillText(`📋 消費明細 (${itemsToDraw.length}/${targetData.length} 筆)`, PAD + 36, y + 54);

    const dayMap = {};
    itemsToDraw.forEach(it => { dayMap[it.dateStr] = (dayMap[it.dateStr] || 0) + it.amount; });

    let iy = y + 84;
    let lastD = '';
    itemsToDraw.forEach(item => {
      if (item.dateStr !== lastD) {
        lastD = item.dateStr;
        drawRoundRect(ctx, PAD + 32, iy, CW - 64, 36, 10);
        ctx.fillStyle = theme.pillBg;
        ctx.fill();

        ctx.fillStyle = theme.muted;
        ctx.font = `700 21px ${FONT}`;
        ctx.fillText('📅 ' + item.dateStr, PAD + 48, iy + 25);

        const ds = dayMap[item.dateStr] || 0;
        ctx.textAlign = 'right';
        ctx.fillStyle = ds < 0 ? '#10b981' : theme.text;
        ctx.fillText('當日 ' + (ds < 0 ? '+$' : '$') + Math.abs(ds).toFixed(1), PAD + CW - 48, iy + 25);
        ctx.textAlign = 'left';
        iy += 46;
      }

      const cInfo = getCategoryInfo(item.category);
      const isRef = item.amount < 0;

      // 色點
      ctx.beginPath();
      ctx.arc(PAD + 48, iy + 28, 7, 0, Math.PI * 2);
      ctx.fillStyle = (cInfo.color && cInfo.color.startsWith('#')) ? cInfo.color : '#64748b';
      ctx.fill();

      // 第一行：分類 + 備注
      ctx.fillStyle = theme.text;
      ctx.font = `700 24px ${FONT}`;
      const titleLine = item.category + (item.note ? (' · ' + item.note) : '');
      ctx.fillText(truncateCanvasText(ctx, titleLine, CW - 310), PAD + 68, iy + 32);

      // 第二行：時間 + 支付方式
      ctx.fillStyle = theme.muted;
      ctx.font = `500 20px ${FONT}`;
      ctx.fillText(`${item.timeStr}  |  ${item.payment}`, PAD + 68, iy + 60);

      // 右側金額
      ctx.textAlign = 'right';
      ctx.fillStyle = isRef ? '#10b981' : theme.text;
      ctx.font = `800 26px ${FONT}`;
      ctx.fillText((isRef ? '+$' : '$') + Math.abs(item.amount).toFixed(1), PAD + CW - 42, iy + 34);

      if (item.currency !== 'HKD') {
        ctx.fillStyle = theme.muted;
        ctx.font = `500 19px ${FONT}`;
        ctx.fillText(`(${isRef ? '+' : ''}${item.currency} ${Math.abs(item.origAmount).toFixed(1)})`, PAD + CW - 42, iy + 60);
      }
      ctx.textAlign = 'left';

      // 分隔線
      ctx.strokeStyle = theme.rowDiv;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(PAD + 36, iy + 74);
      ctx.lineTo(PAD + CW - 36, iy + 74);
      ctx.stroke();

      iy += 76;
    });

    if (omittedCount > 0) {
      ctx.fillStyle = theme.muted;
      ctx.font = `600 22px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`… 另外仲有 ${omittedCount} 筆明細（可勾選「顯示全部明細」完整匯出）`, W / 2, iy + 30);
      ctx.textAlign = 'left';
    }

    y += cardH + 28;
  }

  // === 5. FOOTER ===
  ctx.fillStyle = theme.muted;
  ctx.font = `500 21px ${FONT}`;
  ctx.textAlign = 'center';
  const todayStr = new Date().toISOString().split('T')[0];
  ctx.fillText(`Generated by ${appTitle}  ·  ${todayStr}`, W / 2, y + 24);
  ctx.textAlign = 'left';

  lastExportDataUrl = canvas.toDataURL('image/png');
  lastExportFilename = (reportTitle.replace(/[^\w\u4e00-\u9fa5\-]+/g, '_') || 'expense_report') + '.png';

  document.getElementById('exportPreviewImg').src = lastExportDataUrl;
  document.getElementById('exportPreviewWrap').classList.add('show');
}

function downloadExportImage() {
  if (!lastExportDataUrl) return;
  const a = document.createElement('a');
  a.href = lastExportDataUrl;
  a.download = lastExportFilename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

async function shareExportImage() {
  if (!lastExportDataUrl) return;
  try {
    const res = await fetch(lastExportDataUrl);
    const blob = await res.blob();
    const file = new File([blob], lastExportFilename, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: document.getElementById('exportTitleInput').value || '消費報表' });
      return;
    }
  } catch (e) {}
  downloadExportImage();
}

// ==========================================
// 📤 一鍵將指定區間匯出成高清 PNG（從區間頁／主畫面提示條直達）
// ==========================================
function exportRangeCardToPng(startDate, endDate, title, savedIdx) {
  if (!startDate || !endDate) {
    showToast('⚠️ 請先選擇開始及結束日期', 'warn');
    return;
  }
  if (startDate > endDate) {
    showToast('⚠️ 開始日期不可遲於結束日期', 'warn');
    return;
  }
  const savedObj = (typeof savedIdx === 'number' && savedIdx >= 0 && savedRanges && savedRanges[savedIdx]) ? savedRanges[savedIdx] : null;
  const probeRange = savedObj || { startDate, endDate, excludedIds: (isRangeMode && activeRange && activeRange.start === startDate && activeRange.end === endDate) ? (activeRange.excludedIds || []) : [] };
  const hasData = (typeof filterDataForRange === 'function')
    ? filterDataForRange(allData || [], probeRange).length > 0
    : (allData || []).some(d => d.dateStr >= startDate && d.dateStr <= endDate);
  if (!hasData) {
    showToast('⚠️ 呢個區間未有計入嘅消費紀錄可匯出', 'warn');
    return;
  }

  if (typeof switchBottomTab === 'function') {
    switchBottomTab('export');
  }

  // 確保 initExportPanel 已完成填充選單
  initExportPanel();

  const sel = document.getElementById('exportScopeSelect');
  const startEl = document.getElementById('exportStartDate');
  const endEl = document.getElementById('exportEndDate');
  const titleEl = document.getElementById('exportTitleInput');

  const validSaved = (typeof savedIdx === 'number' && savedIdx >= 0 && savedRanges && savedRanges[savedIdx]);
  if (sel) {
    if (validSaved) {
      sel.value = `range_${savedIdx}`;
    } else {
      sel.value = 'custom';
      if (startEl) startEl.value = startDate;
      if (endEl) endEl.value = endDate;
    }
  }
  onExportScopeChange();
  if (!validSaved) {
    if (startEl) startEl.value = startDate;
    if (endEl) endEl.value = endDate;
  }
  if (titleEl) {
    titleEl.value = (title && String(title).trim()) ? String(title).trim() : `${startDate} ~ ${endDate}`;
  }

  generateExportImage();

  const previewWrap = document.getElementById('exportPreviewWrap');
  if (previewWrap && previewWrap.classList.contains('show')) {
    setTimeout(() => {
      previewWrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
  }
}

function exportCurrentRangeToPng() {
  const start = document.getElementById('startDateInput')?.value || '';
  const end = document.getElementById('endDateInput')?.value || '';
  const note = (document.getElementById('rangeNoteInput')?.value || '').trim();
  const title = note || (start && end ? `${start} ~ ${end}` : '自訂區間消費報表');
  exportRangeCardToPng(start, end, title, -1);
}

function exportActiveRangeToPng() {
  if (!isRangeMode || !activeRange) {
    showToast('⚠️ 目前未有啟用中嘅自訂區間', 'warn');
    return;
  }
  const matchIdx = (savedRanges || []).findIndex(r =>
    r.startDate === activeRange.start && r.endDate === activeRange.end && r.name === activeRange.name
  );
  exportRangeCardToPng(activeRange.start, activeRange.end, activeRange.name, matchIdx);
}

