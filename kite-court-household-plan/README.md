# Kite Court household plan

A household budget for Dom and Sidney: who pays which bills, savings goals, and account balances.

It is one static web page with no backend. Data stays in the browser it was entered in (localStorage). Use **Settings → Download backup** to move it between devices.

## Sections

| Section | What you do there |
|---|---|
| Overview | See take-home, where it goes, what each of you has left, goal progress, net worth |
| Budget | Pay per paycheck, every bill and savings line, who pays it, and loan balances |
| Goals | Goal amount, date, and what each of you puts in each month |
| Accounts | Today's balances. Debts are listed here but edited on the Budget page |
| Settings | Colors, day/night, backup, import, start over |

Each number is entered in one place only.

## Run it

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000   # then visit http://localhost:8000
```

## Deploy with GitHub Pages

1. Push this repo to GitHub.
2. **Settings → Pages**: deploy from branch `main`, folder `/ (root)`.
3. On a phone, use **Add to Home Screen** to install it. It works offline after the first visit.

Keep the repo **private** if you ever commit backup files. `.gitignore` already excludes `household-plan-backup-*.json`.

## Project layout

| Path | What it is |
|---|---|
| `src/engine.js` | All the math, plus loading older saved data. No DOM |
| `src/ui.js` | Pages, editing, storage, backup |
| `src/style.css` | Styles and color palettes |
| `build.py` | Bundles `src/` into `index.html` |
| `tests/engine.test.js` | Calculation and data-upgrade tests |
| `sw.js`, `manifest.webmanifest`, `icon.svg` | Offline and installable-app support |

## Make changes

```bash
# edit files in src/, then:
python3 build.py
npm test
```

If you deploy changes, bump `VERSION` in `sw.js` so installed copies pick them up.

## How the numbers work

- **Income:** an average month is net pay × 26 ÷ 12 (paid every two weeks).
- **Splits** only move cost between you. The household total never changes.
- **Saving:** savings and investment lines, plus goal contributions, are money set aside, not spent.
- **Goals:** each goal's monthly amounts come out of what's left over. "Needed" is what's left to save ÷ months until the date.
- **Debts:** fill in "Still owe" and the interest rate on a Debt payments line to see the payoff month and total interest.

## Upgrading from version 1

Version 2 reads version 1 data automatically (and old backups on import). The old data stays in the browser under its old key.

- Scenarios, the game plan, the forecast, net-worth snapshots, one-time costs and bonuses are dropped.
- Debts from the old Accounts page are matched to Debt payments lines by name; their balance and rate move onto that line. A debt with no matching line is added to the budget.
- Goal money that was "part of" a savings line moves onto the goal, and that savings line shrinks by the same amount, so monthly totals don't change.
- Account buckets become separate accounts (e.g. "PNC checking", "PNC reserve").
