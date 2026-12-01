(() => {
  'use strict';
  const W = Warehouse, $ = id => document.getElementById(id);
  let state, selected, filter = 'all', sector = 0, cell = 0;
  let toastTimer, latestChangedCell = null;
  function mapSnapshot() {
    const snapshot = new Map();
    for (const o of state.orders) for (let i = o.released; i < o.a.length; i++) {
      const c = o.a[i], parts = snapshot.get(c) || [];
      parts.push(o.id + ':' + i + ':' + W.itemStage(o, i)); snapshot.set(c, parts);
    }
    return new Map([...snapshot].map(([c, parts]) => [c, parts.join('|')]));
  }
  function announceMapChanges(before) {
    const after = mapSnapshot(), changed = [...new Set([...before.keys(), ...after.keys()])].filter(c => before.get(c) !== after.get(c));
    if (!changed.length) return;
    latestChangedCell = changed.find(c => c >= 0) ?? null;
    const shown = changed.slice(0, 3).map(W.address).join(', ');
    $('map-update-text').textContent = shown + (changed.length > 3 ? ' и ещё ' + (changed.length - 3) : '') + '. Резерв, размещение или содержимое изменились.';
    if (!$('map-dialog').open) {
      $('show-map').classList.add('has-update');
      $('show-map').setAttribute('aria-label', 'Схема ячеек: есть обновления');
    }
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
  try { load(); } catch { notify('Не удалось прочитать сохранённые данные. Проверьте доступ браузера к хранилищу.', true); return; }
  selected = Number(new URLSearchParams(location.search).get('order')) || state.selected;
  if (!state.orders.some(o => o.id === selected)) selected = state.selected;
  if (new URLSearchParams(location.search).has('order')) document.body.dataset.view = 'detail';
  const current = () => state.orders.find(o => o.id === selected);
  function element(tag, text, cls) { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; }
  function choose(id) {
    selected = id; document.body.dataset.view = 'detail';
    history.replaceState(null, '', './prototype.html?order=' + id);
    render();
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
  function run(action, message) {
    try { const before = mapSnapshot(); load(); if (!state.orders.some(o => o.id === selected)) selected = state.selected; action(); persist(); render(); notify(typeof message === 'function' ? message() : message); announceMapChanges(before); }
    catch (e) { notify(e.message, true); }
  }
  function render() {
    const o = current(), toTransfer = W.batchOrders(state, 'transfer'), toPlace = W.batchOrders(state, 'place');
    const moving = toTransfer.reduce((n, o) => n + o.a.length - o.arrived, 0), sorting = toPlace.reduce((n, o) => n + o.arrived - o.placed, 0);
    $('order-count').textContent = '(' + state.orders.length + ')';
    $('batch-counts').textContent = 'Заказов: ' + toTransfer.length + ' · пробников: ' + moving;
    $('sort-counts').textContent = 'Заказов: ' + toPlace.length + ' · пробников: ' + sorting;
    $('batch-transfer-list').textContent = toTransfer.length ? toTransfer.map(o => '№' + o.id).join(', ') : 'Полностью отлитые заказы появятся здесь';
    $('batch-place-list').textContent = toPlace.length ? toPlace.map(o => '№' + o.id).join(', ') : 'Сначала принесите пачку в отдел сборки';
    $('batch-transfer').disabled = !moving; $('batch-place').disabled = !sorting;
    $('generate').disabled = state.orders.length >= 60;
    const visible = [...state.orders].sort((a, b) => Number(W.orderStage(a) === 'released') - Number(W.orderStage(b) === 'released')).filter(matches);
    $('orders').replaceChildren(...visible.map(v => {
      const b = element('button', undefined, 'order-button' + (W.orderStage(v) === 'released' ? ' released' : ''));
      b.type = 'button'; b.setAttribute('aria-pressed', String(v.id === selected));
      const dot = element('span', undefined, 'dot'); dot.style.background = W.color(state.orders, v.id); dot.setAttribute('aria-hidden', 'true');
      const copy = element('span', undefined, 'order-copy'); copy.append(element('strong', 'Заказ №' + v.id + ' · ' + v.n + ' шт.'));
      copy.append(element('span', W.orderLabels[W.orderStage(v)], 'small muted'));
      copy.append(element('span', 'Отлито ' + v.made + ' · в сборке ' + v.arrived + ' · лежит ' + (v.placed - v.released), 'order-progress'));
      b.append(dot, copy); b.onclick = () => choose(v.id); return b;
    }));
    if (!visible.length) $('orders').append(element('p', 'Здесь пока нет заказов. Измените фильтр или создайте новые.', 'empty'));
    $('order-title').textContent = 'Заказ №' + o.id; $('order-dot').style.background = W.color(state.orders, o.id);
    $('order-status').textContent = W.orderLabels[W.orderStage(o)];
    $('order-description').textContent = o.n + ' пробников · ' + (o.released === o.n ? 'Собран: ячейки свободны. Отправка ещё не подтверждена.' : o.placed === o.n ? 'Можно собрать заказ: забрать все пробники из ячеек. Места освободятся.' : 'Сборка заказа станет доступна после полной раскладки.');
    $('make-count').textContent = o.made + ' / ' + o.n;
    $('make-all').disabled = o.made === o.n;
    $('repeat').disabled = !o.a.length; $('collect').disabled = o.placed !== o.n || o.released === o.n;
    $('collect').textContent = o.released === o.n ? 'Заказ собран' : 'Собрать заказ';
    $('collect').title = o.released === o.n ? 'Ячейки уже свободны. Отправка — отдельный этап.' : o.placed !== o.n ? 'Сначала разложите все пробники заказа по ячейкам' : 'Забрать все пробники выбранного заказа и освободить его ячейки';
    const link = './crm.html?order=' + o.id; $('order-crm-link').href = link; $('open-crm').href = link;
    $('order-cells').replaceChildren(...W.groups(o).map(g => {
      const b = element('button', W.address(g.c) + ' · ' + g.placed + ' лежит' + (g.reserved ? ' · ' + g.reserved + ' резерв' : '') + (g.history ? ' · история ' + g.history : ''), 'btn address-btn');
      b.type = 'button'; b.style.setProperty('--order-color', W.color(state.orders, o.id));
      b.onclick = () => { if (g.c >= 0) openMap(g.c); else notify('Пробники направлены на резервную полку: ячейки нет.'); }; return b;
    }));
    if (!o.a.length) $('order-cells').append(element('span', 'Адреса появятся после отливания.', 'small muted'));
    $('items').replaceChildren(...W.itemIndices(o).map(i => {
      const it = W.item(o, i), stage = W.itemStage(o, i), tr = element('tr'), name = element('td');
      name.append(element('div', it.name, 'item-name'), element('div', it.id, 'item-id')); tr.append(name, element('td', it.ml + ' мл', 'volume'));
      const status = element('td'); status.append(element('span', W.labels[stage], 'badge ' + stage)); tr.append(status);
      const address = element('td');
      if (i < o.a.length) { const b = element('button', W.address(o.a[i]), 'btn small'); b.type = 'button'; b.onclick = () => o.a[i] >= 0 ? openMap(o.a[i]) : notify('Резервная полка'); address.append(b); }
      else address.textContent = '—';
      tr.append(address);
      const action = element('td'), pour = element('button', stage === 'new' ? 'Отлить' : 'Отлито', 'btn small' + (stage === 'new' ? ' primary' : ''));
      pour.type = 'button'; pour.disabled = stage !== 'new'; pour.setAttribute('aria-label', (stage === 'new' ? 'Отлить ' : 'Уже отлито: ') + it.id + ', ' + it.name);
      pour.onclick = () => run(() => W.act(state, 'make-item', selected, it.index), 'Пробник ' + it.id + ' отлит. Наклейка и адрес готовы.');
      action.append(pour); tr.append(action); return tr;
    }));
    if ($('map-dialog').open) renderMap();
  }
  function openMap(c) { cell = c; sector = Math.floor(c / 48); renderMap(); if (!$('map-dialog').open) $('map-dialog').showModal(); clearMapIndicator(); }
  function selectCell(c) {
    cell = c; sector = Math.floor(c / 48); const v = W.occupancy(state.orders)[c];
    if (v.id !== null) { choose(v.id); notify(W.address(c) + ': выбран заказ №' + v.id); }
    renderMap();
  }
  function renderMap() {
    const occ = W.occupancy(state.orders);
    $('sector').value = String(sector);
    $('cells').replaceChildren(...Array.from({ length: 48 }, (_, i) => {
      const n = (11 - Math.floor(i / 4)) * 4 + i % 4, c = sector * 48 + n, v = occ[c];
      const b = element('button', String(n + 1).padStart(2, '0'), 'cell' + (v.id === null ? '' : ' used'));
      b.type = 'button'; b.setAttribute('aria-pressed', String(c === cell)); b.setAttribute('aria-label', W.address(c) + ', лежит ' + v.placed + ', резерв ' + (v.used - v.placed));
      if (v.id !== null) { b.style.setProperty('--order-color', W.color(state.orders, v.id)); if (!v.placed) b.classList.add('reserved'); }
      b.onclick = () => selectCell(c); return b;
    }));
    const v = occ[cell]; $('cell-title').textContent = W.address(cell) + ' · ' + v.placed + ' лежит · ' + (v.used - v.placed) + ' резерв';
    const owner = state.orders.find(o => o.id === v.id);
    $('cell-order').replaceChildren();
    if (owner) {
      $('cell-order').append(element('strong', 'Заказ №' + owner.id), element('span', W.orderLabels[W.orderStage(owner)], 'badge'));
      const link = element('a', 'Открыть заказ в CRM', 'btn small primary');
      link.href = './crm.html?order=' + owner.id; $('cell-order').append(link);
    } else $('cell-order').append(element('span', 'Заказ не закреплён · ячейка свободна', 'small muted'));
    const contents = [];
    for (const o of state.orders) for (let i = o.released; i < o.a.length; i++) if (o.a[i] === cell) {
      const it = W.item(o, i), row = element('div', undefined, 'cell-item');
      row.append(element('strong', it.name + ' · ' + it.ml + ' мл'), element('div', 'Заказ №' + o.id + ' / ' + it.id, 'small muted'), element('div', i < o.placed ? 'Лежит в ячейке' : 'Резерв · ' + (i < o.arrived ? 'ожидает раскладки' : 'ещё в цеху отливания'), 'small'));
      contents.push(row);
    }
    $('cell-items').replaceChildren(...contents);
    if (!contents.length) $('cell-items').append(element('p', 'Ячейка свободна. Исторические назначения доступны в CRM.', 'muted'));
    $('overview').innerHTML = '<defs><pattern id="reserved" width="2" height="2" patternUnits="userSpaceOnUse"><path d="M0 0L2 2" stroke="var(--surface)" stroke-width=".8"/></pattern></defs>' + occ.map((v, c) => {
      const [x, y] = W.xy(c), pos = 'x="' + x * 4 + '" y="' + (11 - y) * 4 + '" width="4" height="4"';
      return '<rect ' + pos + ' data-cell="' + c + '" fill="' + (v.id === null ? 'var(--soft)' : W.color(state.orders, v.id)) + '" stroke="var(--surface)" stroke-width=".4"/>' + (v.used && !v.placed ? '<rect ' + pos + ' fill="url(#reserved)" pointer-events="none"/>' : '');
    }).join('');
  }
  $('make-all').onclick = () => run(() => W.act(state, 'make', selected, true), 'Все оставшиеся позиции отлиты. Наклейки и адреса готовы.');
  $('generate-count').oninput = () => { $('generate').textContent = 'Создать ' + ($('generate-count').value || 'N') + ' заказов'; };
  $('generate').onclick = () => run(() => { W.generate(state, Number($('generate-count').value)); selected = state.selected; filter = 'all'; $('order-filter').value = filter; document.body.dataset.view = 'detail'; }, 'Новые заказы созданы. Выберите действие «Отлить весь заказ».');
  $('order-filter').onchange = () => { filter = $('order-filter').value; render(); };
  $('collect').onclick = () => run(() => W.act(state, 'collect', selected), 'Заказ №' + selected + ' собран. Ячейки свободны, адреса сохранены в истории. Отправка не подтверждена.');
  $('repeat').onclick = () => { const o = current(); notify('Повтор наклейки: №' + o.id + ', пробник ' + W.item(o, o.a.length - 1).id + ' → ' + W.address(o.a.at(-1)) + '. Назначение не меняется.'); };
  for (const type of ['transfer', 'place']) $('batch-' + type).onclick = () => {
    let result;
    run(() => { result = W.batchAct(state, type); }, () => (type === 'transfer' ? 'В сборку перенесена пачка: ' : 'Разложена пачка: ') + 'заказов — ' + result.orders + ', пробников — ' + result.samples + '.');
  };
  $('back-queue').onclick = () => { document.body.dataset.view = 'queue'; };
  $('show-map').onclick = () => openMap(latestChangedCell ?? current().a.find(c => c >= 0) ?? cell);
  $('view-map-update').onclick = () => openMap(latestChangedCell ?? cell);
  $('dismiss-map-update').onclick = () => { $('map-toast').hidden = true; clearTimeout(toastTimer); };
  $('close-map').onclick = () => $('map-dialog').close();
  $('show-rules').onclick = () => $('rules-dialog').showModal(); $('close-rules').onclick = () => $('rules-dialog').close();
  $('sector').replaceChildren(...Array.from({ length: 20 }, (_, i) => { const o = element('option', String.fromCharCode(65 + i)); o.value = i; return o; }));
  $('sector').onchange = () => { sector = Number($('sector').value); cell = sector * 48; renderMap(); };
  $('overview').onclick = e => { const c = e.target.getAttribute('data-cell'); if (c !== null) selectCell(Number(c)); };
  window.addEventListener('storage', e => { if (e.key === W.KEY) { try { const before = mapSnapshot(); load(); if (!state.orders.some(o => o.id === selected)) selected = state.selected; render(); notify('Данные обновлены из другой вкладки.'); announceMapChanges(before); } catch { notify('Не удалось обновить сохранённые данные.', true); } } });
  window.addEventListener('pageshow', () => { try { const before = mapSnapshot(); load(); if (!state.orders.some(o => o.id === selected)) selected = state.selected; render(); announceMapChanges(before); } catch { notify('Не удалось прочитать сохранённые данные.', true); } });
  render(); notify('Выберите заказ слева. Отливание, печать наклейки и назначение адреса — одно действие.');
})();
