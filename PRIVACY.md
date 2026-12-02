# Privacy Policy — Notebook Finish Notifier

Effective date: December 2, 2026

[日本語は下にあります](#プライバシーポリシー日本語)

## Summary

Notebook Finish Notifier does not send your data to the developer or to any third party. It has no servers, no analytics, and no ads, and it makes no network requests.

## What data the extension handles

On the supported pages (JupyterLab and Jupyter Notebook at `http://localhost` and `http://127.0.0.1`, and the public demo at `https://jupyter.org/try-jupyter/`), the extension reads two things from the page:

- the kernel status shown in the notebook toolbar (for example "busy" or "idle")
- the notebook's name, as shown on its tab or in the page title

When a run of 5 seconds or longer ends, it records the notebook name, the host (for example `localhost:8888`), how long the run took, and when it ended.

It does not read your code, your cell output, your files, or anything you type. On a `localhost` page that is not Jupyter, it checks for one element and then does nothing.

## Where the data is stored

- The last 10 runs are kept in Chrome's extension storage in this browser (`chrome.storage.local`). They are not synced.
- Your three settings are kept in `chrome.storage.sync`. If you have turned on Chrome sync, Chrome itself syncs them between your signed-in browsers. The developer has no access to them.

## How the data is used

Only to show the desktop notification and the "Recent runs" list in the popup.

## What the extension does not do

- It does not transmit any data to the developer or to third parties.
- It does not sell or share data.
- It does not use analytics, tracking, or advertising.
- It does not load or run code from the internet.
- It does not click, type, reconnect, or keep a session alive on your behalf.

## How to delete your data

- Click **Clear** in the popup to delete the list of recent runs.
- Uninstalling the extension removes everything it stored in that browser.

## Permissions

| Permission | Purpose |
|---|---|
| `notifications` | Show the desktop notification when a run ends. |
| `storage` | Save your settings and the last 10 runs. |
| Site access: `http://localhost/*`, `http://127.0.0.1/*` | Watch the kernel status on a Jupyter server running on your own computer. |
| Site access: `https://jupyter.org/try-jupyter/*` | The same, on the public Jupyter demo, so that you can try the extension without installing Jupyter. |

## Changes to this policy

Changes will be published in this file. The history is public in the repository.

## Contact

Open an issue at https://github.com/kotakota914/notebook-finish-notifier/issues

---

# プライバシーポリシー(日本語)

施行日:2026年12月2日

## 概要

Notebook Finish Notifier は、あなたのデータを開発者にも第三者にも送信しません。サーバー、アクセス解析、広告はいずれも使っておらず、拡張自身が通信することもありません。

## 拡張が扱うデータ

対応ページ(`http://localhost` と `http://127.0.0.1` で動く JupyterLab・Jupyter Notebook、および公開デモ `https://jupyter.org/try-jupyter/`)で、ページから次の2つを読み取ります。

- ノートブックのツールバーに表示されているカーネルの状態(「busy」「idle」など)
- タブまたはページの題名に表示されているノートブック名

5 秒以上かかった実行が終わると、ノートブック名、ホスト(例:`localhost:8888`)、所要時間、終了時刻を記録します。

コード、セルの出力、ファイル、入力した内容は読み取りません。Jupyter ではない `localhost` のページでは、要素を1つ確認するだけで、それ以上は何もしません。

## データの保存場所

- 直近 10 件の実行は、このブラウザ内の Chrome の拡張用保存領域(`chrome.storage.local`)に保存されます。同期はされません。
- 3つの設定は `chrome.storage.sync` に保存されます。Chrome の同期をオンにしている場合は、Chrome 自体がログイン中のブラウザ間で同期します。拡張の開発者はアクセスできません。

## データの利用目的

デスクトップ通知の表示と、ポップアップの「最近の実行」の表示だけに使います。

## 行わないこと

- 開発者や第三者へのデータ送信は行いません。
- データの販売や共有は行いません。
- アクセス解析、追跡、広告は使いません。
- インターネット上のコードを読み込んで実行することはありません。
- あなたの代わりにクリックや入力、再接続、セッションの維持を行うことはありません。

## データの削除方法

- ポップアップの **消去** を押すと、最近の実行の一覧が削除されます。
- 拡張をアンインストールすると、そのブラウザに保存されたデータはすべて削除されます。

## 権限

| 権限 | 目的 |
|---|---|
| `notifications` | 実行が終わったときにデスクトップ通知を表示するため。 |
| `storage` | 設定と直近 10 件の実行を保存するため。 |
| サイトへのアクセス:`http://localhost/*`、`http://127.0.0.1/*` | 自分のパソコンで動いている Jupyter サーバーのカーネルの状態を見るため。 |
| サイトへのアクセス:`https://jupyter.org/try-jupyter/*` | 公開されている Jupyter のデモでも同じことを行い、Jupyter を入れなくても拡張を試せるようにするため。 |

## ポリシーの変更

変更はこのファイルで公開します。変更履歴はリポジトリで誰でも確認できます。

## 連絡先

https://github.com/kotakota914/notebook-finish-notifier/issues に Issue を作成してください。
