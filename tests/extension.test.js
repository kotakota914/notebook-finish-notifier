// 自動テスト。実行方法: このフォルダの1つ上(リポジトリの一番上)で `node --test`
// Node.js に最初から入っている機能だけを使うので、追加のインストールは不要。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const readJson = (file) => JSON.parse(read(file));

const SECOND = 1000;
const MINUTE = 60 * SECOND;

// logic.js はブラウザ用の書き方なので、空の「箱」の中で読み込んで関数を取り出す。
function loadLogic() {
  const box = vm.createContext({});
  vm.runInContext(
    read('logic.js') +
      '\n;globalThis.api = { stepRun, decideNotification, splitDuration, nameFromTitle,' +
      ' normalizeSettings, cleanReport, NO_RUN, SETTLE_MS, MIN_REPORT_MS, DURATION_CHOICES, DEFAULT_SETTINGS };',
    box
  );
  return box.api;
}

// 状態の列を順に流し込み、出てきた完了イベントを集める。
// steps は [経過ミリ秒, 画面の表示] の並び。
function play(steps) {
  const { stepRun, NO_RUN } = loadLogic();
  let run = NO_RUN;
  const events = [];
  for (const [at, status] of steps) {
    const result = stepRun(run, status, at);
    run = result.run;
    if (result.event) events.push(result.event);
  }
  return { events, run };
}

test('stepRun: busy → idle が続いたら「完了」。所要時間は busy でなくなった時点まで', () => {
  const { events } = play([
    [0, 'idle'],
    [1000, 'busy'],
    [41000, 'idle'], // ここで終わったが、まだ様子見
    [42500, 'idle'], // 1.5 秒たっても idle のままなので確定
  ]);
  assert.equal(events.length, 1);
  assert.equal(events[0].kind, 'finished');
  assert.equal(events[0].durationMs, 40 * SECOND);
  assert.equal(events[0].endedAt, 41000);
});

test('stepRun: 様子見の時間が過ぎるまでは完了にしない', () => {
  const { events, run } = play([
    [0, 'busy'],
    [10000, 'idle'],
    [11000, 'idle'],
  ]);
  assert.equal(events.length, 0);
  assert.equal(run.leftBusyAt, 10000);
});

test('stepRun: 一瞬だけ idle になってすぐ busy に戻ったら、同じ実行の続きとして扱う', () => {
  const { events } = play([
    [0, 'busy'],
    [5000, 'idle'],
    [5006, 'busy'], // 「すべて実行」でセルとセルの間に一瞬だけ切り替わる場合
    [20000, 'idle'],
    [21500, 'idle'],
  ]);
  assert.equal(events.length, 1);
  assert.equal(events[0].durationMs, 20 * SECOND);
});

test('stepRun: 実行中にカーネルが再起動されたら「停止」として伝える', () => {
  // 公開デモの JupyterLab で実際に記録した並び: busy → restarting → unknown → idle
  const { events } = play([
    [0, 'busy'],
    [5000, 'restarting'],
    [5010, 'unknown'],
    [7000, 'idle'],
  ]);
  assert.equal(events.length, 1);
  assert.equal(events[0].kind, 'stopped');
  assert.equal(events[0].durationMs, 5 * SECOND);
});

test('stepRun: 実行していなければ何も起きない(起動中の表示だけでは反応しない)', () => {
  const { events, run } = play([
    [0, 'unknown'],
    [1000, 'initializing'],
    [2000, 'idle'],
    [9000, 'idle'],
  ]);
  assert.equal(events.length, 0);
  assert.equal(run.startedAt, null);
});

test('stepRun: 完了のあとは次の実行を新しく数え直す', () => {
  const { events } = play([
    [0, 'busy'],
    [10000, 'idle'],
    [12000, 'idle'],
    [20000, 'busy'],
    [50000, 'idle'],
    [52000, 'idle'],
  ]);
  assert.deepEqual(
    events.map((e) => e.durationMs),
    [10 * SECOND, 30 * SECOND]
  );
});

test('decideNotification: オフ・短い実行・表示中は通知しない', () => {
  const { decideNotification, DEFAULT_SETTINGS } = loadLogic();
  const long = { durationMs: 5 * MINUTE };
  const short = { durationMs: 29 * SECOND };
  const reason = (report, settings, viewing) => decideNotification(report, settings, viewing).reason;

  assert.equal(reason(long, DEFAULT_SETTINGS, false), 'notified');
  assert.equal(decideNotification(long, DEFAULT_SETTINGS, false).notify, true);
  assert.equal(reason(short, DEFAULT_SETTINGS, false), 'tooShort');
  assert.equal(reason({ durationMs: 30 * SECOND }, DEFAULT_SETTINGS, false), 'notified'); // ちょうど 30 秒は通知する
  assert.equal(reason(long, DEFAULT_SETTINGS, true), 'viewing');
  assert.equal(reason(long, { ...DEFAULT_SETTINGS, notifyWhileViewing: true }, true), 'notified');
  assert.equal(reason(long, { ...DEFAULT_SETTINGS, enabled: false }, false), 'disabled');
  assert.equal(decideNotification(short, DEFAULT_SETTINGS, false).notify, false);
});

test('splitDuration: 秒・分秒・時間分に分ける', () => {
  const { splitDuration } = loadLogic();
  const check = (ms, unit, a, b) => {
    const d = splitDuration(ms);
    assert.equal(d.unit, unit);
    assert.equal(d.a, a);
    assert.equal(d.b, b);
  };
  check(45 * SECOND + 900, 's', 45, 0);
  check(59 * SECOND, 's', 59, 0);
  check(60 * SECOND, 'ms', 1, 0);
  check(3 * MINUTE + 12 * SECOND, 'ms', 3, 12);
  check(65 * MINUTE + 30 * SECOND, 'hm', 1, 5);
  check(-5, 's', 0, 0);
});

test('nameFromTitle: タブの題名からノートブック名だけを取り出す', () => {
  const { nameFromTitle } = loadLogic();
  assert.equal(nameFromTitle('train.ipynb - JupyterLab'), 'train.ipynb');
  assert.equal(nameFromTitle('train.ipynb (2) - JupyterLab'), 'train.ipynb');
  assert.equal(nameFromTitle('a - b.ipynb - Jupyter Notebook'), 'a - b.ipynb');
  assert.equal(nameFromTitle('JupyterLab'), 'JupyterLab');
  assert.equal(nameFromTitle(''), '');
});

test('normalizeSettings: 不正な値は既定値に戻す', () => {
  const { normalizeSettings, DEFAULT_SETTINGS } = loadLogic();
  const same = (a, b) => assert.equal(JSON.stringify(a), JSON.stringify(b));
  same(normalizeSettings(undefined), DEFAULT_SETTINGS);
  same(normalizeSettings({ enabled: 'yes', minSeconds: 7, notifyWhileViewing: 1 }), DEFAULT_SETTINGS);
  same(normalizeSettings({ enabled: false, minSeconds: 300, notifyWhileViewing: true }), {
    enabled: false,
    minSeconds: 300,
    notifyWhileViewing: true,
  });
});

test('cleanReport: 形のおかしい報告は捨て、長すぎる名前は切り詰める', () => {
  const { cleanReport } = loadLogic();
  const good = { type: 'run-ended', kind: 'finished', name: ' a.ipynb ', host: 'localhost:8888', durationMs: 5000, endedAt: 1 };
  assert.equal(cleanReport(good).name, 'a.ipynb');
  assert.equal(cleanReport({ ...good, name: 'x'.repeat(500) }).name.length, 120);
  assert.equal(cleanReport({ ...good, name: { toString: () => '<b>' } }).name, '');
  assert.equal(cleanReport({ ...good, type: 'other' }), null);
  assert.equal(cleanReport({ ...good, kind: 'exploded' }), null);
  assert.equal(cleanReport({ ...good, durationMs: 'long' }), null);
  assert.equal(cleanReport({ ...good, durationMs: -1 }), null);
  assert.equal(cleanReport(null), null);
});

// content.js は Jupyter のページ内で動くので、偽物のページ(document)を用意して動かす。
// clock.now を進めて、画面の書き換え(mutate)やタイマー(runTimers)を手動で起こす。
function loadContent({ isJupyter = true, title = 'Untitled.ipynb - JupyterLab', heading = null } = {}) {
  const clock = { now: 0 };
  const indicators = [];
  const tabs = [];
  const sent = [];
  let timers = [];
  let onMutation = null;
  let observeOptions = null;
  const document = {
    title,
    documentElement: {},
    getElementById: (id) => (isJupyter && id === 'jupyter-config-data' ? {} : null),
    getElementsByClassName: (name) => (name === 'jp-Notebook-ExecutionIndicator' ? indicators : tabs),
    querySelector: (selector) => (heading && selector === '#jp-title h1' ? { textContent: heading } : null),
  };
  class MutationObserver {
    constructor(callback) {
      onMutation = callback;
    }
    observe(target, options) {
      observeOptions = options;
    }
  }
  const box = vm.createContext({
    document,
    MutationObserver,
    location: { host: 'localhost:8888' },
    Date: { now: () => clock.now },
    setTimeout: (fn, ms) => timers.push({ fn, at: clock.now + ms }),
    chrome: { runtime: { sendMessage: (message) => (sent.push(message), Promise.resolve()) } },
  });
  vm.runInContext(read('logic.js') + '\n' + read('content.js'), box);
  return {
    sent,
    get observing() {
      return onMutation !== null;
    },
    get observeOptions() {
      return observeOptions;
    },
    // ノートブックを1つ追加する。status を書き換えると実行状態の表示が変わったことになる。
    addNotebook(id, label, status = 'idle') {
      const panel = id ? { id } : null;
      const indicator = { dataset: { status }, closest: () => panel };
      indicators.push(indicator);
      if (id && label) tabs.push({ dataset: { id }, querySelector: () => ({ textContent: label }) });
      return indicator;
    },
    removeNotebook(indicator) {
      indicators.splice(indicators.indexOf(indicator), 1);
    },
    // 時刻を進めて「画面が書き換わった」ことにする。
    mutate(at) {
      clock.now = at;
      onMutation();
    },
    // 時刻を進めて、期限が来たタイマーを実行する。
    runTimers(at) {
      clock.now = at;
      const due = timers.filter((timer) => timer.at <= at);
      timers = timers.filter((timer) => timer.at > at);
      for (const timer of due) timer.fn();
    },
  };
}

test('content.js: Jupyter ではないページでは何も見張らない', () => {
  const page = loadContent({ isJupyter: false });
  assert.equal(page.observing, false);
});

test('content.js: 実行状態の表示(data-status)の変化を見張る', () => {
  const page = loadContent();
  assert.equal(page.observing, true);
  assert.deepEqual(Array.from(page.observeOptions.attributeFilter), ['data-status']);
});

test('content.js: 実行が終わると、ノートブック名と所要時間を1回だけ報告する', () => {
  const page = loadContent();
  const notebook = page.addNotebook('id-1', 'train.ipynb');
  notebook.dataset.status = 'busy';
  page.mutate(1000);
  notebook.dataset.status = 'idle';
  page.mutate(41000);
  assert.equal(page.sent.length, 0); // まだ様子見
  page.runTimers(42500);
  page.runTimers(60000);
  page.mutate(61000);
  assert.equal(page.sent.length, 1);
  const message = page.sent[0];
  assert.equal(message.type, 'run-ended');
  assert.equal(message.kind, 'finished');
  assert.equal(message.name, 'train.ipynb');
  assert.equal(message.host, 'localhost:8888');
  assert.equal(message.durationMs, 40 * SECOND);
});

test('content.js: 5 秒未満の実行は報告しない', () => {
  const page = loadContent();
  const notebook = page.addNotebook('id-1', 'a.ipynb');
  notebook.dataset.status = 'busy';
  page.mutate(1000);
  notebook.dataset.status = 'idle';
  page.mutate(3000);
  page.runTimers(5000);
  assert.equal(page.sent.length, 0);
});

test('content.js: 複数のノートブックを別々に数え、終わったほうの名前で報告する', () => {
  const page = loadContent();
  const first = page.addNotebook('id-1', 'first.ipynb');
  const second = page.addNotebook('id-2', 'second.ipynb');
  first.dataset.status = 'busy';
  page.mutate(0);
  second.dataset.status = 'busy';
  page.mutate(10000);
  second.dataset.status = 'idle';
  page.mutate(30000);
  page.runTimers(31500);
  assert.deepEqual(
    page.sent.map((m) => m.name),
    ['second.ipynb']
  );
  first.dataset.status = 'idle';
  page.mutate(90000);
  page.runTimers(91500);
  assert.deepEqual(
    page.sent.map((m) => [m.name, m.durationMs]),
    [
      ['second.ipynb', 20 * SECOND],
      ['first.ipynb', 90 * SECOND],
    ]
  );
});

// ノートブックを1つだけ開いて 10 秒実行し、報告された名前を返す。
function reportedName(options) {
  const page = loadContent(options);
  const notebook = page.addNotebook('id-1', null);
  notebook.dataset.status = 'busy';
  page.mutate(0);
  notebook.dataset.status = 'idle';
  page.mutate(10000);
  page.runTimers(11500);
  return page.sent[0].name;
}

test('content.js: タブのない画面(Jupyter Notebook)では、画面上部の見出しを名前に使う', () => {
  // 公開デモの Notebook 7 画面では、タブが裏にある間ページの題名がアプリ名だけになっていた
  assert.equal(reportedName({ title: 'Try Jupyter!', heading: ' Intro ' }), 'Intro');
});

test('content.js: 見出しもなければページの題名から名前を取り出す', () => {
  assert.equal(reportedName({ title: 'analysis.ipynb - Jupyter Notebook' }), 'analysis.ipynb');
});

test('content.js: 実行中に閉じたノートブックは通知しない', () => {
  const page = loadContent();
  const notebook = page.addNotebook('id-1', 'a.ipynb');
  notebook.dataset.status = 'busy';
  page.mutate(0);
  page.removeNotebook(notebook);
  page.mutate(60000);
  page.runTimers(120000);
  assert.equal(page.sent.length, 0);
});

// background.js は裏方(サービスワーカー)で動くので、偽物の chrome を置いた「箱」で動かす。
function loadBackground({ settings, tabActive = false, windowFocused = false } = {}) {
  const messages = readJson('_locales/en/messages.json');
  const sync = settings ? { settings } : {};
  const local = {};
  const notifications = [];
  const focused = [];
  const listeners = {};
  const storageArea = (store) => ({
    get: async (key) => ({ [key]: store[key] }),
    set: async (items) => Object.assign(store, items),
    remove: async (key) => delete store[key],
  });
  const chrome = {
    i18n: {
      getMessage: (key, values = []) =>
        messages[key].message.replace(/\$(\d)/g, (_, n) => values[n - 1]),
    },
    storage: { sync: storageArea(sync), local: storageArea(local) },
    windows: {
      get: async () => ({ focused: windowFocused }),
      update: async (id, change) => focused.push(['window', id, change]),
    },
    tabs: { update: async (id, change) => focused.push(['tab', id, change]) },
    notifications: {
      create: async (id, options) => notifications.push({ id, ...options }),
      clear: () => {},
      onClicked: { addListener: (fn) => (listeners.clicked = fn) },
    },
    runtime: { onMessage: { addListener: (fn) => (listeners.message = fn) } },
  };
  const box = vm.createContext({ chrome, console, importScripts: () => {} });
  vm.runInContext(
    [read('logic.js'), read('storage.js'), read('background.js')].join('\n') +
      '\n;globalThis.api = { idle: () => queue };',
    box
  );
  const tab = { id: 7, windowId: 3, active: tabActive };
  return {
    notifications,
    focused,
    local,
    // ページ側からの報告を届け、処理が終わるまで待つ。
    async receive(message, sender = { tab }) {
      listeners.message(message, sender);
      await box.api.idle();
    },
    click: (id) => listeners.clicked(id),
  };
}

const report = (extra = {}) => ({
  type: 'run-ended',
  kind: 'finished',
  name: 'train.ipynb',
  host: 'localhost:8888',
  durationMs: 3 * MINUTE + 12 * SECOND,
  endedAt: 1_800_000_000_000,
  ...extra,
});

test('background.js: 完了の報告を受けたら、名前と所要時間の入った通知を出して履歴に残す', async () => {
  const worker = loadBackground();
  await worker.receive(report());
  assert.equal(worker.notifications.length, 1);
  assert.equal(worker.notifications[0].title, 'Finished: train.ipynb');
  assert.equal(worker.notifications[0].message, 'Ran for 3 min 12 s (localhost:8888)');
  assert.equal(worker.local.history.length, 1);
  assert.equal(worker.local.history[0].reason, 'notified');
});

test('background.js: 停止の報告は「止まった」と分かる文面にする', async () => {
  const worker = loadBackground();
  await worker.receive(report({ kind: 'stopped' }));
  assert.equal(worker.notifications[0].title, 'Stopped: train.ipynb');
  assert.match(worker.notifications[0].message, /restarted or disconnected/);
});

test('background.js: 短い実行は通知せず、理由つきで履歴に残す', async () => {
  const worker = loadBackground();
  await worker.receive(report({ durationMs: 12 * SECOND }));
  assert.equal(worker.notifications.length, 0);
  assert.equal(worker.local.history[0].reason, 'tooShort');
});

test('background.js: タブを見ているときは通知しない。設定を変えれば通知する', async () => {
  const viewing = loadBackground({ tabActive: true, windowFocused: true });
  await viewing.receive(report());
  assert.equal(viewing.notifications.length, 0);
  assert.equal(viewing.local.history[0].reason, 'viewing');

  // タブは前面でも、ウィンドウが手前になければ「見ていない」とみなす
  const otherApp = loadBackground({ tabActive: true, windowFocused: false });
  await otherApp.receive(report());
  assert.equal(otherApp.notifications.length, 1);

  const always = loadBackground({
    tabActive: true,
    windowFocused: true,
    settings: { enabled: true, minSeconds: 30, notifyWhileViewing: true },
  });
  await always.receive(report());
  assert.equal(always.notifications.length, 1);
});

test('background.js: オフのときは通知も履歴も残さない', async () => {
  const worker = loadBackground({ settings: { enabled: false, minSeconds: 30, notifyWhileViewing: false } });
  await worker.receive(report());
  assert.equal(worker.notifications.length, 0);
  assert.equal(worker.local.history, undefined);
});

test('background.js: 形のおかしい報告や、タブ以外からの報告は無視する', async () => {
  const worker = loadBackground();
  await worker.receive({ type: 'run-ended', kind: 'finished' });
  await worker.receive(report(), {}); // sender.tab がない
  assert.equal(worker.notifications.length, 0);
});

test('background.js: 履歴は新しい順に 10 件まで', async () => {
  const worker = loadBackground();
  for (let i = 0; i < 12; i++) await worker.receive(report({ name: `n${i}.ipynb` }));
  assert.equal(worker.local.history.length, 10);
  assert.equal(worker.local.history[0].name, 'n11.ipynb');
});

test('background.js: 通知をクリックすると、そのタブとウィンドウを手前に出す', async () => {
  const worker = loadBackground();
  await worker.receive(report());
  await worker.click(worker.notifications[0].id);
  assert.deepEqual(JSON.parse(JSON.stringify(worker.focused)), [
    ['tab', 7, { active: true }],
    ['window', 3, { focused: true }],
  ]);
});

test('通知するだけ: ページを操作したり通信したりするコードが入っていない', () => {
  // クリックのまね、キー入力の合成、通信、定期実行に使う機能の名前が出てこないことを確かめる。
  const forbidden = /\.click\(|dispatchEvent|KeyboardEvent|MouseEvent|\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|setInterval|\.focus\(/;
  for (const file of ['content.js', 'logic.js', 'background.js', 'storage.js', 'popup.js']) {
    assert.doesNotMatch(read(file), forbidden, `${file} に想定外の処理があります`);
  }
});

test('文言: 英語と日本語でキーがそろい、コードが使うキーはすべて定義されている', () => {
  const en = readJson('_locales/en/messages.json');
  const ja = readJson('_locales/ja/messages.json');
  assert.deepEqual(Object.keys(ja).sort(), Object.keys(en).sort());

  const used = new Set();
  for (const file of ['popup.js', 'popup.html', 'background.js', 'manifest.json']) {
    for (const m of read(file).matchAll(/'(\w+)'|data-i18n="(\w+)"|__MSG_(\w+)__/g)) {
      const key = m[1] || m[2] || m[3];
      if (en[key]) used.add(key);
    }
  }
  for (const key of Object.keys(en)) assert.ok(used.has(key), `使われていない文言です: ${key}`);
  // t('キー') の形で直接呼んでいるものは、必ず定義されていること
  for (const file of ['popup.js', 'background.js']) {
    for (const m of read(file).matchAll(/\bt\('(\w+)'/g)) assert.ok(en[m[1]], `文言がありません: ${m[1]}`);
  }
});

test('manifest: 権限は通知と保存だけ。ページ内で動くのは対応サイトに限る', () => {
  const manifest = readJson('manifest.json');
  assert.deepEqual(manifest.permissions, ['notifications', 'storage']);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.optional_host_permissions, undefined);
  assert.equal(manifest.content_scripts.length, 1);
  assert.deepEqual(manifest.content_scripts[0].matches, [
    'http://localhost/*',
    'http://127.0.0.1/*',
    'https://jupyter.org/try-jupyter/*',
  ]);
});

test('manifest: 参照しているファイルが存在し、説明文はストアの上限(132文字)以内', () => {
  const manifest = readJson('manifest.json');
  const files = [
    ...Object.values(manifest.icons),
    ...Object.values(manifest.action.default_icon),
    manifest.action.default_popup,
    manifest.background.service_worker,
    ...manifest.content_scripts[0].js,
  ];
  for (const file of files) assert.ok(fs.existsSync(path.join(root, file)), `ありません: ${file}`);
  for (const locale of ['en', 'ja']) {
    const description = readJson(`_locales/${locale}/messages.json`).extDescription.message;
    assert.ok(description.length <= 132, `${locale} の説明文が長すぎます`);
  }
});
