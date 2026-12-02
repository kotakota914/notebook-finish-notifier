// アイコンをクリックしたときに開く小窓(ポップアップ)の動き。

// 表示する文言は _locales フォルダから、ブラウザの言語に合うものを取り出す。
const t = (key, values) => chrome.i18n.getMessage(key, values);

const enabledBox = document.getElementById('enabled');
const minSecondsSelect = document.getElementById('minSeconds');
const whileViewingBox = document.getElementById('notifyWhileViewing');
const testButton = document.getElementById('test');
const testHint = document.getElementById('testHint');
const historyList = document.getElementById('history');
const emptyNote = document.getElementById('empty');
const clearButton = document.getElementById('clear');

function durationText(ms) {
  const d = splitDuration(ms);
  if (d.unit === 's') return t('durationS', [String(d.a)]);
  if (d.unit === 'ms') return t('durationMS', [String(d.a), String(d.b)]);
  return t('durationHM', [String(d.a), String(d.b)]);
}

// 「10 秒」「1 分」「5 分」のような選択肢の文言を作る。
function choiceLabel(seconds) {
  if (seconds < 60) return t('optSeconds', [String(seconds)]);
  return seconds === 60 ? t('optOneMinute') : t('optMinutes', [String(seconds / 60)]);
}

async function setUpSettings() {
  for (const seconds of DURATION_CHOICES) {
    const option = document.createElement('option');
    option.value = String(seconds);
    option.textContent = choiceLabel(seconds);
    minSecondsSelect.append(option);
  }
  const settings = await loadSettings();
  enabledBox.checked = settings.enabled;
  minSecondsSelect.value = String(settings.minSeconds);
  whileViewingBox.checked = settings.notifyWhileViewing;

  // どれかを変えたら、その場で保存する(保存ボタンは置かない)。
  const save = () =>
    saveSettings({
      enabled: enabledBox.checked,
      minSeconds: Number(minSecondsSelect.value),
      notifyWhileViewing: whileViewingBox.checked,
    });
  for (const control of [enabledBox, minSecondsSelect, whileViewingBox]) {
    control.addEventListener('change', save);
  }
}

// 履歴の1行を作る。
// ノートブック名は Web ページから取ってきた文字なので、innerHTML ではなく textContent で入れる
// (HTML として解釈させないことで、悪意のある文字列が混ざっても実行されない)。
function createRow(entry) {
  const row = document.createElement('li');
  row.className = entry.kind === 'stopped' ? 'stopped' : '';

  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = entry.name || t('untitledNotebook');
  name.title = name.textContent;

  const duration = document.createElement('span');
  duration.className = 'duration';
  duration.textContent = durationText(entry.durationMs);

  const details = [
    new Date(entry.endedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }),
    entry.host,
  ];
  if (entry.kind === 'stopped') details.push(t('kindStopped'));
  if (entry.reason === 'tooShort') details.push(t('reasonTooShort'));
  if (entry.reason === 'viewing') details.push(t('reasonViewing'));
  const detail = document.createElement('span');
  detail.className = 'detail';
  detail.textContent = details.filter(Boolean).join(' · ');

  row.append(name, duration, detail);
  return row;
}

async function renderHistory() {
  const history = await loadHistory();
  historyList.replaceChildren(...history.map(createRow));
  emptyNote.hidden = history.length > 0;
  clearButton.hidden = history.length === 0;
}

testButton.addEventListener('click', async () => {
  await chrome.notifications.create('test:' + Date.now(), {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title: t('testTitle'),
    message: t('testBody'),
  });
  testHint.hidden = false;
});

clearButton.addEventListener('click', async () => {
  await clearHistory();
  await renderHistory();
});

// ポップアップを開いている間に実行が終わったら、一覧をすぐ更新する。
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[HISTORY_KEY]) renderHistory();
});

// HTML 側で data-i18n="キー" と書いた要素に、対応する文言を流し込む。
for (const element of document.querySelectorAll('[data-i18n]')) {
  element.textContent = t(element.dataset.i18n);
}

setUpSettings();
renderHistory();
