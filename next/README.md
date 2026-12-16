# CashOut (fresh start)

A simple money app: money in, money out, and moves between PNC and Ally, by pay period and on a calendar.

- **Pay period**: payday (Thursday) to the day before the next one. Money in, money out, what went to or came from Ally, and what's left after the bills still coming. On payday it asks for the paycheck.
- **Calendar**: each day shows what it added to or took from PNC. Thursdays are underlined, a dot means a bill. Tap a day to see it or add to it.
- **Bills**: bills and monthly transfers (like the $200 to Ally). Each counts on its day every month. On the calendar you can change one month's amount or skip it.
- **+**: money in, money out, or a move between PNC and Ally. Tap anything to change or delete it.
- **Settings**: payday, optional PNC and Ally balances, sign in, backup.

No build step: `index.html` loads `money.js` (the math), `app.js` (screens) and `sync.js` (sign-in and sync).
Data is saved in the browser under `localStorage['money-v1']`, and synced to the `money_state` table (`supabase/money_state.sql`) with the same sign-in as the old CashOut.
The first time it opens it brings across the old CashOut's paychecks, extra income, purchases, monthly bills, loan payments and monthly investing. The old app's data is only read, never changed.

Test: `node tests/money.test.js`
