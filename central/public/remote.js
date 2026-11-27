// Shtohet nga serveri qendror në panelin e lokalit kur hapet nga larg (media.hegart.de).
(function () {
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = '/hub/hub.css';
  document.head.appendChild(css);
  const s = document.createElement('script');
  s.src = '/hub/i18n.js';
  s.onload = init;
  document.head.appendChild(s);

  async function init() {
    const { t, esc, api } = window.HUB;
    let me;
    try { me = await api('/hub/api/me'); } catch { return; }
    if (!me.user) return;
    const bar = document.createElement('div');
    bar.className = 'mh-bar';
    const render = () => {
      bar.innerHTML = `<span class="muted">${esc(t('bar.remote'))} ·</span>
        <span>${esc(t('bar.location'))}: <b>${esc(me.location?.name || '')}</b></span>
        <span class="spacer"></span>
        ${me.user.role === 'admin' ? `<a class="btn ghost" href="/hub/admin">${esc(t('bar.admin'))}</a>` : ''}
        <button class="btn ghost" id="mhLogout">${esc(t('bar.logout'))}</button>`;
      bar.querySelector('#mhLogout').onclick = async () => {
        await api('/hub/api/logout', { method: 'POST' }).catch(() => {});
        location.href = '/hub/login';
      };
    };
    render();
    document.body.prepend(bar);
    document.addEventListener('langchange', () => { try { window.HUB.apply(); } catch {} render(); });

    // Nga larg: fjalëkalimi i panelit lokal, Tailscale, lidhja me serverin dhe QR-ja e WiFi-t s'kanë kuptim.
    const hide = (sel) => document.querySelectorAll(sel).forEach((el) => { el.hidden = true; });
    hide('#phoneBtn, #serverInfo');
    for (const id of ['#pwForm', '#tsStatus', '#hubBlock']) {
      const block = document.querySelector(id)?.closest('.settings-block');
      if (block) block.hidden = true;
    }
  }
})();
