# Budget Tracker

A minimal Vue 3 budget calculator. Enter monthly take-home pay, necessary expenses, monthly subscriptions, annual subscription pots, spending allowances, and investments. Every entry shows the salary remaining after that allocation. Entries can be added, renamed, and removed.

Subscriptions share one section: annual first, then monthly, with separate running balances. Each entry shows remaining salary. Each section footer shows that section's own total and the salary remaining after it. The overview combines annual monthly contributions and monthly charges into one subscriptions total.

Enter a **Payday (day of month)** from 1 to 31 beside take-home pay. This day applies to every planned month. Short months use their last day, then return to the original day (31 January → 28 February → 31 March). Recommendations start from the first day of the selected calendar month. Weekends and bank holidays are not adjusted.

Each annual entry has an editable monthly amount that controls the budget and its pot transfer. Optional annual cost, savings, and due date inputs are inside a collapsed **Recommendation** section. The recommendation divides the shortfall by paydays from the planning date through the bill's due date, inclusive, and rounds up to the nearest penny. For example, from 7 December a £120 bill due on 20 March suggests £30 over four paydays on the 15th, or £40 over three paydays on the 25th. This assumes salary is available for bills due on payday. If no payday remains before the bill, the recommendation is the full shortfall now. Missing payday prevents a recommendation but does not prevent manual budgeting. **Use recommendation** copies the suggestion into the monthly amount; changing payday or bill details never overwrites your choice.

Existing pot savings do not count as income or as a new allocation. Amounts use integer pennies; invalid chosen amounts are excluded and flagged. A missing recommendation does not prevent a manual allocation. Blank monthly amounts count as zero.

## Monthly overview

Use **Monthly overview** to choose 0–60 months ahead of your starting month. The starting month is included. Click a month card to edit that month's regular calculator, or switch saved months using the month selector. Cards show pay date, income, payments, remaining salary, and annual savings at the start of the month.

New months copy the previous month's salary, expenses, categories, investments, and chosen annual monthly amounts. A blank annual monthly amount uses the new month's recommendation if available; an explicit zero stays zero. Already-created months keep their own payments when another month is edited. Shortening the overview only hides months; extending it again restores their edits.

Annual savings carry forward as opening savings plus that month's chosen allocation. Once those savings reach or exceed the annual cost, the bill is hidden from subsequent calculators and stops taking an allocation. Its balance stays in the saved plan. Editing an earlier contribution updates inherited savings and funded status in later months. Editing a later month's saved amount sets an explicit opening balance for that month, which then carries forward. This is a projection: bill withdrawals and next-year renewals are not simulated automatically.

## Saving

Edits automatically save to this browser's localStorage and restore on refresh or reopening the app. This includes all monthly budgets, payday day, every expense, annual savings and dates, categories and assignments, the selected month, overview range, and selected page. Unfinished inputs are saved too. The footer reports whether saving succeeded. Older single-budget saves migrate into their original calendar month, and their old payday date becomes its day of the month. An absent payday stays blank.

Saved annual entries from before manual amounts were introduced start with their previous calculated contribution. New entries start blank. Manual choices, including zero and blank, are preserved on reload.

Storage is specific to this browser and site address (including the port); it does not sync between devices. Clearing site data removes the saved budget. Private browsing may clear it when the private session ends. The app uses localStorage rather than cookies for capacity and does not send the saved budget to a server.

If storage is blocked or full, the calculator still works and reports that changes are not saved. Unreadable or unsupported saved data is left untouched on startup; the next edit begins a new save.

## Categories and Monzo pot planning

Monthly subscriptions use shared categories. Create and assign a category on a monthly subscription, or manage categories on the **Categories & pots** page. Renaming keeps assignments; removing a category moves its monthly subscriptions to **Uncategorized** without deleting any expenses. Each annual subscription automatically gets its own pot named after the subscription, with no category selector. Renaming or removing the annual subscription updates its pot automatically. Older saved annual category assignments are ignored; bill amounts, savings, and due dates are preserved. Switching pages preserves your current inputs.

Each monthly category shows its expenses and total monthly charges. Each annual pot shows its bill details, recommendation when available, and chosen monthly contribution. The total transfer includes both types of pot and uses your chosen amounts. The planned balance after transfer is valid existing savings plus that transfer, before any bills are paid. Invalid chosen amounts are excluded. Annual savings are reserved per bill; excess savings for one bill do not automatically fund another.

This is a manual planning reference for setting up Monzo pots; it does not connect to Monzo. The category page covers subscriptions, while other budget sections remain in the calculator.

## Run locally

Use Node.js 22.12+ (or Node.js 20.19+).

```sh
npm install
npm run dev
```

Open the local URL printed by Vite.

## Production build

```sh
npm run build
npm run preview
```

Run calculation tests with `npm test`. The screen is in `src/App.vue`, reusable input sections in `src/components`, calculation logic in `src/budget.js`, and styling in `src/style.css`.
