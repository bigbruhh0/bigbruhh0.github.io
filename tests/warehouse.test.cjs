const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../warehouse.js');

test('pouring prints and reserves immediately, but does not place the sample', () => {
  const s = W.decode(null), o = s.orders[0];
  W.act(s, 'make', o.id, false);
  assert.equal(o.made, 1);
  assert.equal(o.a.length, 1);
  assert.equal(W.itemStage(o, 0), 'made');
  assert.deepEqual(W.occupancy(s.orders)[0], { id: o.id, used: 10, placed: 0 });
  W.act(s, 'place', o.id, true);
  assert.equal(o.placed, 0);
  W.act(s, 'transfer', o.id, true);
  assert.equal(W.itemStage(o, 0), 'arrived');
  W.act(s, 'place', o.id, true);
  assert.equal(W.itemStage(o, 0), 'placed');
  assert.throws(() => W.act(s, 'collect', o.id));
});

test('capacity and exclusive ownership survive interleaved orders', () => {
  const s = W.decode(null); W.generate(s, 4);
  for (let i = 0; i < 35; i++) for (const o of s.orders) W.act(s, 'make', o.id, false);
  const owners = new Map(), quantities = new Map();
  for (const o of s.orders) for (const c of o.a) {
    if (owners.has(c)) assert.equal(owners.get(c), o.id);
    owners.set(c, o.id); quantities.set(c, (quantities.get(c) || 0) + 1);
  }
  assert([...quantities.values()].every(n => n <= 10));
  assert.equal(new Set(s.orders[0].a).size, 3);
});

test('batch transfer includes only fully poured orders, then sorts every arrived sample', () => {
  const s = W.decode(null); W.generate(s, 3);
  const [partial, ready, second, untouched] = s.orders;
  W.act(s, 'make', partial.id, false);
  W.act(s, 'make', ready.id, true);
  W.act(s, 'make', second.id, true);
  assert.equal(W.orderStage(partial), 'new');
  assert.deepEqual(W.batchOrders(s, 'transfer').map(o => o.id), [ready.id, second.id]);
  assert.deepEqual(W.batchAct(s, 'transfer'), { orders: 2, samples: ready.n + second.n });
  assert.equal(partial.arrived, 0);
  assert.equal(ready.arrived, ready.n);
  assert.equal(second.arrived, second.n);
  assert.equal(untouched.arrived, 0);
  assert.equal(ready.placed, 0);
  assert.deepEqual(W.batchAct(s, 'place'), { orders: 2, samples: ready.n + second.n });
  assert.equal(ready.placed, ready.n);
  assert.equal(second.placed, second.n);
  assert.equal(partial.placed, 0);
  assert.deepEqual(W.batchAct(s, 'transfer'), { orders: 0, samples: 0 });
  assert.deepEqual(W.batchAct(s, 'place'), { orders: 0, samples: 0 });
});

test('collecting a chosen order frees only its cells and preserves history', () => {
  const s = W.decode(null), o = s.orders[0];
  for (const stage of ['make', 'transfer', 'place']) W.act(s, stage, o.id, true);
  W.generate(s, 1); const other = s.orders.at(-1);
  for (const stage of ['make', 'transfer', 'place']) W.act(s, stage, other.id, true);
  const otherAddresses = [...other.a];
  const addresses = [...o.a], item = W.item(o, 0);
  W.act(s, 'collect', o.id); W.act(s, 'collect', o.id);
  assert.deepEqual(o.a, addresses);
  assert.deepEqual(W.item(o, 0), item);
  assert.equal(W.itemStage(o, 0), 'released');
  assert.equal(W.orderStage(o), 'released');
  assert.equal(W.orderLabels[W.orderStage(o)], 'Собран · ждёт отправки');
  assert(addresses.every(c => W.occupancy(s.orders)[c].id === null));
  assert(otherAddresses.every(c => W.occupancy(s.orders)[c].id === other.id));
  assert.equal(other.released, 0);
  const restored = W.decode(W.encode(s));
  assert.equal(restored.orders[0].released, o.n);
  assert.deepEqual(restored.orders[0].a, addresses);
  W.generate(s, 1); const next = s.orders.at(-1);
  W.act(s, 'make', next.id, false);
  assert.equal(next.a[0], addresses[0]);
  assert.equal(W.occupancy(s.orders)[addresses[0]].id, next.id);
});

test('old browser state migrates and round-trips between workbench and CRM', () => {
  const legacy = { privateContent: { v: 1, orders: [{ id: 101, n: 5, a: [0, 0], released: 0 }], selected: 101 } };
  const s = W.decode(JSON.stringify(legacy));
  assert.equal(s.orders[0].placed, 2);
  W.act(s, 'make', 101, true);
  const crm = W.decode(W.encode(s));
  assert.deepEqual(crm.orders, s.orders);
  assert.equal(W.itemStage(crm.orders[0], 4), 'made');
});

test('generation validates input and keeps item identities and distinct order sizes', () => {
  const s = W.decode(null); W.generate(s, 20);
  assert.equal(s.orders.length, 21);
  assert.equal(new Set(s.orders.map(o => o.id)).size, 21);
  assert(new Set(s.orders.slice(1).map(o => o.n)).size > 1);
  const ids = s.orders.flatMap(o => Array.from({ length: o.n }, (_, i) => W.item(o, i).id));
  assert.equal(new Set(ids).size, ids.length);
  assert.throws(() => W.generate(s, 0));
  assert.throws(() => W.generate(s, 1.5));
});

test('specific items can be poured out of order without changing identities or existing allocations', () => {
  const s = W.decode(null), o = s.orders[0];
  const expected = W.itemIndices(o).map(i => W.item(o, i));
  W.act(s, 'make', o.id, false);
  const firstAddress = o.a[0];
  W.act(s, 'make-item', o.id, 12);
  assert.equal(o.made, 2);
  assert.equal(W.item(o, 1).id, '101-013');
  assert.equal(W.itemStage(o, 1), 'made');
  assert.equal(o.a[0], firstAddress);
  W.act(s, 'make-item', o.id, 12);
  assert.equal(o.made, 2);
  assert.deepEqual(W.itemIndices(o).map(i => W.item(o, i)), expected);
  const restored = W.decode(W.encode(s));
  assert.deepEqual(restored.orders[0], o);
  W.act(s, 'make', o.id, true);
  W.batchAct(s, 'transfer'); W.batchAct(s, 'place'); W.act(s, 'collect', o.id);
  assert.equal(o.a.length, o.n);
  assert.equal(new Set(W.itemIndices(o).map(i => W.item(o,i).id)).size, o.n);
  assert(W.occupancy(s.orders).every(c => c.id === null));
  assert.throws(() => W.act(s, 'make-item', o.id, -1));
});

test('empty demo state stays empty across reload and supports new orders', () => {
  const s = W.decode(W.encode(W.empty()));
  assert.deepEqual(s.orders, []);
  assert.equal(s.selected, null);
  assert(W.occupancy(s.orders).every(c => c.id === null));
  W.generate(s, 7);
  assert.equal(s.orders.length, 7);
  assert.equal(s.selected, 101);
  assert.equal(W.decode(W.encode(s)).orders.length, 7);
});

test('creation and saved state support more than sixty orders and batches over twenty', () => {
  const s = W.empty();
  W.generate(s, 100);
  assert.equal(s.orders.length, 100);
  assert.equal(W.decode(W.encode(s)).orders.length, 100);
  W.generate(s, 7);
  assert.equal(s.orders.length, 107);
  assert.equal(new Set(s.orders.map(o=>o.id)).size,107);
});
