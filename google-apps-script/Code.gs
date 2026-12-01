// Deploy from your Google account; document access stays on Google's side.
const QUESTIONS = [{"id": 1, "title": "1. Как зоны связаны с раскладкой A–T?", "source": "ТЗ §2, §5, §12", "text": "Какие конкретно ячейки относятся к zone_1_20, zone_20_30 и zone_others? Что означают числа в названиях и к какой зоне относится граница 20? Порядок приоритета уже задан; нужна карта зон."}, {"id": 2, "title": "2. Как изменять резерв при изменении заказа?", "source": "ТЗ §4–5, §8", "text": "Решено: при первой наклейке резервируем ячейки под весь заказ (23 пробника — 3 ячейки). Если позже пробники добавили или удалили, как расширять или сокращать резерв? Когда освобождать ячейки, которые больше не нужны?"}, {"id": 3, "title": "3. Есть свободные ячейки, но рядом их не хватает — что делать?", "source": "ТЗ §4 п.4 и §5", "text": "В §4 резервная полка используется, когда свободных ячеек нет. В конце §5 — также когда не найден подходящий кластер. Какое правило действует: разрешаем разрозненные ячейки или отправляем заказ на резервную полку, хотя места ещё есть?"}, {"id": 4, "title": "4. Что именно считается соседством?", "source": "ТЗ §2, §5", "text": "Как раскладка A–T переводится в общие координаты row/col: соседние сектора соприкасаются или считаются отдельно? При radius = 2 достаточно цепочки ячеек с расстоянием до 2 между соседями или все ячейки должны быть в радиусе 2 от одной точки?"}, {"id": 5, "title": "5. Как выбирать между равноценными местами?", "source": "ТЗ §4–5", "text": "У полностью свободных ячеек суммарная занятость одинакова — ноль. Как выбираем первый кластер и первую ячейку внутри него: по возрастанию адресов (A-01, A-02 и далее) или по другому фиксированному правилу? Если после удаления пробника освободился слот в старой ячейке заказа, возвращаемся туда или продолжаем текущую активную?"}, {"id": 6, "title": "6. Как устроена резервная полка?", "source": "ТЗ §4–5, §11", "text": "Это один общий адрес или отдельные пронумерованные места? Как различать заказы и учитывать вместимость на полке? Если обычные ячейки освободились, заказ остаётся на полке или переносится отдельной операцией с новым адресом?"}, {"id": 7, "title": "7. Что входит в явное переназначение?", "source": "ТЗ §9", "text": "ТЗ допускает изменение адреса только явной операцией. Кто может её выполнять и для каких пробников она доступна? Переназначаем один пробник или весь заказ, сохраняем ли предыдущий адрес отдельной записью истории и как подтверждаем физический перенос?"}, {"id": 8, "title": "8. Что делать с физическим пробником при отмене?", "source": "ТЗ §7–9", "text": "ТЗ освобождает слот при отмене заказа или удалении пробника. Куда сотрудник должен убрать уже отлитый пробник, чтобы в формально свободной ячейке не остался товар? Для физически собранного заказа этот момент уже понятен: пробники забраны при сборке."}, {"id": 9, "title": "9. Как считать застой и кому показывать отчёт?", "source": "ТЗ §10", "text": "С какого момента считаем срок занятия: с назначения адреса в отливанческой или с фактической раскладки? Что обновляет дату последнего движения: докладка, изъятие, перенос? Порог 30 дней уже предложен. Нужно определить время отчёта, получателей и канал доставки."}];
const SITE_ORIGIN = 'https://bigbruhh0.github.io';
// Use the document supplied by the user; no document creation or old account settings.
const DOCUMENT_ID = '1KvbRqWtIJEEcskz_scDOaj0WahtDSSNVXhX4d5NHQ4I';
function setup() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) throw new Error('Подождите завершения другого запуска и повторите setup.');
  try {
    const doc = DocumentApp.openById(DOCUMENT_ID), body = doc.getBody();
    const marker = 'Allure specification questions v1';
    if (!body.findText(marker)) {
      body.appendParagraph('Вопросы по размещению пробников').setHeading(DocumentApp.ParagraphHeading.TITLE);
      body.appendParagraph('Ответы с сайта добавляются ниже отдельными отправками. Предыдущие ответы сохраняются.');
      QUESTIONS.forEach(q => { body.appendParagraph(q.title).setHeading(DocumentApp.ParagraphHeading.HEADING2); body.appendParagraph(q.source); body.appendParagraph(q.text); });
      body.appendParagraph(marker).setFontSize(8);
    }
    doc.saveAndClose();
    console.log('Документ готов: https://docs.google.com/document/d/' + DOCUMENT_ID + '/edit');
  } finally { lock.releaseLock(); }
}
function reply_(requestId, ok, origin) {
  const message = JSON.stringify({ type: 'allure-answers', requestId: requestId, ok: ok }).replace(/</g, '\\u003c');
  return HtmlService.createHtmlOutput('<!doctype html><meta charset="utf-8"><script>window.top.postMessage(' + message + ',' + JSON.stringify(origin) + ');</script>').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
function doPost(e) {
  let requestId = '', origin = SITE_ORIGIN;
  const lock = LockService.getScriptLock();
  try {
    if (!e || !e.parameter || !e.parameter.payload || e.parameter.payload.length > 55000) throw new Error('Invalid payload');
    const data = JSON.parse(e.parameter.payload);
    if (data.origin !== SITE_ORIGIN) throw new Error('Invalid site');
    if (typeof data.requestId !== 'string' || !/^[a-f0-9-]{36}$/.test(data.requestId)) throw new Error('Invalid request ID');
    requestId = data.requestId;
    if (!Array.isArray(data.answers) || !data.answers.length || data.answers.length > QUESTIONS.length) throw new Error('Invalid answers');
    const ids = new Set();
    data.answers.forEach(a => {
      if (!Number.isInteger(a.id) || !QUESTIONS.some(q => q.id === a.id) || ids.has(a.id) || typeof a.answer !== 'string' || !a.answer.trim() || a.answer.length > 5000) throw new Error('Invalid answer');
      ids.add(a.id);
    });
    if (!lock.tryLock(15000)) throw new Error('Busy');
    const doc = DocumentApp.openById(DOCUMENT_ID);
    const body = doc.getBody(), marker = 'Submission ' + requestId;
    // The marker is written last: incomplete submissions never produce a success reply.
    if (!body.findText(marker)) {
      body.appendParagraph('Ответы от ' + (typeof data.author === 'string' ? data.author.slice(0,120) : 'без имени')).setHeading(DocumentApp.ParagraphHeading.HEADING1);
      body.appendParagraph(Utilities.formatDate(new Date(), 'Asia/Yekaterinburg', 'dd.MM.yyyy HH:mm'));
      data.answers.forEach(a => { const q = QUESTIONS.find(q => q.id === a.id); body.appendParagraph(q.title).setHeading(DocumentApp.ParagraphHeading.HEADING2); body.appendParagraph(a.answer); });
      body.appendParagraph(marker).setFontSize(8);
    }
    doc.saveAndClose();
    return reply_(requestId, true, origin);
  } catch (error) {
    console.error(error);
    return reply_(requestId, false, origin);
  } finally { if (lock.hasLock()) lock.releaseLock(); }
}
