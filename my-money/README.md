# My Money

A personal budget for your phone or computer: how much is left until payday, where it went, what's due, and what you're building. One static page, no server, no accounts. Data lives in the browser under `localStorage['mymoney-v1']` on each device.

## Tabs

| Tab | What's on it |
|---|---|
| **Overview** | Net worth; where your money is (each account, Ally bucket, investment, pension); what you owe (cards and loans, payoff date); an average month: take-home, extra income, bills, loans, investing, real spending, left over |
| **Today** | Money left this pay period (tap it for the math), how much is spent, per day left and safe to spend today, spending vs. an even pace to payday, log a purchase (what, amount, category, date), one-tap regulars, where it went by category, purchases |
| **Income** | Average paycheck, extra income, every paycheck as a bar, where a typical check goes (take-home, taxes, pension), all paychecks, pay schedule, usual taxes and pension |
| **Bills** | Everything due in the next 30 days on a timeline with paydays and extra income, month calendar with projected checking, bills, credit cards (what you owe now, with a Paid button) and loans |
| **Stash** | Net worth, cash (PNC Checking, PNC Reserve, PNC Savings, Ally Savings with buckets), pension, total investments, and a card with its own graph for each investment |
| **Goals** | Pick a kind (vacation, home, wedding ring, wedding, computer, car, emergency fund, custom); each goal can follow an Ally bucket; realistic dates from your real numbers |
| **Settings** | Theme (Midnight, Graphite, Navy & Gold, Porcelain, Sand, Mono, or match the device), checking minimum, backup download and restore |
| **+** | Purchase, Extra income (from who, how much, what for), or Paycheck |

On a computer the tabs move to a sidebar and cards sit in two columns.

Tap any row to edit it. Tap or drag any chart for exact numbers.

## How the numbers work

- **Left this pay period**: this pay period's paycheck (the real one once logged, otherwise the average of your paychecks) minus bills (your share), loan payments, investing from checking and goals, all averaged per paycheck. Add any extra income logged this period and subtract what you've spent. **Safe to spend today** divides that by the days to payday, then takes off today's spending.
- **Pay frequency** is read from paycheck dates. Amounts vary with overtime, so the average uses every logged check by default.
- **No more "paid back".** Money someone gives you is extra income. Older paid-back amounts on purchases became extra income from that person on the same day; a bill someone paid part of keeps just your share. Money left doesn't change.
- **This pay period counts in full** once its paycheck is logged, even on a device where you just started using the app.
- **Credit cards** are paid in full: just what you owe now and when it's due. **Paid** sets the card to $0 and takes that amount out of the account you pick (PNC Reserve unless you pick another; it remembers your last pick; Ally buckets can be picked too). Undo puts both back. No interest math.
- **Cash accounts**: PNC Checking, PNC Reserve, PNC Savings and Ally Savings. Older "Checking" and "Savings" become PNC Checking and PNC Savings. Ally Savings can be split into **buckets** (name, amount, optional target), separate from Goals; once it has buckets, its balance is what they add up to.
- **Investments** keep a balance history: adding one, setting its balance, or **+ Add** (money you put in, on any date) adds a point. The graph adds up every account (not the pension) on each of those days.
- **Extra income** (side work, gifts, refunds) lands in the pay period it arrives in. It doesn't change your paychecks or their average.
- **Deductions are two lines: Taxes and Pension.** Taxes covers everything that isn't pension (federal, state, FICA, health). Older itemized data is folded into these two on load, keeping each check's totals.
- **Pension counts as investing.** The Pension deduction is added up from every paycheck: itemized checks use their own amounts; built-in and pasted checks use your usual amount. The total is recomputed from paychecks each time (`pension()` in `engine.js`), so it can't drift or count a check twice, and it never comes out of safe-to-spend because it's already out of take-home.

- **Goals plan** uses what's left each paycheck: average paycheck − bills − loans − investing − fixed goal amounts − your real average spending (purchases over the last 90 days) + average extra income. A share of that (50/75/100%, set on Goals) goes to goals in your order: #1 until done, then #2. A goal with a fixed amount each paycheck gets that instead. With a target date you see what it needs per paycheck and whether that fits.
- **Investment contributions** (with "add automatically" on) are added to the balance on their dates, like the pension each payday; payroll ones land on paydays. The dashed line projects 12 months with contributions and the account's expected growth (6% unless you change it).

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
| `src/style.css` | Six themes as CSS variables; the phone's own system font (SF Pro on iPhone) |
| `tests/engine.test.js` | Calculation tests |
