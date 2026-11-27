// Faqja që shfaqet kur Hegart Media Hub e ka kyçur programin.
const { t } = window.I18N;
const $ = (s) => document.querySelector(s);
let first = true;

async function refresh() {
  let s;
  try { s = await (await fetch('/api/lock', { cache: 'no-store' })).json(); } catch { return; }
  if (!s.locked) { location.href = '/'; return; }
  $('#reason').textContent = t(`lock.${s.locked}`, { days: s.maxOfflineDays });
  // Lidhja me një përdorues tjetër lejohet vetëm nga vetë PC-ja (jo kur lokali është i bllokuar).
  $('#relinkBox').hidden = !s.isLocal || s.locked === 'blocked';
  if (first) { $('#rlUrl').value = s.url || ''; $('#rlUser').value = s.username || ''; first = false; }
}

window.I18N.apply();
window.I18N.fillSelect($('#langSelect'));
$('#langSelect').addEventListener('change', refresh);
refresh();
setInterval(refresh, 5000);

$('#relinkForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('#error');
  err.hidden = true;
  try {
    const res = await fetch('/api/lock/relink', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Lang': window.I18N.lang },
      body: JSON.stringify({ url: $('#rlUrl').value, username: $('#rlUser').value, password: $('#rlPw').value }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.status);
    setTimeout(refresh, 1500);
  } catch (ex) {
    err.textContent = ex.message;
    err.hidden = false;
  }
});
