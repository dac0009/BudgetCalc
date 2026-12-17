# CashOut (fresh start)

A simple money app: money in, money out, and moves between PNC and Ally, by pay period and on a calendar.

- **Pay period**: two weeks, from the Thursday of a payday week to the Wednesday before the next one. Money in, money out, what went to or came from Ally, and what's left after the bills still coming, plus a pie of where the paycheck went. On payday it asks you to enter the paycheck. Tap any line to change or delete it.
- **Calendar**: each day shows what it added to or took from PNC. Paydays are underlined, a dot means a bill. Tap a day to see it or add to it.
- **Charts**: bars for the last 6 pay periods (in, out, to Ally, left over), and a pie of where money went by category for a pay period or a month. Tap a slice's row to see what's in it.
- **Plan**: your pay days (dates only: your pay changes, so each paycheck is entered by hand), the paychecks you entered, bills (with a pie of what each costs a month and whether this month's is paid), and regular transfers and income. A new user sets everything up here, or from the setup card on the first screen.
- **+**: money in, money out, or a move between PNC and Ally. Money out gets a category, guessed from what you type; pick a bill and it marks that bill paid, at the amount you actually paid. Nothing is counted for a paycheck until you enter it.
- **Settings**: categories (add, rename or remove; what was in a removed one moves to Other), optional PNC and Ally balances, pay schedule, sign in, backup.

No build step: `index.html` loads `money.js` (the math), `app.js` (screens) and `sync.js` (sign-in and sync).
Data is saved in the browser under `localStorage['money-v1']`, and synced to the `money_state` table (`supabase/money_state.sql`) with the same sign-in as the old CashOut.
The first time it opens it brings across the old CashOut's paychecks, extra income, purchases, monthly bills, loan payments and monthly investing. The old app's data is only read, never changed.

Test: `node tests/money.test.js`
