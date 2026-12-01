(() => {
  'use strict';
  const W = Warehouse, $ = id => document.getElementById(id);
  let state, selected, orderFilter = 'all', itemFilter = 'all', renderedOrder = null;
  function load() { state = W.decode(localStorage.getItem(W.KEY)); }
  try { load(); } catch { $('crm-notice').textContent = 'Не удалось прочитать сохранённое состояние.'; return; }
  selected = Number(new URLSearchParams(location.search).get('order')) || state.selected;
  if (!state.orders.some(o => o.id === selected)) selected = state.selected;
  if (new URLSearchParams(location.search).has('order')) document.body.dataset.view = 'detail';
  function el(tag, text, cls) { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; }
  function render() {
    const pane = document.querySelector('.items-scroll'), scroll = renderedOrder === selected ? pane.scrollTop : 0, queueScroll = $('crm-orders').scrollTop;
    const o = state.orders.find(o => o.id === selected);
    if (!o) {
      $('crm-total').textContent = '0 заказов'; $('crm-title').textContent = 'Нет заказов';
      $('crm-status').textContent = ''; $('crm-subtitle').textContent = 'Создайте демо-заказы на рабочем экране.';
      $('crm-orders').replaceChildren(el('p','Заказы очищены.','empty'));
      $('crm-summary').replaceChildren(); $('crm-items').replaceChildren();
      $('crm-work-order').href = $('back-workbench').href = './prototype.html';
      return;
    }
    $('crm-order-dot').style.background = W.color(state.orders, o.id);
    $('crm-title').textContent = 'Заказ №' + o.id; $('crm-status').textContent = W.orderLabels[W.orderStage(o)];
    $('crm-total').textContent = state.orders.length + ' заказов';
    $('crm-subtitle').textContent = o.n + ' пробников · демонстрация статусов позиций и адресов. Статусы основной CRM уже реализованы.';
    $('crm-summary').replaceChildren(...[['Отлито', o.made], ['Поступило в сборку', o.arrived], ['В ячейках', o.placed - o.released], ['В собранном заказе', o.released]].map(([label, n]) => { const stat = el('div', undefined, 'crm-stat'); stat.append(el('span', label), el('strong', String(n))); return stat; }));
    $('crm-work-order').href = $('back-workbench').href = './prototype.html?order=' + o.id;
    const orders = [...state.orders].sort((a, b) => Number(W.orderStage(a) === 'released') - Number(W.orderStage(b) === 'released')).filter(v => orderFilter === 'all' || (orderFilter === 'released' ? W.orderStage(v) === 'released' : W.orderStage(v) !== 'released'));
    let releasedDivider = false;
    $('crm-orders').replaceChildren(...orders.flatMap(v => {
      const b = el('button', undefined, 'order-button' + (W.orderStage(v) === 'released' ? ' released' : '')); b.type = 'button'; b.setAttribute('aria-pressed', String(v.id === selected));
      const dot = el('span', undefined, 'dot'); dot.style.background = W.color(state.orders, v.id); dot.setAttribute('aria-hidden', 'true');
      const copy = el('span', undefined, 'order-copy'); copy.append(el('strong', 'Заказ №' + v.id + ' · ' + v.n + ' позиций'), el('span', W.orderLabels[W.orderStage(v)], 'small muted')); b.append(dot, copy);
      b.onclick = () => { selected = v.id; document.body.dataset.view = 'detail'; history.replaceState(null, '', './crm.html?order=' + selected); render(); }; if (W.orderStage(v) === 'released' && !releasedDivider) { releasedDivider = true; return [el('div', 'Собранные · ячейки свободны', 'queue-divider'), b]; } return [b];
    }));
    if (!orders.length) $('crm-orders').append(el('p', 'Заказов в этой группе нет.', 'empty'));
    $('crm-items').replaceChildren(...W.itemIndices(o).filter(i => itemFilter === 'all' || W.itemStage(o, i) === itemFilter).map(i => {
      const it = W.item(o, i), stage = W.itemStage(o, i), tr = el('tr'), td = el('td'); td.append(el('div', it.name, 'item-name'), el('div', it.id, 'item-id'), el('span', it.ml + ' мл', 'mobile-volume')); tr.append(td, el('td', it.ml + ' мл', 'volume'));
      const status = el('td'); status.append(el('span', W.labels[stage], 'badge ' + stage)); tr.append(status);
      const address = el('td', i < o.a.length ? W.address(o.a[i]) : 'Не назначен'); if (stage === 'released') address.append(el('div', 'Исторический адрес', 'small muted')); tr.append(address); return tr;
    }));
    pane.scrollTop = scroll; $('crm-orders').scrollTop = queueScroll; renderedOrder = selected;
    if (!$('crm-items').children.length) { const tr = el('tr'), td = el('td', 'Нет позиций с выбранным статусом.', 'muted'); td.colSpan = 4; tr.append(td); $('crm-items').append(tr); }
  }
  $('crm-order-filter').onchange = () => { orderFilter = $('crm-order-filter').value; render(); };
  $('crm-item-filter').onchange = () => { itemFilter = $('crm-item-filter').value; render(); };
  $('crm-back').onclick = () => { document.body.dataset.view = 'queue'; };
  window.addEventListener('storage', e => { if (e.key === W.KEY) { try { load(); if (!state.orders.some(o => o.id === selected)) selected = state.selected; render(); $('crm-notice').textContent = 'Статусы обновлены из прототипа.'; } catch { $('crm-notice').textContent = 'Не удалось обновить данные.'; } } });
  window.addEventListener('pageshow', () => { try { load(); if (!state.orders.some(o => o.id === selected)) selected = state.selected; render(); } catch { /* Keep the last readable state. */ } });
  render();
})();
