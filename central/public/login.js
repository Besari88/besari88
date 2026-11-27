// Hyrja dhe krijimi i adminit të parë.
const { t, api } = window.HUB;
window.HUB.apply();
window.HUB.fillSelect(document.getElementById('langSelect'));
const form = document.getElementById('form');
const setup = form.hasAttribute('data-setup');
const $ = (id) => document.getElementById(id);

api('/hub/api/me').then((r) => {
  if (r.user) location.href = r.user.role === 'admin' ? '/hub/admin' : '/';
  else if (setup && !r.setup) location.href = '/hub/login';
  else if (!setup && r.setup) location.href = '/hub/setup';
}).catch(() => {});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('error');
  err.hidden = true;
  try {
    if (setup && $('password').value !== $('password2').value) throw new Error(t('pw.mismatch'));
    const r = await api(setup ? '/hub/api/setup' : '/hub/api/login', { method: 'POST', body: { username: $('username').value, password: $('password').value } });
    location.href = setup || r.role === 'admin' ? '/hub/admin' : '/';
  } catch (ex) {
    err.textContent = ex.message;
    err.hidden = false;
  }
});
