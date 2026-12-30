(() => {
  const goals = () => settings.targets || [];
  const visible = () => goals().filter(goal => goal.currency === currency());
  const saved = goal => rows.reduce((sum, row) => sum + (row.kind === 'saving' && row.targetId === goal.id && row.currency === goal.currency ? row.cents : 0), 0);
  const dateFormat = new Intl.DateTimeFormat('id-ID', {dateStyle:'medium'});
  const day = 86400000;
  let editingGoal;

  function link(id) {
    const select = $('transactionTarget');
    const isSaving = $('kind').value === 'saving';
    $('targetLink').hidden = !isSaving;
    select.replaceChildren(new Option('Tanpa target', ''));
    if (!isSaving) return;
    for (const goal of visible()) select.add(new Option(goal.name, goal.id));
    select.value = visible().some(goal => goal.id === id) ? id : '';
  }

  function openGoal(goal) {
    editingGoal = goal;
    $('targetForm').reset();
    $('targetTitle').textContent = goal ? 'Ubah target' : 'Buat target';
    $('targetError').textContent = '';
    $('targetName').value = goal?.name || '';
    $('targetUnit').textContent = currency() === 'IDR' ? 'Rp' : 'USD';
    for (const [id, value] of [['targetAmount', goal?.amount], ['targetTap', goal?.tap]]) {
      $(id).min = $(id).step = 1 / factor();
      $(id).value = value ? value / factor() : '';
    }
    $('targetDate').value = goal?.date || '';
    $('targetRepeat').value = goal?.repeat || '';
    $('targetTime').value = goal?.time || '19:00';
    $('targetEditor').showModal();
  }

  function calendar(goal) {
    const start = new Date(`${today()}T${goal.time}`);
    if (start <= new Date()) start.setDate(start.getDate() + 1);
    if (goal.repeat === 'WEEKLY') start.setDate(start.getDate() + (goal.weekday - start.getDay() + 7) % 7);
    const stamp = date => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const dates = `${stamp(start)}/${stamp(new Date(+start + 15 * 60000))}`;
    const query = new URLSearchParams({action:'TEMPLATE', text:`Waktunya menabung: ${goal.name}`, dates, recur:`RRULE:FREQ=${goal.repeat}`});
    window.open(`https://calendar.google.com/calendar/render?${query}`, '_blank', 'noopener,noreferrer');
  }

  function button(text, action) {
    const control = document.createElement('button');
    control.type = 'button';
    control.textContent = text;
    control.onclick = action;
    return control;
  }

  function renderTargets() {
    const list = $('targetList');
    const items = visible();
    list.replaceChildren();
    if (!items.length) list.textContent = 'Belum ada target untuk mata uang ini.';
    const due = [];
    const now = today();
    for (const goal of items) {
      const total = saved(goal);
      const left = Math.max(0, goal.amount - total);
      const card = document.createElement('article');
      card.className = 'target-card';
      const title = document.createElement('h3');
      title.textContent = goal.name;
      const totals = document.createElement('p');
      totals.textContent = `${money(total)} / ${money(goal.amount)} · ${Math.floor(total / goal.amount * 100)}%`;
      const progress = document.createElement('div');
      progress.className = 'track';
      progress.setAttribute('role', 'progressbar');
      progress.setAttribute('aria-label', goal.name);
      progress.setAttribute('aria-valuenow', Math.min(100, Math.floor(total / goal.amount * 100)));
      const fill = document.createElement('div');
      fill.className = 'target-fill';
      fill.style.width = `${Math.min(100, total / goal.amount * 100)}%`;
      progress.append(fill);
      const plan = document.createElement('p');
      plan.textContent = left ? `Kurang ${money(left)} lagi.` : '✓ Target tercapai!';
      if (goal.date) {
        const days = Math.round((Date.parse(goal.date) - Date.parse(now)) / day);
        plan.textContent += ` Tenggat ${dateFormat.format(new Date(goal.date+'T12:00'))}.`;
        if (left && days >= 0) plan.textContent += ` Sisihkan ${money(Math.ceil(left / (days+1)))}/hari atau ${money(Math.ceil(left / Math.ceil((days+1)/7)))}/minggu.`;
        if (left && days < 0) plan.textContent += ' Tenggat sudah lewat.';
      }
      const actions = document.createElement('div');
      actions.className = 'target-actions';
      actions.append(button('＋ Setor', () => openEditor(null, 'saving', goal.id)));
      if (goal.tap && left) {
        const amount = Math.min(goal.tap, left);
        actions.append(button(`Tap +${money(amount)}`, () => {
          const record = {kind:'saving', currency:goal.currency, cents:amount, category:'Saving', date:today(), memo:goal.name, targetId:goal.id};
          const next = [record, ...rows];
          try { localStorage.setItem(storageKey(store), JSON.stringify(next)); }
          catch { notify('Setoran gagal disimpan.'); return; }
          rows = next;
          month = record.date.slice(0,7);
          filter = 'saving';
          render();
          notify('Berhasil ditabung');
        }));
      }
      actions.append(button('Ubah', () => openGoal(goal)));
      if (goal.repeat && left) {
        actions.append(button('Tambah ke Kalender Google', () => calendar(goal)));
        const clock = new Date().toTimeString().slice(0,5);
        const deposited = rows.some(row => row.kind === 'saving' && row.targetId === goal.id && row.date === now);
        const weekday = new Date(now+'T12:00').getDay();
        if (!deposited && clock >= goal.time && (goal.repeat === 'DAILY' || goal.weekday === weekday)) due.push(goal.name);
      }
      card.append(title, totals, progress, plan, actions);
      list.append(card);
    }
    $('targetReminder').hidden = !due.length;
    $('targetReminder').textContent = due.length ? `Saatnya menabung: ${due.join(', ')}.` : '';
  }

  $('newTarget').onclick = () => openGoal();
  $('targetForm').onsubmit = event => {
    event.preventDefault();
    const goal = {
      id: editingGoal?.id || crypto.randomUUID(), currency:currency(), name:$('targetName').value.trim(),
      amount:Math.round($('targetAmount').valueAsNumber * factor()), tap:Math.round((Number($('targetTap').value) || 0)*factor()),
      date:$('targetDate').value, repeat:$('targetRepeat').value, time:$('targetTime').value,
      weekday:editingGoal?.weekday ?? new Date().getDay()
    };
    if (!goal.name) { $('targetError').textContent = 'Masukkan nama target.'; return; }
    const next = {...settings, targets:editingGoal ? goals().map(item => item.id === goal.id ? goal : item) : [...goals(), goal]};
    try { localStorage.setItem(storageKey('ledger-settings'), JSON.stringify(next)); }
    catch { $('targetError').textContent = 'Target gagal disimpan.'; return; }
    settings = next;
    $('targetEditor').close();
    renderTargets();
    notify('Target tersimpan');
  };
  function valid(value) {
    return Array.isArray(value) && value.every(goal => goal &&
      typeof goal.id === 'string' && typeof goal.name === 'string' &&
      ['IDR', 'USD'].includes(goal.currency) && Number.isSafeInteger(goal.amount) && goal.amount > 0 &&
      Number.isSafeInteger(goal.tap) && goal.tap >= 0 &&
      typeof goal.date === 'string' && (!goal.date || (/^\d{4}-\d\d-\d\d$/.test(goal.date) && Number.isFinite(Date.parse(goal.date)))) &&
      ['', 'DAILY', 'WEEKLY'].includes(goal.repeat) && /^([01]\d|2[0-3]):[0-5]\d$/.test(goal.time) &&
      Number.isInteger(goal.weekday) && goal.weekday >= 0 && goal.weekday <= 6);
  }

  window.savingsTargets = {link, valid};
  document.addEventListener('ledger-rendered', renderTargets);
})();
