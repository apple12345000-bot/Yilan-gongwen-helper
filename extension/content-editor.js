// 宜蘭公文小幫手：文書編輯層（唯讀）
// 讀來文 HTML iframe 欄位，產出無障礙 HTML／純文字供複製；不填欄位、不儲存、不傳送。
(function () {
  'use strict';
  if (window.__yghEditor) return;
  window.__yghEditor = true;
  if (location.pathname.indexOf('DocEditorHome') < 0) return;

  var FIELD_LABELS = ['主旨', '說明', '附件', '受文者', '發文日期', '發文字號', '速別', '正本', '副本', '開會時間', '開會地點'];

  function text(el) { return (el && el.textContent || '').replace(/\s+/g, ' ').trim(); }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function collectFields() {
    var fields = {};
    var docs = [document];
    document.querySelectorAll('iframe').forEach(function (f) {
      try { if (f.contentDocument) docs.push(f.contentDocument); } catch (e) {}
    });
    docs.forEach(function (doc) {
      var bodyText = doc.body ? doc.body.innerText || '' : '';
      FIELD_LABELS.forEach(function (label) {
        if (fields[label]) return;
        var re = new RegExp(label + '[：:]\\s*([^\\n]{1,500})');
        var m = bodyText.match(re);
        if (m) fields[label] = m[1].trim();
      });
    });
    return fields;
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

  function buildPanel() {
    if (document.querySelector('.ygh-panel')) return;
    var panel = document.createElement('div');
    panel.className = 'ygh-panel';
    panel.innerHTML =
      '<div class="ygh-card"><b>複製來文內容</b><p>貼到校網公告或文件，保留格式。</p>' +
      '<button type="button" class="ygh-btn" id="ygh-copy-html">複製無障礙 HTML</button>' +
      '<button type="button" class="ygh-btn2" id="ygh-copy-text">複製純文字</button></div>' +
      '<div class="ygh-card ygh-warn"><b>轉寄與行事曆</b><p>主旨會進入 Google 網址，機密或個資公文請勿使用；附件需自行附加。</p>' +
      '<button type="button" class="ygh-btn2" id="ygh-mail">Gmail 草稿</button>' +
      '<button type="button" class="ygh-btn2" id="ygh-cal">加入 Google 日曆</button></div>' +
      '<div class="ygh-note">只讀不送出：不自動簽辦、歸檔、發文，不碰憑證 PIN。</div>';
    window.YGH.setupPanel(panel, 'editor');
        document.body.appendChild(panel);

    panel.querySelector('#ygh-copy-html').addEventListener('click', function () {
      var f = collectFields(), btn = this;
      if (!f['主旨'] && !f['說明']) { btn.textContent = '找不到來文欄位'; return; }
      var html = '<article>\n';
      if (f['主旨']) html += '  <h2>' + esc(f['主旨']) + '</h2>\n';
      ['說明', '附件', '受文者', '正本', '副本'].forEach(function (k) {
        if (f[k]) html += '  <p><strong>' + k + '：</strong>' + esc(f[k]) + '</p>\n';
      });
      html += '</article>';
      copyText(html, btn);
    });
    panel.querySelector('#ygh-copy-text').addEventListener('click', function () {
      var f = collectFields(), btn = this;
      var lines = FIELD_LABELS.filter(function (k) { return f[k]; })
        .map(function (k) { return k + '：' + f[k]; });
      if (!lines.length) { btn.textContent = '找不到來文欄位'; return; }
      copyText(lines.join('\n'), btn);
    });
    panel.querySelector('#ygh-mail').addEventListener('click', function () {
      var f = collectFields();
      if (!f['主旨']) { this.textContent = '找不到主旨'; return; }
      if (!confirm('Gmail 草稿會把主旨與說明帶到 Google 網址參數。密件或個資公文請勿使用。確定開啟？')) return;
      var url = 'https://mail.google.com/mail/?view=cm&fs=1&su=' +
        encodeURIComponent(f['主旨']) + '&body=' + encodeURIComponent(f['說明'] || '');
      window.open(url, '_blank', 'noopener');
    });

    panel.querySelector('#ygh-cal').addEventListener('click', function () {
      var f = collectFields();
      var m = (f['開會時間'] || '').match(/(\d{2,3})年(\d{1,2})月(\d{1,2})日[^0-9]*(\d{1,2})[時:：](\d{1,2})?/);
      if (!m) { this.textContent = '找不到開會時間'; return; }
      if (!confirm('Google 日曆會把主旨與地點帶到 Google 網址參數。密件或個資公文請勿使用。確定開啟？')) return;
      var y = parseInt(m[1], 10) + 1911;
      function pad(n) { return String(n).padStart(2, '0'); }
      var start = y + pad(m[2]) + pad(m[3]) + 'T' + pad(m[4]) + pad(m[5] || 0) + '00';
      var endD = new Date(y, parseInt(m[2], 10) - 1, parseInt(m[3], 10), parseInt(m[4], 10) + 1, parseInt(m[5] || 0, 10));
      var end = endD.getFullYear() + pad(endD.getMonth() + 1) + pad(endD.getDate()) + 'T' + pad(endD.getHours()) + pad(endD.getMinutes()) + '00';
      var url = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' +
        encodeURIComponent(f['主旨'] || '會議') + '&dates=' + start + '/' + end +
        '&location=' + encodeURIComponent(f['開會地點'] || '') +
        '&details=' + encodeURIComponent(f['說明'] || '');
      window.open(url, '_blank', 'noopener');
    });
  }

  var editorEnabled = true;
  if (window.YGH && YGH.loadSettings) YGH.loadSettings(function (s) {
    editorEnabled = s.features.editorPanel !== false;
    if (editorEnabled) buildPanel();
  }); else buildPanel();
  var timer = null;
  new MutationObserver(function () {
    clearTimeout(timer); timer = setTimeout(function () { if (editorEnabled) buildPanel(); }, 800);
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
// 第二、三期輔助（填入與檢查，永遠不按確定、不碰 PIN）
// 偵測「線上簽核傳送」對話框（含 iframe 內），注入意見範本與送出前檢查清單。
(function () {
  'use strict';
  var OPINIONS = ['文陳閱後存查。', '擬依來文辦理，陳核。', '請相關單位配合辦理。', '存查歸檔。'];
  function collectDocs(doc, out, depth) {
    if (!doc || depth > 4 || out.indexOf(doc) >= 0) return;
    out.push(doc);
    try {
      doc.querySelectorAll('iframe, frame').forEach(function (f) {
        try { collectDocs(f.contentDocument, out, depth + 1); } catch (e) {}
      });
    } catch (e) {}
  }
  function findDialog() {
    var docs = [];
    collectDocs(document, docs, 0);
    var best = null, bestDoc = null;
    docs.forEach(function (doc) {
      doc.querySelectorAll('div, table, form, section, body').forEach(function (el) {
        var txt = el.textContent || '';
        if (!((txt.indexOf('線上簽核傳送') >= 0 || txt.indexOf('傳送對象') >= 0) && txt.indexOf('意見') >= 0 && txt.indexOf('離開') >= 0)) return;
        if (!el.querySelector || !el.querySelector('select')) return;
        if (!best || txt.length < (best.textContent || '').length) { best = el; bestDoc = doc; }
      });
    });
    return best ? { box: best, doc: bestDoc } : null;
  }
  function enhanceDialog() {
    var found = findDialog();
    if (!found) return;
    var box = found.box, doc = found.doc;
    if (doc.querySelector('.ygh-dialog-assist')) return;
    var assist = doc.createElement('div');
    assist.className = 'ygh-dialog-assist';
    assist.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:2147483647;max-width:420px;border:1px dashed #4a7ebb;padding:10px;font-size:13px;background:#f4f8fc;border-radius:8px;box-shadow:0 2px 10px rgba(0,0,0,.25);color:#222';
    var html = '<strong>小幫手檢查（不會自動送出）</strong><div class="ygh-check"></div>';
    html += '<div style="margin-top:6px">意見範本：';
    OPINIONS.forEach(function (o, i) {
      html += '<button type="button" class="ygh-opinion" data-i="' + i + '" style="margin:2px;padding:3px 8px">' + o + '</button>';
    });
    html += '</div><div style="color:#a33;margin-top:4px">最後「確定」請親手按；憑證 PIN 請自行輸入，建議不要勾選記住 PIN。</div>';
    assist.innerHTML = html;
    doc.body.appendChild(assist);
    function refreshCheck() {
      var selects = box.querySelectorAll('select');
      var method = selects[0] && selects[0].selectedIndex >= 0 ? selects[0].options[selects[0].selectedIndex].text : '';
      var target = selects[1] && selects[1].selectedIndex >= 0 ? selects[1].options[selects[1].selectedIndex].text : '';
      assist.querySelector('.ygh-check').textContent =
        '傳送方式：' + (method || '未選') + '；傳送對象：' + (target || '未選') + '。請確認無誤再按確定。';
    }
    box.querySelectorAll('select').forEach(function (s) { s.addEventListener('change', refreshCheck); });
    refreshCheck();
    assist.querySelectorAll('.ygh-opinion').forEach(function (b) {
      b.addEventListener('click', function () {
        var inputs = box.querySelectorAll('input[type="text"], textarea');
        var opinion = null;
        inputs.forEach(function (inp) {
          var row = inp.closest('tr, div');
          if (row && /意見/.test(row.textContent || '')) opinion = inp;
        });
        if (!opinion && inputs.length) opinion = inputs[inputs.length - 1];
        if (opinion) {
          opinion.value = OPINIONS[Number(b.dataset.i)];
          opinion.dispatchEvent(new Event('input', { bubbles: true }));
          opinion.dispatchEvent(new Event('change', { bubbles: true }));
          opinion.focus();
        }
      });
    });
  }
  var t = null;
  new MutationObserver(function () {
    clearTimeout(t); t = setTimeout(enhanceDialog, 500);
  }).observe(document.documentElement, { childList: true, subtree: true });
  setInterval(enhanceDialog, 1500);
})();
