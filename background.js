// 裏方(サービスワーカー)。ページ側から「実行が終わった」という報告を受け取り、
// 設定に照らして通知を出すかどうかを決める。
// 常に動き続けるわけではなく、下のイベントが起きたときだけ Chrome に起こされる。
importScripts('logic.js', 'storage.js');

const t = (key, values) => chrome.i18n.getMessage(key, values);

// 所要時間を「3 min 12 s」「3分12秒」のような文にする。
function durationText(ms) {
  const d = splitDuration(ms);
  if (d.unit === 's') return t('durationS', [String(d.a)]);
  if (d.unit === 'ms') return t('durationMS', [String(d.a), String(d.b)]);
  return t('durationHM', [String(d.a), String(d.b)]);
}

// そのタブを「いま見ている」かどうか。タブが前面にあり、かつウィンドウが手前にあるときだけ true。
async function isViewing(tab) {
  if (!tab.active) return false;
  try {
    const win = await chrome.windows.get(tab.windowId);
    return win.focused;
  } catch {
    return false;
  }
}

// 通知の ID に「どのタブの通知か」を埋め込んでおく。
// サービスワーカーは途中で止まって変数が消えることがあるので、変数ではなく ID に持たせる。
const NOTIFICATION_PREFIX = 'run';

async function showNotification(report, tab) {
  const name = report.name || t('untitledNotebook');
  const duration = durationText(report.durationMs);
  const finished = report.kind === 'finished';
  await chrome.notifications.create(
    [NOTIFICATION_PREFIX, tab.id, tab.windowId, report.endedAt].join(':'),
    {
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: t(finished ? 'notifyFinishedTitle' : 'notifyStoppedTitle', [name]),
      message: t(finished ? 'notifyFinishedBody' : 'notifyStoppedBody', [duration, report.host]),
    }
  );
}

async function handleReport(report, tab) {
  const settings = await loadSettings();
  const decision = decideNotification(report, settings, await isViewing(tab));
  if (decision.reason === 'disabled') return; // オフのときは履歴にも残さない
  // 通知を出せなかった場合でも、履歴には必ず残す。
  if (decision.notify) await showNotification(report, tab).catch((error) => console.error(error));
  await addHistory({ ...report, reason: decision.reason });
}

// 2つのノートブックがほぼ同時に終わっても履歴を取りこぼさないよう、1件ずつ順番に処理する。
let queue = Promise.resolve();

chrome.runtime.onMessage.addListener((message, sender) => {
  const report = cleanReport(message);
  if (!report || !sender.tab) return;
  queue = queue.then(() => handleReport(report, sender.tab)).catch((error) => console.error(error));
});

// 通知をクリックしたら、そのノートブックのタブを手前に出す。
chrome.notifications.onClicked.addListener(async (notificationId) => {
  const [prefix, tabId, windowId] = notificationId.split(':');
  chrome.notifications.clear(notificationId);
  if (prefix !== NOTIFICATION_PREFIX) return;
  try {
    await chrome.tabs.update(Number(tabId), { active: true });
    await chrome.windows.update(Number(windowId), { focused: true });
  } catch {
    // タブがすでに閉じられている場合は何もしない。
  }
});
