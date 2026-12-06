# My Money

A personal budget: log what you spend and see what's safe to spend today. Bills, debt and investing each have their own page, and everything that hits your checking account shows on a calendar.

It's one static web page with no backend. Data is saved in the browser on each device.

**Sync between devices (optional):** in Settings, paste a GitHub key (classic token with only the `gist` scope) and choose a passphrase. Data is encrypted on the device with a key made from the passphrase (PBKDF2 → AES-GCM) and saved as a secret gist on your GitHub, so GitHub only stores scrambled text. Use the same key and passphrase on each device. Edits sync a few seconds after you make them and whenever the app is reopened; the newest change wins. Browsing pages never counts as a change. If you forget the passphrase the synced copy can't be opened, but each device keeps its own data.

## Pages

| Page | What it's for |
|---|---|
| **Spending** | Safe to spend today, add a purchase (with anything someone paid you back), spending by category (with optional monthly limits), the last 14 days, every purchase |
| **Income** | Log each paycheck (overtime and all), optionally with gross pay and deductions. It works out your average, how often you're paid, your next paycheck, and where your gross pay goes (taxes, health insurance, retirement). Your list of deductions is editable |
| **Calendar** | A month view of paydays, bills, debt payments and investing, plus what you spent each day. Tap a day for details and your projected checking balance |
| **Bills** | Rent, utilities, phone, insurance, subscriptions |
| **Debt** | Credit cards: what you owe now and when it's due (paid in full, no interest). Loans: what you owe, rate, payment, payoff date, interest left |
| **Investing** | 401(k), IRA, brokerage, HSA, crypto: balances and contributions. Tick "taken out of my paycheck" for payroll deductions like a 401(k) |
| **Goals** | Savings targets with dates and an amount per paycheck |
| **Accounts** | Checking and savings, net worth (cash + investments − debt) and how it changes over time |
| **Settings** (gear) | The minimum to keep in checking, day or night, backup, start over |

**Add purchase** is at the top of every page.

## How "safe to spend today" works

1. Your paycheck for this pay period, minus bills, debt payments, investing from checking and goals (all averaged per paycheck), is what you have to spend until the next one. If you've logged this period's paycheck, its real amount is used; otherwise, and for paychecks still to come, it uses the average of your recent paychecks (the last 6 by default).
   How often you're paid is worked out from the paycheck dates (you need two), or you can choose it on the Income page.
2. Subtract what you've logged this pay period, and divide what's left by the days until payday (today included).
3. What you log today comes straight off today's number.

Investments taken out of your paycheck before payday (a 401(k), say) are already out of your take-home pay, so they don't come out again.

The **Calendar** is where real dates matter. It starts from your checking balance and adds paychecks on their real dates. It takes out each bill, debt payment and contribution on its date, plus purchases logged since you last updated the balance and your daily amount for each day ahead. It marks any day checking would fall below your minimum.

## Run, test, deploy

```bash
python3 -m http.server 8000   # run locally, then visit http://localhost:8000
python3 build.py              # after editing src/, regenerate index.html
npm test                      # calculation tests
```

GitHub Pages serves it from this folder. When you deploy changes, bump `VERSION` in `sw.js` so installed copies pick them up.

Data saved by the earlier version (the Daybook) loads automatically: debts and investment accounts are split out onto their own pages.

| Path | What it is |
|---|---|
| `src/engine.js` | All the math: pay periods, schedules, safe-to-spend, calendar, forecast, goals, payoff. No DOM |
| `src/ui.js` | Pages, editing, storage, backup |
| `src/sync.js` | Encrypted sync through a secret GitHub gist |
| `src/style.css` | Styles and the eight color palettes |
| `build.py` | Bundles `src/` into `index.html` |
| `tests/engine.test.js` | Calculation tests |
| `sw.js`, `manifest.webmanifest`, `*.png` | Offline support and app icons |
