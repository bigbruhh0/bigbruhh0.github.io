const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../warehouse.js');

test('pouring prints and reserves immediately, but does not place the sample', () => {
  const s = W.decode(null), o = s.orders[0];
  W.act(s, 'make', o.id, false);
  assert.equal(o.made, 1);
  assert.equal(o.a.length, 1);
  assert.equal(W.itemStage(o, 0), 'made');
  assert.deepEqual(W.occupancy(s.orders)[0], { id: o.id, used: 1, placed: 0 });
  W.act(s, 'place', o.id, true);
  assert.equal(o.placed, 0);
  W.act(s, 'transfer', o.id, true);
  assert.equal(W.itemStage(o, 0), 'arrived');
  W.act(s, 'place', o.id, true);
  assert.equal(W.itemStage(o, 0), 'placed');
  assert.throws(() => W.act(s, 'release', o.id));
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

test('release preserves CRM history, is idempotent and allows cell reuse', () => {
  const s = W.decode(null), o = s.orders[0];
  for (const stage of ['make', 'transfer', 'place']) W.act(s, stage, o.id, true);
  const addresses = [...o.a], item = W.item(o, 0);
  W.act(s, 'release', o.id); W.act(s, 'release', o.id);
  assert.deepEqual(o.a, addresses);
  assert.deepEqual(W.item(o, 0), item);
  assert.equal(W.itemStage(o, 0), 'released');
  assert.equal(W.occupancy(s.orders).filter(c => c.used).length, 0);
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

test('generation is bounded and keeps item identities and distinct order sizes', () => {
  const s = W.decode(null); W.generate(s, 20);
  assert.equal(s.orders.length, 21);
  assert.equal(new Set(s.orders.map(o => o.id)).size, 21);
  assert(new Set(s.orders.slice(1).map(o => o.n)).size > 1);
  const ids = s.orders.flatMap(o => Array.from({ length: o.n }, (_, i) => W.item(o, i).id));
  assert.equal(new Set(ids).size, ids.length);
  assert.throws(() => W.generate(s, 21));
});
