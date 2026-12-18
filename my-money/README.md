# CashOut

A simple money app: money in and money out across PNC Checking, PNC Savings, PNC Reserve and Ally, by pay period, on a calendar, and as balances you update over time.

- **Pay period**: Thursday of a payday week to the Wednesday before the next payday. What's left after bills (including bills still to pay), money in and money out, the paycheck drawn as a banknote cut into where it went, and every entry. Arrows go to earlier and later pay periods.
- **Calendar**: each day shows your total cash across all four accounts at the end of the day (days ahead count bills still to pay). Bills are dots in each bill's own colour. Tap a day to see it or add to it.
- **Accounts**: total cash with a line since your first balance, and each account with its balance, when you last updated it, what's changed since, and a sparkline. Tap one to type in what it has now; every update is kept with the change from the one before.
- **Charts**: what you saved (or overspent) each pay period, with the average and total; and where money went by category, for a pay period or a month, as stacks of coins.
- **Plan**: pay schedule, the paychecks you entered, and bills. A bill counts on its due day until you mark it paid; paying early pays the next one. A bill whose amount changes (water, PSE&G) plans on the average of the last 3 you paid.
- **+**: money in or money out, with an account. Money out gets a category, guessed from what you type; pick a bill and choose which month it pays.
- **Settings** (gear): pay schedule, categories, sign in, backup.

No build step: `index.html` loads `money.js` (the math), `app.js` (screens) and `sync.js` (sign-in and sync).
Data is saved in the browser under `localStorage['money-v1']` and synced to the `money_state` table (`supabase/money_state.sql`) with the same sign-in as the old CashOut.
Older saved data still loads: `pnc` entries count as PNC Checking, an old PNC or Ally balance becomes that account's first update, and old transfers are kept but no longer counted.

Test: `node tests/money.test.js`
