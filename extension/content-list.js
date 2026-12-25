// 宜蘭公文小幫手：清單層與電子檔案頁（唯讀）
// 只讀取欄位標題辨識分頁、標示限辦日期、提供一鍵複製與附件檔名建議。
// 不點擊系統按鈕、不送出、不改資料；複製只在使用者按下按鈕時發生。
(function () {
  'use strict';
  if (window.__yghList) return;
  window.__yghList = true;

  function text(el) { return (el && el.textContent || '').replace(/\s+/g, ' ').trim(); }

  function parseRocDate(s) {
    var m = String(s || '').match(/(\d{2,3})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (!m) return null;
    var y = parseInt(m[1], 10);
    if (y < 1000) y += 1911;
    var d = new Date(y, parseInt(m[2], 10) - 1, parseInt(m[3], 10));
    return isNaN(d) ? null : d;
  }

  function copyText(t, btn) {
    function done() { if (btn) { var o = btn.textContent; btn.textContent = '已複製'; setTimeout(function () { btn.textContent = o; }, 2500); } }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(done, function () { fallback(); });
    } else fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = t; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e) {}
      ta.remove(); done();
    }
  }

  // ---- 清單層：以欄位標題組辨識分頁，限辦標示＋一鍵複製 ----
  var TAB_SIGNATURES = [
    { name: '主辦公文', keys: ['來文機關', '收創日期', '處理狀態'] },
    { name: '會核公文', keys: ['來源別', '目前單位', '目前人員'] },
    { name: '決行公文', keys: ['決行日期', '結案方式', '決行長官'] },
    { name: '受會公文', keys: ['受會'] }
  ];

  var settings = null;
  function feat(k) { return !settings || settings.features[k] !== false; }
  function enhanceTables() {
    document.querySelectorAll('table').forEach(function (table) {
      var rows = table.querySelectorAll('tr');
      if (rows.length < 2) return;
      var headerRow = null, headers = [];
      for (var i = 0; i < Math.min(rows.length, 5); i++) {
        var cells = Array.prototype.map.call(rows[i].cells || [], text);
        if (cells.some(function (c) { return c.indexOf('主旨') >= 0; }) &&
            cells.some(function (c) { return c.indexOf('文號') >= 0; })) {
          headerRow = rows[i]; headers = cells; break;
        }
      }
      if (!headerRow) return;
      var tab = TAB_SIGNATURES.find(function (t) {
        return t.keys.every(function (k) { return headers.some(function (h) { return h.indexOf(k) >= 0; }); });
      });
      var idx = {};
      headers.forEach(function (h, i) {
        if (h.indexOf('文號') >= 0 && idx.docNo === undefined) idx.docNo = i;
        if (h.indexOf('主旨') >= 0 && idx.subject === undefined) idx.subject = i;
        if (h.indexOf('限辦日期') >= 0 && idx.due === undefined) idx.due = i;
      });
      table.dataset.yghDone = tab ? tab.name : '清單'; // 僅標記辨識結果，每次掃描仍處理新資料列
      var today = new Date(); today.setHours(0, 0, 0, 0);
      Array.prototype.forEach.call(rows, function (row) {
        if (row === headerRow || !row.cells || row.cells.length !== headers.length) return;
        var docNo = idx.docNo !== undefined ? text(row.cells[idx.docNo]) : '';
        var subject = idx.subject !== undefined ? text(row.cells[idx.subject]) : '';
        // 只處理真正的公文資料列：文號需含至少 6 位數字，主旨需為實質文字，
        // 排除分頁列、查詢列、Page 列、「目前沒有資料」列與版面巢狀表格列。
        if (!/\d{6,}/.test(docNo)) return;
        if (!subject || subject.length < 4) return;
        if (/^目前沒有資料$|^Page\s*\d|^查詢$|^主旨$|^文號$/.test(subject)) return;
        if (row.querySelector('select, input[type="text"]')) return;
        if (idx.due !== undefined && feat('dueHighlight')) {
          var due = parseRocDate(text(row.cells[idx.due]));
          row.classList.remove('ygh-overdue', 'ygh-due-soon');
          if (due) {
            var days = Math.round((due - today) / 86400000);
            if (days < 0) row.classList.add('ygh-overdue');
            else if (days <= 3) row.classList.add('ygh-due-soon');
          }
        }
        if (idx.subject !== undefined && feat('listCopy') && !row.querySelector('.ygh-copy-btn')) {
          var btn = document.createElement('button');
          btn.type = 'button'; btn.className = 'ygh-copy-btn'; btn.textContent = '複製';
          btn.title = '複製文號＋主旨';
          btn.addEventListener('click', function (ev) {
            ev.preventDefault(); ev.stopPropagation();
            copyText((docNo ? docNo + ' ' : '') + subject, btn);
          });
          row.cells[idx.subject].appendChild(btn);
        }
      });
    });
  }


  function docInfo() {
    var texts = [];
    try {
      var wins = [window, window.parent, window.top];
      wins.forEach(function (w) {
        try { if (w && w.document && w.document.body) texts.push(w.document.body.innerText || ''); } catch (e) {}
        try {
          if (w && w.frames) for (var i = 0; i < w.frames.length; i++) {
            try { texts.push(w.frames[i].document.body.innerText || ''); } catch (e) {}
          }
        } catch (e) {}
      });
    } catch (e) {}
    var all = texts.join('\n');
    var docNo = (all.match(/(?:公文文號|來文文號|文號|發文字號)[^0-9]{0,12}(\d{8,})/) || all.match(/\b(1\d{9})\b/) || [])[1] || '';
    var subject = (all.match(/主旨[：:]\s*([^\n]{4,60})/) || [])[1] || '';
    subject = subject.replace(/[\\/:*?"<>|]/g, '').trim();
    var dm = all.match(/(?:發文日期|收創日期|來文日期|收文日期|中華民國)[^0-9]{0,12}(\d{2,3})\s*[\/\-年]\s*(\d{1,2})\s*[\/\-月]\s*(\d{1,2})/) || all.match(/(1\d{2})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    var date = dm ? dm[1].slice(-2) + ('0' + dm[2]).slice(-2) + ('0' + dm[3]).slice(-2) : '';
    return { docNo: docNo, subject: subject, date: date };
  }

  // ---- 電子檔案頁：附件清單與建議檔名 ----
  function enhanceEattfile() {
    if (location.pathname.indexOf('USER_SHOW_EATTFILE') < 0) return;
    if (!feat('eattPanel')) return;
    if (document.querySelector('.ygh-panel')) return;
    var select = null;
    document.querySelectorAll('select').forEach(function (s) {
      var opts = Array.prototype.map.call(s.options, function (o) { return o.text; });
      if (opts.some(function (t) { return t.indexOf('請選擇檔案') >= 0; })) select = s;
    });
    if (!select) return;
    var panel = document.createElement('div');
    panel.className = 'ygh-panel';
    var items = Array.prototype.filter.call(select.options, function (o) {
      return o.text && o.text.indexOf('請選擇檔案') < 0;
    });
    var info = docInfo();
    var panelBody = document.createElement('div');
    panel.appendChild(panelBody);
    function render() {
      var fmt = (settings && settings.nameFmt) || { date: true, docno: false, subject: true, len: 30, sep: '' };
      var html = '<div class="ygh-card"><b>附件清單（共 ' + items.length + ' 個）</b>' +
        '<p>下載仍按系統的「下載」按鈕，下載後用建議檔名改名。</p>';
      items.forEach(function (o, i) {
        var kind = /print\.pdf$/i.test(o.text) ? '本文呈現檔' : '附件' + i;
        var ext = (o.text.match(/\.([A-Za-z0-9]+)$/) || [])[1] || '';
        var suggested = YGH.buildFileName(fmt, info, kind, ext);
        html += '<div class="ygh-preview">' + suggested + '</div>' +
          '<button type="button" class="ygh-btn2" data-ygh-name="' + suggested.replace(/"/g, '') + '">複製建議檔名</button>';
      });
      html += '</div><div class="ygh-note">檔名格式（日期／文號／主旨勾選）在上方「設定」分頁調整，改完即時套用。</div>';
      panelBody.innerHTML = html;
      panelBody.querySelectorAll('button[data-ygh-name]').forEach(function (b) {
        b.addEventListener('click', function () { copyText(b.dataset.yghName, b); });
      });
    }
    render();
    panel.__yghRender = render;
    window.YGH.setupPanel(panel, 'eatt');
        document.body.appendChild(panel);
  }

  function run() { enhanceTables(); enhanceEattfile(); }
  if (window.YGH && YGH.loadSettings) YGH.loadSettings(function (s) { settings = s; run(); });
  else run();
  try {
    chrome.storage.onChanged.addListener(function (changes, area) {
      if (area !== 'local' || !changes.yghSettings) return;
      if (window.YGH && YGH.loadSettings) YGH.loadSettings(function (s) {
        settings = s;
        var panel = document.querySelector('.ygh-panel');
        if (panel && panel.__yghRender) panel.__yghRender();
        run();
      });
    });
  } catch (e) {}
  // WebForms postback / iframe 切換後重新掃描（只觀察，不操作）
  var timer = null;
  new MutationObserver(function () {
    clearTimeout(timer); timer = setTimeout(run, 600);
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
