(function (root) {
  'use strict';
  const KEY = 'cell-placement-prototype-v1';
  const names = ['Dior Sauvage', 'Chanel Chance', 'Tom Ford Oud Wood', 'Byredo Blanche', 'MFK Baccarat Rouge 540', 'Le Labo Santal 33', 'Xerjoff Erba Pura', 'Jo Malone Wood Sage'];
  const palette = ['#2563eb', '#d97706', '#059669', '#9333ea', '#dc2626', '#65a30d', '#4f46e5', '#0891b2', '#b45309', '#db2777', '#15803d', '#475569'];
  function empty() { return { v: 3, orders: [], selected: null, sector: 0 }; }
  function fresh(id, n) { return { id, n, made: 0, a: [], arrived: 0, placed: 0, released: 0 }; }
  function address(c) { return c < 0 ? 'Резервная полка' : String.fromCharCode(65 + Math.floor(c / 48)) + '-' + String(c % 48 + 1).padStart(2, '0'); }
  function xy(c) { return [Math.floor(c / 48) * 4 + c % 4, Math.floor(c % 48 / 4)]; }
  // r is the full slot plan; a contains addresses of labels already printed.
  function occupancy(orders) {
    const cells = Array.from({ length: 960 }, () => ({ id: null, used: 0, placed: 0 }));
    for (const o of orders) if (o.released !== o.n) {
      for (const c of (o.r || o.a).slice(o.released)) if (c >= 0) { cells[c].id = o.id; cells[c].used++; }
      for (let i = o.released; i < o.placed; i++) if (o.a[i] >= 0) cells[o.a[i]].placed++;
    }
    return cells;
  }
  function reserve(o, orders) {
    if (o.r || o.released === o.n) return;
    if (o.a.some(c => c < 0)) throw new Error('В старом заказе есть адрес резервной полки. Его нужно отдельно согласовать.');
    const occ = occupancy(orders), anchors = [...new Set(o.a)], needed = Math.max(anchors.length, Math.ceil(o.n / 10));
    const available = new Set(occ.flatMap((v, c) => v.id === null || v.id === o.id ? [c] : []));
    let chosen;
    // Until the zone map is agreed, A–T is a single demonstration zone.
    for (let radius = 1; radius <= 5 && !chosen; radius++) {
      const visited = new Set();
      for (const start of (anchors.length ? [anchors[0]] : available)) {
        if (visited.has(start)) continue;
        const queue = [start]; visited.add(start);
        for (let at = 0; at < queue.length; at++) {
          const [x,y] = xy(queue[at]), adjacent = [];
          for (let dx = -radius; dx <= radius; dx++) for (let dy = -radius; dy <= radius; dy++) {
            if (!Math.abs(dx) && !Math.abs(dy) || Math.abs(dx) + Math.abs(dy) > radius) continue;
            const xx=x+dx, yy=y+dy;
            if (xx<0 || xx>=80 || yy<0 || yy>=12) continue;
            const c=Math.floor(xx/4)*48+yy*4+xx%4;
            if (available.has(c) && !visited.has(c)) adjacent.push(c);
          }
          adjacent.sort((a,b)=>a-b);
          for (const c of adjacent) if (!visited.has(c)) { visited.add(c); queue.push(c); }
        }
        if (queue.length >= needed && anchors.every(c=>queue.includes(c))) {
          chosen = [...anchors, ...queue.filter(c=>!anchors.includes(c))].slice(0,needed); break;
        }
      }
    }
    if (!chosen) throw new Error('Не удалось зарезервировать кластер под весь заказ в радиусе 1–5. Отливание не выполнено. Резервная полка пока не используется.');
    const plan = [...o.a], counts = new Map();
    for (const c of plan) counts.set(c,(counts.get(c)||0)+1);
    while (plan.length < o.n) {
      const c=chosen.find(c=>(counts.get(c)||0)<10);
      plan.push(c); counts.set(c,(counts.get(c)||0)+1);
    }
    o.r=plan;
  }
  function assign(o, orders) { reserve(o,orders); o.a.push(o.r[o.a.length]); }
  function validOrder(o) {
    if (o && o.r !== undefined && (!Array.isArray(o.r) || o.r.length !== o.n || !o.r.every(c => Number.isInteger(c) && c >= 0 && c < 960) || !o.a.every((c,i) => o.r[i] === c))) return false;
    if (o && o.sequence !== undefined && (!Array.isArray(o.sequence) || o.sequence.length !== o.n || new Set(o.sequence).size !== o.n || !o.sequence.every(i => Number.isInteger(i) && i >= 0 && i < o.n))) return false;
    return o && Number.isInteger(o.id) && o.id > 0 && Number.isInteger(o.n) && o.n > 0 && o.n <= 100 && Array.isArray(o.a) && o.a.every(c => Number.isInteger(c) && c >= -1 && c < 960) && [o.made, o.arrived, o.placed, o.released].every(Number.isInteger) && o.released >= 0 && o.released <= o.placed && o.placed <= o.arrived && o.arrived <= o.a.length && o.a.length <= o.made && o.made <= o.n;
  }
  function decode(raw) {
    if (!raw) return { v: 3, orders: [fresh(101, 23)], selected: 101, sector: 0 };
    const wrapper = JSON.parse(raw), s = wrapper.privateContent || wrapper;
    if (![1, 2, 3].includes(s.v) || !Array.isArray(s.orders) || s.orders.length > 60) throw new Error('Не удалось прочитать сохранённые заказы. Данные не перезаписаны.');
    const orders = s.orders.map(o => s.v === 1 ? { ...o, made: o.a.length, arrived: o.a.length, placed: o.a.length } : { ...o, a: [...o.a] });
    if (!orders.every(validOrder) || new Set(orders.map(o => o.id)).size !== orders.length) throw new Error('Сохранённые заказы содержат некорректные данные.');
    const owners = new Map(), used = new Map();
    for (const o of orders) for (const c of (o.released === o.n ? [] : (o.r || o.a).slice(o.released))) if (c >= 0) {
      if (owners.has(c) && owners.get(c) !== o.id) throw new Error('Конфликт сохранённых назначений ячеек.');
      owners.set(c, o.id); used.set(c, (used.get(c) || 0) + 1);
      if (used.get(c) > 10) throw new Error('В сохранённых данных превышена вместимость ячейки.');
    }
    for (const o of orders) while (o.a.length < o.made) assign(o, orders);
    return { v: 3, orders, selected: orders.some(o => o.id === s.selected) ? s.selected : (orders[0]?.id ?? null), sector: s.sector || 0 };
  }
  function encode(s) { return JSON.stringify({ privateContent: { v: 3, orders: s.orders, selected: s.selected, sector: s.sector || 0 } }); }
  // Allocations follow production order, while sequence preserves each original item identity.
  function item(o, i) { i = o.sequence ? o.sequence[i] : i; return { index: i, id: o.id + '-' + String(i + 1).padStart(3, '0'), name: names[(o.id + i) % names.length], ml: [2, 3, 5, 10][(o.id * 3 + i) % 4] }; }
  function itemIndices(o) { return Array.from({ length: o.n }, (_, i) => i).sort((a, b) => (o.sequence?.[a] ?? a) - (o.sequence?.[b] ?? b)); }
  function itemStage(o, i) { return i < o.released ? 'released' : i < o.placed ? 'placed' : i < o.arrived ? 'arrived' : i < o.a.length ? 'made' : 'new'; }
  const labels = { released: 'В собранном заказе', placed: 'В ячейке', arrived: 'В сборке · ждёт раскладки', made: 'Отлит · наклейка готова', new: 'Ожидает отливания' };
  function orderStage(o) {
    if (o.released === o.n) return 'released';
    if (o.placed === o.n) return 'placed';
    if (o.made < o.n) return 'new';
    if (o.arrived > o.placed) return 'arrived';
    if (o.a.length > o.arrived) return 'made';
    return 'new';
  }
  const orderLabels = { released: 'Собран · ждёт отправки', placed: 'Разложен по ячейкам', arrived: 'Ожидает раскладки', made: 'Ожидает перемещения', new: 'В отливание' };
  function color(orders, id) { const i = orders.findIndex(o => o.id === id); return palette[i] || 'hsl(' + ((i * 137.508) % 360).toFixed(2) + ' 58% 48%)'; }
  function groups(o) {
    const result = new Map();
    (o.released === o.n ? o.a : (o.r || o.a)).forEach((c, i) => { const g = result.get(c) || { c, reserved: 0, placed: 0, history: 0 }; if (i < o.released) g.history++; else if (i < o.placed) g.placed++; else g.reserved++; result.set(c, g); });
    return [...result.values()];
  }
  function act(s, type, id, all) {
    const o = s.orders.find(o => o.id === id);
    if (!o) throw new Error('Заказ не найден.');
    if (type === 'make') { if (o.made < o.n) reserve(o, s.orders); o.made = all ? o.n : Math.min(o.n, o.made + 1); while (o.a.length < o.made) assign(o, s.orders); }
    else if (type === 'make-item') {
      if (!Number.isInteger(all) || all < 0 || all >= o.n) throw new Error('Позиция не найдена.');
      const sequence = o.sequence || Array.from({ length: o.n }, (_, i) => i), at = sequence.indexOf(all);
      if (at < o.made) return;
      reserve(o, s.orders);
      [sequence[o.made], sequence[at]] = [sequence[at], sequence[o.made]];
      o.sequence = sequence; o.made++; assign(o, s.orders);
    }
    else if (type === 'transfer') o.arrived = all ? o.a.length : Math.min(o.a.length, o.arrived + 1);
    else if (type === 'place') o.placed = all ? o.arrived : Math.min(o.arrived, o.placed + 1);
    // Keep the stored released counter and legacy action compatible with existing browser data.
    else if (type === 'collect' || type === 'release') { if (o.placed !== o.n) throw new Error('Собрать можно только полностью разложенный заказ.'); o.released = o.placed; }
    else throw new Error('Неизвестная операция.');
  }
  function generate(s, n) {
    if (!Number.isInteger(n) || n < 1 || n > 20) throw new Error('Укажите от 1 до 20 заказов.');
    if (s.orders.length + n > 60) throw new Error('В прототипе максимум 60 заказов. Сейчас доступно: ' + (60 - s.orders.length) + '.');
    let id = Math.max(100, ...s.orders.map(o => o.id)) + 1;
    const first = id;
    for (let i = 0; i < n; i++, id++) s.orders.push(fresh(id, 3 + (id * 17) % 28));
    s.selected = first;
  }
  function batchOrders(s, type) {
    if (type === 'transfer') return s.orders.filter(o => o.made === o.n && o.arrived < o.a.length);
    if (type === 'place') return s.orders.filter(o => o.placed < o.arrived);
    throw new Error('Неизвестный этап пачки.');
  }
  function batchAct(s, type) {
    const orders = batchOrders(s, type);
    const samples = orders.reduce((n, o) => n + (type === 'transfer' ? o.a.length - o.arrived : o.arrived - o.placed), 0);
    for (const o of orders) act(s, type, o.id, true);
    return { orders: orders.length, samples };
  }
  const api = { KEY, empty, fresh, address, xy, occupancy, decode, encode, item, itemIndices, itemStage, labels, orderStage, orderLabels, color, groups, act, generate, batchOrders, batchAct };
  root.Warehouse = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
