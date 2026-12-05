/**
 * Планер Джу — база данных в Google Таблице (версия 5: расписание, привычки, задачи по сферам, баланс, хифз, блокнот).
 * Вставь этот код в «Расширения → Apps Script» таблицы «Планер — данные»,
 * сохрани и обнови развертывание (инструкция — в чате).
 *
 * KEY — ключ доступа. Его же вводишь один раз в планере на каждом устройстве.
 */
const KEY = 'ВСТАВЬ_СВОЙ_КЛЮЧ'; // придумай ключ и введи его же в планере

const SH = {
  marks: { name: 'Отметки', head: ['Дата', 'ID', 'Задача', 'Время', 'Категория', 'Выполнено', 'Обновлено'] },
  tpl: { name: 'Шаблон' },
  tasks: { name: 'Задачи', head: ['ID', 'Задача', 'Квадрант', 'Квадрант (название)', 'Выполнено', 'Создано', 'Обновлено', 'Список', 'Выполнено когда'] },
  habits: { name: 'Привычки', head: ['ID', 'Название', 'Значок', 'Цвет', 'Цель', 'Ед.', 'За нажатие', 'Время суток', 'Дни', 'Начало', 'Архив', 'Обновлено', 'Сфера'] },
  hlog: { name: 'Журнал привычек', head: ['Дата', 'ID', 'Привычка', 'Значение', 'Цель', 'Обновлено'] },
  hifz: { name: 'Хифз' },
  notes: { name: 'Блокнот' }
};
const QNAMES = { 1: 'Срочно и важно', 2: 'Не срочно, но важно', 3: 'Срочно, но не важно', 4: 'Не срочно и не важно' };
const WDN = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const TODN = { morning: 'Утро', day: 'День', evening: 'Вечер' };

function doGet(e) { return handle_((e && e.parameter) || {}); }
function doPost(e) {
  let p = {};
  try { p = JSON.parse(e.postData.contents); } catch (err) {}
  return handle_(p);
}

function handle_(p) {
  if (p.key !== KEY) return out_({ ok: false, error: 'bad_key' });
  try {
    switch (p.action) {
      case 'ping': return out_({ ok: true });
      case 'load':
        return out_({ ok: true, done: loadDone_(), template: loadTpl_(), tasks: loadTasks_(), habits: loadHabits_(), hlog: loadHlog_(), hifz: loadHifz_(), notes: loadDoc_(SH.notes), v: 5 });
      case 'toggle': withLock_(function () { setDone_(p); }); break;
      case 'template': withLock_(function () { saveTpl_(p.template); }); break;
      case 'task_save': withLock_(function () { saveTask_(p.task); }); break;
      case 'task_delete': withLock_(function () { deleteRow_(SH.tasks, [String(p.id)]); }); break;
      case 'habit_save': withLock_(function () { saveHabit_(p.habit); }); break;
      case 'habit_delete': withLock_(function () { deleteRow_(SH.habits, [String(p.id)]); }); break;
      case 'hlog_set': withLock_(function () { setHlog_(p); }); break;
      case 'hifz_set': withLock_(function () { saveHifz_(p.state); }); break;
      case 'notes_set': withLock_(function () { saveDoc_(SH.notes, p.state, 'notes'); }); break;
      default: return out_({ ok: false, error: 'bad_action' });
    }
    return out_({ ok: true });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  }
}

/* ---------- общие помощники ---------- */
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function withLock_(fn) { const l = LockService.getScriptLock(); l.waitLock(20000); try { fn(); } finally { l.releaseLock(); } }

function sheet_(def) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(def.name);
  if (!sh) sh = ss.insertSheet(def.name);
  if (def.head && sh.getLastRow() === 0) { sh.appendRow(def.head); sh.setFrozenRows(1); }
  else if (def.head) {
    const cur = sh.getRange(1, 1, 1, def.head.length).getValues()[0];
    if (cur.some(function (v, i) { return v !== def.head[i]; })) sh.getRange(1, 1, 1, def.head.length).setValues([def.head]);
  }
  return sh;
}
function rows_(def) {
  const sh = sheet_(def), n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, def.head.length).getValues();
}
function dateKey_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  return String(v).slice(0, 10);
}
function isDate_(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s)); }
function keyOf_(def, r) { return def === SH.marks || def === SH.hlog ? [dateKey_(r[0]), String(r[1])] : [String(r[0])]; }

/** Обновить строку с таким ключом или добавить новую. */
function upsert_(def, key, row, fmt) {
  const sh = sheet_(def), n = sh.getLastRow() - 1, w = key.length;
  if (n > 0) {
    const keys = sh.getRange(2, 1, n, w).getValues();
    for (let i = 0; i < n; i++) {
      const k = keyOf_(def, keys[i]);
      if (k.join('|') === key.join('|')) { sh.getRange(i + 2, 1, 1, row.length).setValues([row]); return; }
    }
  }
  sh.appendRow(row);
  if (fmt) fmt(sh, sh.getLastRow());
}
function deleteRow_(def, key) {
  const sh = sheet_(def), n = sh.getLastRow() - 1;
  if (n < 1) return;
  const keys = sh.getRange(2, 1, n, key.length).getValues();
  for (let i = n - 1; i >= 0; i--) if (keyOf_(def, keys[i]).join('|') === key.join('|')) sh.deleteRow(i + 2);
}

/* ---------- расписание ---------- */
function loadDone_() {
  const res = {};
  rows_(SH.marks).forEach(function (r) {
    if (r[5] === true || r[5] === 'TRUE') { const d = dateKey_(r[0]); (res[d] = res[d] || {})[String(r[1])] = true; }
  });
  return res;
}
function setDone_(p) {
  if (!isDate_(p.date) || !p.id) throw new Error('bad_input');
  upsert_(SH.marks, [p.date, String(p.id)],
    [p.date, String(p.id), String(p.title || ''), String(p.time || ''), String(p.cat || ''), p.done === true, new Date()],
    function (sh, r) { sh.getRange(r, 1).setNumberFormat('dd.mm.yyyy'); sh.getRange(r, 6).insertCheckboxes(); });
}
function loadTpl_() {
  const v = sheet_(SH.tpl).getRange('A1').getValue();
  if (!v) return null;
  try { return JSON.parse(v); } catch (err) { return null; }
}
function saveTpl_(tpl) {
  const sh = sheet_(SH.tpl);
  sh.getRange('A1').setValue(tpl ? JSON.stringify(tpl) : '');
  sh.getRange('A2').setValue('Здесь планер хранит твоё расписание. Чтобы вернуть исходное, очисти ячейку A1.');
}

/* ---------- матрица ---------- */
function loadTasks_() {
  return rows_(SH.tasks).filter(function (r) { return r[0] !== ''; }).map(function (r) {
    return { id: String(r[0]), title: String(r[1]), q: Number(r[2]) || 4, done: r[4] === true || r[4] === 'TRUE',
             created: r[5] instanceof Date ? r[5].getTime() : Number(r[5]) || 0, list: String(r[7] || ''),
             doneAt: r[8] instanceof Date ? r[8].getTime() : Number(r[8]) || 0 };
  });
}
function saveTask_(t) {
  if (!t || !t.id) throw new Error('bad_input');
  const q = Math.min(4, Math.max(1, Number(t.q) || 4));
  upsert_(SH.tasks, [String(t.id)],
    [String(t.id), String(t.title || ''), q, QNAMES[q], t.done === true, new Date(Number(t.created) || Date.now()), new Date(),
     String(t.list || ''), t.done && t.doneAt ? new Date(Number(t.doneAt)) : ''],
    function (sh, r) { sh.getRange(r, 5).insertCheckboxes(); });
}

/* ---------- привычки ---------- */
function loadHabits_() {
  return rows_(SH.habits).filter(function (r) { return r[0] !== ''; }).map(function (r) {
    const days = String(r[8]).split(',').map(function (s) { return WDN.indexOf(s.trim()); }).filter(function (i) { return i >= 0; });
    const tod = Object.keys(TODN).filter(function (k) { return TODN[k] === r[7]; })[0] || 'day';
    return { id: String(r[0]), name: String(r[1]), icon: String(r[2]), color: String(r[3]), goal: Number(r[4]) || 1,
             unit: String(r[5]), step: Number(r[6]) || 1, tod: tod, days: days.length ? days : [0, 1, 2, 3, 4, 5, 6],
             start: r[9] ? dateKey_(r[9]) : '', archived: r[10] === true || r[10] === 'TRUE', sphere: String(r[12] || '') };
  });
}
function saveHabit_(h) {
  if (!h || !h.id) throw new Error('bad_input');
  const days = (h.days || []).map(function (i) { return WDN[i]; }).filter(Boolean).join(', ');
  upsert_(SH.habits, [String(h.id)],
    [String(h.id), String(h.name || ''), String(h.icon || ''), String(h.color || ''), Number(h.goal) || 1, String(h.unit || ''),
     Number(h.step) || 1, TODN[h.tod] || 'День', days, isDate_(h.start) ? h.start : '', h.archived === true, new Date(), String(h.sphere || '')]);
}
function loadHlog_() {
  const res = {};
  rows_(SH.hlog).forEach(function (r) {
    const v = Number(r[3]) || 0;
    if (v > 0) { const d = dateKey_(r[0]); (res[d] = res[d] || {})[String(r[1])] = v; }
  });
  return res;
}
function setHlog_(p) {
  if (!isDate_(p.date) || !p.id) throw new Error('bad_input');
  upsert_(SH.hlog, [p.date, String(p.id)],
    [p.date, String(p.id), String(p.name || ''), Number(p.value) || 0, Number(p.goal) || 0, new Date()],
    function (sh, r) { sh.getRange(r, 1).setNumberFormat('dd.mm.yyyy'); });
}

/** Запусти один раз вручную после обновления кода: создаст новые листы. */
function setup() {
  Object.keys(SH).forEach(function (k) { sheet_(SH[k]); });
  Logger.log('Готово');
}

/* ---------- хифз ----------
 * Журнал хифза хранится как JSON в столбце A листа «Хифз».
 * В одну ячейку помещается до 50 000 знаков, поэтому длинный журнал режется на куски по строкам. */
const HIFZ_CHUNK = 45000;
function loadDoc_(def) {
  const sh = sheet_(def), n = sh.getLastRow();
  if (n < 1) return null;
  const parts = sh.getRange(1, 1, n, 1).getValues().map(function (r) { return String(r[0] || ''); });
  const end = parts.indexOf('#END');
  const txt = (end >= 0 ? parts.slice(0, end) : parts).join('');
  if (!txt) return null;
  try { return JSON.parse(txt); } catch (err) { return null; }
}
function saveDoc_(def, state, mustHave) {
  if (!state || typeof state !== 'object' || (mustHave && !state[mustHave])) throw new Error('bad_input');
  const sh = sheet_(def), txt = JSON.stringify(state), rows = [];
  for (let i = 0; i < txt.length; i += HIFZ_CHUNK) rows.push([txt.slice(i, i + HIFZ_CHUNK)]);
  rows.push(['#END']);
  rows.push(['Здесь планер хранит свои данные (служебный лист, не редактируй вручную).']);
  sh.clearContents();
  sh.getRange(1, 1, rows.length, 1).setNumberFormat('@').setValues(rows);
}
function loadHifz_() { return loadDoc_(SH.hifz); }
function saveHifz_(state) { saveDoc_(SH.hifz, state, 'learners'); }
