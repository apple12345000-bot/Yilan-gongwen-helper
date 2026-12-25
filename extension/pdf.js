import * as pdfjsLib from './vendor/pdf.min.mjs';
pdfjsLib.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.mjs';

const drop = document.getElementById('drop');
const fileInput = document.getElementById('file');
const status = document.getElementById('status');
const out = document.getElementById('out');
const full = document.getElementById('full');
let fields = {};

drop.addEventListener('click', () => fileInput.click());
drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', (e) => {
  e.preventDefault(); drop.classList.remove('over');
  if (e.dataTransfer.files[0]) parse(e.dataTransfer.files[0]);
});
fileInput.addEventListener('change', () => { if (fileInput.files[0]) parse(fileInput.files[0]); });

async function parse(file) {
  status.textContent = '解析中：' + file.name;
  try {
    const data = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data }).promise;
    let lines = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      let lastY = null, line = '';
      for (const item of tc.items) {
        const y = Math.round(item.transform[5]);
        if (lastY !== null && Math.abs(y - lastY) > 2) { lines.push(line); line = ''; }
        line += item.str;
        if (item.hasEOL) { lines.push(line); line = ''; lastY = null; continue; }
        lastY = y;
      }
      if (line) lines.push(line);
    }
    const text = lines.map((s) => s.trim()).filter(Boolean).join('\n');
    full.textContent = text;
    fields = extract(text);
    out.value = formatText(fields);
    for (const id of ['copyHtml', 'copyText', 'gmail', 'calendar']) document.getElementById(id).disabled = false;
    status.textContent = '解析完成：共 ' + pdf.numPages + ' 頁。' + (fields.主旨 ? '' : '未找到主旨欄位，請確認是否為掃描型 PDF。');
  } catch (err) {
    status.textContent = '解析失敗：' + err.message;
  }
}

function extract(text) {
  const flat = text.replace(/\s+/g, '');
  const get = (re) => { const m = flat.match(re); return m ? m[1].trim() : ''; };
  const f = {};
  f.發文日期 = get(/發文日期[:：]([^發]{4,20}?)(?:發文字號|速別|密等|附件|主旨)/);
  f.發文字號 = get(/發文字號[:：](.{4,30}?)(?:速別|密等|附件|主旨)/);
  f.速別 = get(/速別[:：](普通件|速件|最速件)/);
  f.附件 = get(/附件[:：](.{0,60}?)(?:主旨|說明)/);
  f.主旨 = get(/主旨[:：](.{4,300}?)(?:說明[:：]|正本[:：]|副本[:：])/);
  f.說明 = get(/說明[:：](.{4,2000}?)(?:正本[:：]|副本[:：]|校長|機關首長|$)/);
  f.正本 = get(/正本[:：](.{2,120}?)(?:副本[:：]|$)/);
  f.副本 = get(/副本[:：](.{2,120}?)$/);
  const meet = flat.match(/開會時間[:：]([^開]{4,40}?)(?:開會地點|主持人|聯絡人|出席者|列席者)/);
  f.開會時間 = meet ? meet[1] : '';
  f.開會地點 = get(/開會地點[:：](.{2,60}?)(?:主持人|聯絡人|出席者|列席者|備註)/);
  return f;
}

function formatText(f) {
  return ['主旨', '說明', '附件', '發文日期', '發文字號', '速別', '開會時間', '開會地點', '正本', '副本']
    .filter((k) => f[k]).map((k) => k + '：' + f[k]).join('\n\n');
}

function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function formatHtml(f) {
  const parts = [];
  if (f.主旨) parts.push('<h2>' + esc(f.主旨) + '</h2>');
  if (f.說明) parts.push('<p>' + esc(f.說明) + '</p>');
  if (f.附件) parts.push('<p>附件：' + esc(f.附件) + '</p>');
  if (f.發文字號) parts.push('<p>發文字號：' + esc(f.發文字號) + '</p>');
  return parts.join('\n');
}

async function copyText(t, btn) {
  await navigator.clipboard.writeText(t);
  const old = btn.textContent; btn.textContent = '已複製';
  setTimeout(() => { btn.textContent = old; }, 2500);
}
document.getElementById('copyText').addEventListener('click', (e) => copyText(out.value, e.target));
document.getElementById('copyHtml').addEventListener('click', (e) => copyText(formatHtml(fields), e.target));
document.getElementById('gmail').addEventListener('click', () => {
  if (!confirm('Gmail 草稿會把主旨與說明帶到 Google 網址參數。密件與個資公文不要使用，確定開啟？')) return;
  const url = 'https://mail.google.com/mail/?view=cm&fs=1&su=' + encodeURIComponent(fields.主旨 || '') +
    '&body=' + encodeURIComponent(out.value);
  window.open(url, '_blank');
});
document.getElementById('calendar').addEventListener('click', () => {
  const m = (fields.開會時間 || '').match(/(\d{2,3})年(\d{1,2})月(\d{1,2})日[^0-9]*(\d{1,2})[時:：](\d{1,2})?/);
  if (!m) { alert('未解析到開會時間，請手動建立日曆活動。'); return; }
  if (!confirm('Google 日曆會把主旨與地點帶到 Google 網址參數。密件與個資公文不要使用，確定開啟？')) return;
  const y = Number(m[1]) + 1911;
  const pad = (n) => String(n).padStart(2, '0');
  const start = y + pad(m[2]) + pad(m[3]) + 'T' + pad(m[4]) + pad(m[5] || 0) + '00';
  const endDate = new Date(y, Number(m[2]) - 1, Number(m[3]), Number(m[4]) + 1, Number(m[5] || 0));
  const end = endDate.getFullYear() + pad(endDate.getMonth() + 1) + pad(endDate.getDate()) + 'T' +
    pad(endDate.getHours()) + pad(endDate.getMinutes()) + '00';
  const url = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' +
    encodeURIComponent(fields.主旨 || '會議') + '&dates=' + start + '/' + end +
    '&location=' + encodeURIComponent(fields.開會地點 || '') +
    '&details=' + encodeURIComponent(out.value);
  window.open(url, '_blank');
});
