# BudgetCalc

Two budgeting web apps. Each is a single static page that works offline and keeps its data in the browser.

| Folder | App |
|---|---|
| [`kite-court-household-plan/`](kite-court-household-plan/) | **Kite Court**: the shared household budget for Dom and Sidney, with who pays what, goals and accounts |
| [`daybook/`](daybook/) | **The Daybook**: a personal, day-to-day budget that shows what's safe to spend today, with bills, a payday calendar, goals and net worth |

With GitHub Pages turned on for this repo (deploy from `main`, `/ (root)`), they're at `…/BudgetCalc/kite-court-household-plan/` and `…/BudgetCalc/daybook/`. They store their data separately, so they won't interfere with each other.

To change one, edit its `src/` files, then run `python3 build.py` and `npm test` in its folder.
