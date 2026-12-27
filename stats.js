const GOALS = [
  { days: 2, name: 'Boshlanish' },
  { days: 7, name: 'Odat' },
  { days: 15, name: 'Intizom' },
  { days: 30, name: 'Master' },
];

// Date -> "2026-12-26"
function key(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Shu kuni ishlarning necha foizi bajarilgan? (-1 = reja yo'q)
function percent(d) {
  const k = key(d);
  const tasks = data.tasks.filter((t) => t.created <= k && isToday(t, d));
  if (!tasks.length) return -1;
  const done = data.done[k] || [];
  return Math.floor((tasks.filter((t) => done.includes(t.id)).length / tasks.length) * 100);
}

// Tarixni yozib boradi: o'tgan kunlar keyin o'zgarmaydi
function updateLog() {
  data.log = data.log || {};
  const now = today();
  const first = data.tasks.map((t) => t.created).sort()[0] || now;
  const start = Object.keys(data.log).sort()[0] || first;
  const d = new Date(start + 'T12:00');
  for (; key(d) < now; d.setDate(d.getDate() + 1)) {
    if (data.log[key(d)] === undefined) data.log[key(d)] = percent(d);
  }
  data.log[now] = percent(new Date());
    // Bugun bajarilgan ishlar nomini saqlaymiz (keyin ish o'chirilsa ham qoladi)
  data.names = data.names || {};
  data.names[now] = data.tasks
    .filter((t) => (data.done[now] || []).includes(t.id))
    .map((t) => t.name);
  save();
}

// Ketma-ket necha kun 85% va undan yuqori bo'lgan
function streak() {
  let count = 0;
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  for (; data.log[key(d)] !== undefined; d.setDate(d.getDate() - 1)) {
    const p = data.log[key(d)];
    if (p === -1) continue;            // reja yo'q kun
    if (p >= 85) count++;
    else if (key(d) !== today()) break; // bugun hali tugamagan
  }
  return count;
}

function updateStats() {
  updateLog();
  const s = streak();
  const next = GOALS.find((g) => g.days > s);
  const last = GOALS.filter((g) => g.days <= s).pop();
  const [left, right] = document.querySelectorAll('.goal b');
  const bar = document.querySelector('.goal progress');
  left.textContent = last ? last.name : 'Start';
  right.textContent = next ? `${next.days} kun` : '🏆';
  bar.max = next ? next.days : 1;
  bar.value = next ? s : 1;
  $('streak').textContent = `🔥 Ketma-ketlik: ${s} kun`;
}

// Oxirgi 12 oy jadvali
const MONTHS = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyun', 'Iyul', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'];

// Jadvalga yozuv qo'yish
function label(text, column, row) {
  const el = document.createElement('span');
  el.textContent = text;
  el.style.gridColumn = column;
  el.style.gridRow = row;
  $('grid').append(el);
}

function drawGrid() {
  $('grid').innerHTML = '';
  $('info').textContent = 'Ko‘rish uchun katakni bosing.';
  label('Du', 1, 3);
  label('Chor', 1, 5);
  label('Ju', 1, 7);

  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - 364);
  d.setDate(d.getDate() - d.getDay()); // yakshanbadan boshlanadi
  let column = 2;
  let month = -1;

  for (; key(d) <= today(); d.setDate(d.getDate() + 1)) {
    if (d.getDay() === 0 && d.getMonth() !== month) {
      month = d.getMonth();
      const later = new Date(d);
      later.setDate(later.getDate() + 14);
      // juda qisqa birinchi oy yozilmaydi (ustma-ust tushmasligi uchun)
      if (column > 2 || later.getMonth() === month) label(MONTHS[month], `${column} / span 3`, 1);
    }

    const k = key(d);
    const p = data.log[k];
    const cell = document.createElement('i');
    if (p > 0) cell.className = p >= 85 ? 'l3' : p >= 50 ? 'l2' : 'l1';
    cell.style.gridColumn = column;
    cell.style.gridRow = d.getDay() + 2;
    cell.onclick = () => {
      const names = (data.names || {})[k] || data.tasks
        .filter((t) => (data.done[k] || []).includes(t.id))
        .map((t) => t.name);
      let text = `📅 ${k}\n`;
      text += p >= 0 ? `Bajarildi: ${p}%` : 'Bu kunda reja yo‘q edi';
      if (names.length) text += '\n• ' + names.join('\n• ');
      $('info').textContent = text;
    };
    $('grid').append(cell);
    if (d.getDay() === 6) column++; // shanbadan keyin yangi hafta
  }
}

// Ism bosilganda jadval ochiladi
$('user').onclick = () => {
  updateStats();
  drawGrid();
  $('statsBox').showModal();
  $('grid').scrollLeft = $('grid').scrollWidth; // oxirgi kunlar ko'rinsin
};
$('rename').onclick = () => {
  const name = prompt('Ismingiz:', data.name);
  if (name !== null) { data.name = name.trim(); save(); render(); }
};
$('closeStats').onclick = () => $('statsBox').close();
document.addEventListener('visibilitychange', updateStats);

updateStats();