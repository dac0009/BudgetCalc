# Kite Court ledger

Household budget and planner for Dom and Sidney. One static page, no server.

- **Together / Dom / Sidney** switch on every page; type what each person pays for anything
- **Your own categories**: rename, recolor, add, delete, and set what each one counts as (spending, loan payment, savings, investing)
- **Paychecks** log: record each real paycheck and compare it with the budget month by month
- **Goals** with jars, **What if** scenarios, a monthly **plan** for goals and debts
- **Password lock** (Settings): encrypts the saved data in the browser with AES-256 (key from PBKDF2, 310,000 rounds)

## Privacy

The code in this repo is public, but it contains no financial data. Your numbers live only in the browser you type them into. With a password on, they're stored encrypted and the page opens to a lock screen. If you forget the password, the data can't be recovered — keep a backup (Settings → Download backup).

## Deploy

Settings → Pages → Deploy from branch → `main` / root. The site URL then works on phone and desktop and can be added to the home screen.

## Edit

Change files in `src/`, then run `python3 build.py pwa index.html` and `npm test`.
