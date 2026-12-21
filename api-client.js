/**
 * 🔗 api-client.js — 獨立前端連線層（GitHub Pages ↔ Google Apps Script JSON API）
 * - 自動模擬 google.script.run，無需修改原有前端呼叫方式
 * - 使用 text/plain POST 避免 GAS CORS Preflight 錯誤
 * - 首次打開自動彈出「貼入 API 網址 & 私密 Token」設定畫面（只存於本機 localStorage）
 */
(function() {
  const CONN_KEY = 'wow_api_conn_v1';

  function getConn() {
    try {
      const raw = localStorage.getItem(CONN_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.apiUrl && parsed.token) return parsed;
      }
    } catch (e) {}
    return null;
  }

  function saveConn(apiUrl, token) {
    localStorage.setItem(CONN_KEY, JSON.stringify({
      apiUrl: String(apiUrl || '').trim(),
      token: String(token || '').trim()
    }));
  }

  function clearConn() {
    localStorage.removeItem(CONN_KEY);
  }

  async function callGasApi(action, args, customConn) {
    const conn = customConn || getConn();
    if (!conn || !conn.apiUrl || !conn.token) {
      window.openApiConnectModal(false);
      throw new Error('請先設定 Google Sheet API 網址同私密 Token');
    }

    const res = await fetch(conn.apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        token: conn.token,
        action: action,
        args: args || []
      }),
      redirect: 'follow'
    });

    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch (e) {
      throw new Error('API 回傳格式錯誤（請確認 GAS 部署存取權已設為「任何人」）');
    }

    if (json && json.status === 'Error' && String(json.message || '').includes('Token')) {
      window.openApiConnectModal(true, '⛔ Token 不正確，請重新檢查設定');
    }
    return json;
  }

  function makeRunner(successCb, failureCb) {
    return new Proxy({}, {
      get: function(_target, prop) {
        if (prop === 'withSuccessHandler') {
          return function(fn) { return makeRunner(fn, failureCb); };
        }
        if (prop === 'withFailureHandler') {
          return function(fn) { return makeRunner(successCb, fn); };
        }
        return function() {
          const args = Array.prototype.slice.call(arguments);
          callGasApi(String(prop), args)
            .then(function(data) {
              if (typeof successCb === 'function') successCb(data);
            })
            .catch(function(err) {
              if (typeof failureCb === 'function') failureCb(err);
              else console.error('GAS API Error:', prop, err);
            });
        };
      }
    });
  }

  // 只喺獨立前端環境（非 GAS iframe）啟用 Proxy
  if (typeof window.google === 'undefined' || !window.google.script || !window.google.script.run) {
    window.google = {
      script: {
        get run() {
          return makeRunner(null, null);
        }
      }
    };
  }

  // 🎨 首次設定 / 修改連線 Modal UI
  function ensureModalDom() {
    if (document.getElementById('wowConnectOverlay')) return;
    const style = document.createElement('style');
    style.textContent = `
      #wowConnectOverlay {
        display: none;
        position: fixed;
        inset: 0;
        z-index: 99999;
        background: rgba(15, 23, 42, 0.72);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        align-items: center;
        justify-content: center;
        padding: 18px;
        font-family: -apple-system, BlinkMacSystemFont, "PingFang HK", "Noto Sans TC", sans-serif;
      }
      #wowConnectOverlay.show { display: flex; }
      .wow-conn-card {
        width: 100%;
        max-width: 420px;
        background: #ffffff;
        color: #1e293b;
        border-radius: 22px;
        padding: 22px 20px;
        box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35);
      }
      @media (prefers-color-scheme: dark) {
        .wow-conn-card { background: #1e293b; color: #f8fafc; border: 1px solid #334155; }
        .wow-conn-input { background: #0f172a !important; color: #f8fafc !important; border-color: #334155 !important; }
      }
      .wow-conn-title { font-size: 19px; font-weight: 800; margin: 0 0 6px; }
      .wow-conn-sub { font-size: 12px; color: #64748b; margin: 0 0 16px; line-height: 1.5; }
      .wow-conn-label { display: block; font-size: 12px; font-weight: 700; margin: 0 0 5px; }
      .wow-conn-input {
        width: 100%;
        box-sizing: border-box;
        padding: 11px 12px;
        border: 1.5px solid #cbd5e1;
        border-radius: 12px;
        font-size: 14px;
        margin-bottom: 12px;
        outline: none;
      }
      .wow-conn-input:focus { border-color: #d38301; }
      .wow-conn-msg { font-size: 12px; font-weight: 600; min-height: 18px; margin-bottom: 10px; color: #ef4444; }
      .wow-conn-msg.ok { color: #10b981; }
      .wow-conn-btns { display: flex; gap: 8px; }
      .wow-conn-btn {
        flex: 1;
        border: none;
        border-radius: 12px;
        padding: 12px;
        font-size: 14px;
        font-weight: 700;
        cursor: pointer;
      }
      .wow-conn-btn.primary { background: #d38301; color: #fff; }
      .wow-conn-btn.secondary { background: #e2e8f0; color: #334155; }
      .wow-conn-btn:disabled { opacity: 0.6; }
    `;
    document.head.appendChild(style);

    const div = document.createElement('div');
    div.id = 'wowConnectOverlay';
    div.innerHTML = `
      <div class="wow-conn-card">
        <div class="wow-conn-title">🔗 連接你嘅 Google Sheet</div>
        <p class="wow-conn-sub">請貼入你喺 Google Sheet 部署後取得嘅 API 網址同自設私密 Token。<br>🔒 網址同密碼只儲存於你呢部裝置，資料 100% 留喺你自己 Google Drive。</p>
        <label class="wow-conn-label" for="wowApiUrlInput">Google Apps Script API 網址</label>
        <input id="wowApiUrlInput" class="wow-conn-input" type="url" placeholder="https://script.google.com/macros/s/.../exec">
        <label class="wow-conn-label" for="wowApiTokenInput">私密 Token（SECRET_TOKEN）</label>
        <input id="wowApiTokenInput" class="wow-conn-input" type="password" placeholder="貼入你設定嘅隨機密碼">
        <div id="wowConnMsg" class="wow-conn-msg"></div>
        <div class="wow-conn-btns">
          <button type="button" id="wowConnCancelBtn" class="wow-conn-btn secondary" style="display:none;">取消</button>
          <button type="button" id="wowConnSaveBtn" class="wow-conn-btn primary">🚀 測試連線並儲存</button>
        </div>
      </div>
    `;
    document.body.appendChild(div);

    document.getElementById('wowConnCancelBtn').addEventListener('click', function() {
      div.classList.remove('show');
    });

    document.getElementById('wowConnSaveBtn').addEventListener('click', async function() {
      const url = document.getElementById('wowApiUrlInput').value.trim();
      const token = document.getElementById('wowApiTokenInput').value.trim();
      const msg = document.getElementById('wowConnMsg');
      const btn = this;

      if (!url || !url.startsWith('https://script.google.com/')) {
        msg.className = 'wow-conn-msg';
        msg.textContent = '請輸入正確嘅 Google Apps Script 網址（https://script.google.com/.../exec）';
        return;
      }
      if (!token) {
        msg.className = 'wow-conn-msg';
        msg.textContent = '請輸入私密 Token';
        return;
      }

      btn.disabled = true;
      btn.textContent = '⏳ 正在測試連線…';
      msg.className = 'wow-conn-msg';
      msg.textContent = '';

      try {
        const res = await callGasApi('ping', [], { apiUrl: url, token: token });
        if (res && res.status === 'Success') {
          saveConn(url, token);
          msg.className = 'wow-conn-msg ok';
          msg.textContent = '✅ 連線成功！正在載入你嘅帳本…';
          setTimeout(function() {
            div.classList.remove('show');
            window.location.reload();
          }, 500);
        } else {
          msg.textContent = '❌ 連線失敗：' + (res && res.message ? res.message : '請檢查 Token 或部署權限');
        }
      } catch (err) {
        msg.textContent = '❌ ' + (err && err.message ? err.message : '無法連線，請確認網址正確');
      } finally {
        btn.disabled = false;
        btn.textContent = '🚀 測試連線並儲存';
      }
    });
  }

  window.openApiConnectModal = function(allowCancel, presetMsg) {
    ensureModalDom();
    const conn = getConn();
    if (conn) {
      document.getElementById('wowApiUrlInput').value = conn.apiUrl;
      document.getElementById('wowApiTokenInput').value = conn.token;
    }
    const cancelBtn = document.getElementById('wowConnCancelBtn');
    cancelBtn.style.display = allowCancel ? 'inline-block' : 'none';
    const msgEl = document.getElementById('wowConnMsg');
    msgEl.className = 'wow-conn-msg';
    msgEl.textContent = presetMsg || '';
    document.getElementById('wowConnectOverlay').classList.add('show');
    const overlay = document.getElementById('loadingOverlay');
    if (overlay) overlay.classList.remove('active');
  };

  window.WowApiClient = {
    getConn: getConn,
    saveConn: saveConn,
    clearConn: clearConn,
    openSetup: function() { window.openApiConnectModal(true); }
  };

  // 頁面載入後若未設定連線，即刻彈出設定視窗
  document.addEventListener('DOMContentLoaded', function() {
    if (!getConn()) {
      window.openApiConnectModal(false);
    }
  });
})();
