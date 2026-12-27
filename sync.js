// Barcha qurilmalardagi ishlarni bitta ro'yxatga birlashtiradi
(() => {
  // Botdan olingan havola: shu qurilma umumiy ro'yxatga qo'shiladi
  const shared = new URLSearchParams(location.search).get('sync');
  if (shared && /^[0-9a-f-]{36}$/.test(shared)) {
    if (shared !== localStorage.getItem('syncId')) localStorage.removeItem('syncBase');
    localStorage.setItem('syncId', shared);
    history.replaceState(null, '', location.pathname);
  }
  let id = localStorage.getItem('syncId');
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem('syncId', id);
  }

  let busy = false;
  let last = 0;
  async function sync(force) {
    const local = JSON.stringify(data);
    const base = localStorage.getItem('syncBase') || '{}';
    if (busy || (!force && local === base && Date.now() - last < 10000)) return;
    busy = true;
    last = Date.now();
    try {
      const r = await fetch('/api/bot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, data: JSON.parse(local), base: JSON.parse(base) }),
      });
      if (r.ok) {
        const merged = await r.json();
        if (JSON.stringify(data) !== local) {
          // so'rov paytida yana o'zgardi: keyingi safar yuboriladi
          localStorage.setItem('syncBase', local);
        } else {
          localStorage.setItem('syncBase', JSON.stringify(merged));
          if (JSON.stringify(merged) !== local) {
            Object.assign(data, merged);
            save();
            render();
          }
        }
      }
    } catch {
      // internet yo'q bo'lsa, keyinroq qayta urinadi
    }
    busy = false;
  }

  const link = document.createElement('a');
  link.href = `https://t.me/vazifam_uz_bot?start=${id}`;
  link.target = '_blank';
  link.textContent = '✈️ Telegramga ulash';
  link.style.cssText = 'display:block;text-align:center;margin-top:12px;color:var(--main)';
  document.querySelector('main').append(link);

  setInterval(() => document.visibilityState === 'visible' && sync(false), 2000);
  document.addEventListener('visibilitychange', () => sync(true));
  sync(true);
})();
