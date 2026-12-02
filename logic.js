// 判定ロジックだけを集めたファイル。
// 画面(DOM)にも chrome の機能にも触らない「純粋な関数」(同じ入力なら必ず同じ結果を返す関数)
// だけを置いているので、Node.js のテストからそのまま呼び出して確かめられる。

// 「実行中」でなくなってから、本当に終わったとみなすまで待つ時間(ミリ秒)。
// カーネルの再起動直後などに状態が一瞬だけ切り替わることがあるため、少し待って確かめる。
const SETTLE_MS = 1500;

// これより短い実行は記録もしない(入力補完などで一瞬だけ「実行中」になるのを無視するため)。
const MIN_REPORT_MS = 5000;

// 「これより短い実行は通知しない」で選べる秒数。
const DURATION_CHOICES = [10, 30, 60, 300, 600];

const DEFAULT_SETTINGS = Object.freeze({
  enabled: true,
  minSeconds: 30,
  notifyWhileViewing: false,
});

// まだ何も実行していない状態。
const NO_RUN = Object.freeze({ startedAt: null, leftBusyAt: null, endStatus: null });

// 実行状態を1歩進める。画面の表示(status)を見るたびに呼ぶ。
//   run    … いまの状態 { startedAt: 実行開始の時刻, leftBusyAt: 実行中でなくなった時刻, endStatus: そのときの表示 }
//   status … Jupyter の実行状態の表示。'busy' が実行中、'idle' が待機中。
//            ほかに 'restarting'(再起動中)や 'disconnected'(切断)などがある。
//   now    … 現在の時刻(ミリ秒)
// 戻り値は { run: 次の状態, event: 終わったと判定したときだけ入る結果 }。
function stepRun(run, status, now, settleMs = SETTLE_MS) {
  if (status === 'busy') {
    // 実行が始まった。終わりかけてから再び busy に戻った場合は、同じ実行の続きとして扱う。
    const startedAt = run.startedAt === null ? now : run.startedAt;
    return { run: { startedAt, leftBusyAt: null, endStatus: null }, event: null };
  }
  if (run.startedAt === null) return { run: NO_RUN, event: null }; // 実行していないので何も起きない

  const leftBusyAt = run.leftBusyAt === null ? now : run.leftBusyAt;
  const endStatus = run.endStatus === null ? status : run.endStatus;
  if (now - leftBusyAt < settleMs) {
    return { run: { startedAt: run.startedAt, leftBusyAt, endStatus }, event: null }; // まだ様子見
  }
  return {
    run: NO_RUN,
    event: {
      // busy の直後が idle なら正常に終わった。それ以外(再起動・切断など)は「止まった」と伝える。
      kind: endStatus === 'idle' ? 'finished' : 'stopped',
      startedAt: run.startedAt,
      endedAt: leftBusyAt,
      durationMs: leftBusyAt - run.startedAt,
    },
  };
}

// 通知を出すかどうかを決める。出さない場合は理由も返す(ポップアップの履歴に表示する)。
//   isViewing … 実行が終わったとき、そのノートブックのタブを見ていたかどうか
function decideNotification(report, settings, isViewing) {
  if (!settings.enabled) return { notify: false, reason: 'disabled' };
  if (report.durationMs < settings.minSeconds * 1000) return { notify: false, reason: 'tooShort' };
  if (isViewing && !settings.notifyWhileViewing) return { notify: false, reason: 'viewing' };
  return { notify: true, reason: 'notified' };
}

// ミリ秒を、表示しやすい単位に分ける。
// 例: 45秒 → { unit: 's', a: 45 } / 3分12秒 → { unit: 'ms', a: 3, b: 12 } / 1時間5分 → { unit: 'hm', a: 1, b: 5 }
function splitDuration(ms) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  if (seconds < 60) return { unit: 's', a: seconds, b: 0 };
  if (seconds < 3600) return { unit: 'ms', a: Math.floor(seconds / 60), b: seconds % 60 };
  return { unit: 'hm', a: Math.floor(seconds / 3600), b: Math.floor((seconds % 3600) / 60) };
}

// タブの題名からノートブック名を取り出す。例: "train.ipynb (2) - JupyterLab" → "train.ipynb"
function nameFromTitle(title) {
  const text = String(title || '').trim();
  const cut = text.lastIndexOf(' - ');
  const name = (cut > 0 ? text.slice(0, cut) : text).replace(/\s*\(\d+\)$/, '').trim();
  return name || text;
}

// 保存されていた設定を検査して、足りない値や不正な値を既定値で埋める。
function normalizeSettings(raw) {
  const value = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: typeof value.enabled === 'boolean' ? value.enabled : DEFAULT_SETTINGS.enabled,
    minSeconds: DURATION_CHOICES.includes(value.minSeconds)
      ? value.minSeconds
      : DEFAULT_SETTINGS.minSeconds,
    notifyWhileViewing:
      typeof value.notifyWhileViewing === 'boolean'
        ? value.notifyWhileViewing
        : DEFAULT_SETTINGS.notifyWhileViewing,
  };
}

// ページ側から届いた報告を検査する。形がおかしければ null を返して捨てる。
// ノートブック名は Web ページ由来の文字列なので、長さを切り詰め、文字列以外は受け付けない。
function cleanReport(message) {
  if (!message || message.type !== 'run-ended') return null;
  if (message.kind !== 'finished' && message.kind !== 'stopped') return null;
  const { durationMs, endedAt } = message;
  if (!Number.isFinite(durationMs) || durationMs < 0) return null;
  if (!Number.isFinite(endedAt)) return null;
  const text = (value) => (typeof value === 'string' ? value.trim().slice(0, 120) : '');
  return {
    kind: message.kind,
    name: text(message.name),
    host: text(message.host),
    durationMs,
    endedAt,
  };
}
