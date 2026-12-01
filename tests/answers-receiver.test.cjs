const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
function receiver() {
  const paragraphs = [], openedIds = []; let locked = false;
  const body = { findText: text => paragraphs.includes(text), appendParagraph(text) { paragraphs.push(text); return { setHeading() {}, setFontSize() {} }; } };
  const context = vm.createContext({ console: { log() {}, error() {} }, DocumentApp: { openById: id => { openedIds.push(id); return { getBody: () => body, saveAndClose() {} }; }, ParagraphHeading: { TITLE: 0, HEADING1: 1, HEADING2: 2 } }, PropertiesService: { getScriptProperties: () => ({ getProperty: () => 'test-doc' }) }, LockService: { getScriptLock: () => ({ tryLock: () => { locked = true; return true; }, hasLock: () => locked, releaseLock: () => { locked = false; } }) }, Utilities: { formatDate: () => 'test-time' }, HtmlService: { XFrameOptionsMode: { ALLOWALL: 1 }, createHtmlOutput: html => ({ html, setXFrameOptionsMode() { return this; } }) } });
  vm.runInContext(fs.readFileSync(require.resolve('../google-apps-script/Code.gs'), 'utf8'), context);
  return { send: data => context.doPost({ parameter: { payload: JSON.stringify(data) } }), paragraphs, openedIds, setup: () => context.setup(), locked: () => locked };
}
const payload = () => ({ origin: 'https://bigbruhh0.github.io', requestId: '12345678-1234-1234-1234-123456789012', author: 'QA', answers: [{ id: 2, answer: 'Резервируем сразу три ячейки.' }] });
test('receiver writes canonical questions and deduplicates a confirmed retry', () => {
  const r = receiver(), data = payload();
  assert.match(r.send(data).html, /"ok":true/);
  const n = r.paragraphs.length;
  assert(r.paragraphs.includes(data.answers[0].answer));
  assert(r.paragraphs.some(p => p.includes('Сколько мест резервируем')));
  assert.match(r.send(data).html, /"ok":true/);
  assert.equal(r.paragraphs.length, n);
  assert.equal(r.locked(), false);
});
test('receiver rejects unknown questions and overlong answers before touching the document', () => {
  const r = receiver(), data = payload(); data.answers[0].id = 999;
  assert.match(r.send(data).html, /"ok":false/);
  data.answers[0].id = 2; data.answers[0].answer = 'a'.repeat(5001);
  assert.match(r.send(data).html, /"ok":false/);
  assert.equal(r.paragraphs.length, 0);
  assert.equal(r.locked(), false);
});

test('setup uses the supplied document and preserves existing text without duplicating questions', () => {
  const r = receiver(); r.paragraphs.push('Existing notes');
  r.setup();
  assert.equal(r.paragraphs[0], 'Existing notes');
  assert.equal(r.paragraphs.filter(p => /^\d+\. /.test(p)).length, 9);
  const n = r.paragraphs.length;
  r.setup();
  assert.equal(r.paragraphs.length, n);
  assert(r.openedIds.every(id => id === '1KvbRqWtIJEEcskz_scDOaj0WahtDSSNVXhX4d5NHQ4I'));
  assert.equal(r.locked(), false);
});
