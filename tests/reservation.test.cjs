const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../warehouse.js');
function board(free) {
  const blocked = Array.from({length:960},(_,c)=>c).filter(c=>!free.includes(c));
  const orders = [];
  for(let i=0;i<blocked.length;i+=10) {
    const addresses=blocked.slice(i,i+10).flatMap(c=>Array(10).fill(c));
    orders.push({...W.fresh(1000+i,addresses.length),made:addresses.length,a:addresses,arrived:0,placed:0});
  }
  const o=W.fresh(1,20); orders.push(o); return {orders,selected:1};
}
test('first label reserves the full order while unprinted positions have no assigned address',()=>{
 const s=W.decode(null),o=s.orders[0]; W.act(s,'make-item',o.id,12);
 assert.equal(o.r.length,23); assert.equal(o.a.length,1);
 assert.equal(new Set(o.r).size,3);
 assert.deepEqual(W.groups(o).map(g=>g.reserved),[10,10,3]);
 W.generate(s,1); const next=s.orders.at(-1); W.act(s,'make',next.id,false);
 assert(next.r.every(c=>!o.r.includes(c)));
 const restored=W.decode(W.encode(s)); assert.deepEqual(restored.orders,s.orders);
 const plan=[...o.r]; W.act(s,'make',o.id,true); assert.deepEqual(o.a,plan);
});
test('adjacent pair takes precedence over earlier addresses separated by an occupied cell',()=>{
 const s=board([0,2,100,101]); W.act(s,'make',1,false);
 assert.deepEqual([...new Set(s.orders.at(-1).r)],[100,101]);
});
test('radius two is used only when there is no adjacent pair',()=>{
 const s=board([0,2]); W.act(s,'make',1,true);
 assert.deepEqual([...new Set(s.orders.at(-1).r)],[0,2]);
});
test('failed reservation leaves the order untouched and does not use reserve shelf',()=>{
 const s=board([0,47]), before=JSON.stringify(s.orders.at(-1));
 assert.throws(()=>W.act(s,'make',1,true),/Резервная полка пока не используется/);
 assert.equal(JSON.stringify(s.orders.at(-1)),before);
});
test('a legacy partial order keeps printed addresses while reserving all remaining places',()=>{
 const old={v:2,orders:[{...W.fresh(1,23),made:1,a:[4]}],selected:1};
 const s=W.decode(JSON.stringify(old)),o=s.orders[0]; W.act(s,'make',1,false);
 assert.equal(o.a[0],4); assert.equal(o.r.length,23);
 assert.equal(new Set(o.r).size,3); assert.equal(W.occupancy(s.orders)[4].used,10);
});
test('corrupted plans cannot overlap another order or exceed cell capacity',()=>{
 const o={...W.fresh(1,11),made:1,a:[0],r:Array(11).fill(0)};
 assert.throws(()=>W.decode(JSON.stringify({v:3,orders:[o],selected:1})),/вместимость/);
 const one={...W.fresh(1,1),made:1,a:[0],r:[0]}, two={...W.fresh(2,1),made:1,a:[0],r:[0]};
 assert.throws(()=>W.decode(JSON.stringify({v:3,orders:[one,two],selected:1})),/Конфликт/);
});
