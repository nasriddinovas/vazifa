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

const send = (chat_id, text, reply_markup) => telegram('sendMessage', { chat_id, text, reply_markup });

const TIME_BUTTON = '⏰ Hisobot vaqti';
const keyboard = { keyboard: [[{ text: TIME_BUTTON }]], resize_keyboard: true, is_persistent: true };
const siteUrl = () => `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;

function askTime(chat) {
  const row = ['20:00', '21:00', '22:00'].map((x) => ({ text: x, callback_data: `t:${x}` }));
  return send(chat, 'Kechki hisobot soat nechada kelsin?', {
    inline_keyboard: [row, [{ text: 'Boshqa vaqt', callback_data: 't:other' }]],
  });
}

async function setTime(chat, owner, time) {
  await db('SET', `time:${owner}`, time);
  await db('DEL', `wait:${chat}`);
  const t = now();
  const [h, m] = time.split(':').map(Number);
  const passed = h * 60 + m <= t.minutes;
  // Vaqt o'tib ketgan bo'lsa, hisobot ertadan boshlab keladi
  if (passed) await db('SET', `report:${t.date}:${owner}`, 1, 'NX', 'EX', 172800);
  await send(chat, `✅ Hisobot har kuni ${time} da keladi${passed ? ' (ertadan boshlab)' : ''}.`, keyboard);
}

// Telegramdagi ismni saytga yozadi (qo'lda o'zgartirilgan ismga tegmaydi)
async function saveName(owner, first) {
  const name = String(first || '').trim().slice(0, 40);
  if (!name) return;
  const raw = await db('GET', `data:${owner}`);
  const data = raw ? JSON.parse(raw) : { name: '', tasks: [], done: {}, log: {}, names: {} };
  const auto = await db('GET', `tgname:${owner}`);
  if (!data.name || data.name === auto) {
    data.name = name;
    await db('SET', `data:${owner}`, JSON.stringify(data));
    await db('SET', `tgname:${owner}`, name);
  }
}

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

// Qurilmadagi o'zgarishlarni (base -> data) bazadagi ro'yxatga qo'shadi
function mergeList(server = [], base = [], local = [], key = (x) => x) {
  const before = new Set(base.map(key));
  const after = new Set(local.map(key));
  const result = server.filter((x) => !before.has(key(x)) || after.has(key(x)));
  const has = new Set(result.map(key));
  return result.concat(local.filter((x) => !before.has(key(x)) && !has.has(key(x))));
}

function merge(server, base, data) {
  const out = {
    name: data.name !== (base.name || '') ? data.name : server.name || '',
    tasks: mergeList(server.tasks, base.tasks, data.tasks, (x) => x.id),
    done: {},
    log: { ...server.log },
    names: { ...server.names },
  };
  const days = Object.keys({ ...server.done, ...data.done });
  for (const d of days) out.done[d] = mergeList(server.done?.[d], base.done?.[d], data.done?.[d]);
  for (const [d, p] of Object.entries(data.log || {})) {
    if (base.log?.[d] === undefined) out.log[d] = Math.max(p, out.log[d] ?? -1);
    else if (base.log[d] !== p) out.log[d] = p;
  }
  for (const [d, list] of Object.entries(data.names || {})) {
    out.names[d] = mergeList(out.names[d], base.names?.[d], list);
  }
  return out;
}

// Telegram ichidagi tugma va brauzer uchun shaxsiy havola
async function sendLink(chat, id) {
  const url = `${siteUrl()}/?sync=${id}`;
  await telegram('setChatMenuButton', {
    chat_id: chat,
    menu_button: { type: 'web_app', text: '📋 Rejam', web_app: { url } },
  });
  await send(chat, `✅ Ulandi! Eslatmalar va kechki hisobot shu yerga keladi.\n\nBoshqa qurilmada ham shu ro'yxatni ko'rish uchun havolani o'sha yerda oching (boshqalarga bermang):\n${url}`, keyboard);
}

// Ro'yxatni boshqa Telegram profilga o'tkazish
async function moveTo(chat, id) {
  const oldChat = await db('GET', `chat:${id}`);
  if (oldChat && String(oldChat) !== String(chat)) {
    await db('DEL', `owner:${oldChat}`);
    await telegram('setChatMenuButton', { chat_id: oldChat, menu_button: { type: 'default' } });
  }
  const oldOwner = await db('GET', `owner:${chat}`);
  if (oldOwner && oldOwner !== id) {
    await db('DEL', `chat:${oldOwner}`);
    await db('SREM', 'users', oldOwner);
  }
  await db('SET', `owner:${chat}`, id);
}

async function onMessage(message) {
  const chat = message.chat.id;
  const text = message.text.trim();
  const [command, param = ''] = text.split(' ');
  const change = param.startsWith('chg_');
  const id = change ? param.slice(4) : param;
  const valid = /^[0-9a-f-]{36}$/.test(id);
  if (command === '/start' && change && valid) await moveTo(chat, id);
  let owner = await db('GET', `owner:${chat}`);
  // Birinchi ulangan ro'yxat asosiy bo'lib qoladi
  if (!owner && command === '/start' && valid) {
    owner = id;
    await db('SET', `owner:${chat}`, id);
  }
  if (!owner) {
    return send(chat, `Salom! Botni ulash uchun saytdagi "Telegramga ulash" tugmasini bosing.\n\n${siteUrl()}`);
  }
  await db('SET', `chat:${owner}`, chat);
  await db('SADD', 'users', owner);
  await saveName(owner, message.from?.first_name);

  if (command === '/start') {
    await db('DEL', `wait:${chat}`);
    await sendLink(chat, owner);
    return askTime(chat);
  }
  if (text === TIME_BUTTON) {
    await db('DEL', `wait:${chat}`);
    return askTime(chat);
  }
  if (await db('GET', `wait:${chat}`)) {
    if (/^([01]\d|2[0-3]):[0-5]\d$/.test(text)) return setTime(chat, owner, text);
    return send(chat, "Noto'g'ri format, qayta kiriting");
  }
  return send(chat, `Hisobot vaqtini o'zgartirish uchun "${TIME_BUTTON}" tugmasini bosing.`, keyboard);
}

// "20:00", "Boshqa vaqt" kabi tugmalar bosilganda
async function onButton(query) {
  await telegram('answerCallbackQuery', { callback_query_id: query.id });
  const chat = query.message?.chat.id;
  const owner = chat && (await db('GET', `owner:${chat}`));
  if (!owner || !query.data?.startsWith('t:')) return;
  const value = query.data.slice(2);
  if (value === 'other') {
    await db('SET', `wait:${chat}`, 1, 'EX', 3600);
    return send(chat, "Vaqtni shu ko'rinishda yuboring: 22:15");
  }
  return setTime(chat, owner, value);
}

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

  // Kechki hisobot (vaqti tanlanmagan bo'lsa 21:00)
  const [hour, minute] = ((await db('GET', `time:${id}`)) || '21:00').split(':').map(Number);
  if (t.minutes >= hour * 60 + minute && tasks.length && (await once(`report:${t.date}:${id}`))) {
    const list = tasks.filter((x) => done.includes(x.id));
    const percent = Math.floor((list.length / tasks.length) * 100);
    let text = `🌙 Bugungi natija: ${percent}%`;
    if (list.length) text += '\n\n' + list.map((x) => `✅ ${x.name}`).join('\n');
    else text += '\n\nErtaga yangi imkoniyat!';
        const result = await send(chat, text).catch((e) => ({ ok: false, description: e.message }));
    if (!result.ok) {
      console.error('Hisobot yuborilmadi:', result.description);
      await db('DEL', `report:${t.date}:${id}`);
    }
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
      const { message, callback_query } = req.body;
      if (callback_query) await onButton(callback_query);
      else if (message?.text) await onMessage(message);
      return res.status(200).send('ok');
    }

    // 4) Saytdan kelgan ma'lumot: birlashtirib, natijani qaytaradi
    const { id, data, base } = req.body || {};
    if (!/^[0-9a-f-]{36}$/.test(id || '') || !Array.isArray(data?.tasks)) {
      return res.status(400).send('xato');
    }
    const old = await db('GET', `data:${id}`);
    const merged = merge(old ? JSON.parse(old) : {}, base || {}, data);
    const text = JSON.stringify(merged);
    if (text.length > 400000) return res.status(413).send('juda katta');
    if (text !== old) await db('SET', `data:${id}`, text);
    return res.status(200).json({ ...merged, linked: !!(await db('GET', `chat:${id}`)) });
  } catch (error) {
    console.error(error);
    return res.status(500).send('xato');
  }
};
