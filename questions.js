(() => {
  'use strict';
  const questions = window.AllureQuestions, config = window.AllureAnswersConfig || {}, key = 'allure-tz-answers-v1';
  const section = document.querySelector('.decisions'), cards = [...section.querySelectorAll('.question')];
  let questionFilter = 'all';
  let draft = { author: '', answers: {}, requestId: crypto.randomUUID() }, sending = false;
  try { const saved = JSON.parse(localStorage.getItem(key)); if (saved && typeof saved.answers === 'object' && saved.answers) draft = { ...draft, ...saved }; } catch { /* Start with an empty draft. */ }
  function el(tag, text, cls) { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }
  const diagrams = [
    ['Приоритет задан, привязка неизвестна', ['1–20', '20–30', 'Остальные'], 'Какие адреса A–T входят в каждую зону?'],
    ['Пример: 23 пробника при вместимости 10', ['10', '10', '3'], 'Резервируем сразу. Как менять резерв при изменении заказа?'],
    ['Пример разрозненных свободных мест', ['Свободно', 'Занято', 'Свободно', 'Занято', 'Свободно'], 'Если подходящего кластера нет: раздельно или на полку?'],
    ['Расстояние по горизонтали и вертикали', ['2', '1', '2', '1', 'Центр', '1', '2', '1', '2'], 'Числа — расстояния от центра, не номера ячеек'],
    ['Два равноценных варианта', ['Кластер A · 0 занято', 'или', 'Кластер B · 0 занято'], 'Что определяет выбор при равной занятости?'],
    ['Резервная полка', ['Заказ №101', 'Заказ №102'], 'Общее место или отдельные адреса?'],
    ['Пример переназначения', ['A-01', '→', 'B-03'], 'Старый адрес → новый адрес + физический перенос'],
    ['После отмены заказа', ['Пробник в ячейке', '→', 'Куда убрать?'], 'Программно свободно ≠ физически пусто'],
    ['Три разных момента', ['Назначили адрес', 'Разложили', 'Последнее движение'], 'С какой точки считать срок?']
  ];
  cards.forEach((card, i) => {
    const [label, tiles, caption] = diagrams[i], visual = el('figure', null, 'question-visual visual-' + (i + 1));
    visual.setAttribute('aria-label', label); visual.append(el('div', label, 'visual-title'));
    const row = el('div', null, 'visual-tiles');
    tiles.forEach((text, n) => row.append(el('span', text, 'visual-tile' + (i === 2 && n % 2 ? ' blocked' : ''))));
    visual.append(row, el('figcaption', caption)); card.insertBefore(visual, card.querySelector('p:not(.question-source)'));
    const id = 'answer-' + (i + 1), labelInput = el('label', 'Ваш ответ', 'answer-label'), input = el('textarea');
    labelInput.htmlFor = id; input.id = id; input.rows = 3; input.maxLength = 5000; input.placeholder = 'Решение или комментарий по этому вопросу'; input.value = typeof draft.answers[i + 1] === 'string' ? draft.answers[i + 1] : '';
    const answerHead = el('div', null, 'answer-head'), remove = el('button', 'Удалить ответ', 'answer-delete');
    remove.type = 'button'; remove.setAttribute('aria-label', 'Удалить ответ на вопрос ' + (i + 1));
    remove.title = 'Очистить черновик в этом браузере. Отправленный ответ в Google Docs останется.';
    remove.onclick = () => {
      input.value = ''; delete draft.answers[i + 1]; draft.requestId = crypto.randomUUID(); save();
      if (!card.hidden) input.focus(); else section.querySelector('[data-question-filter][aria-pressed="true"]').focus();
    };
    answerHead.append(labelInput, remove);
    input.addEventListener('input', () => { draft.answers[i + 1] = input.value; draft.requestId = crypto.randomUUID(); save(); }); card.append(answerHead, input);
  });
  const toolbar = el('div', null, 'answer-toolbar'), authorLabel = el('label', 'Кто отвечает (необязательно)'), author = el('input');
  author.type = 'text'; author.maxLength = 120; author.value = draft.author || ''; author.placeholder = 'Имя или отдел'; authorLabel.append(author); toolbar.append(authorLabel);
  author.addEventListener('input', () => { draft.author = author.value; draft.requestId = crypto.randomUUID(); save(); });
  const send = el('button', 'Отправить ответы в Google Docs', 'launch'), copy = el('button', 'Скопировать ответы', 'answer-copy'), status = el('p', '', 'answer-status');
  send.type = copy.type = 'button'; status.setAttribute('role','status'); status.setAttribute('aria-live','polite');
  toolbar.append(send, copy, status); section.append(toolbar);
  function configured() { return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(config.endpoint || ''); }
  function updateQuestions() {
    const answered = questions.filter(q => typeof draft.answers[q.id] === 'string' && draft.answers[q.id].trim()).length;
    document.getElementById('answer-count').textContent = answered + ' из ' + questions.length + ' ответов';
    document.getElementById('rail-answer-count').textContent = 'Ответов: ' + answered + ' из ' + questions.length;
    let visible = 0;
    cards.forEach((card, i) => {
      const hasAnswer = typeof draft.answers[i + 1] === 'string' && !!draft.answers[i + 1].trim();
      card.dataset.answered = String(hasAnswer);
      card.querySelector('.answer-delete').disabled = !card.querySelector('textarea').value.length;
      // Keep the focused editor visible while the user is writing in a filtered list.
      card.hidden = questionFilter === 'answered' ? !hasAnswer : questionFilter === 'unanswered' ? hasAnswer && !card.contains(document.activeElement) : false;
      if (!card.hidden) visible++;
    });
    section.querySelector('.questions-empty').hidden = visible !== 0;
    section.querySelectorAll('[data-question-filter]').forEach(button => {
      const type = button.dataset.questionFilter;
      button.setAttribute('aria-pressed', String(type === questionFilter));
      button.textContent = type === 'all' ? 'Все (' + questions.length + ')' : type === 'answered' ? 'С ответом (' + answered + ')' : 'Без ответа (' + (questions.length - answered) + ')';
    });
  }
  section.querySelectorAll('[data-question-filter]').forEach(button => button.onclick = () => { questionFilter = button.dataset.questionFilter; updateQuestions(); });
  cards.forEach(card => card.querySelector('textarea').addEventListener('blur', updateQuestions));
  function save() {
    updateQuestions();
    status.dataset.kind = 'neutral';
    try { localStorage.setItem(key, JSON.stringify(draft)); status.textContent = configured() ? 'Черновик сохранён в этом браузере.' : 'Черновик сохранён в этом браузере. Отправка в Google Docs ещё не подключена.'; }
    catch { status.textContent = 'Не удалось сохранить черновик. Скопируйте ответы перед закрытием страницы.'; }
    send.disabled = sending || !configured() || !Object.values(draft.answers).some(v => typeof v === 'string' && v.trim());
  }
  copy.onclick = async () => {
    const lines = ['Ответы по ТЗ: размещение пробников', 'Автор: ' + (draft.author || 'не указан')];
    questions.forEach(q => lines.push('\n' + q.title, q.source, q.text, 'Ответ: ' + (draft.answers[q.id] || 'нет ответа')));
    try { await navigator.clipboard.writeText(lines.join('\n')); status.textContent = 'Вопросы и ответы скопированы.'; } catch { status.textContent = 'Браузер не разрешил копирование. Ответы остались в полях.'; }
  };
  send.onclick = () => {
    if (send.disabled) return;
    sending = true; save(); status.textContent = 'Отправляем ответы. Ждём подтверждения Google Docs…';
    const frame = el('iframe'); frame.hidden = true; frame.name = 'allure-answers-' + crypto.randomUUID(); document.body.append(frame);
    const form = el('form'); form.hidden = true; form.method = 'POST'; form.action = config.endpoint; form.target = frame.name;
    const input = el('input'); input.type = 'hidden'; input.name = 'payload';
    const requestId = draft.requestId;
    input.value = JSON.stringify({ requestId, author: draft.author, origin: location.origin, answers: questions.filter(q => (draft.answers[q.id] || '').trim()).map(q => ({ id:q.id, answer:draft.answers[q.id] })) });
    form.append(input); document.body.append(form);
    let timer;
    function done(text, kind = 'error') { clearTimeout(timer); window.removeEventListener('message', receive); frame.remove(); form.remove(); sending = false; save(); status.textContent = text; status.dataset.kind = kind; }
    function receive(event) {
      if (!/^https:\/\/(?:[a-z0-9-]+[.-])?script\.googleusercontent\.com$/.test(event.origin) || event.data?.type !== 'allure-answers' || event.data.requestId !== requestId) return;
      done(event.data.ok ? 'Ответы записаны в Google Docs.' : 'Google Docs не подтвердил запись. Черновик сохранён; можно повторить отправку.', event.data.ok ? 'success' : 'error');
    }
    window.addEventListener('message', receive);
    timer = setTimeout(() => done('Подтверждение не получено. Черновик сохранён. Проверьте документ перед повторной отправкой.'), 45000);
    form.submit();
  };
  if (/^https:\/\/docs\.google\.com\/document\/d\/[\w-]+/.test(config.documentUrl || '')) { const link = el('a','Открыть документ'); link.href = config.documentUrl; link.target = '_blank'; link.rel = 'noopener'; toolbar.append(link); }
  save();
})();
