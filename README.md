# Notebook Finish Notifier

**English** | [日本語](README.ja.md)

A small Chrome extension that tells you when a long Jupyter notebook run has finished.
Start a training run, switch to another tab, and get a desktop notification when the kernel goes idle again.

<p>
  <img src="docs/popup-light-en.png" alt="Popup in light theme (English)" width="320">
  <img src="docs/popup-dark-ja.png" alt="Popup in dark theme (Japanese)" width="320">
</p>

<sub>Screenshots use sample data.</sub>

> **Unofficial.** This project is not affiliated with, endorsed by, or sponsored by Project Jupyter, Google, or Kaggle. "Jupyter", "Colab", and "Kaggle" are trademarks of their owners.

> **Notify only.** This extension watches and notifies. It never clicks, types, reconnects, or keeps a session alive, and it never will. Faking activity to get around the idle timeouts of hosted notebook services is out of scope by design.

**Status:** v0.1.0, an early version. Not yet published on the Chrome Web Store. Install it from source (see below).

## Why

A training run takes ten minutes, or an hour. You switch to another tab to read or write something while you wait, and the run finishes without you noticing. The notebook then sits idle until you remember to check.

This extension answers one question without making you check: **has my run finished yet?**

## Supported services

Only services where detection has been confirmed on a real screen are listed as supported.

| Service | Status |
|---|---|
| JupyterLab 4 and Jupyter Notebook 7 at `http://localhost` / `http://127.0.0.1` (any port) | **Supported.** Detection was confirmed on the same user interface at the public demo (next row), and the `localhost` wiring was confirmed with a stand-in page. It has not yet been run against a real local Jupyter server. |
| The public Jupyter demo at `https://jupyter.org/try-jupyter/` | **Supported and confirmed.** Use it to try the extension without installing Jupyter. |
| Google Colab | **Not supported.** Not confirmed on a real screen, so not implemented. |
| Kaggle Notebooks | **Not supported.** Not confirmed on a real screen, so not implemented. |
| JupyterHub, remote servers, `https://localhost` | **Not supported** in this version. |
| JupyterLab 3 or older, classic Notebook 6 | **Not tested.** |

## Features

- **Desktop notification when a run ends.** The title carries the notebook name and the body shows how long the run took and on which host.
- **Quiet by default.** Runs shorter than 30 seconds are skipped (10 seconds to 10 minutes, your choice), and nothing is shown while you are looking at the notebook tab.
- **Tells "finished" from "stopped".** If the kernel restarts or disconnects in the middle of a run, the notification says so instead of claiming the run finished.
- **Click to go back.** Clicking the notification brings the notebook tab to the front.
- **Recent runs.** The popup lists the last 10 runs, including the ones that were not notified and why.
- **Several notebooks at once.** Each notebook open in JupyterLab is tracked separately.
- **English and Japanese UI**, light and dark themes.
- **No account, no server, nothing to install into Jupyter.** Nothing leaves your browser.

## Install from source

1. Download this repository: click **Code → Download ZIP** and unzip it, or run `git clone https://github.com/kotakota914/notebook-finish-notifier.git`.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the repository folder (the one that contains `manifest.json`).
5. Click the extension icon, then **Send a test notification**. If nothing appears, allow notifications for Chrome in your system settings.

Requires Chrome 110 or later.

## Usage

1. Open a notebook in JupyterLab or Jupyter Notebook at `http://localhost:8888` (any port works). If the page was already open when you installed the extension, reload it once.
2. Run a cell that takes a while, then switch to another tab or another app.
3. When the run ends, a notification appears. Click it to return to the notebook.

To try it without installing Jupyter, open <https://jupyter.org/try-jupyter/lab/>, create a Python notebook, and run:

```python
import time; time.sleep(40)
```

The settings are in the popup:

| Setting | Default | Meaning |
|---|---|---|
| Notify me when a run finishes | On | The main switch. When off, nothing is notified or recorded. |
| Skip runs shorter than | 30 seconds | Runs shorter than this are listed in "Recent runs" but not notified. |
| Also notify while I am looking at the notebook tab | Off | By default there is no notification when the notebook tab is in front and its window is focused. |

## How it works

A Chrome extension runs in separate places that cannot share variables directly. This one uses three, connected by messages and storage.

```mermaid
flowchart LR
  subgraph Page["Jupyter page"]
    I["Kernel status indicator<br/>data-status = busy / idle"]
    C["content.js"]
  end
  subgraph Worker["Service worker"]
    B["background.js"]
  end
  S[("chrome.storage")]
  N["Desktop notification"]
  P["Popup"]

  I -- "1. the page changes" --> C
  C -- "2. run ended: name, duration" --> B
  S -- "3. settings" --> B
  B -- "4. notify" --> N
  B -- "5. add to recent runs" --> S
  S -- "6. show" --> P
```

| File | Role |
|---|---|
| `manifest.json` | Declares the extension: name, permissions, and which file runs where. |
| `logic.js` | Pure functions: the run tracker, the notify-or-not decision, duration formatting, and input checks. No DOM and no `chrome` API, so the tests call them directly. |
| `content.js` | Runs inside the Jupyter page. Watches the kernel status indicator and reports when a run ends. |
| `background.js` | Service worker. Receives the report, applies your settings, shows the notification, and saves the run. |
| `storage.js` | Reads and writes settings and recent runs. Used by the popup and the service worker. |
| `popup.html` / `popup.js` / `popup.css` | The popup: settings, test notification, and recent runs. |
| `_locales/` | UI text in English and Japanese. |
| `tests/` | Automated tests. |
| `tools/make_icons.py` | Regenerates the icons. Pure Python, no dependencies. |

### Detecting the end of a run

JupyterLab 4 and Jupyter Notebook 7 show the kernel status in each notebook's toolbar. The element carries the state in an attribute:

```html
<div class="jp-Notebook-ExecutionIndicator" data-status="busy">
```

`content.js` watches that attribute. When it goes from `busy` to something else and stays there for 1.5 seconds, the run has ended. If the first state after `busy` is `idle`, the run **finished**. Anything else, such as `restarting`, means it **stopped**.

The 1.5 second wait exists because the state can flicker. This sequence was recorded from "Restart the kernel and run all cells" on the public demo, with the time between steps:

```
restarting → unknown → idle → (6 ms) → busy → … → idle
```

Without the wait, that 6 ms of `idle` would look like the end of a run.

## Built with

- **JavaScript, HTML, and CSS** with no framework and no build step
- **Chrome Extensions Manifest V3**: content script, service worker, `chrome.notifications`, `chrome.storage`, `chrome.i18n`
- **`MutationObserver`** to react to changes in the page
- **`node:test`** (built into Node.js) for the automated tests
- **Python standard library** (`zlib`, `struct`) to generate the icons

## Design decisions

- **Watch the status indicator, not the cells.** There is one indicator per notebook, so "Run All" counts as one run and one notification, and the extension never has to read your code or output.
- **React to page changes instead of polling.** Chrome slows timers down in background tabs, which is exactly where this extension has to work. A `MutationObserver` is called when the page changes, with no timer involved. The only timer is the 1.5 second confirmation.
- **Decide in one place, with pure functions.** "Has the run ended?" and "should this be notified?" are functions that take values and return values. They are tested without a browser.
- **Leave non-Jupyter pages alone.** `localhost` is also where other development servers live. The content script looks for Jupyter's configuration element first and stops if it is missing.
- **"Looking at the tab" is checked by the service worker.** It asks Chrome whether the tab is active and its window focused, so a notebook in a visible tab of a window behind another app still notifies.
- **The notification ID carries the tab.** Chrome can stop a service worker at any time, so the tab to return to is stored in the notification's ID, not in a variable.
- **No keep-alive, enforced by a test.** A test fails if the source ever contains a simulated click, a synthetic key or mouse event, a network call, or a repeating timer.
- **`textContent`, never `innerHTML`.** Notebook names come from a web page, so they are inserted as plain text, and reports from the page are checked and truncated before use.
- **No build step, no dependencies.** Plain JavaScript, HTML, and CSS. What is in the repository is exactly what runs.

## Permissions

| Permission | Why it is needed |
|---|---|
| `notifications` | Show the desktop notification when a run ends. |
| `storage` | Save your settings and the last 10 runs. |
| Site access: `http://localhost/*`, `http://127.0.0.1/*` | Watch the kernel status on a Jupyter server running on your own computer. |
| Site access: `https://jupyter.org/try-jupyter/*` | The same on the public Jupyter demo, so the extension can be tried without installing Jupyter. |

Site access is limited to those three patterns. The extension does not request `tabs`, `scripting`, or access to any other site.

## Privacy

- The extension collects no personal data and has no analytics.
- It makes no network requests.
- On a supported page it reads the kernel status and the notebook name. It does not read your code, your output, or anything you type.
- The last 10 runs (notebook name, host, duration, end time) are stored in this browser only. Settings are stored in `chrome.storage.sync`, which Chrome itself syncs if you use Chrome sync.

The full policy is in [PRIVACY.md](PRIVACY.md).

## Development

No install step is needed. The tests use only what ships with Node.js (version 18 or later).

```bash
node --test
```

The tests cover the run tracker (normal end, flicker, kernel restart, back-to-back runs), the notify-or-not decision, duration formatting, input checks, the content script against a fake page (several notebooks, closed notebooks, non-Jupyter pages), the service worker against a fake `chrome` API, the notify-only guard, consistency between the two locale files, and the manifest.

### What has been checked

Checked with Chrome 158 on macOS in December 2026.

| Check | How | Result |
|---|---|---|
| Logic and configuration | 31 automated tests | Pass |
| Detection in JupyterLab 4, tab in the background | The real extension, loaded into Chrome with a temporary profile, on the public demo (`jupyter.org/try-jupyter/lab`, JupyterLite 0.8.7). A 12 second cell, with another tab in front. | Notification created, with the notebook name and a duration of 12.3 s |
| "Looking at the tab" | Same setup, notebook tab left in front | Recorded as "tab was in view", no notification |
| Short runs | Same setup, a 6 second cell with the threshold at 10 seconds | Recorded as "short run", no notification |
| Kernel restart during a run | Same setup, restart 12 seconds into a 90 second cell | Recorded as "stopped" after 12 s, and the "Stopped" notification was created |
| Two notebooks in one JupyterLab window | Same setup, a 14 second cell finishes in the notebook that is not on screen | Notification created with that notebook's name (`Untitled1.ipynb`) |
| Jupyter Notebook 7 interface, tab in the background | Same setup on `jupyter.org/try-jupyter/notebooks`, a 12 second cell | Notification created, with the notebook name taken from the page heading |
| `localhost` and `127.0.0.1`, any port | The real extension against a stand-in page served from a random local port that flips `data-status` like Jupyter does | Notification created for both hosts |
| Popup UI | The real popup, opened in Chrome with sample data, in both themes and both languages | Checked by eye (the screenshots above) |
| Manifest | Accepted by Chrome when packing the extension | Pass |

Not checked yet:

- **A real local Jupyter server.** The checks above used the public demo, which runs the same JupyterLab interface with an in-browser kernel.
- **How the notification looks on the desktop.** The checks ran in headless Chrome, which confirms that the notification was created but does not display it.
- **Clicking the notification.** Covered only by a test with a fake `chrome` API.

To regenerate the icons:

```bash
python3 tools/make_icons.py
```

## Known limitations

- **Depends on Jupyter's page structure.** If the kernel status indicator is removed from the toolbar or renamed in a future version, detection stops until the extension is updated.
- **Cannot tell success from failure.** A cell that ends with an exception is still reported as "Finished".
- **Any kernel activity counts.** The indicator shows the kernel as busy for widgets and other background work too, not only for cells you ran.
- **The tab has to stay open.** If you close the tab, or Chrome discards it to save memory, nothing is watching and nothing is notified.
- **Runs that started before the page loaded are timed from the page load.** After a reload in the middle of a run, the reported duration is shorter than the real one.
- **Closing a notebook while it runs is not a finish.** No notification is sent in that case.

## Similar tools

- **Extensions for JupyterLab itself**, such as `jupyterlab-notify` and `jupyterlab-notifications` on PyPI, add completion notifications from inside Jupyter. They are installed with `pip` into the Jupyter environment. This extension needs nothing installed there, which helps when the environment is not yours to change.
- **Chrome extensions for hosted notebooks** exist on the Chrome Web Store, mostly for Colab. Some of them are keep-alive tools. This one is for Jupyter on your own machine and only notifies.

## Roadmap

- Check against a real local Jupyter server
- Google Colab and Kaggle Notebooks, each only after detection is confirmed on a real screen
- Tell failed runs from successful ones
- Chrome Web Store release

## License

[MIT](LICENSE)
