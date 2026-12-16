# CashOut (My Money)

A personal budget for your phone or computer: how much is left until payday, what's due, and what you're building. One static page that works offline. Data saves in the browser under `localStorage['mymoney-v1']`, and signing in syncs it between your devices (Supabase, one private row per account).

## Tabs

| Tab | What's on it |
|---|---|
| **Today** | On payday, a box to enter what landed (that's the pay period's money in), alerts you picked (low balance, bills coming due, payday, over budget, a full savings bucket), money left this pay period (tap it for the math), money in vs. out for this and the last six pay periods, safe to spend today, log a purchase, one-tap regulars, where it went by category, purchases |
| **Bills** | Everything due in the next 30 days with paydays and extra income, a month calendar with projected checking (each day shows its net; tap one for what you earned, spent, paid and invested, and add to it), bills (including ones that change month to month), credit cards with a Paid button, and loans |
| **Income** | Average paycheck, an average month (take-home, bills, loans, investing, real spending, left over), extra income, every paycheck, where a check goes, pay schedule, usual taxes and pension |
| **Stash** | Net worth, where your money sits, pension, cash accounts (Ally Savings can be split into buckets), and each investment with its own graph |
| **Settings** | Sign in, theme (Old Gold, Gold & Blue, or match the device), alerts, checking minimum, backup download and restore |
| **+** | Purchase, Extra income (from who, how much, what for), or Paycheck |

On a computer the tabs move to a sidebar and cards sit in two columns.

Tap any row to edit it. Tap or drag any chart for exact numbers.

## How the numbers work

- **Left this pay period**: the paycheck you entered for this pay period minus the bills (your share), loan payments, investing from checking and goal transfers that fall due before the next payday, plus any extra income, minus what you've spent. No averages: until you enter the paycheck it shows a dash and asks for it. **Month** works the same way with the paychecks entered that month and what's due in it. **Safe to spend today** divides what's left by the days to payday, then takes off today's spending.
- **Pay frequency** is read from paycheck dates. Amounts vary with overtime, so the average uses every logged check by default.
- **No more "paid back".** Money someone gives you is extra income. Older paid-back amounts on purchases became extra income from that person on the same day; a bill someone paid part of keeps just your share. Money left doesn't change.
- **Money in vs. out** for each pay period counts only what really happened: the paycheck you entered, extra income, and bills, loans, investing, goals and purchases on or before today. Nothing is estimated, and later paydays show on the calendar with no amount until you enter it.
- **One paycheck per payday.** Entering a paycheck for a payday that already has one replaces it, and a paycheck saved twice (same date and amount) is counted once.
- **This pay period counts in full** once its paycheck is logged, even on a device where you just started using the app.
- **Credit cards** are paid in full: just what you owe now and when it's due. **Paid** sets the card to $0 and takes that amount out of the account you pick (PNC Reserve unless you pick another; it remembers your last pick; Ally buckets can be picked too). Undo puts both back. No interest math.
- **Cash accounts**: PNC Checking, PNC Reserve, PNC Savings and Ally Savings. Older "Checking" and "Savings" become PNC Checking and PNC Savings. Ally Savings can be split into **buckets** (name, amount, optional target), separate from Goals; once it has buckets, its balance is what they add up to.
- **Investments** keep a balance history: adding one, setting its balance, or **+ Add** (money you put in, on any date) adds a point. The graph adds up every account (not the pension) on each of those days.
- **Extra income** (side work, gifts, refunds) lands in the pay period it arrives in. It doesn't change your paychecks or their average.
- **Deductions are two lines: Taxes and Pension.** Taxes covers everything that isn't pension (federal, state, FICA, health). Older itemized data is folded into these two on load, keeping each check's totals.
- **Pension counts as investing.** The Pension deduction is added up from every paycheck: itemized checks use their own amounts; built-in and pasted checks use your usual amount. The total is recomputed from paychecks each time (`pension()` in `engine.js`), so it can't drift or count a check twice, and it never comes out of safe-to-spend because it's already out of take-home.

- **Investments** are either balance-only (crypto, Robinhood: update the balance or + Add money whenever; no schedule, no estimate) or paid into on a schedule ("I put money in on a schedule"). **Scheduled contributions** (with "add automatically" on) are added to the balance on their dates, like the pension each payday; payroll ones land on paydays. The dashed line projects 12 months with contributions and the account's expected growth (6% unless you change it).

## Build, test, deploy

```bash
python3 build.py              # bundle src/ into index.html (reads the version from sw.js)
node tests/engine.test.js     # calculation tests
```

GitHub Pages serves this folder from `main`. Bump `VERSION` in `sw.js` on every deploy so installed copies update. The app works offline: `sw.js` caches the page and icons.

| Path | What it is |
|---|---|
| `src/engine.js` | All the math. No DOM. `load()` migrates older saved data without dropping fields |
| `src/ui.js` | Screens, sheets, charts, storage, backup |
| `src/sync.js` | Sign in and sync between devices |
| `supabase/mymoney_state.sql` | The sync table and its row-level security |
| `src/style.css` | Two themes (light and dark) as CSS variables |
| `tests/engine.test.js` | Calculation tests |
