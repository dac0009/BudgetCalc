# BudgetCalc

Two budgeting web apps. Each is a single static page that works offline and keeps its data in the browser.

| Folder | App |
|---|---|
| [`kite-court-household-plan/`](kite-court-household-plan/) | **Kite Court**: the shared household budget for Dom and Sidney, with who pays what, goals and accounts |
| [`my-money/`](my-money/) | **My Money**: a personal budget. Log purchases and extra income, see what's left this pay period, spending by category, and bills, debt and investing on a calendar |

With GitHub Pages turned on for this repo (deploy from `main`, `/ (root)`), they're at `…/BudgetCalc/kite-court-household-plan/` and `…/BudgetCalc/my-money/`. They store their data separately, so they won't interfere with each other.

To change one, edit its `src/` files, then run `python3 build.py` and `npm test` in its folder.
