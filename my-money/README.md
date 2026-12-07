# My Money

A personal budget for the phone: what's safe to spend today, where it went, what's due, and what you're building. One static page, no server, no accounts. Data lives in the browser under `localStorage['mymoney-v1']` on each device.

## Tabs

| Tab | What's on it |
|---|---|
| **Today** | Safe to spend today (tap it for the math), money left this pay period vs. an even pace, type-to-add (`23 chipotle`, `200 costco half`, `64 kroger sidney 30`), one-tap regulars, last 14 days, where it went by category (tap one for its limit and purchases), purchases |
| **Pay** | Average paycheck, every paycheck as a bar, where a typical check goes (take-home, taxes, health, pension), all paychecks, pay schedule, usual deductions |
| **Bills** | Everything due in the next 30 days on a timeline with paydays, month calendar with projected checking, bills, cards & loans |
| **Stash** | Net worth over time, pension, cash, investments, goals |
| **+** | Spent, Got paid, or Paid back |
| **⚙︎** | Who pays you back, checking minimum, Night/Day, backup download and restore |

Tap any row to edit it. Tap or drag any chart for exact numbers.

## How the numbers work

- **Safe to spend today**: this pay period's paycheck (the real one once logged, otherwise the average of your paychecks) minus bills (your share), loan payments, investing from checking and goals, all averaged per paycheck. Subtract what you've spent this period, divide by the days to payday, then take off today's spending.
- **Pay frequency** is read from paycheck dates. Amounts vary with overtime, so the average uses every logged check by default.
- **Paid back** (`back`) comes off a purchase or bill: only your share counts.
- **Credit cards** are paid in full: just what's owed and when. No interest math.
- **Pension counts as investing.** Every retirement-group deduction (Pension CI, PERS, PERS back deduction, XTRA CI) is added up from every paycheck: itemized checks use their own amounts; built-in and pasted checks use your usual amounts. The total is recomputed from paychecks each time (`pension()` in `engine.js`), so it can't drift or count a check twice, and it never comes out of safe-to-spend because it's already out of take-home.

## Build, test, deploy

```bash
python3 build.py              # bundle src/ into index.html (reads the version from sw.js)
node tests/engine.test.js     # calculation tests
```

GitHub Pages serves this folder from `main`. Bump `VERSION` in `sw.js` on every deploy so installed copies update. The app works offline: `sw.js` caches the page, icons and fonts.

| Path | What it is |
|---|---|
| `src/engine.js` | All the math. No DOM. `load()` migrates older saved data without dropping fields |
| `src/ui.js` | Screens, sheets, charts, storage, backup |
| `src/style.css` | WVU Blue & Gold with the official accent palette; Fraunces + Bricolage Grotesque |
| `fonts/` | Self-hosted fonts (SIL Open Font License) |
| `tests/engine.test.js` | Calculation tests |
