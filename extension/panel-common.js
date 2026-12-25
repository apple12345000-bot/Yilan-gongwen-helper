// 宜蘭公文小幫手 v3：共用面板外殼（分頁式）＋設定區
// 設定存 chrome.storage.local（yghSettings），所有頁面共用。
(function () {
  window.YGH = window.YGH || {};
  var PRESETS = {
    blue:   { name: '藍（預設）', primary: '#2563eb', primary2: '#0ea5e9' },
    teal:   { name: '青綠沉穩', primary: '#0f766e', primary2: '#14b8a6' },
    slate:  { name: '深灰專業', primary: '#334155', primary2: '#64748b' },
    purple: { name: '紫色優雅', primary: '#7c3aed', primary2: '#a855f7' },
    amber:  { name: '琥珀溫暖', primary: '#b45309', primary2: '#f59e0b' }
  };
  var DEFAULTS = {
    preset: 'blue', customColor: '', opacity: 100, width: 360,
    features: { listCopy: true, dueHighlight: true, editorPanel: true, eattPanel: true },
    nameFmt: { date: true, docno: false, subject: true, len: 30, sep: '' }
  };
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function merge(base, patch) {
    var out = clone(base);
    Object.keys(patch || {}).forEach(function (k) {
      if (patch[k] && typeof patch[k] === 'object' && !Array.isArray(patch[k])) out[k] = merge(out[k] || {}, patch[k]);
      else out[k] = patch[k];
    });
    return out;
  }
  YGH.PRESETS = PRESETS; YGH.DEFAULTS = DEFAULTS;
  YGH.loadSettings = function (cb) {
    try {
      chrome.storage.local.get(['yghSettings', 'yghPanel', 'yghNameFmt'], function (r) {
        var s = merge(DEFAULTS, r.yghSettings || {});
        // 舊版設定遷移
        if (!r.yghSettings && r.yghPanel) {
          if (r.yghPanel.opacity) s.opacity = r.yghPanel.opacity;
        }
        if (!r.yghSettings && r.yghNameFmt && r.yghNameFmt.template) {
          s.nameFmt.date = r.yghNameFmt.template.indexOf('{date}') >= 0;
          s.nameFmt.docno = r.yghNameFmt.template.indexOf('{docno}') >= 0;
          s.nameFmt.subject = r.yghNameFmt.template.indexOf('{subject}') >= 0;
          s.nameFmt.len = r.yghNameFmt.len || 30;
          s.nameFmt.sep = r.yghNameFmt.template.indexOf('_') >= 0 ? '_' : '';
        }
        cb(s);
      });
    } catch (e) { cb(clone(DEFAULTS)); }
  };
  YGH.saveSettings = function (s) {
    try { chrome.storage.local.set({ yghSettings: s }); } catch (e) {}
  };
  YGH.applyAppearance = function (panel, s) {
    var p = PRESETS[s.preset] || PRESETS.blue;
    panel.style.setProperty('--ygh-primary', s.customColor || p.primary);
    panel.style.setProperty('--ygh-primary2', s.customColor || p.primary2);
    panel.style.opacity = (s.opacity || 100) / 100;
    if (!panel.classList.contains('ygh-collapsed')) panel.style.width = (s.width || 360) + 'px';
    panel.dataset.yghWidth = s.width || 360;
  };
  // 檔名組裝（勾選式）
  YGH.buildFileName = function (fmt, info, kind, ext) {
    var parts = [];
    if (fmt.date && info.date) parts.push(info.date);
    if (fmt.docno && info.docNo) parts.push(info.docNo);
    if (fmt.subject && info.subject) parts.push(info.subject.slice(0, fmt.len || 30));
    var base = parts.join(fmt.sep || '').replace(/[\\/:*?"<>|]/g, '').trim();
    if (!base) base = kind;
    if (kind && kind !== '本文呈現檔') base += '_' + kind;
    return base + (ext ? '.' + String(ext).toLowerCase() : '');
  };

  var TAB_DEFS = [
    { id: 'list', label: '清單' }, { id: 'editor', label: '編輯' },
    { id: 'eatt', label: '附件' }, { id: 'pdf', label: 'PDF' }, { id: 'settings', label: '設定' }
  ];
  var TAB_INTRO = {
    list: '<div class="ygh-card"><b>公文清單輔助</b><p>在清單頁自動運作，不用按任何按鈕。</p>' +
      '<div class="ygh-legend"><span><span class="ygh-dot" style="background:#fff3bf;border:1px solid #e5c07b"></span>黃底＝3 天內到期</span>' +
      '<span><span class="ygh-dot" style="background:#ffe3e3;border:1px solid #f0a6a6"></span>紅底＝已逾期</span></div>' +
      '<p style="margin-top:8px">每列主旨旁的「複製」按鈕，複製文號＋主旨。</p></div>',
    editor: '<div class="ygh-card"><b>文書編輯輔助</b><p>開啟公文編輯頁後，右下角面板可複製來文 HTML／純文字，貼到校網公告。</p></div>',
    eatt: '<div class="ygh-card"><b>附件檔名輔助</b><p>開啟電子檔案頁後，面板列出附件與建議檔名，複製後貼上改名。下載仍按系統的「下載」。</p></div>',
    pdf: '<div class="ygh-card"><b>PDF 本機解析</b><p>把公文 PDF 拖進解析頁，自動抓主旨、說明、開會時間等欄位。全程在本機，不上傳。</p>' +
      '<button type="button" class="ygh-btn" data-ygh-open-pdf>開啟 PDF 解析頁</button></div>'
  };

  // 設定區 UI（面板與 popup 共用）
  YGH.renderSettings = function (container, onChange) {
    YGH.loadSettings(function (s) {
      function emit() { YGH.saveSettings(s); if (onChange) onChange(s); }
      var sw = Object.keys(PRESETS).map(function (k) {
        return '<button type="button" class="ygh-sw' + (s.preset === k && !s.customColor ? ' ygh-on' : '') +
          '" data-preset="' + k + '" title="' + PRESETS[k].name + '" style="background:linear-gradient(120deg,' +
          PRESETS[k].primary + ',' + PRESETS[k].primary2 + ')"></button>';
      }).join('');
      function featRow(key, label, desc) {
        return '<div class="ygh-row"><label><input type="checkbox" data-feat="' + key + '"' +
          (s.features[key] ? ' checked' : '') + '> <b>' + label + '</b></label><span class="ygh-note">' + desc + '</span></div>';
      }
      container.innerHTML =
        '<div class="ygh-card"><b>配色</b><p>點色票套用，或自選主色。</p><div class="ygh-swatches">' + sw + '</div>' +
        '<div class="ygh-row"><label>自訂主色 <input type="color" data-custom value="' + (s.customColor || '#2563eb') + '"></label>' +
        '<button type="button" class="ygh-btn2" data-clear-custom>清除自訂</button></div></div>' +
        '<div class="ygh-card"><b>面板外觀</b>' +
        '<div class="ygh-row"><span>透明度</span><input type="range" min="40" max="100" data-opacity value="' + s.opacity + '"><span data-opacity-val>' + s.opacity + '%</span></div>' +
        '<div class="ygh-row"><span>面板寬度</span><input type="range" min="300" max="480" step="10" data-width value="' + s.width + '"><span data-width-val>' + s.width + 'px</span></div>' +
        '<button type="button" class="ygh-btn2" data-reset-pos>還原面板位置</button></div>' +
        '<div class="ygh-card"><b>功能開關</b><p>關閉後重新整理頁面生效；面板全關時可從擴充功能圖示開啟設定。</p>' +
        featRow('listCopy', '清單複製按鈕', '每列主旨旁') +
        featRow('dueHighlight', '限辦標示', '黃／紅底提醒') +
        featRow('editorPanel', '編輯器面板', '文書編輯頁') +
        featRow('eattPanel', '附件面板', '電子檔案頁') + '</div>' +
        '<div class="ygh-card"><b>附件檔名格式</b><p>勾選要組合的項目，即時預覽。</p>' +
        '<div class="ygh-row"><label><input type="checkbox" data-name="date"' + (s.nameFmt.date ? ' checked' : '') + '> 日期</label>' +
        '<label><input type="checkbox" data-name="docno"' + (s.nameFmt.docno ? ' checked' : '') + '> 文號</label>' +
        '<label><input type="checkbox" data-name="subject"' + (s.nameFmt.subject ? ' checked' : '') + '> 主旨</label>' +
        '<label>分隔 <select data-name-sep><option value="">無</option><option value="_"' + (s.nameFmt.sep === '_' ? ' selected' : '') + '>底線 _</option><option value="-"' + (s.nameFmt.sep === '-' ? ' selected' : '') + '>連字號 -</option></select></label></div>' +
        '<div class="ygh-row"><span>主旨取前</span><input type="range" min="10" max="60" step="5" data-name-len value="' + s.nameFmt.len + '"><span data-name-len-val>' + s.nameFmt.len + ' 字</span></div>' +
        '<div class="ygh-preview" data-name-preview></div></div>' +
        '<div class="ygh-note">安全邊界固定不變：不自動送出、不碰憑證 PIN，Gmail／日曆使用前會警告確認。</div>';
      function preview() {
        var el = container.querySelector('[data-name-preview]');
        if (el) el.textContent = '預覽：' + YGH.buildFileName(s.nameFmt,
          { date: '1151224', docNo: '1150000000', subject: '範例主旨文字範例主旨文字範例主旨文字' }, '本文呈現檔', 'pdf');
      }
      preview();
      container.querySelectorAll('[data-preset]').forEach(function (b) {
        b.addEventListener('click', function () { s.preset = b.dataset.preset; s.customColor = ''; emit(); YGH.renderSettings(container, onChange); });
      });
      var custom = container.querySelector('[data-custom]');
      custom.addEventListener('input', function () { s.customColor = custom.value; emit(); });
      container.querySelector('[data-clear-custom]').addEventListener('click', function () { s.customColor = ''; emit(); YGH.renderSettings(container, onChange); });
      var op = container.querySelector('[data-opacity]');
      op.addEventListener('input', function () { s.opacity = Number(op.value); container.querySelector('[data-opacity-val]').textContent = s.opacity + '%'; emit(); });
      var wd = container.querySelector('[data-width]');
      wd.addEventListener('input', function () { s.width = Number(wd.value); container.querySelector('[data-width-val]').textContent = s.width + 'px'; emit(); });
      container.querySelector('[data-reset-pos]').addEventListener('click', function () {
        try { chrome.storage.local.remove('yghPanelPos'); } catch (e) {}
        if (onChange) onChange(s, 'resetPos');
      });
      container.querySelectorAll('[data-feat]').forEach(function (c) {
        c.addEventListener('change', function () { s.features[c.dataset.feat] = c.checked; emit(); });
      });
      container.querySelectorAll('[data-name]').forEach(function (c) {
        c.addEventListener('change', function () { s.nameFmt[c.dataset.name] = c.checked; emit(); preview(); });
      });
      container.querySelector('[data-name-sep]').addEventListener('change', function () { s.nameFmt.sep = this.value; emit(); preview(); });
      var nl = container.querySelector('[data-name-len]');
      nl.addEventListener('input', function () { s.nameFmt.len = Number(nl.value); container.querySelector('[data-name-len-val]').textContent = s.nameFmt.len + ' 字'; emit(); preview(); });
    });
  };

  // 把既有面板內容包成分頁式外殼；activeTab 為目前頁面對應分頁
  YGH.setupPanel = function (panel, activeTab) {
    activeTab = activeTab || 'editor';
    var existing = Array.prototype.slice.call(panel.childNodes);
    panel.innerHTML = '';
    panel.classList.add('ygh-collapsed');
    var head = document.createElement('div');
    head.className = 'ygh-head';
    head.title = '拖曳移動面板；點一下展開／收合';
    head.innerHTML = '<h4>宜蘭公文小幫手</h4><span class="ygh-ver">v3.0.0</span><span class="ygh-toggle">展開</span>';
    panel.appendChild(head);
    var tabs = document.createElement('div'); tabs.className = 'ygh-tabs';
    var panes = document.createElement('div'); panes.className = 'ygh-panes';
    TAB_DEFS.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = t.label; b.dataset.tab = t.id;
      if (t.id === activeTab) b.className = 'ygh-on';
      b.addEventListener('click', function () {
        tabs.querySelectorAll('button').forEach(function (x) { x.classList.toggle('ygh-on', x === b); });
        panes.querySelectorAll('.ygh-pane').forEach(function (x) { x.classList.toggle('ygh-on', x.dataset.pane === t.id); });
      });
      tabs.appendChild(b);
      var pane = document.createElement('div');
      pane.className = 'ygh-pane' + (t.id === activeTab ? ' ygh-on' : '');
      pane.dataset.pane = t.id;
      if (t.id === activeTab) existing.forEach(function (n) { pane.appendChild(n); });
      else if (t.id !== 'settings') pane.innerHTML = TAB_INTRO[t.id] || '';
      panes.appendChild(pane);
    });
    panel.appendChild(tabs); panel.appendChild(panes);
    var settingsPane = panes.querySelector('[data-pane="settings"]');
    function refreshAppearance(s, action) {
      YGH.applyAppearance(panel, s);
      if (action === 'resetPos') { panel.style.left = ''; panel.style.top = ''; panel.style.right = ''; panel.style.bottom = ''; }
    }
    YGH.renderSettings(settingsPane, refreshAppearance);
    var pdfBtn = panes.querySelector('[data-ygh-open-pdf]');
    if (pdfBtn) pdfBtn.addEventListener('click', function () {
      try { window.open(chrome.runtime.getURL('pdf.html'), '_blank', 'noopener'); } catch (e) {}
    });
    YGH.loadSettings(function (s) { YGH.applyAppearance(panel, s); });
    try {
      chrome.storage.local.get('yghPanelPos', function (r) {
        var pos = r.yghPanelPos;
        if (pos && typeof pos.left === 'number') {
          panel.style.left = Math.max(0, Math.min(pos.left, window.innerWidth - 320)) + 'px';
          panel.style.top = Math.max(0, Math.min(pos.top, window.innerHeight - 120)) + 'px';
          panel.style.right = 'auto'; panel.style.bottom = 'auto';
        }
      });
    } catch (e) {}
    var drag = null, moved = false;
    head.addEventListener('mousedown', function (e) {
      var rect = panel.getBoundingClientRect();
      drag = { dx: e.clientX - rect.left, dy: e.clientY - rect.top, sx: e.clientX, sy: e.clientY };
      moved = false; e.preventDefault();
    });
    document.addEventListener('mousemove', function (e) {
      if (!drag) return;
      if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 5) moved = true;
      panel.style.left = Math.max(0, Math.min(e.clientX - drag.dx, window.innerWidth - 60)) + 'px';
      panel.style.top = Math.max(0, Math.min(e.clientY - drag.dy, window.innerHeight - 30)) + 'px';
      panel.style.right = 'auto'; panel.style.bottom = 'auto';
    });
    document.addEventListener('mouseup', function () {
      if (!drag) return; drag = null;
      if (moved) {
        var rect = panel.getBoundingClientRect();
        try { chrome.storage.local.set({ yghPanelPos: { left: Math.round(rect.left), top: Math.round(rect.top) } }); } catch (e) {}
      }
    });
    head.addEventListener('click', function () {
      if (moved) { moved = false; return; }
      var collapsed = panel.classList.toggle('ygh-collapsed');
      head.querySelector('.ygh-toggle').textContent = collapsed ? '展開' : '收合';
      panel.style.width = collapsed ? 'auto' : (panel.dataset.yghWidth || 360) + 'px';
    });
  };
})();
