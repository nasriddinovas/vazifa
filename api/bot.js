// Bot, sinxronlash va eslatmalar shu bitta faylda
const crypto = require('crypto');

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const SECRET = crypto.createHash('sha256').update(String(TOKEN)).digest('hex');

// Bazaga bitta buyruq yuborish
async function db(...command) {
  const r = await fetch(process.env.KV_REST_API_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}` },
    body: JSON.stringify(command),
  });
  const json = await r.json();
  if (json.error) throw new Error(json.error);
  return json.result;
}

async function telegram(method, body) {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return r.json();
}

const send = (chat_id, text) => telegram('sendMessage', { chat_id, text });

// Toshkent vaqti (UTC+5)
function now() {
  const d = new Date(Date.now() + 5 * 3600 * 1000);
  return {
    date: d.toISOString().slice(0, 10),
    minutes: d.getUTCHours() * 60 + d.getUTCMinutes(),
    day: d.getUTCDate(),
    week: d.getUTCDay(),
  };
}

function isToday(task, t) {
  if (task.repeat === 'odd') return t.day % 2 === 1;
  if (task.repeat === 'even') return t.day % 2 === 0;
  if (task.repeat === 'work') return t.week >= 1 && t.week <= 5;
  if (task.repeat === 'custom') return (task.days || []).includes(t.week);
  return true;
}

// Faqat bir marta yuborish uchun belgi
const once = async (key) => (await db('SET', key, 1, 'NX', 'EX', 172800)) === 'OK';

async function notify(id, t) {
  const chat = await db('GET', `chat:${id}`);
  const raw = await db('GET', `data:${id}`);
  if (!chat || !raw) return;
  const data = JSON.parse(raw);
  const tasks = data.tasks.filter((x) => isToday(x, t));
  const done = data.done[t.date] || [];

  // Har bir ish uchun eslatma (10 daqiqagacha kechikishga ruxsat)
  for (const task of tasks) {
    if (!task.time || done.includes(task.id)) continue;
    const [h, m] = task.time.split(':').map(Number);
    const late = t.minutes - (h * 60 + m);
    if (late >= 0 && late < 10 && (await once(`sent:${t.date}:${id}:${task.id}:${task.time}`))) {
      await send(chat, `⏰ Eslatma: ${task.name}`);
    }
  }

  // Kechki hisobot, 21:00
  if (t.minutes >= 21 * 60 && tasks.length && (await once(`report:${t.date}:${id}`))) {
    const list = tasks.filter((x) => done.includes(x.id));
    const percent = Math.floor((list.length / tasks.length) * 100);
    let text = `🌙 Bugungi natija: ${percent}%`;
    if (list.length) text += '\n\n' + list.map((x) => `✅ ${x.name}`).join('\n');
    else text += '\n\nErtaga yangi imkoniyat!';
    await send(chat, text);
  }
}

module.exports = async (req, res) => {
  try {
    // 1) Botni Telegramga ulash (bir marta ochiladi)
    if (req.query.setup) {
      const url = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}/api/bot`;
      const result = await telegram('setWebhook', { url, secret_token: SECRET });
      return res.status(200).json(result);
    }

    // 2) Har daqiqada chaqiriladi
    if (req.query.cron) {
      const t = now();
      for (const id of await db('SMEMBERS', 'users')) await notify(id, t);
      return res.status(200).send('ok');
    }

    if (req.method !== 'POST') return res.status(200).send('ok');

    // 3) Telegramdan kelgan xabar
    if (req.headers['x-telegram-bot-api-secret-token'] === SECRET) {
      const message = req.body.message;
      if (!message?.text) return res.status(200).send('ok');
      const chat = message.chat.id;
      const [command, id] = message.text.split(' ');
      if (command === '/start' && /^[0-9a-f-]{36}$/.test(id || '')) {
        const old = await db('GET', `owner:${chat}`);
        if (old && old !== id) await db('SREM', 'users', old);
        await db('SET', `owner:${chat}`, id);
        await db('SET', `chat:${id}`, chat);
        await db('SADD', 'users', id);
        await send(chat, '✅ Ulandi! Eslatmalar va 21:00 da kunlik hisobot shu yerga keladi.');
      } else {
        await send(chat, 'Salom! Botni ulash uchun saytdagi "Telegramga ulash" tugmasini bosing.');
      }
      return res.status(200).send('ok');
    }

    // 4) Saytdan kelgan ma'lumot
    const { id, data } = req.body || {};
    if (!/^[0-9a-f-]{36}$/.test(id || '') || !Array.isArray(data?.tasks)) {
      return res.status(400).send('xato');
    }
    const text = JSON.stringify(data);
    if (text.length > 50000) return res.status(413).send('juda katta');
    await db('SET', `data:${id}`, text);
    return res.status(200).send('ok');
  } catch (error) {
    console.error(error);
    return res.status(500).send('xato');
  }
};