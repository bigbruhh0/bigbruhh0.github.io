(() => {
  'use strict';
  const W = Warehouse, $ = id => document.getElementById(id);
  let state, selected, filter = 'all', sector = 0, cell = 0, renderedOrder = null;
  let toastTimer, latestChangedCell = null, highlightedOrder = null;
  function mapSnapshot() {
    const snapshot = new Map();
    for (const o of state.orders) for (let i = o.released; i < o.a.length; i++) {
      const c = o.a[i], parts = snapshot.get(c) || [];
      parts.push(o.id + ':' + i + ':' + W.itemStage(o, i)); snapshot.set(c, parts);
    }
    for (const o of state.orders) if (o.r && o.released !== o.n) for (const c of new Set(o.r)) { const parts = snapshot.get(c) || []; parts.push('reserve:' + o.id + ':' + o.r.filter(v => v === c).length); snapshot.set(c, parts); }
    return new Map([...snapshot].map(([c, parts]) => [c, parts.join('|')]));
  }
  function announceMapChanges(before) {
    const after = mapSnapshot(), changed = [...new Set([...before.keys(), ...after.keys()])].filter(c => before.get(c) !== after.get(c));
    if (!changed.length) return;
    latestChangedCell = changed.find(c => c >= 0) ?? null;
    const shown = changed.slice(0, 3).map(W.address).join(', ');
    $('map-update-text').textContent = shown + (changed.length > 3 ? ' и ещё ' + (changed.length - 3) : '') + '. Резерв, размещение или содержимое изменились.';
    $('map-toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('map-toast').hidden = true; }, 6000);
  }
  function clearMapIndicator() {
    $('show-map').classList.remove('has-update');
    $('show-map').removeAttribute('aria-label');
    $('map-toast').hidden = true; clearTimeout(toastTimer);
  }
  function load() { state = W.decode(localStorage.getItem(W.KEY)); }
  function persist() { state.selected = selected; localStorage.setItem(W.KEY, W.encode(state)); }
  function notify(text, error = false) { $('notice').textContent = text; $('notice').className = 'notice' + (error ? ' error' : ''); }
  $('show-clear-data').onclick = () => $('clear-data-dialog').showModal();
  $('cancel-clear-data').onclick = () => $('clear-data-dialog').close();
  $('confirm-clear-data').onclick = () => {
    try {
      localStorage.setItem(W.KEY, W.encode(W.empty()));
      history.replaceState(null, '', './prototype.html'); location.reload();
    } catch { $('clear-data-error').hidden = false; $('clear-data-error').textContent = 'Не удалось очистить данные: браузер не разрешил запись. Данные не сброшены.'; }
  };
  try { load(); } catch { notify('Не удалось прочитать сохранённые данные. Проверьте доступ браузера к хранилищу.', true); return; }
  sector = Number.isInteger(state.sector) && state.sector >= 0 && state.sector < 20 ? state.sector : 0; cell = sector * 48;
  selected = Number(new URLSearchParams(location.search).get('order')) || state.selected;
  if (!state.orders.some(o => o.id === selected)) selected = state.selected;
  if (new URLSearchParams(location.search).has('order')) document.body.dataset.view = 'detail';
  highlightedOrder = selected;
  const current = () => state.orders.find(o => o.id === selected);
  if (current() && current().released !== current().n) cell = (current().r || current().a).find(c => c >= 0) ?? cell;
  function element(tag, text, cls) { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; }
  function choose(id, showDetails = true) {
    selected = id; highlightedOrder = id;
    if (showDetails) { const first = (current().r || current().a).find(c => c >= 0); if (first !== undefined) cell = first; }
    document.body.dataset.view = 'detail';
    if (showDetails) history.replaceState(null, '', './prototype.html?order=' + id);
    try { persist(); } catch { notify('Не удалось сохранить выбор заказа.', true); }
    render();
    if (!showDetails) $('orders').querySelector('[data-order="'+id+'"]')?.scrollIntoView({block:'nearest'});
    if (showDetails && !$('order-dialog').open) $('order-dialog').showModal();
  }
  function matches(o) {
    const stage = W.orderStage(o);
    if (filter === 'all') return true;
    if (filter === 'active') return stage !== 'released';
    if (filter === 'new') return o.made < o.n;
    if (filter === 'made') return o.made === o.n && o.arrived < o.a.length;
    if (filter === 'arrived') return o.placed < o.arrived;
    return stage === filter;
  }
  function run(action, message, onError) {
    try { const before = mapSnapshot(); load(); if (!state.orders.some(o => o.id === selected)) selected = state.selected; action(); persist(); render(); notify(typeof message === 'function' ? message() : message); announceMapChanges(before); return true; }
    catch (e) { notify(e.message, true); if (onError) onError(e.message); return false; }
  }
  function render() {
    const itemsPane = document.querySelector('.items-scroll'), oldScroll = renderedOrder === selected ? itemsPane.scrollTop : 0;
    const queueScroll = $('orders').scrollTop;
    const o = current(), toTransfer = W.batchOrders(state, 'transfer'), toPlace = W.batchOrders(state, 'place');
    const moving = toTransfer.reduce((n, o) => n + o.a.length - o.arrived, 0), sorting = toPlace.reduce((n, o) => n + o.arrived - o.placed, 0);
    $('order-count').textContent = '(' + state.orders.length + ')';
    $('batch-transfer').title = moving ? 'Перенести все полностью отлитые заказы общей пачкой' : 'Сначала полностью отлейте хотя бы один заказ';
    $('batch-place').title = sorting ? 'Разложить все принесённые пробники по адресам' : 'Сначала перенесите готовую пачку в сборочную';
    $('batch-counts').textContent = 'Заказов: ' + toTransfer.length + ' · пробников: ' + moving;
    $('sort-counts').textContent = 'Заказов: ' + toPlace.length + ' · пробников: ' + sorting;
    $('batch-transfer-list').textContent = toTransfer.length ? toTransfer.map(o => '№' + o.id).join(', ') : 'Полностью отлитые заказы появятся здесь';
    $('batch-place-list').textContent = toPlace.length ? toPlace.map(o => '№' + o.id).join(', ') : 'Сначала принесите пачку в отдел сборки';
    $('batch-transfer').disabled = !moving; $('batch-place').disabled = !sorting;
    updateCreateForm();
    const visible = [...state.orders].sort((a, b) => Number(W.orderStage(a) === 'released') - Number(W.orderStage(b) === 'released')).filter(matches);
    let releasedDivider = false;
    $('orders').replaceChildren(...visible.flatMap(v => {
      const b = element('button', undefined, 'order-button' + (W.orderStage(v) === 'released' ? ' released' : ''));
      b.type = 'button'; b.dataset.order = v.id; b.setAttribute('aria-pressed', String(v.id === selected));
      const dot = element('span', undefined, 'dot'); dot.style.background = W.color(state.orders, v.id); dot.setAttribute('aria-hidden', 'true');
      const copy = element('span', undefined, 'order-copy'); copy.append(element('strong', 'Заказ №' + v.id + ' · ' + v.n + ' шт.'));
      copy.append(element('span', W.orderLabels[W.orderStage(v)], 'small muted'));
      copy.append(element('span', 'Отлито ' + v.made + ' · в сборке ' + v.arrived + ' · лежит ' + (v.placed - v.released), 'order-progress'));
      b.append(dot, copy); b.onclick = () => choose(v.id);
      const entry = element('div', undefined, 'order-entry');
      entry.dataset.selected = String(v.id === selected);
      const stage = W.orderStage(v), next = {new:['Отлить','make','primary'],made:['Перенести','transfer','primary'],arrived:['Разложить','place','success'],placed:['Собрать','collect','success']}[stage];
      entry.append(b);
      if (next) {
        const quick = element('button', next[0], 'btn small quick-action ' + next[2]);
        quick.type='button'; quick.dataset.quickOrder=v.id;
        quick.setAttribute('aria-label', next[0] + ' заказ №' + v.id);
        quick.onclick=()=>{
          run(()=>{ selected=v.id; highlightedOrder=v.id; W.act(state,next[1],v.id,true); const c=(v.r||v.a).find(c=>c>=0); if(c!==undefined){cell=c;} }, 'Заказ №'+v.id+': '+({make:'отлит, ячейки зарезервированы',transfer:'перенесён в сборочную',place:'разложен по ячейкам',collect:'собран, все его ячейки свободны'})[next[1]]+'.');
          const nextButton=$('orders').querySelector('[data-quick-order="'+v.id+'"]');
          (nextButton || $('order-filter')).focus();
        };
        entry.append(quick);
      } else entry.append(element('span','Собран','small muted quick-done'));
      if (W.orderStage(v) === 'released' && !releasedDivider) { releasedDivider = true; return [element('div', 'Собранные · ячейки свободны', 'queue-divider'), entry]; }
      return [entry];
    }));
    if (!visible.length) $('orders').append(element('p', 'Здесь пока нет заказов. Измените фильтр или создайте новые.', 'empty'));
    if (!o) {
      $('open-crm').href = './crm.html';
      $('order-title').textContent = 'Нет заказов'; $('items').replaceChildren();
      if ($('order-dialog').open) $('order-dialog').close();
      renderMap(); return;
    }
    $('order-title').textContent = 'Заказ №' + o.id; $('order-dot').style.background = W.color(state.orders, o.id);
    $('order-status').textContent = W.orderLabels[W.orderStage(o)];
    const stage = W.orderStage(o);
    const guidance = stage === 'released' ? 'Заказ собран. Ячейки свободны, адреса — в истории. Отправка — отдельный этап.'
      : stage === 'placed' ? 'Все пробники в ячейках. Соберите заказ — места сразу освободятся.'
      : stage === 'arrived' ? 'Пачка в сборочной. Нажмите «Разложить пачку» сверху. Сборка доступна после полной раскладки.'
      : stage === 'made' ? 'Всё отлито, адреса зарезервированы. Пробники ещё в отливанческой — перенесите пачку.'
      : 'Осталось отлить ' + (o.n - o.made) + ' из ' + o.n + '. Отлейте весь заказ или отдельные позиции. При первом отливании резервируются ячейки под весь заказ. Наклейки получают адреса по мере отливания.';
    $('order-description').textContent = guidance;
    $('order-description').className = 'small' + (stage === 'placed' ? ' ready' : '');
    const metrics = [['Отлито', o.made + '/' + o.n, ''], ['В сборке', o.arrived, ''], ['В ячейках', o.placed - o.released, 'placed-count'], ['Мест в резерве', W.groups(o).reduce((n,g)=>n+g.reserved,0), 'reserved-count'], ['Ячеек закреплено', o.released === o.n ? 0 : W.groups(o).length, '']];
    if (o.released) metrics.push(['Собрано', o.released, '']);
    $('order-metrics').replaceChildren(...metrics.map(([label, count, cls]) => { const span = element('span', label + ': ', cls); span.append(element('strong', String(count))); return span; }));
    $('make-all').textContent = o.made < o.n ? 'Отлить заказ (' + (o.n - o.made) + ')' : 'Отлито ' + o.made + '/' + o.n;
    $('make-all').disabled = o.made === o.n;
    $('repeat').disabled = !o.a.length; $('collect').disabled = o.placed !== o.n || o.released === o.n;
    $('collect').textContent = o.released === o.n ? 'Заказ собран' : 'Собрать заказ';
    $('collect').title = o.released === o.n ? 'Ячейки уже свободны. Отправка — отдельный этап.' : o.placed !== o.n ? 'Сначала разложите все пробники заказа по ячейкам' : 'Забрать все пробники выбранного заказа и освободить его ячейки';
    const link = './crm.html?order=' + o.id; $('order-crm-link').href = link; $('open-crm').href = link;
    $('order-cells').replaceChildren(...W.groups(o).map(g => {
      const b = element('button', W.address(g.c) + ' · ' + g.placed + ' лежит' + (g.reserved ? ' · ' + g.reserved + ' резерв' : '') + (g.history ? ' · история ' + g.history : ''), 'btn address-btn' + (g.history ? ' history' : g.placed ? ' placed' : ' reserved'));
      b.type = 'button'; b.style.setProperty('--order-color', W.color(state.orders, o.id));
      b.onclick = () => { if (g.c >= 0) openMap(g.c); else notify('Пробники направлены на резервную полку: ячейки нет.'); }; return b;
    }));
    if (!o.a.length) $('order-cells').append(element('span', 'Адреса появятся после отливания.', 'small muted'));
    $('items').replaceChildren(...W.itemIndices(o).map(i => {
      const it = W.item(o, i), stage = W.itemStage(o, i), tr = element('tr'), name = element('td');
      name.append(element('div', it.name, 'item-name'), element('div', it.id, 'item-id'), element('span', it.ml + ' мл', 'mobile-volume')); tr.append(name, element('td', it.ml + ' мл', 'volume'));
      const status = element('td'), stageBadge = element('span', undefined, 'badge ' + stage);
      const physicalLabels = { new: 'Ожидает отливания', made: 'Отлит · в отливанческой (резерв)', arrived: 'В сборочной · ждёт раскладки', placed: 'Физически в ячейке', released: 'В собранном заказе' };
      stageBadge.append(element('span', physicalLabels[stage], 'stage-label'), element('span', ({new:'Ждёт отливания',made:'Отлит · резерв',arrived:'В сборочной',placed:'В ячейке',released:'Собран'})[stage], 'stage-short'));
      status.append(stageBadge); tr.append(status);
      const address = element('td');
      if (i < o.a.length) { const b = element('button', W.address(o.a[i]), 'btn small cell-link'); b.type = 'button'; b.onclick = () => o.a[i] >= 0 ? openMap(o.a[i]) : notify('Резервная полка'); address.append(b); }
      else address.textContent = '—';
      tr.append(address);
      const action = element('td'), pour = element('button', stage === 'new' ? 'Отлить' : 'Отлито', 'btn small' + (stage === 'new' ? ' primary' : ''));
      pour.type = 'button'; pour.disabled = stage !== 'new'; pour.setAttribute('aria-label', (stage === 'new' ? 'Отлить ' : 'Уже отлито: ') + it.id + ', ' + it.name);
      pour.onclick = () => run(() => W.act(state, 'make-item', selected, it.index), 'Пробник ' + it.id + ' отлит. Наклейка и адрес готовы.');
      action.append(pour); tr.append(action); return tr;
    }));
    itemsPane.scrollTop = oldScroll; $('orders').scrollTop = queueScroll; renderedOrder = selected;
    renderMap();
  }
  function openMap(c) { selectCell(c); if ($('order-dialog').open) $('order-dialog').close(); clearMapIndicator(); $('cells').querySelector('[data-cell="'+c+'"]')?.focus(); }
  function selectCell(c) {
    cell = c; const v = W.occupancy(state.orders)[c];
    highlightedOrder = v.id;
    if (v.id !== null) { choose(v.id, false); notify(W.address(c) + ': выбран заказ №' + v.id); }
    renderMap();
  }
  function renderMap() {
    const occ = W.occupancy(state.orders), inspectorScroll = $('cell-items').scrollTop;
    $('sector').value = String(sector);
    $('cells').replaceChildren(...Array.from({ length: 48 }, (_, i) => {
      const n = (11 - Math.floor(i / 4)) * 4 + i % 4, c = sector * 48 + n, v = occ[c];
      const b = element('button', undefined, 'cell' + (v.id === null ? '' : ' used') + (v.id !== null && v.id === highlightedOrder ? ' order-highlight' : ''));
      b.append(element('span', String(n + 1).padStart(2, '0'), 'cell-number'));
      b.type = 'button'; b.dataset.cell = c; b.setAttribute('aria-pressed', String(c === cell));
      b.setAttribute('aria-label', W.address(c) + (v.id === null ? ', свободна' : ', заказ №' + v.id + ', лежит ' + v.placed + ', резерв ' + (v.used - v.placed)));
      if (v.id !== null) {
        b.style.setProperty('--order-color', W.color(state.orders, v.id)); if (!v.placed) b.classList.add('reserved');
        const meta = element('span', undefined, 'cell-meta');
        meta.append(element('span', '№' + v.id), element('span', v.placed ? v.placed + '/' + v.used : 'р:' + v.used)); b.append(meta);
      }
      b.onclick = () => selectCell(c); return b;
    }));
    const v = occ[cell]; $('cell-title').textContent = W.address(cell);
    const meter = element('div', undefined, 'capacity-meter'); meter.setAttribute('aria-hidden', 'true');
    const placed = element('span', undefined, 'placed'), reserved = element('span', undefined, 'reserved');
    placed.style.width = (v.placed * 10) + '%'; reserved.style.width = ((v.used - v.placed) * 10) + '%'; meter.append(placed, reserved);
    const caption = element('div', undefined, 'capacity-caption');
    caption.append(element('span', 'Лежит: ' + v.placed), element('span', 'Резерв: ' + (v.used - v.placed)), element('span', (v.id === null ? 'Свободно: ' : 'Остаток ёмкости: ') + (10 - v.used)));
    $('cell-capacity').replaceChildren(meter, caption);
    const owner = state.orders.find(o => o.id === v.id); $('cell-order').replaceChildren();
    if (owner) {
      const title = element('div', undefined, 'row'), dot = element('span', undefined, 'dot'); dot.style.background = W.color(state.orders, owner.id);
      title.append(dot, element('strong', 'Заказ №' + owner.id), element('span', W.orderLabels[W.orderStage(owner)], 'badge'));
      const actions = element('div', undefined, 'row');
      const go = element('button', 'Перейти к заказу', 'btn small'); go.type = 'button'; go.onclick = () => { choose(owner.id); };
      const link = element('a', 'Статус в CRM ↗', 'btn primary small'); link.href = './crm.html?order=' + owner.id;
      const collect = element('button', 'Собрать заказ', 'btn success small');
      collect.type = 'button'; collect.id = 'collect-from-cell';
      collect.disabled = owner.placed !== owner.n || owner.released === owner.n;
      collect.title = collect.disabled ? 'Сначала разложите все пробники заказа по ячейкам' : 'Забрать весь заказ №' + owner.id + ' и освободить все его ячейки';
      collect.onclick = () => run(() => W.act(state, 'collect', owner.id), 'Заказ №' + owner.id + ' собран. Все его ячейки освобождены, адреса сохранены в истории.');
      actions.append(go, link, collect); $('cell-order').append(title, actions);
      $('cell-order').append(element('p', collect.disabled ? 'Сборка станет доступна после полной раскладки заказа.' : 'Сборка освободит все ячейки заказа №' + owner.id + ', а не только выбранную.', 'small muted'));
    } else $('cell-order').append(element('span', 'Ячейка свободна · заказ не закреплён', 'small muted'));
    const contents = [];
    for (const o of state.orders) for (let i = o.released; i < o.a.length; i++) if (o.a[i] === cell) {
      const it = W.item(o, i), row = element('div', undefined, 'cell-item');
      row.append(element('strong', it.name + ' · ' + it.ml + ' мл'), element('div', 'Заказ №' + o.id + ' / ' + it.id, 'small muted mono'), element('div', i < o.placed ? 'Лежит в ячейке' : 'Резерв · ' + (i < o.arrived ? 'ждёт раскладки в сборочной' : 'ещё в отливанческой'), 'small ' + (i < o.placed ? 'in-cell' : 'not-in-cell'))); contents.push(row);
    }
    $('cell-items').replaceChildren(...contents);
    const notMade = owner?.r ? owner.r.filter(c=>c===cell).length - owner.a.filter(c=>c===cell).length : 0;
    if (notMade > 0) $('cell-items').prepend(element('p', 'Под ещё не отлитые пробники зарезервировано мест: ' + notMade + '. Физически их здесь пока нет.', 'small muted'));
    if (!contents.length && !notMade) $('cell-items').append(element('p', 'Здесь пока нет пробников. Исторические назначения доступны в CRM.', 'small muted'));
    $('cell-items').scrollTop = inspectorScroll;
    $('overview').innerHTML = '<defs><pattern id="reserved" width="2" height="2" patternUnits="userSpaceOnUse"><path d="M0 0L2 2" stroke="white" stroke-width=".8"/></pattern></defs>' + occ.map((v, c) => {
      const [x, y] = W.xy(c), pos = 'x="' + x * 4 + '" y="' + ((11 - y) * 4) + '" width="4" height="4"';
      return '<rect ' + pos + ' data-cell="' + c + '" fill="' + (v.id === null ? '#e2e8f0' : W.color(state.orders, v.id)) + '" stroke="white" stroke-width=".4"/>' + (v.used && !v.placed ? '<rect ' + pos + ' fill="url(#reserved)" pointer-events="none"/>' : '');
    }).join('') + occ.map((v,c) => {
      if (v.id === null || v.id !== highlightedOrder) return '';
      const [x,y]=W.xy(c);
      return '<rect class="order-map-highlight" x="'+(x*4+.3)+'" y="'+((11-y)*4+.3)+'" width="3.4" height="3.4" fill="none" stroke="#1d4ed8" stroke-width=".65" pointer-events="none"/>';
    }).join('') + (() => {
      const [x,y]=W.xy(cell);
      return '<rect class="selected-map-cell" x="'+(x*4+.3)+'" y="'+((11-y)*4+.3)+'" width="3.4" height="3.4" fill="none" stroke="white" stroke-width="1" pointer-events="none"/><rect x="'+(x*4+.3)+'" y="'+((11-y)*4+.3)+'" width="3.4" height="3.4" fill="none" stroke="#0f172a" stroke-width=".5" pointer-events="none"/>';
    })() + '<rect x="' + (sector * 16) + '" y="0" width="16" height="48" fill="none" stroke="#dc2626" stroke-width=".35" stroke-dasharray="1.2 .8" pointer-events="none"/>';
    $('sector-labels').replaceChildren(...Array.from({ length: 20 }, (_, i) => {
      const button = element('button', String.fromCharCode(65 + i)); button.type = 'button'; button.setAttribute('aria-label', 'Сектор ' + String.fromCharCode(65 + i)); button.setAttribute('aria-pressed', String(i === sector));
      button.onclick = () => { sector = i; state.sector = i; try { persist(); } catch { notify('Не удалось сохранить сектор.', true); } renderMap(); }; return button;
    }));
  }
  $('make-all').onclick = () => run(() => W.act(state, 'make', selected, true), 'Все оставшиеся позиции отлиты. Наклейки и адреса готовы.');
  function updateCreateForm() {
    const remaining = Math.max(0, 60 - state.orders.length);
    $('generate').disabled = !remaining;
    $('generate').textContent = remaining ? 'Создать ' + ($('generate-count').value || 'N') + ' заказов' : 'Лимит 60 заказов';
    $('generate-count').max = Math.min(20, remaining) || 1;
    $('create-capacity').textContent = remaining ? 'Можно добавить ещё ' + remaining + '. За один раз — до ' + Math.min(20, remaining) + '. Собранные заказы тоже учитываются.' : 'Лимит: 60 заказов, включая собранные. Для нового демо нажмите «Очистить данные».';
  }
  function createError(message) { $('create-error').hidden = false; $('create-error').textContent = message; $('generate-count').setAttribute('aria-invalid','true'); }
  $('generate-count').oninput = () => { $('create-error').hidden = true; $('generate-count').removeAttribute('aria-invalid'); updateCreateForm(); };
  $('generate').onclick = () => {
    $('create-error').hidden = true; $('generate-count').removeAttribute('aria-invalid');
    let count;
    const success = run(() => {
      count = Number($('generate-count').value);
      W.generate(state, count); selected = highlightedOrder = state.selected;
      filter = 'all'; $('order-filter').value = filter;
    }, () => 'Создано заказов: ' + count + '. Первый новый заказ выделен в списке.', createError);
    if (success) {
      document.querySelector('.create-orders').open = false;
      $('orders').querySelector('[data-order="'+selected+'"]')?.scrollIntoView({block:'nearest'});
      $('orders').querySelector('[data-order="'+selected+'"]')?.focus();
    } else updateCreateForm();
  };
  $('order-filter').onchange = () => { filter = $('order-filter').value; render(); };
  $('collect').onclick = () => run(() => W.act(state, 'collect', selected), 'Заказ №' + selected + ' собран. Ячейки свободны, адреса сохранены в истории. Отправка не подтверждена.');
  $('repeat').onclick = () => { const o = current(); notify('Повтор наклейки: №' + o.id + ', пробник ' + W.item(o, o.a.length - 1).id + ' → ' + W.address(o.a.at(-1)) + '. Назначение не меняется.'); };
  for (const type of ['transfer', 'place']) $('batch-' + type).onclick = () => {
    let result;
    run(() => { result = W.batchAct(state, type); }, () => (type === 'transfer' ? 'В сборку перенесена пачка: ' : 'Разложена пачка: ') + 'заказов — ' + result.orders + ', пробников — ' + result.samples + '.');
  };
  $('close-order').onclick = () => $('order-dialog').close();
  $('order-dialog').addEventListener('close', () => history.replaceState(null, '', './prototype.html'));
  $('show-map').onclick = () => openMap(latestChangedCell ?? current()?.a.find(c => c >= 0) ?? cell);
  $('view-map-update').onclick = () => openMap(latestChangedCell ?? cell);
  $('dismiss-map-update').onclick = () => { $('map-toast').hidden = true; clearTimeout(toastTimer); };
  $('show-reservation-rules').onclick = () => $('reservation-rules-dialog').showModal();
  $('close-reservation-rules').onclick = () => $('reservation-rules-dialog').close();
  $('show-rules').onclick = () => $('rules-dialog').showModal(); $('close-rules').onclick = () => $('rules-dialog').close();
  $('sector').replaceChildren(...Array.from({ length: 20 }, (_, i) => { const o = element('option', String.fromCharCode(65 + i)); o.value = i; return o; }));
  $('sector').onchange = () => { sector = Number($('sector').value); state.sector = sector; try { persist(); } catch { notify('Не удалось сохранить сектор.', true); } renderMap(); };
  $('overview').onclick = e => { const c = e.target.getAttribute('data-cell'); if (c !== null) selectCell(Number(c)); };
  $('cells').onkeydown = e => {
    const b = e.target.closest('[data-cell]'); if (!b) return;
    let next = Number(b.dataset.cell), offset = next % 48;
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 4, ArrowDown: -4 }[e.key];
    if (delta === undefined) return;
    e.preventDefault(); if ((delta === -1 && offset % 4 === 0) || (delta === 1 && offset % 4 === 3)) return;
    if (offset + delta < 0 || offset + delta >= 48) return;
    next += delta; selectCell(next); $('cells').querySelector('[data-cell="' + next + '"]').focus();
  };
  window.addEventListener('storage', e => { if (e.key === W.KEY) { try { const before = mapSnapshot(); load(); if (!state.orders.some(o => o.id === selected)) selected = state.selected; render(); notify('Данные обновлены из другой вкладки.'); announceMapChanges(before); } catch { notify('Не удалось обновить сохранённые данные.', true); } } });
  window.addEventListener('pageshow', () => { try { const before = mapSnapshot(); load(); if (!state.orders.some(o => o.id === selected)) selected = state.selected; render(); announceMapChanges(before); } catch { notify('Не удалось прочитать сохранённые данные.', true); } });
  render();
  if (current() && new URLSearchParams(location.search).has('order')) $('order-dialog').showModal();
  notify('Быстрые действия — у заказов слева. Нажмите на заказ для подробностей или на ячейку для просмотра содержимого.');
})();
