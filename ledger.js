const $ = id => document.getElementById(id);
const store = 'pocket-ledger-v1';
let storageSuffix = '';
const storageKey = key => key + storageSuffix;
const validRows = value => Array.isArray(value) && value.every(row => row &&
  ['income','expense','saving'].includes(row.kind) && Number.isSafeInteger(row.cents) &&
  row.cents > 0 && /^\d{4}-\d\d-\d\d$/.test(row.date) && typeof row.category === 'string');
const categories = {Food:'Makanan', Housing:'Tempat tinggal', Transport:'Transportasi', Shopping:'Belanja', Health:'Kesehatan', Entertainment:'Hiburan', Salary:'Gaji', Other:'Lainnya', Saving:'Tabungan'};
const types = {income:'Pemasukan', expense:'Pengeluaran', saving:'Tabungan'};
const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
let rows, settings, editing, filter = 'all', toastTimer;
let month = today().slice(0,7);
function today() {
  const now = new Date();
  return new Date(now - now.getTimezoneOffset()*60000).toISOString().slice(0,10);
}
function load() {
  try {
    rows = JSON.parse(localStorage.getItem(storageKey(store)) || '[]');
    settings = JSON.parse(localStorage.getItem(storageKey('ledger-settings')) || '{}');
    if (!Array.isArray(rows) || !rows.every(r => types[r.kind] && Number.isSafeInteger(r.cents) && r.cents > 0 && /^\d{4}-\d\d-\d\d$/.test(r.date))) throw Error();
  } catch {
    document.querySelector('main').textContent = 'Catatan tidak dapat dibaca. Periksa penyimpanan perangkat.';
    return false;
  }
  return true;
}
const currency = () => $('currency').value;
const factor = () => currency() === 'USD' ? 100 : 1;
const money = value => (value/factor()).toLocaleString('id-ID',{style:'currency',currency:currency(),minimumFractionDigits:factor()===1?0:2}).replace(/\s/g,' ');
const reduced = () => document.body.classList.contains('reduced');
function preferences() {
  document.body.classList.toggle('reduced', $('reduce').checked || systemMotion.matches);
  document.body.classList.toggle('comic', $('comic').checked);
  if (reduced()) document.getAnimations().forEach(a => a.cancel());
}
function applyTheme() {
  const dark = settings.theme !== 'light';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]').content = dark ? '#101010' : '#ffffff';
  $('theme').setAttribute('aria-pressed', dark);
  $('theme').textContent = dark ? '☾' : '☀';
}

const jellyAnimations = new WeakMap();
function jellyClick(event) {
  const button = event.target.closest('button');
  if (!button || button.disabled || reduced() || systemMotion.matches) return;
  jellyAnimations.get(button)?.cancel();
  jellyAnimations.set(button, button.animate([
    {transform:'scale(.95, .85)', offset:0},
    {transform:'scale(1.07, 1.16)', offset:.30},
    {transform:'scale(.97, .93)', offset:.55},
    {transform:'scale(1.015, 1.035)', offset:.78},
    {transform:'scale(1)', offset:1}
  ], {duration:440, easing:'ease-out'}));
}
function remember() {
  try { localStorage.setItem(storageKey('ledger-settings'),JSON.stringify(settings)); window.dispatchEvent(new Event('tap-saku-data-changed')); }
  catch { notify('Pengaturan tidak tersimpan.'); }
}
function effect(node, text) {
  if (reduced() || !$('comic').checked) return;
  const mark = document.createElement('i');
  mark.setAttribute('aria-hidden','true');
  mark.textContent = text;
  node.append(mark);
  node.classList.remove('burst');
  void node.offsetWidth;
  node.classList.add('burst');
  setTimeout(() => { mark.remove(); node.classList.remove('burst'); },650);
}
function notify(message) {
  clearTimeout(toastTimer);
  const toast = $('toast');
  toast.hidden = false;
  toast.textContent = message;
  toast.style.animation = 'none';
  void toast.offsetWidth;
  toast.style.animation = '';
  if ($('comic').checked && !reduced()) {
    effect(toast,'ドン!');
    document.querySelector('main').animate([{transform:'translateY(3px)'},{transform:'translateY(-2px)'},{transform:'none'}],180);
  }
  toastTimer = setTimeout(() => toast.hidden = true,3000);
}
function roll(node, target) {
  const start = Number(node.dataset.value ?? target);
  cancelAnimationFrame(Number(node.dataset.frame));
  const time = performance.now();
  function tick(now) {
    const progress = reduced() || start === target ? 1 : Math.min(1,Math.max(0,(now-time)/420));
    const value = Math.round(start+(target-start)*(1-(1-progress)**3));
    node.textContent = money(value);
    node.dataset.value = value;
    if (progress < 1) node.dataset.frame = requestAnimationFrame(tick);
  }
  tick(time);
}
function monthly() {
  return rows.filter(r => r.date.startsWith(month) && (r.currency || 'USD') === currency()).sort((a,b) => b.date.localeCompare(a.date));
}
const buttons = new WeakMap();
function history(container, items) {
  const old = new Map([...container.children].map(b => [b,b.getBoundingClientRect().top]));
  container.replaceChildren();
  if (!items.length) container.textContent = 'Belum ada transaksi untuk pilihan ini.';
  items.forEach((r,index) => {
    let b = buttons.get(r);
    if (!b) {
      b = document.createElement('button');
      b.className = 'row entry';
      const label = document.createElement('span');
      const detail = document.createElement('small');
      const category = categories[r.category] || r.category;
      label.textContent = r.memo || category;
      detail.textContent = `${new Date(r.date+'T12:00').toLocaleDateString('id-ID',{day:'numeric',month:'short'})} · ${category}`;
      if (r.priority) detail.textContent += ` · ${r.priority} ★`;
      label.append(detail);
      const value = document.createElement('strong');
      value.className = r.kind;
      value.textContent = (r.kind === 'income' ? '+' : '−') + money(r.cents);
      b.append(label,value);
      b.onclick = () => openEditor(r);
      buttons.set(r,b);
    }
    container.append(b);
    if (!reduced()) {
      const from = old.has(b) ? {transform:`translateY(${old.get(b)-b.getBoundingClientRect().top}px)`} : {opacity:0,transform:'translateY(-10px)'};
      b.animate([from,{opacity:1,transform:'none'}],{duration:260,delay:old.has(b)?0:Math.min(index,10)*40,fill:'backwards',easing:'ease-out'});
    }
  });
}
function render() {
  $('month').textContent = new Date(month+'-01T12:00').toLocaleDateString('id-ID',{month:'long',year:'numeric'});
  const totals = {income:0,expense:0,saving:0};
  const groups = new Map();
  const items = monthly();
  for (const r of items) {
    totals[r.kind] += r.cents;
    if (r.kind === 'expense') groups.set(r.category,(groups.get(r.category)||0)+r.cents);
  }
  $('income').textContent = money(totals.income);
  $('spent').textContent = money(totals.expense);
  roll($('balance'),totals.income-totals.expense-totals.saving);
  roll($('saved'),totals.saving);
  $('breakdown').hidden = !totals.expense;
  $('chart').replaceChildren();
  for (const [name,total] of [...groups].sort((a,b)=>b[1]-a[1])) {
    const label = document.createElement('div');
    label.className = 'row';
    label.append(categories[name] || name,money(total));
    const meter = document.createElement('meter');
    meter.max = totals.expense;
    meter.value = total;
    meter.setAttribute('aria-label',categories[name] || name);
    $('chart').append(label,meter);
  }
  document.querySelectorAll('[data-filter]').forEach(b => b.setAttribute('aria-pressed',b.dataset.filter === filter));
  history($('list'),items.filter(r => filter === 'all' || r.kind === filter));
  if ($('detail').open) updateDetail();
  document.dispatchEvent(new Event('ledger-rendered'));
}
function changeMonth(offset) {
  const date = new Date(month+'-01T12:00');
  date.setMonth(date.getMonth()+offset);
  month = `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}`;
  render();
}
const goalKey = () => `${currency()}-${month}`;
function updateDetail() {
  const items = monthly().filter(r => r.kind === 'saving');
  const saved = items.reduce((sum,r)=>sum+r.cents,0);
  const goal = settings[goalKey()] || (factor()===1 ? 1000000 : 10000);
  $('detailMonth').textContent = $('month').textContent;
  $('detailTotal').textContent = money(saved);
  $('unit').textContent = currency()==='IDR' ? 'Rp' : 'USD';
  $('goal').step = 1/factor();
  $('goal').min = 1/factor();
  $('goal').value = goal/factor();
  const share = Math.min(100,Math.floor(saved/goal*100));
  $('progress').setAttribute('aria-valuenow',share);
  const fill = $('fill');
  fill.style.width = share+'%';
  $('percent').textContent = share+'%';
  $('remaining').textContent = saved >= goal ? 'Target tercapai!' : `Kurang ${money(goal-saved)} lagi.`;
  if (share && !reduced()) {
    fill.classList.remove('surge');
    void fill.offsetWidth;
    fill.classList.add('surge');
    effect($('percent'),'ゴゴゴ');
  }
  // Detail and dashboard use separate nodes for the same record.
  $('history').replaceChildren();
  for (const r of items) {
    const b = document.createElement('button');
    b.className = 'row entry';
    b.textContent = `${r.memo || 'Tabungan'} · ${money(r.cents)}`;
    b.onclick = () => openEditor(r);
    $('history').append(b);
  }
}
function showDetail() {
  const start = $('savings').getBoundingClientRect();
  $('detail').showModal();
  updateDetail();
  const header = $('detailHeader');
  const end = header.getBoundingClientRect();
  if (!reduced()) header.animate([{transformOrigin:'top left',transform:`translate(${start.left-end.left}px,${start.top-end.top}px) scale(${start.width/end.width},${start.height/end.height})`,borderRadius:'23px'},{transformOrigin:'top left',transform:'none'}],{duration:360,easing:'cubic-bezier(.2,.75,.2,1)'});
}
function closeSheet(dialog) {
  if (dialog.classList.contains('exiting') || $('save').disabled && dialog === $('editor')) return;
  if (!dialog.classList.contains('sheet')) return dialog.close();
  dialog.classList.add('exiting');
  setTimeout(() => {dialog.close(); dialog.classList.remove('exiting');},150);
}
function setAmount(value) {
  $('amount').value = value;
  $('slider').value = value;
  roll($('counter'),Math.round(value*factor()));
  const atMax = value === Number($('slider').max);
  $('max').hidden = !atMax;
  paintSlider();
  if (atMax) {
    effect($('max'),'ギュン!');
    if (!reduced()) $('slider').animate([
      {transform:'scaleX(1)'}, {transform:'scaleX(1.035)'}, {transform:'scaleX(.99)'}, {transform:'none'}
    ], {duration:300});
  }
}
function paintSlider() {
  const slider = $('slider');
  const share = (slider.valueAsNumber-Number(slider.min))/(Number(slider.max)-Number(slider.min));
  slider.style.setProperty('--fill', `${share*100}%`);
}
function openEditor(record,kind='expense',targetId='') {
  editing = record;
  $('form').reset();
  $('title').textContent = record ? 'Ubah transaksi' : 'Catat transaksi';
  $('kind').value = record?.kind || kind;
  window.savingsTargets?.link(record?.targetId || targetId);
  $('category').value = record?.category || (kind==='income' ? 'Salary' : 'Food');
  $('date').value = record?.date || (month===today().slice(0,7) ? today() : month+'-01');
  $('memo').value = record?.memo || '';
  $('amountUnit').textContent = currency()==='IDR' ? 'Rp' : 'USD';
  $('amount').step = $('amount').min = 1/factor();
  $('amount').value = record ? record.cents/factor() : '';
  $('options').hidden = true;
  $('max').hidden = true;
  $('categoryLabel').hidden = $('kind').value==='saving';
  $('remove').hidden = !record;
  $('remove').disabled = false;
  $('remove').classList.remove('ready');
  $('confirmRow').hidden = true;
  $('error').textContent = '';
  $('save').textContent = 'Simpan transaksi';
  $('save').className = 'primary';
  $('save').disabled = false;
  rate(record?.priority || 0,false);
  $('editor').showModal();
  $('form').parentElement.scrollTop = 0;
}
let priority = 0;
function rate(value, animate=true) {
  priority = value;
  [...$('stars').children].forEach((b,i) => {
    b.setAttribute('aria-pressed',i<value);
    b.textContent = i<value ? '★' : '☆';
    if (animate && i<value && !reduced()) b.animate([{transform:'scale(.5)'},{transform:'scale(1.35)'},{transform:'none'}],{duration:300,delay:i*45});
  });
  if (animate && value) effect($('stars').children[value-1],'キラッ!');
}
function save(next, record) {
  if ($('save').disabled) return;
  try { localStorage.setItem(storageKey(store),JSON.stringify(next)); }
  catch { $('error').textContent = 'Gagal menyimpan. Periksa ruang penyimpanan.'; return; }
  rows = next;
  window.dispatchEvent(new Event('tap-saku-data-changed'));
  if (record) {
    month = record.date.slice(0,7);
    if (filter !== record.kind) filter = 'all';
  }
  const message = !record ? 'Transaksi dihapus' : record.kind==='saving' ? 'Berhasil ditabung' : 'Transaksi tersimpan';
  const button = $('save');
  button.disabled = $('remove').disabled = true;
  button.classList.add('busy');
  effect(button,'ズバッ!');
  setTimeout(() => {
    button.className = 'primary done';
    button.textContent = '✓ '+message;
    setTimeout(() => {
      $('editor').close();
      render();
      notify(message);
    }, reduced()?0:480);
  },reduced()?0:300);
}
function init() {
  rows = [];
  settings = {};
  applyTheme();
  $('theme').onclick = () => {
    settings.theme = settings.theme === 'light' ? 'dark' : 'light';
    applyTheme();
    remember();
  };
  document.addEventListener('click',jellyClick,true);
  $('currency').value = settings.currency || (rows.some(r=>!r.currency) ? 'USD' : 'IDR');
  $('reduce').checked = !!settings.reduce;
  $('comic').checked = settings.comic !== false;
  preferences();
  systemMotion.addEventListener('change',preferences);
  for (const id of ['reduce','comic']) $(id).onchange = () => {
    settings[id] = $(id).checked;
    preferences(); remember();
    if ($(id).checked) effect($(id).parentElement,'シュッ!');
  };
  $('currency').onchange = () => {settings.currency=currency(); remember(); render();};
  $('prev').onclick = () => changeMonth(-1);
  $('next').onclick = () => changeMonth(1);
  $('settings').onclick = () => $('preferences').showModal();
  $('info').onclick = () => {
    $('tip').hidden = !$('tip').hidden;
    $('info').setAttribute('aria-expanded',!$('tip').hidden);
  };
  document.addEventListener('click',e => {
    if (!e.target.closest('#info,#tip') && !$('tip').hidden) $('info').click();
  });
  document.addEventListener('keydown',e => {if (e.key==='Escape' && !$('tip').hidden) $('info').click();});
  $('savings').onclick = showDetail;
  $('deposit').onclick = () => openEditor(null,'saving');
  $('goal').onchange = () => {
    if ($('goal').reportValidity()) {
      settings[goalKey()] = Math.round($('goal').valueAsNumber*factor());
      remember();
    }
    updateDetail();
  };
  document.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => { filter=b.dataset.filter; render(); });
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => closeSheet(b.closest('dialog')));
  document.querySelectorAll('dialog').forEach(d => {
    d.oncancel = e => {e.preventDefault(); closeSheet(d);};
    d.onclick = e => {if (e.target===d && d.classList.contains('sheet')) closeSheet(d);};
  });
  for (const [key,label] of Object.entries(categories)) if (key!=='Saving') $('category').add(new Option(label,key));
  $('add').onclick = () => openEditor(null);
  $('kind').onchange = () => {
    window.savingsTargets?.link($('transactionTarget').value);
    $('categoryLabel').hidden = $('kind').value==='saving';
    $('category').value = $('kind').value==='income' ? 'Salary' : 'Food';
  };
  $('quick').onchange = () => {
    $('options').hidden = !$('quick').checked;
    if (!$('quick').checked) return;
    effect($('quickToggle'),'シュッ!');
    const scale = factor()===1 ? 1000 : 1;
    $('slider').min = scale;
    $('slider').step = scale;
    $('slider').max = 1000*scale;
    $('pills').replaceChildren();
    [10,25,50,100].forEach((n,i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.style.animationDelay = i*45+'ms';
      button.textContent = money(n*scale*factor());
      button.onclick = () => setAmount(n*scale);
      $('pills').append(button);
    });
    $('slider').value = $('amount').value || 25*scale;
    if (!$('amount').value) setAmount(25*scale);
    else {
      roll($('counter'),Math.round($('amount').valueAsNumber*factor()));
      paintSlider();
    }
  };
  $('slider').oninput = () => setAmount($('slider').valueAsNumber);
  $('amount').oninput = () => {
    $('slider').value = $('amount').value;
    if ($('amount').value) roll($('counter'),Math.round($('amount').valueAsNumber*factor()));
    else {
      cancelAnimationFrame(Number($('counter').dataset.frame));
      delete $('counter').dataset.value;
      $('counter').textContent = '';
    }
    paintSlider();
    $('max').hidden = true;
  };
  for (let n=1;n<=5;n++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label',`Prioritas ${n} dari 5`);
    b.onclick = () => rate(priority===n ? 0 : n);
    $('stars').append(b);
  }
  $('remove').onclick = () => {
    if ($('confirmRow').hidden) {
      $('confirmRow').hidden = false;
      $('remove').disabled = true;
      $('confirmDelete').focus();
    } else if ($('confirmDelete').checked) save(rows.filter(r=>r!==editing),null);
  };
  $('confirmDelete').onchange = () => {
    $('remove').disabled = !$('confirmDelete').checked;
    $('remove').classList.toggle('ready',$('confirmDelete').checked);
    if ($('confirmDelete').checked) effect($('confirmRow'),'ピタッ!');
  };
  $('form').onsubmit = e => {
    e.preventDefault();
    const kind = $('kind').value;
    const record = {kind,currency:currency(),cents:Math.round($('amount').valueAsNumber*factor()),category:kind==='saving'?'Saving':$('category').value,date:$('date').value,memo:$('memo').value.trim(),priority};
    if (kind === 'saving' && $('transactionTarget').value) record.targetId = $('transactionTarget').value;
    if (!Number.isSafeInteger(record.cents) || record.cents<1 || !/^\d{4}-\d\d-\d\d$/.test(record.date)) {
      $('error').textContent = 'Periksa nominal dan tanggal.';
      return;
    }
    save(editing ? rows.map(r=>r===editing ? record : r) : [record,...rows],record);
  };
  render();
}
init();
