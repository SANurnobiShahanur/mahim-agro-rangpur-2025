/* MAHIM AGRO RANGPUR - FARM ACCOUNTING APP */
'use strict';

const DB_NAME = 'mahim_agro_rangpur_v2';
const STORE = 'records';
const CFG_KEY = 'mar_cfg_v2';

let db;
let records = [];
let cfg = JSON.parse(localStorage.getItem(CFG_KEY) || '{}');
let accessToken = localStorage.getItem('mar_access_v2') || '';
let userId = localStorage.getItem('mar_uid_v2') || '';

let currentTab = 'home';
let navigationReady = false;

const $ = id => document.getElementById(id);

const today = () => {
  const d = new Date();
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
};

const money = n => '৳' + (Number(n) || 0).toLocaleString('en-IN', {
  maximumFractionDigits: 2
});

const uid = () => crypto.randomUUID
  ? crypto.randomUUID()
  : Date.now() + '-' + Math.random().toString(16).slice(2);

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[c]));

/* DATE HELPERS: DD/MM/YY DISPLAY, ISO DATABASE */

/* DD/MM/YY অথবা পুরোনো YYYY-MM-DD তারিখকে ISO-তে রূপান্তর */
function dateToISO(value) {
  if (!value) return '';

  const s = String(value).trim();

  // পুরোনো ISO তারিখ
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split('-').map(Number);
    const check = new Date(Date.UTC(y, m - 1, d));

    if (
      check.getUTCFullYear() === y &&
      check.getUTCMonth() === m - 1 &&
      check.getUTCDate() === d
    ) {
      return s;
    }

    return '';
  }

  // DD/MM/YY অথবা DD/MM/YYYY
  const match = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2}|\d{4})$/);

  if (!match) return '';

  const day = Number(match[1]);
  const month = Number(match[2]);
  let year = Number(match[3]);

  if (match[3].length === 2) {
    year += 2000;
  }

  const check = new Date(Date.UTC(year, month - 1, day));

  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return '';
  }

  return String(year).padStart(4, '0') + '-' +
    String(month).padStart(2, '0') + '-' +
    String(day).padStart(2, '0');
}

/* ISO তারিখকে DD/MM/YY করে দেখানো */
function dateBD(value) {
  if (!value) return 'তারিখ নেই';

  const iso = dateToISO(value);

  if (!iso) return String(value);

  const [year, month, day] = iso.split('-');

  return day + '/' + month + '/' + year.slice(-2);
}

/* তারিখের ইনপুট যাচাই */
function readDateInput(element, fallback = '') {
  const raw = element?.value?.trim() || '';

  if (!raw) return fallback;

  return dateToISO(raw);
}

/* DATABASE */

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);

    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) {
        req.result.createObjectStore(STORE, { keyPath: 'id' });
      }
    };

    req.onsuccess = () => {
      db = req.result;
      resolve();
    };

    req.onerror = () => reject(req.error);
  });
}

function getAll() {
  return new Promise((resolve, reject) => {
    const q = db.transaction(STORE).objectStore(STORE).getAll();
    q.onsuccess = () => resolve(q.result);
    q.onerror = () => reject(q.error);
  });
}

function saveRecord(record) {
  return new Promise((resolve, reject) => {
    const q = db.transaction(STORE, 'readwrite')
      .objectStore(STORE).put(record);

    q.onsuccess = () => resolve();
    q.onerror = () => reject(q.error);
  });
}

/* DATA HELPERS */

function allCows() {
  return records.filter(x => x.kind === 'cow' && !x.deleted);
}

function cows() {
  return allCows().filter(x => !x.sold);
}

function soldCows() {
  return allCows().filter(x => x.sold);
}

function entries() {
  return records.filter(x => x.kind === 'entry' && !x.deleted);
}

function nextSerial() {
  const nums = allCows().map(x => Number(x.serialNo) || 0);
  return Math.max(0, ...nums) + 1;
}

function flow(type) {
  if ([
    'sell',
    'milk_sale',
    'calf_sale',
    'other_income'
  ].includes(type)) return 'income';

  if ([
    'buy',
    'food',
    'medicine',
    'breeding',
    'other_expense'
  ].includes(type)) return 'expense';

  return 'none';
}

function typeName(type) {
  return ({
    food: 'খাদ্য খরচ',
    medicine: 'ওষুধ / চিকিৎসা',
    milk: 'দুধ উৎপাদন',
    breeding: 'AI প্রজনন / বাচ্চা',
    buy: 'গরু ক্রয়',
    sell: 'গরু বিক্রয়',
    milk_sale: 'দুধ বিক্রির আয়',
    calf_sale: 'বাছুর বিক্রির আয়',
    other_expense: 'অন্যান্য ব্যয়',
    other_income: 'অন্যান্য আয়'
  })[type] || type;
}

/* FARM TOTALS */

function farmEntries() {
  const cowMap = new Map(allCows().map(c => [c.id, c]));

  return entries().filter(e => {
    if (!e.cowId) return true;

    const cow = cowMap.get(e.cowId);

    if (!cow) return true;
    if (!cow.sold) return true;

    return e.type === 'sell';
  });
}

function sum(list, kind) {
  return list
    .filter(x => flow(x.type) === kind)
    .reduce((a, x) => a + (Number(x.amount) || 0), 0);
}

/* NAVIGATION AND PHONE BACK BUTTON */

function setupAppNavigation() {
  if (navigationReady) return;

  history.replaceState(
    { marApp: true, tab: 'home' },
    '',
    location.pathname + location.search + '#home'
  );

  history.pushState(
    { marApp: true, tab: 'home' },
    '',
    location.pathname + location.search + '#home'
  );

  navigationReady = true;
}

function show(tab, options = {}) {
  if (!$(tab)) return;

  if (navigationReady && !options.fromPop) {
    const state = history.state;

    if (
      !state ||
      state.marApp !== true ||
      state.tab !== tab ||
      state.detail
    ) {
      history.pushState(
        { marApp: true, tab },
        '',
        location.pathname + location.search + '#' + tab
      );
    }
  }

  currentTab = tab;

  document.querySelectorAll('.page').forEach(p => {
    p.classList.add('hidden');
  });

  $(tab).classList.remove('hidden');

  document.querySelectorAll('nav button').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });

  render();
}

window.addEventListener('popstate', event => {
  const state = event.state;

  if (state && state.marApp === true) {
    if (state.detail) {
      $('cowDetail').classList.add('hidden');
      currentTab = 'cows';
      return;
    }

    show(state.tab || 'home', { fromPop: true });
  } else {
    show('home', { fromPop: true });
  }
});

document.querySelectorAll('nav button').forEach(b => {
  b.addEventListener('click', () => show(b.dataset.tab));
});

/* STATUS */

function updateStatus() {
  const online = navigator.onLine;

  $('net').textContent = online ? 'ইন্টারনেট সংযুক্ত' : 'অফলাইন';
  $('net').className = 'pill ' + (online ? '' : 'off');

  $('syncState').textContent = accessToken
    ? 'ক্লাউড অ্যাকাউন্ট যুক্ত'
    : 'ক্লাউড সিঙ্ক সেটআপ বাকি';

  $('localCount').textContent = 'স্থানীয় সেভ: ' + records.length;
}

/* DASHBOARD */

function render() {
  const active = cows();
  const sold = soldCows();
  const farm = farmEntries();

  const selectedDate = readDateInput($('dailyDate'), today());
  const day = selectedDate || today();
  const month = day.slice(0, 7);

  const todays = farm.filter(x => dateToISO(x.date) === day);
  const monthRows = farm.filter(x => dateToISO(x.date)?.startsWith(month));

  const totalPurchase = active.reduce(
    (a, c) => a + (Number(c.buyPrice) || 0), 0
  );

  $('totalCows').textContent = active.length;
  $('totalPurchase').textContent = money(totalPurchase);

  $('allIncome').textContent = money(sum(farm, 'income'));
  $('allExpense').textContent = money(sum(farm, 'expense'));

  $('todayIncome').textContent = money(sum(todays, 'income'));
  $('todayExpense').textContent = money(sum(todays, 'expense'));

  $('todayNet').textContent = money(
    sum(todays, 'income') - sum(todays, 'expense')
  );

  const todayMilk = todays
    .filter(x => x.type === 'milk')
    .reduce((a, x) => a + (Number(x.litres) || 0), 0);

  $('todayMilk').textContent =
    todayMilk.toLocaleString('en-IN') + ' লিটার';

  $('monthIncome').textContent = money(sum(monthRows, 'income'));
  $('monthExpense').textContent = money(sum(monthRows, 'expense'));

  $('monthNet').textContent = money(
    sum(monthRows, 'income') - sum(monthRows, 'expense')
  );

  $('dailyRows').innerHTML = todays.length
    ? todays.slice().sort((a, b) =>
        (b.updatedAt || '').localeCompare(a.updatedAt || '')
      ).map(rowHTML).join('')
    : '<div class="empty">এই তারিখে কোনো হিসাব নেই।</div>';

  renderCowList(active, sold);
  renderCowSelects();

  updateStatus();
  renderReport();
}

/* COW LIST */

function renderCowList(active, sold) {
  let html = active.length
    ? active.map(c => `
      <div class="item">
        <div class="desc">
          <strong>সিরিয়াল ${c.serialNo || '-'} · ${esc(c.name)}</strong>
          <div class="muted">
            ${esc(c.breed || 'জাত উল্লেখ নেই')} ·
            ${esc(c.sex || '')}
          </div>
          <div class="muted">
            ক্রয়মূল্য: ${money(c.buyPrice)} ·
            ক্রয়ের তারিখ: ${dateBD(c.buyDate)}
          </div>
        </div>
        <button class="secondary" onclick="detail('${c.id}')">
          খাতা খুলুন
        </button>
      </div>
    `).join('')
    : '<div class="empty">এখনো কোনো গরু যোগ করা হয়নি।</div>';

  if (sold.length) {
    html += `
      <div style="margin-top:16px;border-top:2px solid #dcebe2;padding-top:10px">
        <h2>বিক্রি হওয়া গরু — পুরোনো খাতা</h2>
        ${sold.map(c => `
          <div class="item">
            <div class="desc">
              <strong>সিরিয়াল ${c.serialNo || '-'} · ${esc(c.name)}</strong>
              <div class="muted">
                বিক্রির তারিখ: ${dateBD(c.soldAt)} ·
                বিক্রয়মূল্য: ${money(c.soldPrice)}
              </div>
            </div>
            <button class="secondary" onclick="detail('${c.id}')">
              পুরোনো খাতা
            </button>
          </div>
        `).join('')}
      </div>
    `;
  }

  $('cowList').innerHTML = html;
}

/* DROPDOWNS */

function renderCowSelects() {
  $('cowSelect').innerHTML =
    '<option value="">খামারের সাধারণ হিসাব</option>' +
    cows().map(c => `
      <option value="${c.id}">
        সিরিয়াল ${c.serialNo || '-'} · ${esc(c.name)}
      </option>
    `).join('');

  $('reportCow').innerHTML =
    '<option value="">সব গরু</option>' +
    allCows().map(c => `
      <option value="${c.id}">
        সিরিয়াল ${c.serialNo || '-'} · ${esc(c.name)}
        ${c.sold ? '(বিক্রি হয়েছে)' : ''}
      </option>
    `).join('');
}

/* TRANSACTION ROW */

function rowHTML(x) {
  const f = flow(x.type);
  const cow = allCows().find(c => c.id === x.cowId);

  const amt = x.type === 'milk'
    ? (Number(x.litres) || 0) + ' লিটার'
    : money(x.amount);

  const deleteButton = x.type === 'sell'
    ? '<span class="muted">বিক্রির রেকর্ড সংরক্ষিত</span>'
    : `<button class="danger" style="padding:4px 7px;font-size:11px"
        onclick="deleteEntry('${x.id}')">মুছুন</button>`;

  return `
    <div class="item">
      <div class="desc">
        <strong>${esc(x.description || typeName(x.type))}</strong>
        <div class="muted">
          ${esc(typeName(x.type))} ·
          ${cow ? 'সিরিয়াল ' + (cow.serialNo || '-') + ' · ' + esc(cow.name) : 'সাধারণ খামার'} ·
          ${dateBD(x.date)}
        </div>
      </div>
      <div style="text-align:right">
        <strong class="${
          f === 'income' ? 'amount-in' :
          f === 'expense' ? 'amount-out' : ''
        }">
          ${f === 'income' ? '+' : f === 'expense' ? '−' : ''}${amt}
        </strong>
        <div>${deleteButton}</div>
      </div>
    </div>
  `;
}

/* ADD NEW COW */

$('cowForm').addEventListener('submit', async ev => {
  ev.preventDefault();

  const f = new FormData(ev.target);
  const now = new Date().toISOString();

  const rawBuyDate = f.get('buyDate');
  const buyDate = rawBuyDate ? dateToISO(rawBuyDate) : today();

  if (!buyDate) {
    alert('গরু কেনার তারিখ সঠিকভাবে লিখুন। উদাহরণ: 17/12/26');
    return;
  }

  const cow = {
    id: uid(),
    kind: 'cow',
    serialNo: nextSerial(),
    name: f.get('name').trim(),
    breed: f.get('breed'),
    sex: f.get('sex'),
    age: f.get('age'),
    buyDate,
    buyPrice: Number(f.get('buyPrice') || 0),
    note: f.get('note'),
    createdAt: now,
    updatedAt: now
  };

  await saveRecord(cow);

  if (cow.buyPrice > 0) {
    await saveRecord({
      id: uid(),
      kind: 'entry',
      cowId: cow.id,
      date: cow.buyDate,
      type: 'buy',
      amount: cow.buyPrice,
      description: 'গরু ক্রয়: ' + cow.name,
      createdAt: now,
      updatedAt: now
    });
  }

  ev.target.reset();
  await refresh();

  alert('সিরিয়াল নম্বর ' + cow.serialNo + ' দিয়ে গরু সংরক্ষণ হয়েছে।');
});

/* ADD INCOME AND EXPENSE */

$('entryForm').addEventListener('submit', async ev => {
  ev.preventDefault();

  const f = new FormData(ev.target);
  const type = f.get('type');
  const amount = Number(f.get('amount') || 0);
  const litres = Number(f.get('litres') || 0);
  const cowId = f.get('cowId') || '';

  const entryDate = dateToISO(f.get('date'));

  if (!entryDate) {
    alert('হিসাবের তারিখ সঠিকভাবে লিখুন। উদাহরণ: 17/12/26');
    return;
  }

  if (type === 'milk' && litres <= 0) {
    alert('দুধের লিটার লিখুন।');
    return;
  }

  if (type !== 'milk' && amount <= 0) {
    alert('টাকার পরিমাণ শূন্যের বেশি লিখুন।');
    return;
  }

  if (['sell', 'food', 'medicine', 'breeding'].includes(type) && !cowId) {
    alert('এই হিসাবের জন্য নির্দিষ্ট গরু নির্বাচন করুন।');
    return;
  }

  let cow = null;

  if (cowId) {
    cow = allCows().find(c => c.id === cowId);
  }

  if (type === 'sell') {
    if (!cow || cow.sold) {
      alert('সক্রিয় গরু নির্বাচন করুন।');
      return;
    }

    if (!confirm(
      'এই গরুটি বিক্রি হিসেবে সংরক্ষণ করবেন? বিক্রির পর এটি সক্রিয় তালিকা থেকে বাদ যাবে।'
    )) return;
  }

  const now = new Date().toISOString();

  const entry = {
    id: uid(),
    kind: 'entry',
    date: entryDate,
    cowId,
    type,
    amount,
    litres,
    description: f.get('description'),
    extra: f.get('extra'),
    createdAt: now,
    updatedAt: now
  };

  await saveRecord(entry);

  if (type === 'sell' && cow) {
    cow.sold = true;
    cow.soldAt = entry.date;
    cow.soldPrice = amount;
    cow.saleEntryId = entry.id;
    cow.updatedAt = now;

    await saveRecord(cow);
  }

  ev.target.reset();

  $('entryDate').value = dateBD(today());
  $('amountWrap').classList.remove('hidden');
  $('litreWrap').classList.add('hidden');

  await refresh();
  show('home');

  $('dailyDate').value = dateBD(entry.date);
  render();

  alert(type === 'sell'
    ? 'গরু বিক্রির হিসাব সংরক্ষিত। পুরোনো খাতা অক্ষত আছে।'
    : 'হিসাব সফলভাবে সংরক্ষণ হয়েছে।');
});

/* ENTRY TYPE */

$('entryType').addEventListener('change', () => {
  const milk = $('entryType').value === 'milk';

  $('amountWrap').classList.toggle('hidden', milk);
  $('litreWrap').classList.toggle('hidden', !milk);
});

/* DAILY DATE */

$('dailyDate').addEventListener('change', () => {
  const iso = readDateInput($('dailyDate'));

  if (!iso) {
    alert('তারিখ সঠিক নয়। DD/MM/YY ফরম্যাটে লিখুন।');
    $('dailyDate').value = dateBD(today());
    render();
    return;
  }

  $('dailyDate').value = dateBD(iso);
  render();
});

/* COW DETAIL */

function detail(id) {
  const cow = allCows().find(x => x.id === id);
  if (!cow) return;

  const rows = entries()
    .filter(x => x.cowId === id)
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const inc = sum(rows, 'income');
  const exp = sum(rows, 'expense');

  const milk = rows
    .filter(x => x.type === 'milk')
    .reduce((a, x) => a + (Number(x.litres) || 0), 0);

  const box = $('cowDetail');

  if (navigationReady) {
    history.pushState(
      { marApp: true, tab: 'cows', detail: true },
      '',
      location.pathname + location.search + '#cow-' + encodeURIComponent(id)
    );
  }

  box.classList.remove('hidden');

  box.innerHTML = `
    <h2>🐄 সিরিয়াল ${cow.serialNo || '-'} · ${esc(cow.name)}</h2>

    <div class="muted">
      ${esc(cow.breed || '')} · ${esc(cow.sex || '')} ·
      বয়স: ${esc(cow.age || 'উল্লেখ নেই')}
    </div>

    <div class="muted">
      ক্রয়ের তারিখ: ${dateBD(cow.buyDate)} ·
      ক্রয়মূল্য: ${money(cow.buyPrice)}
    </div>

    ${cow.sold ? `
      <div class="stat exp" style="margin-top:10px">
        <strong>এই গরুটি বিক্রি হয়েছে</strong>
        <div>বিক্রির তারিখ: ${dateBD(cow.soldAt)}</div>
        <div>বিক্রয়মূল্য: ${money(cow.soldPrice)}</div>
      </div>
    ` : ''}

    <div class="grid" style="margin-top:10px">
      <div class="stat">মোট আয়<b>${money(inc)}</b></div>
      <div class="stat exp">মোট ব্যয়<b>${money(exp)}</b></div>
      <div class="stat">নিট<b>${money(inc - exp)}</b></div>
      <div class="stat">মোট দুধ<b>${milk} লিটার</b></div>
    </div>

    <h2 style="margin-top:15px">এই গরুর সম্পূর্ণ পুরোনো হিসাব</h2>

    ${rows.length
      ? rows.map(rowHTML).join('')
      : '<div class="empty">এই গরুর কোনো হিসাব নেই।</div>'
    }

    <div class="row">
      ${!cow.sold
        ? `<button class="primary" onclick="prefillCow('${cow.id}')">এই গরুর হিসাব যোগ</button>`
        : ''
      }
      <button class="danger" onclick="hideDetail()">বন্ধ</button>
    </div>
  `;

  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function hideDetail(fromBack = false) {
  $('cowDetail').classList.add('hidden');

  if (!fromBack && navigationReady && history.state?.detail) {
    history.back();
  }
}

function prefillCow(id) {
  if (!cows().some(c => c.id === id)) {
    alert('এই গরুটি সক্রিয় নেই।');
    return;
  }

  show('entry');
  $('cowSelect').value = id;
}

/* QUICK ADD COW EXPENSE */

function prefillExpense() {
  const active = cows();

  if (!active.length) {
    alert('আগে গরুর তালিকায় অন্তত একটি গরু যোগ করুন।');
    show('cows');
    return;
  }

  show('entry');

  $('entryType').value = 'food';
  $('entryType').dispatchEvent(new Event('change'));

  $('entryDate').value = dateBD(today());

  if (active.length === 1) {
    $('cowSelect').value = active[0].id;
  } else {
    $('cowSelect').value = '';
    alert('যে গরুর খরচ যোগ করবেন, সেটির সিরিয়াল নম্বর নির্বাচন করুন।');
  }

  $('entryForm').scrollIntoView({
    behavior: 'smooth',
    block: 'start'
  });

  if (active.length > 1) {
    $('cowSelect').focus();
  } else {
    $('entryForm').querySelector('[name="amount"]')?.focus();
  }
}

/* DELETE ENTRY */

async function deleteEntry(id) {
  const x = records.find(r => r.id === id);
  if (!x) return;

  if (x.type === 'sell') {
    alert('বিক্রির হিসাব সরাসরি মুছতে দেওয়া হচ্ছে না।');
    return;
  }

  if (!confirm('এই হিসাবটি মুছতে চাও?')) return;

  x.deleted = true;
  x.updatedAt = new Date().toISOString();

  await saveRecord(x);
  await refresh();
}

/* REPORT */

function renderReport() {
  if (!$('monthPick')) return;

  const month = $('monthPick').value || today().slice(0, 7);
  const cowId = $('reportCow').value || '';

  const rows = cowId
    ? entries().filter(x =>
        dateToISO(x.date)?.startsWith(month) && x.cowId === cowId
      )
    : farmEntries().filter(x => dateToISO(x.date)?.startsWith(month));

  const inc = sum(rows, 'income');
  const exp = sum(rows, 'expense');

  const milk = rows
    .filter(x => x.type === 'milk')
    .reduce((a, x) => a + (Number(x.litres) || 0), 0);

  $('rIncome').textContent = money(inc);
  $('rExpense').textContent = money(exp);
  $('rNet').textContent = money(inc - exp);
  $('rMilk').textContent = milk.toLocaleString('en-IN') + ' লিটার';

  $('reportRows').innerHTML = rows.length
    ? rows.slice().sort((a, b) =>
        (dateToISO(b.date) || '').localeCompare(dateToISO(a.date) || '')
      ).map(rowHTML).join('')
    : '<div class="empty">এই মাসে কোনো হিসাব নেই।</div>';
}

$('monthPick').addEventListener('change', renderReport);
$('reportCow').addEventListener('change', renderReport);

/* SUPABASE SETTINGS */

function saveConfig() {
  cfg = {
    url: $('sbUrl').value.trim().replace(/\/$/, ''),
    key: $('sbKey').value.trim()
  };

  localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
  $('authMsg').textContent = 'Supabase সেটিংস ফোনে সেভ হয়েছে।';
}

function headers(extra = {}) {
  return {
    apikey: cfg.key,
    Authorization: 'Bearer ' + (accessToken || cfg.key),
    'Content-Type': 'application/json',
    ...extra
  };
}

async function auth(path) {
  if (!cfg.url || !cfg.key) {
    throw Error('আগে Supabase URL ও key সেভ করুন।');
  }

  const res = await fetch(cfg.url + '/auth/v1/' + path, {
    method: 'POST',
    headers: {
      apikey: cfg.key,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      email: $('email').value.trim(),
      password: $('password').value
    })
  });

  const data = await res.json();

  if (!res.ok) {
    throw Error(
      data.msg || data.message ||
      data.error_description || 'অ্যাকাউন্টে সমস্যা হয়েছে'
    );
  }

  accessToken = data.access_token;
  userId = data.user?.id;

  localStorage.setItem('mar_access_v2', accessToken);
  localStorage.setItem('mar_uid_v2', userId);

  $('authMsg').textContent = 'লগইন সফল।';
  updateStatus();

  return data;
}

async function signup() {
  try {
    await auth('signup');
    alert('অ্যাকাউন্ট তৈরি হয়েছে। ইমেইল যাচাই চাইলে যাচাই করে লগইন করুন।');
  } catch (e) {
    $('authMsg').textContent = e.message;
  }
}

async function login() {
  try {
    await auth('token?grant_type=password');
    await syncNow();
  } catch (e) {
    $('authMsg').textContent = e.message;
  }
}

function logout() {
  accessToken = '';
  userId = '';

  localStorage.removeItem('mar_access_v2');
  localStorage.removeItem('mar_uid_v2');

  updateStatus();
  $('authMsg').textContent = 'লগআউট হয়েছে। ফোনের হিসাব অক্ষত আছে।';
}

async function syncNow() {
  if (!navigator.onLine) {
    $('authMsg').textContent = 'অফলাইন। ইন্টারনেট এলে আবার চেষ্টা করুন।';
    return;
  }

  if (!cfg.url || !cfg.key || !accessToken || !userId) {
    $('authMsg').textContent = 'আগে Supabase সেটিংস দিয়ে লগইন করুন।';
    return;
  }

  try {
    $('authMsg').textContent = 'সিঙ্ক হচ্ছে…';

    const local = records.filter(x =>
      !x.syncedAt ||
      String(x.updatedAt || '') > String(x.syncedAt || '')
    );

    if (local.length) {
      const payload = local.map(x => ({
        id: x.id,
        user_id: userId,
        data: x,
        updated_at: x.updatedAt || new Date().toISOString()
      }));

      const up = await fetch(
        cfg.url + '/rest/v1/farm_records?on_conflict=id',
        {
          method: 'POST',
          headers: headers({
            Prefer: 'resolution=merge-duplicates,return=minimal'
          }),
          body: JSON.stringify(payload)
        }
      );

      if (!up.ok) throw Error(await up.text());

      for (const x of local) {
        x.syncedAt = x.updatedAt || new Date().toISOString();
        await saveRecord(x);
      }
    }

    const get = await fetch(
      cfg.url + '/rest/v1/farm_records?select=id,data,updated_at&order=updated_at.asc',
      { headers: headers() }
    );

    if (!get.ok) throw Error(await get.text());

    const remote = await get.json();

    for (const r of remote) {
      const cloud = r.data;
      const localRec = records.find(x => x.id === r.id);

      if (!localRec ||
          String(cloud.updatedAt || '') > String(localRec.updatedAt || '')) {
        await saveRecord({
          ...cloud,
          syncedAt: new Date().toISOString()
        });
      }
    }

    await refresh();
    $('authMsg').textContent = 'ক্লাউড সিঙ্ক সম্পন্ন হয়েছে।';

  } catch (e) {
    $('authMsg').textContent = 'সিঙ্ক হয়নি: ' + e.message;
  }
}

/* BACKUP */

async function exportData() {
  const blob = new Blob([
    JSON.stringify({
      app: 'Mahim Agro Rangpur',
      version: 2,
      exportedAt: new Date().toISOString(),
      records
    }, null, 2)
  ], { type: 'application/json' });

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');

  a.href = url;
  a.download = 'mahim-agro-backup-' + today() + '.json';
  a.click();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

$('importFile').addEventListener('change', async ev => {
  const file = ev.target.files[0];
  if (!file) return;

  try {
    const obj = JSON.parse(await file.text());

    if (!Array.isArray(obj.records)) {
      throw Error('ফাইলটি সঠিক ব্যাকআপ নয়।');
    }

    if (!confirm(
      'ব্যাকআপের ' + obj.records.length +
      'টি রেকর্ড এই অ্যাপে যোগ করবেন?'
    )) return;

    for (const r of obj.records) {
      await saveRecord(r);
    }

    await refresh();
    alert('ব্যাকআপ ইমপোর্ট হয়েছে।');

  } catch (e) {
    alert('ইমপোর্ট করা যায়নি: ' + e.message);
  }

  ev.target.value = '';
});

/* ONLINE / OFFLINE */

window.addEventListener('online', () => {
  updateStatus();
  if (accessToken) setTimeout(syncNow, 1200);
});

window.addEventListener('offline', updateStatus);

async function refresh() {
  records = await getAll();
  render();
}

/* START */

async function init() {
  await openDB();

  setupAppNavigation();

  records = await getAll();

  $('dailyDate').value = dateBD(today());
  $('entryDate').value = dateBD(today());
  $('monthPick').value = today().slice(0, 7);

  $('sbUrl').value = cfg.url || '';
  $('sbKey').value = cfg.key || '';

  render();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  if (navigator.onLine && accessToken && cfg.url && cfg.key) {
    syncNow();
  }
}

init().catch(e => {
  alert('অ্যাপ চালু করতে সমস্যা: ' + e.message);
});
