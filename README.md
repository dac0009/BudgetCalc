# BudgetCalc

**CashOut** (in [`my-money/`](my-money/)): money in, money out, and moves between PNC and Ally, by pay period (Thursday to Wednesday) and on a calendar, with bills and payday transfers that repeat. Entered by hand. See [`my-money/README.md`](my-money/README.md).

It's a static page with no build step that works offline. Data saves in the browser, and signing in keeps your phone and computer in sync (Supabase table `money_state`).

GitHub Pages serves `main` from the repo root, so it's at `…/BudgetCalc/my-money/`.

The old CashOut is kept, unchanged apart from its name on the home screen, in [`cashout-old/`](cashout-old/) at `…/BudgetCalc/cashout-old/`. Its saved data and its sync table (`mymoney_state`) are left as they were; the new app reads them once to bring your data across.
