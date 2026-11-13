# Kite Court household plan

A household budgeting and planning app for Dom and Sidney: cost-sharing sliders, savings goals, a scenario lab, calendar-accurate forecasts, and account balances.

It is one static web page with no backend. All data stays in the browser it was entered in (localStorage). Use **Save & export → Download full backup** to move data between devices.

## Run it

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000   # then visit http://localhost:8000
```

## Deploy with GitHub Pages

1. Push this repo to GitHub.
2. Go to **Settings → Pages**, set the source to **Deploy from a branch**, then choose `main` and `/ (root)`.
3. Open the URL GitHub gives you. On a phone, use **Add to Home Screen** to install it as an app. It works offline after the first visit.

Keep the repo **private** if you ever commit backup files. `.gitignore` already excludes `household-plan-backup-*.json`. The app itself contains no personal data beyond the default starting numbers.

## Project layout

| Path | What it is |
|---|---|
| `src/engine.js` | All financial math: pure functions, no DOM |
| `src/ui.js` | Views, events, charts, storage, export |
| `src/style.css` | Styles, including light and dark themes |
| `build.py` | Bundles `src/` into `index.html` |
| `tests/engine.test.js` | Calculation tests |
| `sw.js`, `manifest.webmanifest`, `icon.svg` | Offline and installable-app support |

## Make changes

```bash
# edit files in src/, then:
python3 build.py      # regenerates index.html
node tests/engine.test.js
```

If you deploy changes, bump `VERSION` in `sw.js` so installed copies pick them up.

## Calculation notes

- **Income:** The average month is net pay × 26 ÷ 12. The forecast instead uses real paydays every 14 days from each person's payday, so three-paycheck months appear where they actually fall.
- **Cost sharing:** Splits only move cost between people. The household total never changes.
- **Savings:** Transfers to savings and investments are tracked separately from spending, and are never treated as money spent.
- **Goals:** "New money" contributions reduce what's left over. Contributions that earmark an existing savings line don't, so nothing is counted twice.
- **Growth:** Rates default to 0%. Any return is an assumption, not a guarantee.
