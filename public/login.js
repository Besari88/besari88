// Faqja e hyrjes me fjalëkalim.
window.I18N.apply();
window.I18N.fillSelect(document.getElementById('langSelect'));

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = document.getElementById('error');
  err.hidden = true;
  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Lang': window.I18N.lang },
      body: JSON.stringify({ password: document.getElementById('password').value }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.status);
    location.href = '/';
  } catch (ex) {
    err.textContent = ex.message;
    err.hidden = false;
  }
});
