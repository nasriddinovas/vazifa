// Ishlarni bazaga yuboradi, bot ularni o'sha yerdan o'qiydi
(() => {
  let id = localStorage.getItem('syncId');
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem('syncId', id);
  }

  let sent = '';
  let busy = false;
  async function sync() {
    if (busy) return;
    const day = today();
    const body = JSON.stringify({ id, data: { tasks: data.tasks, done: { [day]: data.done[day] || [] } } });
    if (body === sent) return; // o'zgarish yo'q
    busy = true;
    try {
      const r = await fetch('/api/bot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
      });
      if (r.ok) sent = body;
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

  setInterval(sync, 2000);
  document.addEventListener('visibilitychange', sync);
  sync();
})();