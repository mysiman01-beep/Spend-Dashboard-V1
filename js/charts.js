/**
 * 知止 (ZhiZhi) v1.6.0 — js/charts.js
 * Dashboard aggregation, budgets, calendar water-fill & Apple Health x Wallet charts.
 */

function updateDashboard() {
  const year = parseInt(document.getElementById('yearSelect').value);
  const monthVal = document.getElementById('monthSelect').value;
  const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];


  const yearData = allData.filter(d => d.year === year);
  const yearTotal = yearData.reduce((sum, d) => sum + d.amount, 0);
  const activeMonthsCount = new Set(yearData.map(d => d.month)).size || 1;
  const monthlyAvg = yearTotal / activeMonthsCount;


  const cardMonthly = document.getElementById('cardMonthly');
  const cardYearlyAvg = document.getElementById('cardYearlyAvg');


  cardMonthly.classList.remove('active-stat');
  cardYearlyAvg.classList.remove('active-stat');


  let primaryTitleText = "本月支出";
  if (isRangeMode && activeRange) primaryTitleText = `${activeRange.name}`;
  else if (monthVal === 'ALL') primaryTitleText = `${year}年 全年總額`;
  else primaryTitleText = `${parseInt(monthVal, 10)}月 支出`;

  const qmLabel = document.getElementById('quickMonthLabel');
  if (qmLabel) {
    if (isRangeMode && activeRange) qmLabel.innerText = `${activeRange.name}`;
    else if (monthVal === 'ALL') qmLabel.innerText = `${year}年 全年`;
    else qmLabel.innerText = `${year}年 ${parseInt(monthVal, 10)}月`;
  }

  const calTitleEl = document.getElementById('calendarCardTitle');
  if (calTitleEl) {
    const calText = (isRangeMode && activeRange)
      ? `${activeRange.name}`
      : (monthVal === 'ALL' ? `${year}年 消費日曆` : `${year}年${parseInt(monthVal, 10)}月 消費日曆`);
    calTitleEl.innerHTML = `<svg class="sf-ico" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M8 2v4M16 2v4M3 10h18"/></svg><span>${escapeHtml(calText)}</span>`;
  }

  // 📅 主畫面活躍自訂區間防迷路提示條
  const arb = document.getElementById('activeRangeBar');
  const arbText = document.getElementById('activeRangeBarText');
  const arbEditBtn = document.getElementById('arbEditBtn');
  const showArb = Boolean(isRangeMode && activeRange && ['overview', 'charts', 'list'].includes(currentBottomTab));
  if (arb) arb.classList.toggle('show', showArb);
  if (arbText && isRangeMode && activeRange) {
    const exclCnt = Array.isArray(activeRange.excludedIds) ? activeRange.excludedIds.length : 0;
    const exclSuffix = exclCnt > 0 ? ` · 已剔除 ${exclCnt} 筆` : '';
    const grpHtml = activeRange.group
      ? `<span class="arb-group-pill" style="--rg-c:${escapeHtml(typeof getRangeGroupColor === 'function' ? getRangeGroupColor(activeRange.group) : '#007AFF')}"><span class="rg-dot"></span>${escapeHtml(activeRange.group)}</span>`
      : '';
    arbText.innerHTML = `${grpHtml}${escapeHtml(activeRange.name)}（${escapeHtml(activeRange.start)} ~ ${escapeHtml(activeRange.end)}${exclSuffix}）`;
  }
  if (arbEditBtn) {
    const canEdit = Boolean(isRangeMode && activeRange && typeof findActiveSavedRangeIndex_ === 'function' && findActiveSavedRangeIndex_() >= 0);
    arbEditBtn.style.display = canEdit ? 'inline-block' : 'none';
  }


  // 1. 設定右邊 Yearly 卡片既數值
  document.getElementById('secondaryYearTitle').innerHTML = `<span>${year}年 全年累計</span>`;
  document.getElementById('secondaryYearAmount').innerText = `$${yearTotal.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;
  document.getElementById('secondaryAvgAmount').innerText = `$${monthlyAvg.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} / 月`;


  // 2. 計算第一張卡（Month / Range）既專屬總金額（自動排除該區間已剔除之帳單）
  let monthFilteredData = [];
  if (isRangeMode && activeRange) {
    monthFilteredData = (typeof filterDataForRange === 'function')
      ? filterDataForRange(allData, activeRange)
      : allData.filter(d => d.dateStr >= activeRange.start && d.dateStr <= activeRange.end);
  } else if (monthVal === 'ALL') {
    monthFilteredData = yearData;
  } else {
    const month = parseInt(monthVal);
    monthFilteredData = yearData.filter(d => d.month === month);
  }
  const monthSelectedTotal = monthFilteredData.reduce((sum, d) => sum + d.amount, 0);
  
  document.getElementById('primaryTitle').innerHTML = `<span>${escapeHtml(primaryTitleText)}</span>`;
  document.getElementById('primaryAmount').innerText = `$${monthSelectedTotal.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;

  // 🎯 同步本月卡片下方「日均消費」（按日曆天數計算，與全年累計下方「/ 月」對稱）
  const primaryDailyEl = document.getElementById('primaryDailyAvg');
  if (primaryDailyEl) {
    const nowD = new Date();
    let dayDivisor = 1;
    if (isRangeMode && activeRange && activeRange.start && activeRange.end) {
      const sD = parseLocalDate(activeRange.start);
      const eD = parseLocalDate(activeRange.end);
      dayDivisor = Math.max(1, Math.round((eD - sD) / 86400000) + 1);
    } else if (monthVal === 'ALL') {
      if (year === nowD.getFullYear()) {
        const jan1 = new Date(year, 0, 1);
        dayDivisor = Math.max(1, Math.floor((nowD - jan1) / 86400000) + 1);
      } else {
        dayDivisor = ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0) ? 366 : 365;
      }
    } else {
      const mNum = parseInt(monthVal, 10) || (nowD.getMonth() + 1);
      const daysInM = new Date(year, mNum, 0).getDate();
      dayDivisor = (year === nowD.getFullYear() && mNum === (nowD.getMonth() + 1)) ? Math.max(1, nowD.getDate()) : daysInM;
    }
    primaryDailyEl.innerText = `$${(monthSelectedTotal / dayDivisor).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} / 日`;
  }

  // 📈 較上月同期脈搏標籤（當月比上月同日累計，過往月份比上月全月）
  const momEl = document.getElementById('primaryMomPill');
  if (momEl) {
    if (!isRangeMode && monthVal !== 'ALL') {
      const mNum = parseInt(monthVal, 10);
      const nowD = new Date();
      const isCurMonth = (year === nowD.getFullYear() && mNum === (nowD.getMonth() + 1));
      const prevY = mNum === 1 ? (year - 1) : year;
      const prevM = mNum === 1 ? 12 : (mNum - 1);
      const prevDaysInM = new Date(prevY, prevM, 0).getDate();
      const cutoffDay = isCurMonth ? Math.min(nowD.getDate(), prevDaysInM) : prevDaysInM;

      const curCompareTotal = isCurMonth
        ? monthFilteredData.filter(d => d.day <= nowD.getDate()).reduce((s, d) => s + d.amount, 0)
        : monthSelectedTotal;
      const prevCompareTotal = allData
        .filter(d => d.year === prevY && d.month === prevM && d.day <= cutoffDay)
        .reduce((s, d) => s + d.amount, 0);

      if (prevCompareTotal > 0) {
        const diffPct = ((curCompareTotal - prevCompareTotal) / prevCompareTotal) * 100;
        const rounded = Math.round(diffPct);
        const labelPrefix = isCurMonth ? '較上月同期 ' : '較上月 ';
        momEl.classList.remove('good', 'up');
        if (rounded < 0) {
          momEl.classList.add('good');
          momEl.innerText = `${labelPrefix}${rounded}% ↓`;
        } else if (rounded > 0) {
          momEl.classList.add('up');
          momEl.innerText = `${labelPrefix}+${rounded}% ↑`;
        } else {
          momEl.innerText = `${labelPrefix}持平`;
        }
        momEl.style.display = 'inline-flex';
      } else {
        momEl.style.display = 'none';
      }
    } else {
      momEl.style.display = 'none';
    }
  }
  const segM = document.getElementById('dsSegMonth');
  const segY = document.getElementById('dsSegYear');
  const segR = document.getElementById('dsSegRange');
  if (segM && segY && segR) {
    segM.classList.toggle('active', !isRangeMode && monthVal !== 'ALL' && activeStatMode !== 'yearlyAvg');
    segY.classList.toggle('active', !isRangeMode && (monthVal === 'ALL' || activeStatMode === 'yearlyAvg'));
    segR.classList.toggle('active', Boolean(isRangeMode));
  }


  // 3. 處理上方日曆 vs 每日趨勢圖 vs 年度趨勢圖的顯示
  let filteredData = [];
  if (activeStatMode === 'yearlyAvg') {
    filteredData = yearData;
    cardYearlyAvg.classList.add('active-stat');
    
    document.getElementById('calendarView').style.display = 'none';
    document.getElementById('dailyTrendViewCard').style.display = 'none';
    isDailyTrendMode = false;
    
    document.getElementById('yearlyTrendView').style.display = 'block';
    renderYearlyTrendWidget(year);
  } else {
    cardMonthly.classList.add('active-stat');
    document.getElementById('yearlyTrendView').style.display = 'none';


    // 💡 關鍵：切換上方顯示「日曆」定係「每日趨勢圖」，絕不影響下方 filteredData
    if (isDailyTrendMode && activeStatMode === 'monthly' && monthVal !== 'ALL' && !isRangeMode) {
      document.getElementById('calendarView').style.display = 'none';
      document.getElementById('dailyTrendViewCard').style.display = 'block';
      renderDailyTrendChart(year, parseInt(monthVal), monthFilteredData);
      
      // 確保下方圖表與列表使用當月正確數據
      filteredData = monthFilteredData; 
    } else {
      document.getElementById('dailyTrendViewCard').style.display = 'none';
      isDailyTrendMode = false;
      
      if (isRangeMode && activeRange) {
        filteredData = monthFilteredData;
        const dStart = parseLocalDate(activeRange.start);
        renderCalendar(dStart.getFullYear(), dStart.getMonth() + 1, filteredData, activeRange.start, activeRange.end);
        document.getElementById('calendarView').style.display = 'block';
      } else if (monthVal === 'ALL') {
        filteredData = yearData;
        document.getElementById('calendarView').style.display = 'none';
      } else {
        const month = parseInt(monthVal);
        filteredData = monthFilteredData;
        renderCalendar(year, month, filteredData, null, null);
        document.getElementById('calendarView').style.display = 'block';
      }
    }
  }

  if (typeof renderBudgetStrip === 'function') {
    renderBudgetStrip(monthFilteredData, year, monthVal, isRangeMode, activeStatMode);
  }

  // 記錄目前顯示緊邊一個頂部卡片（方便由明細 Tab 切返嚟時零重載還原）
  if (document.getElementById('yearlyTrendView').style.display === 'block') activeTopWidgetId = 'yearlyTrendView';
  else if (document.getElementById('dailyTrendViewCard').style.display === 'block') activeTopWidgetId = 'dailyTrendViewCard';
  else activeTopWidgetId = 'calendarView';

  lastFilteredDataForCharts = filteredData;
  lastDashboardDataVersion++;

  document.getElementById('barChartReset').style.display = (selectedFilterValue || selectedWeekdayFilter !== null) ? 'inline-flex' : 'none';
  
  // 4. 確保下方 Pie Chart 和 Transactions 列表正常接收 filteredData 渲染
  renderSubPanels(filteredData, year);


  if (isPieView) {
    document.getElementById('chartSection').style.display = 'block';
    renderCharts(filteredData, year);
    lastRenderedAllChartsVersion = lastDashboardDataVersion;
  } else {
    document.getElementById('chartSection').style.display = 'none';
  }
  applyBottomTabVisibility();
}


function renderYearlyTrendWidget(year) {
  const yearAllData = allData.filter(d => d.year === year);
  const categoryTotals = {};
  yearAllData.forEach(d => {
    if (d.amount > 0) categoryTotals[d.category] = roundMoney((categoryTotals[d.category] || 0) + d.amount);
  });
  const sortedCategories = Object.keys(categoryTotals).sort((a, b) => categoryTotals[b] - categoryTotals[a]);


  const monthlyTotals = Array(12).fill(0);
  yearAllData.forEach(d => { monthlyTotals[d.month - 1] = roundMoney(monthlyTotals[d.month - 1] + d.amount); });


  const datasets = sortedCategories.map(cat => {
    const monthlyData = Array(12).fill(0);
    yearAllData.filter(d => d.category === cat).forEach(d => {
      monthlyData[d.month - 1] = roundMoney(monthlyData[d.month - 1] + d.amount);
    });
    const clampedData = monthlyData.map(v => Math.max(0, v));
    const iconInfo = getCategoryInfo(cat);
    let cleanIco = getChartCleanEmoji(iconInfo.emoji, '🏷️');
    return { label: `${cleanIco} ${cat}`, data: clampedData, backgroundColor: iconInfo.color, borderRadius: 4, borderSkipped: false };
  });


  const activeMonthsCount = new Set(yearAllData.map(d => d.month)).size || 1;
  const avgVal = roundMoney((monthlyTotals.reduce((a,b)=>a+b,0) / activeMonthsCount) || 0);


  datasets.push({
    type: 'line',
    label: (typeof isPrivacyMasked === 'function' && isPrivacyMasked()) ? '月平均 ($••••)' : `月平均 ($${avgVal.toFixed(1)})`,
    data: Array(12).fill(Math.max(0, avgVal)),
    borderColor: '#f43f5e',
    borderWidth: 1.8,
    borderDash: [5, 5],
    pointRadius: 0,
    fill: false,
    stack: 'averageStack',
    order: 0
  });


  const avgLabelStr = (typeof isPrivacyMasked === 'function' && isPrivacyMasked()) ? '$••••' : `$${avgVal.toFixed(1)}`;
  document.getElementById('yearlyTrendTitle').innerHTML = `<svg class="sf-ico" viewBox="0 0 24 24"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg><span>${year}年 每月消費趨勢（月均 ${avgLabelStr}）</span>`;
  buildMainTrendChart('yearlyTrendCanvas', datasets);
}


// ==========================================
// 🎯 知止預算目標：進度條 + 今日安全額度 + 分類預算
// ==========================================
function getBudgetSettings() {
  const mb = parseFloat(configData && configData.monthlyBudget);
  let cb = {};
  try { cb = JSON.parse((configData && configData.categoryBudgets) || '{}') || {}; } catch (e) {}
  return {
    monthlyBudget: (isFinite(mb) && mb > 0) ? mb : 0,
    categoryBudgets: cb
  };
}

function renderBudgetStrip(monthData, year, monthVal, rangeMode, statMode) {
  const el = document.getElementById('budgetStripCard');
  if (!el) return;
  const { monthlyBudget } = getBudgetSettings();
  if (!monthlyBudget || rangeMode || monthVal === 'ALL' || statMode === 'yearlyAvg') {
    el.style.display = 'none';
    return;
  }

  const monthNum = parseInt(monthVal, 10) || (new Date().getMonth() + 1);
  const spent = roundMoney((monthData || []).reduce((s, d) => s + (Number(d.amount) || 0), 0));
  const pct = monthlyBudget > 0 ? (spent / monthlyBudget) * 100 : 0;
  const remaining = roundMoney(monthlyBudget - spent);

  const now = new Date();
  const daysInMonth = new Date(year, monthNum, 0).getDate();
  const isCurrentMonth = (now.getFullYear() === year && (now.getMonth() + 1) === monthNum);
  const isPastMonth = (year < now.getFullYear()) || (year === now.getFullYear() && monthNum < (now.getMonth() + 1));
  const remainingDays = isCurrentMonth ? Math.max(1, daysInMonth - now.getDate() + 1) : daysInMonth;

  let stateCls = '';
  if (pct >= 100) stateCls = 'over';
  else if (pct >= 80) stateCls = 'warn';

  let rightPillHtml = '';
  if (remaining < 0) {
    rightPillHtml = `<span class="budget-safe-pill over">已超支 <span class="budget-maskable">$${Math.abs(remaining).toLocaleString('en-US', { maximumFractionDigits: 0 })}</span></span>`;
  } else if (isCurrentMonth) {
    const safeDaily = roundMoney(remaining / remainingDays);
    rightPillHtml = `<span class="budget-safe-pill ${stateCls}">今日安全額度 <span class="budget-maskable">$${safeDaily.toLocaleString('en-US', { maximumFractionDigits: 0 })}</span> / 日</span>`;
  } else if (isPastMonth) {
    rightPillHtml = `<span class="budget-safe-pill">節餘 <span class="budget-maskable">$${remaining.toLocaleString('en-US', { maximumFractionDigits: 0 })}</span></span>`;
  } else {
    const avgDaily = roundMoney(monthlyBudget / daysInMonth);
    rightPillHtml = `<span class="budget-safe-pill">日均額度 <span class="budget-maskable">$${avgDaily.toLocaleString('en-US', { maximumFractionDigits: 0 })}</span> / 日</span>`;
  }

  el.innerHTML = `
    <div class="budget-strip-head">
      <span class="budget-strip-title">🎯 本月預算進度 · ${pct.toFixed(0)}%</span>
      ${rightPillHtml}
    </div>
    <div class="budget-track">
      <div class="budget-fill ${stateCls}" style="width:${Math.max(0, Math.min(100, pct)).toFixed(1)}%;"></div>
    </div>
    <div class="budget-strip-sub">
      <span>已用 <span class="budget-maskable">$${spent.toLocaleString('en-US', { maximumFractionDigits: 1 })}</span></span>
      <span>預算上限 <span class="budget-maskable">$${monthlyBudget.toLocaleString('en-US', { maximumFractionDigits: 0 })}</span>${isCurrentMonth ? ` · 餘 ${remainingDays} 日` : ''}</span>
    </div>
  `;
  el.style.display = 'block';
}


function renderCalendar(year, month, monthData, rangeStart, rangeEnd) {
  const calendarDays = document.getElementById('calendarDays');
  const dailyMap = {};
  let monthTotalSpent = 0;
  monthData.forEach(d => {
    dailyMap[d.day] = roundMoney((dailyMap[d.day] || 0) + d.amount);
    monthTotalSpent += (Number(d.amount) || 0);
  });

  // 🎯 找出當月花費最多的一天作為分母（最高 100% 滿水）
  const amountsArr = Object.values(dailyMap);
  const maxDayAmount = amountsArr.length > 0 ? Math.max(...amountsArr, 1) : 1;

  const firstDay = new Date(year, month - 1, 1).getDay();
  const lastDay = new Date(year, month, 0).getDate();

  // 🚨 累計月預算判斷：由累計支出正式超出月預算嗰一日開始（及其後超支消費日）先轉紅，唔再用日均除數
  const { monthlyBudget } = getBudgetSettings();
  const trackMonthlyBudget = (!rangeStart && monthlyBudget > 0);
  let runningCumulative = 0;

  const cellsHtml = [];
  for (let i = 0; i < firstDay; i++) {
    cellsHtml.push(`<div class="day-cell empty"></div>`);
  }

  const today = new Date();
  const isCurrentMonth = today.getFullYear() === year && (today.getMonth() + 1) === month;
  const fmtCalAmt = (v) => Math.abs(v) >= 1000 ? Math.round(Math.abs(v)).toString() : Math.abs(v).toFixed(1);

  for (let day = 1; day <= lastDay; day++) {
    const dayStr = `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
    const dayAmount = dailyMap[day] || 0;
    runningCumulative = roundMoney(runningCumulative + dayAmount);
    const hasExpense = dayAmount > 0;
    const hasNetRefund = dayAmount < 0;
    const isToday = isCurrentMonth && today.getDate() === day;
    const isSelected = selectedDay === day;
    const isInRange = rangeStart && rangeEnd && dayStr >= rangeStart && dayStr <= rangeEnd;
    
    let cellClass = 'day-cell';
    if (isInRange) cellClass += ' range-highlight';
    else if (hasExpense || hasNetRefund) cellClass += ' has-expense';
    if (isToday) cellClass += ' today';
    if (isSelected) cellClass += ' selected';

    // 🎯 計算當天水位百分比（最多的一天為 100% 滿杯）；只有當月累計正式超出上限該日起才轉紅警戒
    let fillPercent = 0;
    let waterAlertCls = '';
    if (hasExpense && maxDayAmount > 0) {
      fillPercent = Math.min(Math.round((dayAmount / maxDayAmount) * 100), 100);
      if (trackMonthlyBudget && runningCumulative > monthlyBudget) {
        waterAlertCls = ' budget-over';
      }
    }

    const dayAmtHtml = hasExpense
      ? `<span class="day-amount">$${fmtCalAmt(dayAmount)}</span>`
      : (hasNetRefund ? `<span class="day-amount" style="color:#10b981;">+$${fmtCalAmt(dayAmount)}</span>` : `<span class="day-amount"></span>`);

    cellsHtml.push(`
      <div class="${cellClass}" onclick="handleDayClick(${day})">
        <!-- 🌊 裝水特效水位層 -->
        ${hasExpense ? `<div class="water-fill${waterAlertCls}" style="height: ${fillPercent}%;"></div>` : ''}
        <span class="day-num">${day}</span>
        ${dayAmtHtml}
      </div>
    `);
  }
  calendarDays.innerHTML = cellsHtml.join('');
}


function handleDayClick(day) {
  selectedDay = (selectedDay === day) ? null : day;
  updateDashboard();
}


function renderSubPanels(activeData, year) {
  const toggleBtn = document.getElementById('chartTypeToggleBtn');
  const cardTitle = document.getElementById('chartCardTitle');
  let displayData = activeData;
  let chartSourceData = activeData;


  if (selectedDay !== null && activeStatMode === 'monthly') {
    displayData = displayData.filter(d => d.day === selectedDay);
    chartSourceData = chartSourceData.filter(d => d.day === selectedDay);
  }


  if (selectedWeekdayFilter !== null) {
    displayData = displayData.filter(d => parseLocalDate(d.dateStr).getDay() === selectedWeekdayFilter);
    if (currentMainChartMode !== 'sunsat') {
      chartSourceData = chartSourceData.filter(d => parseLocalDate(d.dateStr).getDay() === selectedWeekdayFilter);
    }
  }


  let labels = [], amounts = [], colors = [], filterKey = '';


  if (currentMainChartMode === 'pie' || currentMainChartMode === 'bar') {
    const catMap = {};
    chartSourceData.forEach(d => { catMap[d.category] = (catMap[d.category] || 0) + d.amount; });
    let sorted = Object.keys(catMap).map(k => ({ key: k, val: catMap[k] })).sort((a,b) => b.val - a.val);
    if (currentMainChartMode === 'pie') sorted = sorted.filter(x => x.val > 0);
    labels = sorted.map(x => x.key);
    amounts = sorted.map(x => x.val);
    colors = labels.map(cat => (selectedFilterValue && cat !== selectedFilterValue) ? '#cbd5e1' : getCategoryInfo(cat).color);
    filterKey = 'category';


    if (selectedFilterValue) displayData = displayData.filter(d => d.category === selectedFilterValue);


    const SF_ICO = {
      pie: '<svg class="sf-ico" viewBox="0 0 24 24"><path d="M21 12A9 9 0 1 1 12 3v9z"/><path d="M15.5 3.6A9 9 0 0 1 20.4 8.5H15.5z"/></svg>',
      bar: '<svg class="sf-ico" viewBox="0 0 24 24"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
      payment: '<svg class="sf-ico" viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2.5"/><line x1="2" y1="10" x2="22" y2="10"/></svg>',
      currency: '<svg class="sf-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><line x1="2.5" y1="12" x2="21.5" y2="12"/><path d="M12 3a14 14 0 0 1 0 18"/><path d="M12 3a14 14 0 0 0 0 18"/></svg>',
      sunsat: '<svg class="sf-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="7.05" y2="7.05"/><line x1="16.95" y1="16.95" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="7.05" y2="16.95"/><line x1="16.95" y1="7.05" x2="19.07" y2="4.93"/></svg>'
    };

    if (currentMainChartMode === 'pie') {
      toggleBtn.innerHTML = SF_ICO.pie;
      cardTitle.innerText = selectedFilterValue ? `分類佔比（${selectedFilterValue}）` : '分類佔比';
      buildUnifiedPieChart('categoryUnifiedChart', labels, amounts, colors, filterKey);
    } else {
      toggleBtn.innerHTML = SF_ICO.bar;
      cardTitle.innerText = selectedFilterValue ? `分類排行（${selectedFilterValue}）` : '分類排行';
      buildUnifiedBarChart('categoryUnifiedChart', labels, amounts, colors);
    }
  } else if (currentMainChartMode === 'payment') {
    const payMap = {};
    chartSourceData.forEach(d => { payMap[d.payment] = (payMap[d.payment] || 0) + d.amount; });
    let sorted = Object.keys(payMap).map(k => ({ key: k, val: payMap[k] })).filter(x => x.val > 0).sort((a,b) => b.val - a.val);
    labels = sorted.map(x => x.key);
    amounts = sorted.map(x => x.val);
    colors = labels.map(pay => (selectedFilterValue && pay !== selectedFilterValue) ? '#cbd5e1' : getPaymentInfo(pay).color);
    filterKey = 'payment';


    if (selectedFilterValue) displayData = displayData.filter(d => d.payment === selectedFilterValue);


    toggleBtn.innerHTML = '<svg class="sf-ico" viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2.5"/><line x1="2" y1="10" x2="22" y2="10"/></svg>';
    cardTitle.innerText = selectedFilterValue ? `支付方式（${selectedFilterValue}）` : '支付方式佔比';
    buildUnifiedPieChart('categoryUnifiedChart', labels, amounts, colors, filterKey);
  } else if (currentMainChartMode === 'currency') {
    const currMap = {};
    chartSourceData.forEach(d => { currMap[d.currency] = (currMap[d.currency] || 0) + d.amount; });
    let sorted = Object.keys(currMap).map(k => ({ key: k, val: currMap[k] })).filter(x => x.val > 0).sort((a,b) => b.val - a.val);
    labels = sorted.map(x => x.key);
    amounts = sorted.map(x => x.val);
    const currColors = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444'];
    colors = labels.map((c, i) => (selectedFilterValue && c !== selectedFilterValue) ? '#cbd5e1' : currColors[i % currColors.length]);
    filterKey = 'currency';


    if (selectedFilterValue) displayData = displayData.filter(d => d.currency === selectedFilterValue);


    toggleBtn.innerHTML = '<svg class="sf-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><line x1="2.5" y1="12" x2="21.5" y2="12"/><path d="M12 3a14 14 0 0 1 0 18"/><path d="M12 3a14 14 0 0 0 0 18"/></svg>';
    cardTitle.innerText = selectedFilterValue ? `貨幣分佈（${selectedFilterValue}）` : '貨幣分佈';
    buildUnifiedPieChart('categoryUnifiedChart', labels, amounts, colors, filterKey);
  } else if (currentMainChartMode === 'sunsat') {
    toggleBtn.innerHTML = '<svg class="sf-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="7.05" y2="7.05"/><line x1="16.95" y1="16.95" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="7.05" y2="16.95"/><line x1="16.95" y1="7.05" x2="19.07" y2="4.93"/></svg>';
    cardTitle.innerText = selectedWeekdayFilter !== null ? `星期消費趨勢（週${['日','一','二','三','四','五','六'][selectedWeekdayFilter]}）` : '星期消費趨勢';
    buildMainSunSatChart('categoryUnifiedChart', activeData);
  }


  lastTxListSourceData = displayData;
  renderTransactionListOnly();
}


function getDoughnutLegendLabels(chart, totalSum, filterKey, rawLabels) {
  const dataset = chart.data.datasets[0];
  return chart.data.labels.map((label, i) => {
    const value = dataset.data[i];
    const pct = totalSum > 0 ? ((value / totalSum) * 100).toFixed(1) + '%' : '0%';
    const itemKey = rawLabels ? rawLabels[i] : null;
    const isDimmed = selectedFilterValue && itemKey && itemKey !== selectedFilterValue;
    return { 
      text: `${label} ($${value.toFixed(1)} / ${pct})`, 
      fillStyle: dataset.backgroundColor[i], 
      hidden: isDimmed,
      index: i 
    };
  });
}


// ==========================================
// 🍎 Apple Health × Wallet Chart Helpers
// ==========================================
function isDarkModeNow() {
  return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
}

function formatCompactCurrency(val) {
  if (typeof isPrivacyMasked === 'function' && isPrivacyMasked()) return '••••';
  const n = Number(val) || 0;
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1000000) return `${sign}$${(abs / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
  if (abs >= 1000) return `${sign}$${(abs / 1000).toFixed(abs >= 10000 ? 0 : 1).replace(/\.0$/, '')}k`;
  return `${sign}$${Math.round(abs)}`;
}

function formatExactCurrency(val) {
  if (typeof isPrivacyMasked === 'function' && isPrivacyMasked()) return '$••••';
  const n = Number(val) || 0;
  return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

function getAppleTooltipConfig(totalSum) {
  return {
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    titleColor: '#f8fafc',
    bodyColor: '#e2e8f0',
    borderColor: 'rgba(148, 163, 184, 0.24)',
    borderWidth: 1,
    cornerRadius: 12,
    padding: 10,
    boxPadding: 5,
    usePointStyle: true,
    titleFont: { size: 12, weight: '700' },
    bodyFont: { size: 12, weight: '600' },
    callbacks: {
      label: function(ctx) {
        const val = typeof ctx.parsed === 'number'
          ? ctx.parsed
          : (ctx.parsed && typeof ctx.parsed.y === 'number' && ctx.chart.options.indexAxis !== 'y'
              ? ctx.parsed.y
              : (ctx.parsed && typeof ctx.parsed.x === 'number' ? ctx.parsed.x : 0));
        const label = ctx.dataset.label || ctx.label || '';
        if (typeof totalSum === 'number' && totalSum > 0) {
          const pct = ((val / totalSum) * 100).toFixed(1);
          return ` ${label}: ${formatExactCurrency(val)} (${pct}%)`;
        }
        return ` ${label ? label + ': ' : ''}${formatExactCurrency(val)}`;
      }
    }
  };
}

function getAppleScaleConfig(opts) {
  const o = opts || {};
  const dark = isDarkModeNow();
  const tickColor = dark ? '#94a3b8' : '#64748b';
  const catTickColor = dark ? '#cbd5e1' : '#334155';
  const gridColor = dark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(148, 163, 184, 0.18)';

  const valueAxis = {
    stacked: !!o.stacked,
    beginAtZero: true,
    border: { display: false },
    grid: {
      color: gridColor,
      tickLength: 0
    },
    ticks: {
      color: tickColor,
      font: { size: 11, weight: '500' },
      maxTicksLimit: 5,
      padding: 6,
      callback: function(v) { return formatCompactCurrency(v); }
    }
  };

  const categoryAxis = {
    stacked: !!o.stacked,
    border: { display: false },
    grid: { display: false },
    ticks: {
      color: catTickColor,
      font: { size: 11, weight: '600' },
      padding: 4
    }
  };

  return o.horizontal
    ? { x: valueAxis, y: categoryAxis }
    : { x: categoryAxis, y: valueAxis };
}

function getAppleLegendConfig(extraOpts) {
  const dark = isDarkModeNow();
  return Object.assign({
    position: 'bottom',
    labels: {
      usePointStyle: true,
      pointStyle: 'circle',
      boxWidth: 8,
      boxHeight: 8,
      padding: 12,
      color: dark ? '#cbd5e1' : '#475569',
      font: { size: 11, weight: '600' }
    }
  }, extraOpts || {});
}

const appleDoughnutCenterPlugin = {
  id: 'appleDoughnutCenter',
  afterDraw(chart) {
    if (chart.config.type !== 'doughnut') return;
    const meta = chart.getDatasetMeta(0);
    if (!meta || !meta.data || !meta.data.length) return;
    const firstArc = meta.data[0];
    const cx = firstArc.x;
    const cy = firstArc.y;
    const dataset = chart.data.datasets[0];
    const rawData = dataset.data || [];
    const rawKeys = chart.data.rawKeys || chart.data.labels || [];

    let visibleTotal = 0;
    let visibleCount = 0;
    rawData.forEach((v, idx) => {
      if (chart.getDataVisibility(idx)) {
        visibleTotal += (Number(v) || 0);
        if ((Number(v) || 0) > 0) visibleCount++;
      }
    });

    const active = chart.getActiveElements();
    let focusIdx = -1;
    if (active && active.length > 0) {
      focusIdx = active[0].index;
    } else if (chart.data.clickableFilter && selectedFilterValue) {
      focusIdx = rawKeys.indexOf(selectedFilterValue);
    }

    let topText = '總支出';
    let mainVal = visibleTotal;
    let subText = visibleCount > 0 ? `${visibleCount} 項分類` : '暫無資料';

    if (focusIdx >= 0 && focusIdx < rawData.length && chart.getDataVisibility(focusIdx)) {
      const rawLabel = String(rawKeys[focusIdx] || chart.data.labels[focusIdx] || '');
      topText = rawLabel.length > 8 ? rawLabel.slice(0, 8) + '…' : rawLabel;
      mainVal = Number(rawData[focusIdx]) || 0;
      const pct = visibleTotal > 0 ? ((mainVal / visibleTotal) * 100).toFixed(1) : '0.0';
      subText = `${pct}%`;
    }

    const amountText = mainVal >= 100000
      ? formatCompactCurrency(mainVal)
      : ('$' + Math.round(mainVal).toLocaleString('en-US'));

    const dark = isDarkModeNow();
    const { ctx } = chart;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
    ctx.fillStyle = dark ? '#94a3b8' : '#64748b';
    ctx.fillText(topText, cx, cy - 18);

    const mainSize = amountText.length > 8 ? 16 : 20;
    ctx.font = `800 ${mainSize}px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif`;
    ctx.fillStyle = dark ? '#f8fafc' : '#0f172a';
    ctx.fillText(amountText, cx, cy + 2);

    ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
    ctx.fillStyle = dark ? '#94a3b8' : '#64748b';
    ctx.fillText(subText, cx, cy + 21);

    ctx.restore();
  }
};

function ensureAppleDoughnutDom(canvasId) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return null;
  const container = canvas.closest('.chart-container');
  if (!container) return null;

  container.classList.add('apple-doughnut-mode');

  if (!canvas.parentElement.classList.contains('apple-doughnut-canvas-box')) {
    const box = document.createElement('div');
    box.className = 'apple-doughnut-canvas-box';
    canvas.parentElement.insertBefore(box, canvas);
    box.appendChild(canvas);
  }

  let legendEl = container.querySelector('.apple-chart-legend');
  if (!legendEl) {
    legendEl = document.createElement('div');
    legendEl.className = 'apple-chart-legend';
    legendEl.id = `legend-${canvasId}`;
    container.appendChild(legendEl);
  }
  return legendEl;
}

function clearAppleChartLegend(canvasId) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const container = canvas.closest('.chart-container');
  if (!container) return;

  container.classList.remove('apple-doughnut-mode');
  const box = container.querySelector('.apple-doughnut-canvas-box');
  if (box && canvas.parentElement === box) {
    container.insertBefore(canvas, box);
    box.remove();
  }
  const legendEl = container.querySelector('.apple-chart-legend');
  if (legendEl) legendEl.remove();
}

function renderAppleDoughnutLegend(canvasId, formattedLabels, rawKeys, data, colors, totalSum, clickableFilter, filterKey) {
  const legendEl = ensureAppleDoughnutDom(canvasId);
  if (!legendEl) return;

  if (!formattedLabels || formattedLabels.length === 0 || totalSum <= 0) {
    legendEl.innerHTML = '<div class="apple-legend-empty">此時段暫無支出記錄</div>';
    return;
  }

  legendEl.innerHTML = '';
  formattedLabels.forEach((label, i) => {
    const val = Number(data[i]) || 0;
    const pctNum = totalSum > 0 ? (val / totalSum) * 100 : 0;
    const pctStr = pctNum.toFixed(1) + '%';
    const rawKey = rawKeys[i];
    const color = Array.isArray(colors) ? colors[i % colors.length] : '#4f46e5';

    let nameHtml = escapeHtml(label);
    if (filterKey === 'payment' && rawKey) {
      const info = getPaymentInfo(rawKey);
      nameHtml = `${renderIconHtml(info.emoji)}<span>${escapeHtml(rawKey)}</span>`;
    } else if (filterKey === 'category' && rawKey) {
      const info = getCategoryInfo(rawKey);
      let catBudgetBadge = '';
      const { categoryBudgets } = getBudgetSettings();
      const catLimit = parseFloat(categoryBudgets && categoryBudgets[rawKey]);
      if (isFinite(catLimit) && catLimit > 0 && !isRangeMode && activeStatMode === 'monthly') {
        const bPct = Math.round((val / catLimit) * 100);
        const bCls = bPct >= 100 ? ' over' : (bPct >= 80 ? ' warn' : '');
        catBudgetBadge = `<span class="cat-budget-pill${bCls}">${bPct >= 100 ? '超支 ' : '預算 '}${bPct}%</span>`;
      }
      nameHtml = `${renderIconHtml(info.emoji)}<span>${escapeHtml(rawKey)}</span>${catBudgetBadge}`;
    }

    const isSelected = clickableFilter && selectedFilterValue === rawKey;
    const isDimmed = clickableFilter && selectedFilterValue && selectedFilterValue !== rawKey;

    const row = document.createElement('div');
    row.className = 'apple-legend-row' + (isSelected ? ' selected' : '') + (isDimmed ? ' dimmed' : '');
    row.innerHTML = `
      <div class="apple-legend-top">
        <div class="apple-legend-left">
          <span class="apple-legend-dot" style="background:${color};"></span>
          <span class="apple-legend-name">${nameHtml}</span>
        </div>
        <div class="apple-legend-right">
          <span class="apple-legend-amt">${formatExactCurrency(val)}</span>
          <span class="apple-legend-pct">${pctStr}</span>
        </div>
      </div>
      <div class="apple-legend-bar-track">
        <div class="apple-legend-bar-fill" style="width:${Math.max(2, Math.min(100, pctNum))}%; background:${color};"></div>
      </div>
    `;

    row.addEventListener('mouseenter', function() {
      const ch = charts[canvasId];
      if (ch && ch.getDataVisibility(i)) {
        ch.setActiveElements([{ datasetIndex: 0, index: i }]);
        ch.update('none');
      }
    });
    row.addEventListener('mouseleave', function() {
      const ch = charts[canvasId];
      if (ch) {
        ch.setActiveElements([]);
        ch.update('none');
      }
    });
    row.addEventListener('click', function() {
      if (clickableFilter) {
        selectedFilterValue = (selectedFilterValue === rawKey) ? null : rawKey;
        updateDashboard();
      } else {
        const ch = charts[canvasId];
        if (ch) {
          ch.toggleDataVisibility(i);
          row.classList.toggle('dimmed', !ch.getDataVisibility(i));
          ch.update();
        }
      }
    });

    legendEl.appendChild(row);
  });

  // 💳 支付方式圖例下方：若有已識別發卡銀行嘅信用卡紀錄，自動顯示各卡簽賬細分（一按即可篩查該卡明細）
  if (filterKey === 'payment' && Array.isArray(lastFilteredDataForCharts)) {
    const ccMap = {};
    lastFilteredDataForCharts.forEach(d => {
      if (d.payment === 'CreditCard' && d.cardName && String(d.cardName).trim() && d.amount > 0) {
        const cn = String(d.cardName).trim();
        ccMap[cn] = roundMoney((ccMap[cn] || 0) + d.amount);
      }
    });
    const ccEntries = Object.entries(ccMap).sort((a, b) => b[1] - a[1]);
    if (ccEntries.length > 0) {
      const box = document.createElement('div');
      box.className = 'cc-breakdown-box';
      box.innerHTML = `<div class="cc-breakdown-title">💳 信用卡簽賬細分（點擊篩選明細）</div><div class="cc-breakdown-chips"></div>`;
      const chipsWrap = box.querySelector('.cc-breakdown-chips');
      ccEntries.forEach(([bank, amt]) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'cc-breakdown-chip';
        chip.innerHTML = `<span>${escapeHtml(bank)}</span><b class="apple-legend-amt">${formatExactCurrency(amt)}</b>`;
        chip.addEventListener('click', function() {
          const wrap = document.getElementById('txSearchWrap');
          const btn = document.getElementById('txSearchToggleBtn');
          const inp = document.getElementById('txSearchInput');
          if (wrap) wrap.classList.add('open');
          if (btn) btn.classList.add('active');
          if (inp) inp.value = bank;
          txSearchQuery = bank;
          const clearBtn = document.getElementById('txSearchClear');
          if (clearBtn) clearBtn.classList.add('show');
          if (window.innerWidth < 1024 && typeof switchBottomTab === 'function') {
            switchBottomTab('list');
          }
          updateDashboard();
        });
        chipsWrap.appendChild(chip);
      });
      legendEl.appendChild(box);
    }
  }
}

function buildAppleDoughnutChart(canvasId, formattedLabels, rawKeys, data, colors, filterKey, clickableFilter) {
  ensureAppleDoughnutDom(canvasId);
  const ctx = document.getElementById(canvasId).getContext('2d');
  if (charts[canvasId]) charts[canvasId].destroy();

  const totalSum = data.reduce((a, b) => a + (Number(b) || 0), 0);

  charts[canvasId] = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: formattedLabels,
      rawKeys: rawKeys,
      filterKey: filterKey,
      clickableFilter: !!clickableFilter,
      datasets: [{
        data: data,
        backgroundColor: colors,
        borderWidth: 0,
        borderRadius: 6,
        spacing: 3,
        hoverOffset: 6
      }]
    },
    plugins: [appleDoughnutCenterPlugin],
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '72%',
      animation: { duration: 220 },
      onClick: clickableFilter ? function(e, elements) {
        if (elements && elements.length > 0) {
          const clickedVal = rawKeys[elements[0].index];
          selectedFilterValue = (selectedFilterValue === clickedVal) ? null : clickedVal;
          updateDashboard();
        }
      } : undefined,
      plugins: {
        legend: { display: false },
        tooltip: getAppleTooltipConfig(totalSum)
      }
    }
  });

  renderAppleDoughnutLegend(canvasId, formattedLabels, rawKeys, data, colors, totalSum, !!clickableFilter, filterKey);
}

function buildUnifiedPieChart(canvasId, labels, data, colors, filterKey) {
  const formattedLabels = labels.map(item => {
    if (filterKey === 'category') {
      let info = getCategoryInfo(item);
      let fallback = DEFAULT_CATEGORY_CONFIG[item] ? DEFAULT_CATEGORY_CONFIG[item].emoji : '🏷️';
      return `${getChartCleanEmoji(info.emoji, fallback)} ${item}`;
    }
    if (filterKey === 'payment') {
      let info = getPaymentInfo(item);
      let fallback = DEFAULT_PAYMENT_CONFIG[item] ? DEFAULT_PAYMENT_CONFIG[item].emoji : '💳';
      return `${getChartCleanEmoji(info.emoji, fallback)} ${item}`;
    }
    if (filterKey === 'currency') {
      const currIcons = { 'HKD': '🇭🇰', 'USD': '🇺🇸', 'JPY': '🇯🇵', 'CNY': '🇨🇳', 'EUR': '💶', 'TWD': '🇹🇼', 'GBP': '🇬🇧', 'KRW': '🇰🇷' };
      return `${currIcons[item] || '💵'} ${item}`;
    }
    return item;
  });
  buildAppleDoughnutChart(canvasId, formattedLabels, labels, data, colors, filterKey, true);
}

function buildUnifiedBarChart(canvasId, labels, data, colors) {
  clearAppleChartLegend(canvasId);
  const ctx = document.getElementById(canvasId).getContext('2d');
  if (charts[canvasId]) charts[canvasId].destroy();

  const totalSum = data.reduce((a, b) => a + (Number(b) || 0), 0);
  const formattedLabels = labels.map(item => {
    let info = getCategoryInfo(item);
    return `${getChartCleanEmoji(info.emoji, '🏷️')} ${item}`;
  });

  charts[canvasId] = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: formattedLabels,
      datasets: [{
        label: '支出',
        data: data,
        backgroundColor: colors,
        borderRadius: 8,
        borderSkipped: false,
        maxBarThickness: 22
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 200 },
      onClick: function(e, elements) {
        if (elements && elements.length > 0) {
          const clickedVal = labels[elements[0].index];
          selectedFilterValue = (selectedFilterValue === clickedVal) ? null : clickedVal;
          updateDashboard();
        }
      },
      plugins: {
        legend: { display: false },
        tooltip: getAppleTooltipConfig(totalSum)
      },
      scales: getAppleScaleConfig({ horizontal: true })
    }
  });
}

// 🍎 Apple Screen Time 風格：每一段堆疊都係獨立圓角膠囊 + 透明呼吸間距 + 浮動平均線徽章
const appleStackedPillPlugin = {
  id: 'appleStackedPill',
  beforeDatasetDraw(chart, args) {
    if (!args || !args.meta || args.meta.type !== 'bar') return true;
    const { ctx } = chart;
    const dataset = chart.data.datasets[args.index];
    const bars = args.meta.data || [];

    ctx.save();
    bars.forEach((bar, i) => {
      const val = Number(dataset.data[i]) || 0;
      if (bar.skip || val <= 0) return;

      const w = Math.min(bar.width || 18, 22);
      const x = bar.x - w / 2;
      const rawTop = Math.min(bar.y, bar.base);
      const rawBottom = Math.max(bar.y, bar.base);
      const rawH = rawBottom - rawTop;
      if (rawH <= 0.3) return;

      let y = rawTop;
      let h = rawH;
      if (rawH > 5.5) {
        y = rawTop + 1.25;
        h = rawH - 2.5;
      } else {
        h = Math.max(rawH, 2.5);
      }

      const r = Math.min(6, w / 2, h / 2);
      const color = Array.isArray(dataset.backgroundColor)
        ? dataset.backgroundColor[i]
        : dataset.backgroundColor;

      ctx.fillStyle = color || '#4f46e5';
      drawRoundRect(ctx, x, y, w, h, r);
      ctx.fill();
    });
    ctx.restore();
    return false; // 取消 Chart.js 傳統方塊繪製，保留全部原生點擊/Hover/Tooltip 功能
  },
  afterDatasetsDraw(chart) {
    const lineDsIndex = chart.data.datasets.findIndex(ds => ds.type === 'line' && ds.data && ds.data.length > 0);
    if (lineDsIndex === -1) return;
    const avgVal = Number(chart.data.datasets[lineDsIndex].data[0]) || 0;
    if (avgVal <= 0) return;

    const yScale = chart.scales && chart.scales.y;
    const area = chart.chartArea;
    if (!yScale || !area) return;

    const lineY = yScale.getPixelForValue(avgVal);
    if (lineY < area.top + 8 || lineY > area.bottom - 8) return;

    const badgeText = `Avg ${formatCompactCurrency(avgVal)}`;
    const { ctx } = chart;
    ctx.save();
    ctx.font = '700 10px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
    const textW = ctx.measureText(badgeText).width;
    const pillW = textW + 14;
    const pillH = 18;
    const pillX = area.right - pillW - 2;
    const pillY = Math.max(area.top + 2, lineY - pillH - 4);

    ctx.fillStyle = 'rgba(244, 63, 94, 0.90)';
    drawRoundRect(ctx, pillX, pillY, pillW, pillH, 9);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, pillX + pillW / 2, pillY + pillH / 2 + 0.5);
    ctx.restore();
  }
};

function buildMainTrendChart(canvasId, datasets) {
  clearAppleChartLegend(canvasId);
  const ctx = document.getElementById(canvasId).getContext('2d');
  if (charts[canvasId]) charts[canvasId].destroy();

  const legendCfg = getAppleLegendConfig();
  legendCfg.labels.filter = (item) => !item.text.includes('月平均');
  legendCfg.labels.padding = 10;
  legendCfg.labels.font = { size: 10.5, weight: '600' };

  charts[canvasId] = new Chart(ctx, {
    type: 'bar',
    data: { labels: ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'], datasets: datasets },
    plugins: [appleStackedPillPlugin],
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 220 },
      datasets: {
        bar: { barPercentage: 0.56, categoryPercentage: 0.78, maxBarThickness: 22 }
      },
      plugins: {
        legend: legendCfg,
        tooltip: getAppleTooltipConfig()
      },
      scales: getAppleScaleConfig({ stacked: true })
    }
  });
}

function buildMainSunSatChart(canvasId, targetData) {
  clearAppleChartLegend(canvasId);
  const ctx = document.getElementById(canvasId).getContext('2d');
  if (charts[canvasId]) charts[canvasId].destroy();

  const categoryTotals = {};
  targetData.forEach(d => {
    if (d.amount > 0) categoryTotals[d.category] = roundMoney((categoryTotals[d.category] || 0) + d.amount);
  });
  const sortedCategories = Object.keys(categoryTotals).sort((a, b) => categoryTotals[b] - categoryTotals[a]);

  const grayShades = ['#334155', '#475569', '#64748b', '#94a3b8', '#cbd5e1', '#e2e8f0', '#f1f5f9'];

  const datasets = sortedCategories.map((cat, datasetIndex) => {
    const dayData = Array(7).fill(0);
    targetData.filter(d => d.category === cat).forEach(d => {
      let dayOfWeek = parseLocalDate(d.dateStr).getDay();
      if (dayOfWeek >= 0 && dayOfWeek <= 6) dayData[dayOfWeek] = roundMoney(dayData[dayOfWeek] + d.amount);
    });
    const clampedDayData = dayData.map(v => Math.max(0, v));
    const baseColor = getCategoryInfo(cat).color;
    const bgColors = clampedDayData.map((val, dayIndex) => {
      if (selectedWeekdayFilter !== null && selectedWeekdayFilter !== dayIndex) {
        return grayShades[datasetIndex % grayShades.length];
      }
      return baseColor;
    });
    let iconInfo = getCategoryInfo(cat);
    return {
      label: `${getChartCleanEmoji(iconInfo.emoji, '🏷️')} ${cat}`,
      data: clampedDayData,
      backgroundColor: bgColors,
      borderRadius: 6,
      borderSkipped: false,
      legendColor: baseColor
    };
  });

  const totalSunSat = targetData.reduce((sum, d) => sum + d.amount, 0);
  const dailyAvg = totalSunSat / 7;
  datasets.push({
    type: 'line',
    label: `日平均 ($${dailyAvg.toFixed(1)})`,
    data: Array(7).fill(dailyAvg),
    borderColor: 'rgba(244, 63, 94, 0.85)',
    borderWidth: 1.8,
    borderDash: [5, 5],
    pointRadius: 0,
    fill: false,
    stack: 'averageStack',
    order: -1
  });

  const legendCfg = getAppleLegendConfig();
  legendCfg.labels.filter = (item) => !item.text.includes('日平均');
  legendCfg.labels.padding = 9;
  legendCfg.labels.boxWidth = 7;
  legendCfg.labels.boxHeight = 7;
  legendCfg.labels.font = { size: 10.5, weight: '600' };
  legendCfg.labels.generateLabels = function(chart) {
    return chart.data.datasets.map((dataset, i) => {
      if (dataset.type === 'line') return null;
      return {
        text: dataset.label,
        fillStyle: dataset.legendColor || dataset.backgroundColor,
        strokeStyle: dataset.legendColor || dataset.backgroundColor,
        fontColor: isDarkModeNow() ? '#cbd5e1' : '#475569',
        hidden: !chart.isDatasetVisible(i),
        index: i
      };
    }).filter(Boolean);
  };

  charts[canvasId] = new Chart(ctx, {
    type: 'bar',
    data: { labels: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], datasets: datasets },
    plugins: [appleStackedPillPlugin],
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 220 },
      datasets: {
        bar: { barPercentage: 0.56, categoryPercentage: 0.78, maxBarThickness: 22 }
      },
      onClick: function(e, elements) {
        if (elements && elements.length > 0) {
          const dayIndex = elements[0].index;
          selectedWeekdayFilter = (selectedWeekdayFilter === dayIndex) ? null : dayIndex;
          updateDashboard();
        }
      },
      plugins: {
        legend: legendCfg,
        tooltip: getAppleTooltipConfig()
      },
      scales: getAppleScaleConfig({ stacked: true })
    }
  });
}


function toggleView() {
  isPieView = !isPieView;
  const chartSec = document.getElementById('chartSection');
  chartSec.style.display = isPieView ? 'block' : 'none';
  chartSec.classList.toggle('active', isPieView);
  document.getElementById('allChartsToggleBtn').innerHTML = isPieView
    ? '<svg class="sf-ico" viewBox="0 0 24 24"><polyline points="18 15 12 9 6 15"/></svg><span>收起圖表</span>'
    : '<svg class="sf-ico" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg><span>全部圖表</span>';
  if (isPieView) {
    renderCharts(lastFilteredDataForCharts.length ? lastFilteredDataForCharts : allData);
    lastRenderedAllChartsVersion = lastDashboardDataVersion;
  }
}


function renderCharts(targetData) {
  const showSunSat = currentMainChartMode !== 'sunsat';
  const showCatShare = currentMainChartMode !== 'pie';
  const showCatBreakdown = currentMainChartMode !== 'bar';
  const showPayment = currentMainChartMode !== 'payment';
  const showCurrency = currentMainChartMode !== 'currency';

  document.getElementById('allChartsSunSatCard').style.display = showSunSat ? 'block' : 'none';
  document.getElementById('allChartsCatCard').style.display = showCatShare ? 'block' : 'none';
  document.getElementById('allChartsCatBreakdownCard').style.display = showCatBreakdown ? 'block' : 'none';
  document.getElementById('allChartsPayCard').style.display = showPayment ? 'block' : 'none';
  document.getElementById('allChartsCurrCard').style.display = showCurrency ? 'block' : 'none';

  // 1. Sun-Sat Stacked Bar Chart
  if (showSunSat) {
    buildMainSunSatChart('sunSatChart', targetData);
  }

  // 2. Category Share Chart (Apple 72% Ring + Ranked HTML Legend, filter val > 0)
  if (showCatShare) {
    const catMap = {};
    targetData.forEach(d => { catMap[d.category] = roundMoney((catMap[d.category] || 0) + d.amount); });
    let allSortedCat = Object.keys(catMap).map(k => ({ key: k, val: catMap[k] })).sort((a,b) => b.val - a.val);
    let sortedCat = allSortedCat.filter(x => x.val > 0);
    const catLabels = sortedCat.map(x => x.key);
    const catVals = sortedCat.map(x => x.val);
    const catColors = sortedCat.map(x => getCategoryInfo(x.key).color);
    const formattedCatLabels = catLabels.map(item => {
      let info = getCategoryInfo(item);
      return `${getChartCleanEmoji(info.emoji, '🏷️')} ${item}`;
    });
    buildAppleDoughnutChart('categoryChart', formattedCatLabels, catLabels, catVals, catColors, 'category', false);
  }

  // 3. Category Breakdown Horizontal Bar Chart
  if (showCatBreakdown) {
    const catMap = {};
    targetData.forEach(d => { catMap[d.category] = roundMoney((catMap[d.category] || 0) + d.amount); });
    let sortedCat = Object.keys(catMap).map(k => ({ key: k, val: catMap[k] })).sort((a,b) => b.val - a.val);
    const catLabels = sortedCat.map(x => x.key);
    const catVals = sortedCat.map(x => x.val);
    const catColors = sortedCat.map(x => getCategoryInfo(x.key).color);
    const catSum = roundMoney(catVals.reduce((a, b) => a + b, 0));
    const formattedCatLabels = catLabels.map(item => {
      let info = getCategoryInfo(item);
      return `${getChartCleanEmoji(info.emoji, '🏷️')} ${item}`;
    });

    clearAppleChartLegend('categoryBreakdownChart');
    const catBDCtx = document.getElementById('categoryBreakdownChart').getContext('2d');
    if (charts['categoryBreakdownChart']) charts['categoryBreakdownChart'].destroy();
    charts['categoryBreakdownChart'] = new Chart(catBDCtx, {
      type: 'bar',
      data: {
        labels: formattedCatLabels,
        datasets: [{
          label: '支出',
          data: catVals,
          backgroundColor: catColors,
          borderRadius: 8,
          borderSkipped: false,
          maxBarThickness: 22
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 200 },
        plugins: {
          legend: { display: false },
          tooltip: getAppleTooltipConfig(catSum)
        },
        scales: getAppleScaleConfig({ horizontal: true })
      }
    });
  }

  // 4. Payment Method Share Chart (Apple 72% Ring + Ranked HTML Legend, filter val > 0)
  if (showPayment) {
    const payMap = {};
    targetData.forEach(d => { payMap[d.payment] = roundMoney((payMap[d.payment] || 0) + d.amount); });
    let sortedPay = Object.keys(payMap).map(k => ({ key: k, val: payMap[k] })).sort((a,b) => b.val - a.val).filter(x => x.val > 0);
    const payLabels = sortedPay.map(x => x.key);
    const payVals = sortedPay.map(x => x.val);
    const payColors = sortedPay.map(x => getPaymentInfo(x.key).color);
    const formattedPayLabels = payLabels.map(item => {
      let info = getPaymentInfo(item);
      let fallbackEmoji = DEFAULT_PAYMENT_CONFIG[item] ? DEFAULT_PAYMENT_CONFIG[item].emoji : '💳';
      return `${getChartCleanEmoji(info.emoji, fallbackEmoji)} ${item}`;
    });
    buildAppleDoughnutChart('paymentChart', formattedPayLabels, payLabels, payVals, payColors, 'payment', false);
  }

  // 5. Currency Distribution Chart (Apple 72% Ring + Ranked HTML Legend, filter val > 0)
  if (showCurrency) {
    const currMap = {};
    targetData.forEach(d => { currMap[d.currency] = roundMoney((currMap[d.currency] || 0) + d.amount); });
    let sortedCurr = Object.keys(currMap).map(k => ({ key: k, val: currMap[k] })).sort((a,b) => b.val - a.val).filter(x => x.val > 0);
    const currIcons = { 'HKD': '🇭🇰', 'USD': '🇺🇸', 'JPY': '🇯🇵', 'CNY': '🇨🇳', 'EUR': '💶', 'TWD': '🇹🇼', 'GBP': '🇬🇧', 'KRW': '🇰🇷', 'THB': '🇹🇭', 'SGD': '🇸🇬', 'AUD': '🇦🇺', 'CAD': '🇨🇦', 'NZD': '🇳🇿', 'MOP': '🇲🇴', 'MYR': '🇲🇾', 'CHF': '🇨🇭' };
    const currRawKeys = sortedCurr.map(x => x.key);
    const currLabels = sortedCurr.map(x => `${currIcons[x.key] || '💵'} ${x.key}`);
    const currVals = sortedCurr.map(x => x.val);
    const currColorsList = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#f43f5e', '#8b5cf6'];
    buildAppleDoughnutChart('currencyChart', currLabels, currRawKeys, currVals, currColorsList, 'currency', false);
  }
}

let isDailyTrendMode = false; // 紀錄目前是否為每日趨勢圖模式


// 1. 切換日曆與每日趨勢圖的顯示狀態
function toggleDailyTrendView() {
  isDailyTrendMode = !isDailyTrendMode;
  updateDashboard(); // 重新整理畫面
}


// 2. 繪製每日金額趨勢圖（X軸：每日，Y軸：金額，帶紅色平均虛線）
// 繪製每日金額趨勢圖（全英文介面）
function renderDailyTrendChart(year, month, monthData) {
  const canvasId = 'dailyTrendCanvas';
  const ctx = document.getElementById(canvasId).getContext('2d');
  if (charts[canvasId]) charts[canvasId].destroy();


  const lastDay = new Date(year, month, 0).getDate();
  let daysLabels = [];
  let dailyAmounts = Array(lastDay).fill(0);


  monthData.forEach(d => {
    if (d.day >= 1 && d.day <= lastDay) {
      dailyAmounts[d.day - 1] += d.amount;
    }
  });


  for (let i = 1; i <= lastDay; i++) {
    daysLabels.push(i);
  }


  const totalSum = dailyAmounts.reduce((a, b) => a + b, 0);
  const dailyAvg = totalSum / lastDay;
  const avgLineData = Array(lastDay).fill(dailyAvg);


  const maskedDailyAvg = (typeof isPrivacyMasked === 'function' && isPrivacyMasked()) ? '$••••' : `$${dailyAvg.toFixed(1)}`;
  document.getElementById('dailyTrendTitle').innerHTML = `<svg class="sf-ico" viewBox="0 0 24 24"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg><span>${year}年${month}月 每日消費趨勢（日均 ${maskedDailyAvg}）</span>`;


  const barGrad = ctx.createLinearGradient(0, 0, 0, 220);
  barGrad.addColorStop(0, 'rgba(79, 70, 229, 0.92)');
  barGrad.addColorStop(1, 'rgba(99, 102, 241, 0.35)');

  charts[canvasId] = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: daysLabels,
      datasets: [
        {
          type: 'line',
          label: `日均 (${maskedDailyAvg})`,
          data: avgLineData,
          borderColor: '#f43f5e',
          borderWidth: 1.8,
          borderDash: [5, 5],
          pointRadius: 0,
          fill: false,
          order: 0
        },
        {
          type: 'bar',
          label: '每日支出',
          data: dailyAmounts,
          backgroundColor: barGrad,
          hoverBackgroundColor: '#4f46e5',
          borderRadius: 6,
          borderSkipped: false,
          order: 1
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 200 },
      plugins: {
        legend: getAppleLegendConfig(),
        tooltip: getAppleTooltipConfig()
      },
      scales: getAppleScaleConfig()
    }
  });
}
