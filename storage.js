// 設定と履歴の保存・読み込み。ポップアップ(popup.js)と裏方(background.js)の両方から使う。

const SETTINGS_KEY = 'settings';
const HISTORY_KEY = 'history';
const HISTORY_LIMIT = 10; // 履歴は新しい順に 10 件まで

// 設定は storage.sync(同じ Google アカウントの Chrome 同士で同期される保存場所)に置く。
async function loadSettings() {
  const data = await chrome.storage.sync.get(SETTINGS_KEY);
  return normalizeSettings(data[SETTINGS_KEY]);
}

async function saveSettings(settings) {
  await chrome.storage.sync.set({ [SETTINGS_KEY]: normalizeSettings(settings) });
}

// 履歴はノートブック名を含むので、同期されない storage.local(このブラウザの中だけ)に置く。
async function loadHistory() {
  const data = await chrome.storage.local.get(HISTORY_KEY);
  return Array.isArray(data[HISTORY_KEY]) ? data[HISTORY_KEY] : [];
}

async function addHistory(entry) {
  const history = await loadHistory();
  await chrome.storage.local.set({ [HISTORY_KEY]: [entry, ...history].slice(0, HISTORY_LIMIT) });
}

async function clearHistory() {
  await chrome.storage.local.remove(HISTORY_KEY);
}
