# The Daybook

A personal, day-to-day budget. Log what you spend and it tells you what's **safe to spend today**. It also covers your bills on a payday calendar, savings goals, and accounts, net worth and debts.

It is one static web page with no backend. Everything stays in the browser you use it in (localStorage). Use **Settings → Download backup** to move it to another device.

## Pages

| Page | What it's for |
|---|---|
| Today | Safe to spend today, quick-add a purchase, what's due before payday |
| Spending | Totals by category, the last 14 days against your daily amount, every purchase (edit or delete) |
| Bills | Recurring bills and loan payments, plus checking for the next 60 days and its lowest point |
| Goals | Targets with dates and how much to put in each paycheck |
| Accounts | Balances, net worth over time, what you owe and payoff dates |
| Settings | Your pay, the minimum to keep in checking, colors, backup, start over |

## How "safe to spend today" works

1. Each paycheck, minus your bills averaged per paycheck, minus your goal amounts, is what you have to spend that pay period. Averaging bills keeps the number steady: the paycheck that covers rent and the one that doesn't give the same daily amount.
2. Subtract what you've logged this pay period, and divide what's left by the days until payday (today included).
3. What you log today comes straight off today's number.

The pay period you start in only counts from the day you set up, so you don't get credit for a paycheck that's already partly spent.

The **Bills** calendar is where actual dates matter. It starts from your checking balance and adds paychecks on their real dates. It takes out bills on their due dates and goal transfers on paydays, plus purchases logged since you last updated the balance and your daily amount for each day ahead. It warns you if checking dips below the minimum you set in Settings.

## Run it

```bash
python3 -m http.server 8000   # then visit http://localhost:8000
```

## Deploy with GitHub Pages

Push to GitHub, go to **Settings → Pages**, and deploy from `main` and `/ (root)`, or from whatever folder this lives in. On a phone, **Add to Home Screen** installs it. It works offline after the first visit.

Keep the repo **private** if you ever commit backup files. `.gitignore` already excludes `daybook-backup-*.json` and purchase CSVs.

If it's deployed on the same GitHub Pages site as Kite Court, the two don't collide. They store data under different keys (`daybook-v1` and `kitect-household-v2`) and use separate offline caches.

## Project layout

| Path | What it is |
|---|---|
| `src/engine.js` | All the math: paydays, bill dates, safe-to-spend, forecast, goals, payoff. No DOM |
| `src/ui.js` | Pages, editing, storage, backup |
| `src/style.css` | Styles and the eight color palettes |
| `build.py` | Bundles `src/` into `index.html` |
| `tests/engine.test.js` | Calculation tests |
| `sw.js`, `manifest.webmanifest`, `icon.svg` | Offline and installable-app support |

## Make changes

```bash
# edit files in src/, then:
python3 build.py
npm test
```

When you deploy changes, bump `VERSION` in `sw.js` so installed copies pick them up.
