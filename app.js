const $ = (id) => document.getElementById(id);
const DAYS = ['Yak', 'Du', 'Se', 'Chor', 'Pay', 'Ju', 'Shan'];
 
// Ma'lumotlar hozircha shu brauzerda saqlanadi (keyin bazaga o'tkazamiz)
const data = JSON.parse(localStorage.getItem('reja') || '{"tasks":[],"done":{},"name":""}');
const save = () => localStorage.setItem('reja', JSON.stringify(data));
let tab = 'today';
 
// Sana kaliti, masalan 2026-12-26
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
 
// Bu ish bugun bajarilishi kerakmi?
function isToday(task, d = new Date()) {
  if (task.repeat === 'odd') return d.getDate() % 2 === 1;
  if (task.repeat === 'even') return d.getDate() % 2 === 0;
  if (task.repeat === 'work') return d.getDay() >= 1 && d.getDay() <= 5;
  if (task.repeat === 'custom') return task.days.includes(d.getDay());
  return true; // har kuni
}
 
function render() {
  const done = data.done[today()] || [];
  const tasks = data.tasks.filter((t) => tab === 'all' || isToday(t));
  // Bajarilganlar pastga tushadi
  tasks.sort((a, b) => done.includes(a.id) - done.includes(b.id));
 
  $('list').innerHTML = '';
  for (const task of tasks) {
    const li = document.createElement('li');
    const check = document.createElement('input');
    const text = document.createElement('span');
    check.type = 'checkbox';
    check.checked = done.includes(task.id);
    check.disabled = !isToday(task); // bugungi bo'lmagan ishni belgilab bo'lmaydi
    check.onchange = () => {
      data.done[today()] = check.checked ? [...done, task.id] : done.filter((id) => id !== task.id);
      save();
      render();
    };
    text.textContent = task.time ? `${task.name} ⏰ ${task.time}` : task.name;
    if (check.checked) li.className = 'done';
    li.append(check, text);
 
    if (tab === 'all') {
      const del = document.createElement('button');
      del.textContent = '✕';
      del.onclick = () => {
        // O'tgan kunlar tarixi o'zgarmasligi uchun faqat bugungi belgi olinadi
        data.tasks = data.tasks.filter((t) => t.id !== task.id);
        data.done[today()] = done.filter((id) => id !== task.id);
        save();
        render();
      };
      li.append(del);
    }
    $('list').append(li);
  }
  if (!tasks.length) $('list').textContent = 'Hozircha ish yo‘q.';
 
  const count = tasks.filter((t) => done.includes(t.id)).length;
  $('title').textContent = tab === 'today' ? `Bugungi ishlar ${count}/${tasks.length}` : 'Barcha ishlar';
  $('tabToday').className = tab === 'today' ? 'active' : '';
  $('tabAll').className = tab === 'all' ? 'active' : '';
  $('user').textContent = data.name || 'Foydalanuvchi';
    window.updateStats?.();
}
 
// Ixtiyoriy kunlar uchun katakchalar
DAYS.forEach((day, i) => {
  $('days').insertAdjacentHTML('beforeend', `<label><input type="checkbox" value="${i}"> ${day}</label>`);
});
$('repeat').onchange = () => ($('days').hidden = $('repeat').value !== 'custom');
 
$('remind').onchange = () => {
  $('time').hidden = !$('remind').checked;
  $('time').required = $('remind').checked; // yoqilsa, vaqt kiritish shart
};

$('add').onclick = () => {
  $('form').reset();
  $('days').hidden = true;
    $('time').hidden = true;
  $('time').required = false;
  $('box').showModal();
};
$('cancel').onclick = () => $('box').close();
$('form').onsubmit = (e) => {
  const name = $('name').value.trim();
  const days = [...document.querySelectorAll('#days input:checked')].map((x) => Number(x.value));
  if (!name || ($('repeat').value === 'custom' && !days.length)) {
    e.preventDefault(); // nom yoki kun tanlanmagan bo'lsa, oyna yopilmaydi
    return;
  }
    const time = $('remind').checked ? $('time').value : '';
  data.tasks.push({ id: Date.now(), name, repeat: $('repeat').value, days, time, created: today() });
  save();
  render();
};
 
$('tabToday').onclick = () => { tab = 'today'; render(); };
$('tabAll').onclick = () => { tab = 'all'; render(); };
// Ism bosilganda kichik oyna ochiladi
$('user').onclick = () => {
  $('newName').value = data.name || '';
  $('nameBox').showModal();
};
$('nameForm').onsubmit = () => {
  data.name = $('newName').value.trim();
  save();
  render();
};
$('settings').onclick = () => $('setBox').showModal();

// Oyna tashqarisi bosilsa yopiladi
for (const box of [$('nameBox'), $('setBox'), $('statsBox')]) {
  box.addEventListener('click', (e) => {
    const r = box.getBoundingClientRect();
    const outside = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    if (e.target === box && outside) box.close();
  });
}

// Ilovaga qaytganda (masalan, ertasi kuni) ro'yxat yangilanadi
document.addEventListener('visibilitychange', render);
 
render();
 // Kunduzgi/tungi rejim
function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $('theme').textContent = theme === 'dark' ? '☀️ Kunduzgi rejim' : '🌙 Tungi rejim';
}

// Saqlangan tanlov bo'lmasa, qurilma sozlamasi olinadi
const system = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
setTheme(localStorage.getItem('theme') || system);

$('theme').onclick = () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('theme', next);
  setTheme(next);
};