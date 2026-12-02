// Jupyter の画面の中で動く部分(コンテンツスクリプト)。
// やることは「実行状態の表示を見張り、実行が終わったら裏方(background.js)に知らせる」だけ。
// ページを操作する処理(クリックのまね、キー入力、通信)は一切入れていない。
(() => {
  // JupyterLab と Jupyter Notebook の画面には、設定を入れたこの要素が必ずある。
  // 見つからなければ Jupyter ではない別のページなので、何もせずに終わる。
  if (!document.getElementById('jupyter-config-data')) return;

  // ノートブックのツールバーにある「実行状態の表示」。data-status 属性に
  // 'busy'(実行中)や 'idle'(待機中)が入る。getElementsByClassName は
  // 画面の変化に自動で追従する一覧を返すので、最初に1回取っておけばよい。
  const indicators = document.getElementsByClassName('jp-Notebook-ExecutionIndicator');

  // ノートブックごとの実行状態。キーはノートブックの枠(パネル)の id。
  const runs = new Map();
  let timer = null;

  // ノートブック名を調べる。
  //   JupyterLab       … ノートブックごとのタブのラベル
  //   Jupyter Notebook … 画面上部の見出し(タブがないため)
  //   どちらもなければ … ページの題名
  function notebookName(panel) {
    if (panel && panel.id) {
      for (const tab of document.getElementsByClassName('lm-TabBar-tab')) {
        if (tab.dataset.id !== panel.id) continue;
        const label = tab.querySelector('.lm-TabBar-tabLabel');
        const text = label && label.textContent.trim();
        if (text) return text;
      }
    }
    const heading = document.querySelector('#jp-title h1');
    const text = heading && heading.textContent.trim();
    return text || nameFromTitle(document.title);
  }

  function report(event, name) {
    if (event.durationMs < MIN_REPORT_MS) return;
    try {
      const sending = chrome.runtime.sendMessage({
        type: 'run-ended',
        kind: event.kind,
        name,
        host: location.host,
        durationMs: event.durationMs,
        endedAt: event.endedAt,
      });
      if (sending && sending.catch) sending.catch(() => {});
    } catch {
      // 拡張を更新した直後などは、古いスクリプトから送信できない。その場合は何もしない。
    }
  }

  function check() {
    const now = Date.now();
    const seen = new Set();
    let waiting = false;
    for (const indicator of indicators) {
      const panel = indicator.closest('.jp-NotebookPanel');
      const key = (panel && panel.id) || 'notebook';
      seen.add(key);
      const { run, event } = stepRun(runs.get(key) || NO_RUN, indicator.dataset.status || '', now);
      runs.set(key, run);
      if (run.leftBusyAt !== null) waiting = true;
      if (event) report(event, notebookName(panel));
    }
    // 閉じられたノートブックの状態は捨てる(閉じただけでは「完了」とは言えないため通知しない)。
    for (const key of [...runs.keys()]) {
      if (!seen.has(key)) runs.delete(key);
    }
    // 「実行中」でなくなった直後は、少し待ってからもう一度確かめる。
    if (waiting && timer === null) {
      timer = setTimeout(() => {
        timer = null;
        check();
      }, SETTLE_MS);
    }
  }

  // MutationObserver は、画面(DOM)が書き換わったときに呼び出してもらう仕組み。
  // タイマーで定期的に調べる方法と違い、タブが裏に回っていても遅れずに呼ばれる。
  new MutationObserver(check).observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['data-status'],
  });
  check();
})();
