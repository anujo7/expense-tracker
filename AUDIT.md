What this repo does: Expense Tracker records spending, budgets and shared bills. It also answers questions, sends reports and serves an iPhone shortcut and widget. I assumed one household or a small group of friends, with occasional simultaneous payments and several thousand expenses a year.

## Must fix

1. **A widget credential was in Git** (scripts/expense-widget.js:5, api/widget-data.ts:32–55)
   - **What this is:** The phone uses a secret to read spending totals.
   - **Problem:** The tracked script contained a secret and personal email. A holder of the secret could select a different account.
   - **Fix:** Replaced both values with placeholders, bound the account on the server and disabled shared caching. Rotate WIDGET_SECRET in Vercel and Scriptable. Use WIDGET_EMAIL if it differs from QUICK_ADD_EMAIL.
   - **If we skip it:** The old secret remains in Git history and could still work against the deployed app.

2. **Report routes accepted anonymous requests** (api/utils/report.js:15–65)
   - **What this is:** Three scheduled jobs email spending reports.
   - **Problem:** An unauthenticated request could start deliveries and return per-user results.
   - **Fix:** Added a shared secret check, aggregate responses and a single-account requirement for redirected tests. Set CRON_SECRET in production before deploying.
   - **If we skip it:** The old deployment can still trigger unwanted mail. The new code rejects every scheduled run without the secret.

3. **Split balances and expenses can diverge** (src/hooks/useSplitBills.ts:100–175)
   - **What this is:** A settlement updates a bill, then adds or corrects an expense.
   - **Problem:** Closing the app between those writes leaves the bill paid and the budget unchanged. An error toast cannot recover an interrupted write.
   - **Fix:** Still open. Move both changes into one database transaction and check that a forced expense failure rolls back the payment. Test against a staging database before changing the live payment function.
   - **If we skip it:** Manually reconcile missing expenses. Repeating the settlement can record a second payment.

4. **Failed reads looked like zero spending** (api/utils/report.js:7–14, api/widget-data.ts:103, src/pages/ChatPage.tsx:17–24)
   - **What this is:** Financial summaries depend on several database reads.
   - **Problem:** A failed expense query could produce a zero total or an incorrect AI answer.
   - **Fix:** Reports skip failed reads, the widget returns an error and affected pages offer reload. Removed stale split data from the initial chat calculation.
   - **If we skip it:** A user could see money left that was already spent.

5. **Date boundaries dropped spending** (src/pages/ExpensesPage.tsx:18–21, src/pages/DashboardPage.tsx:51–61)
   - **What this is:** Date filters and weekly cards select expenses by calendar date.
   - **Problem:** A UTC start excluded 00:00–05:29 in India. A week crossing the first of the month lost the previous month’s days.
   - **Fix:** Use local midnight and include both loaded months in weekly totals. Bill and settlement dates also use local dates.
   - **If we skip it:** The same payment can appear in one view and disappear in another.

6. **Private data was retained or sent unnecessarily** (vite.config.ts, src/main.tsx:6, src/utils/chat.ts:101–145)
   - **What this is:** The installed app cached Supabase responses and chat sent raw financial context.
   - **Problem:** Private data stayed in browser storage after logout. Asking about totals shared unrelated notes and names.
   - **Fix:** Removed API caching, clean up the old cache and calculate starters locally. Sharing notes, names and bill titles is opt-in. Custom prompts and categories can still contain private information.
   - **If we skip it:** Private details reach the provider even for a simple sum.

7. **Incomplete summaries** (src/hooks/useExpenses.ts:20–46, src/pages/SummaryPage.tsx:54–83)
   - **What this is:** Charts and exports use the expense query.
   - **Problem:** One response can stop at the database row limit. A ₹100 expense without a category was in the total but missing from the breakdown.
   - **Fix:** Page the client query in stable order, ignore stale responses and group unclassified spending. The report and widget queries still assume a month fits the server row limit.
   - **If we skip it:** Large histories are understated and breakdowns fail to add up.

## Should fix

8. **Heavy login decorations** (src/components/auth/AuthForm.tsx, former src/components/ui/hero-ascii-one.tsx)
   - **What this is:** The login page loaded a remote animation and repeatedly scanned its elements.
   - **Problem:** The scan ran ten times a second while a user entered a password. A separate 313-line hero had no callers.
   - **Fix:** Removed the third-party script, timers and unused hero. Kept the sign-in, registration and recovery form.
   - **If we skip it:** The login page runs unnecessary third-party code and ongoing background work.

9. **Repeated reads and large icon bundle** (src/hooks/useExpenses.ts:68, src/utils/constants.ts:1)
   - **What this is:** List and edit controls need only write actions. The picker offers a finite set of icons.
   - **Problem:** Each editor subscribed to the entire history. A dynamic icon lookup bundled the whole library.
   - **Fix:** Separated writes from reads, imported only picker and seeded icons, and replaced obsolete router v5 types with the installed router’s own types. Unknown icons use a tag.
   - **If we skip it:** Extra reads repeat after every change and users download hundreds of unnecessary kilobytes.

10. **Scheduled reports have a time ceiling** (api/utils/report.js:48–68, vercel.json)
   - **What this is:** The job processes recipients one by one within 60 seconds.
   - **Problem:** Five slow AI calls at 12 seconds each consume the entire allowance before email delivery.
   - **Fix:** Still open. Measure actual duration before expanding beyond friends and family. Split delivery into retryable batches when needed.
   - **If we skip it:** Later recipients may miss reports during provider delays.

11. **Lint and integration coverage** (src/hooks, src/components, scripts)
   - **What this is:** The build and offline tests pass. Lint still reports ten existing React issues.
   - **Problem:** Several forms reset state in effects. A late category response can replace an in-progress expense draft.
   - **Fix:** Still open. Initialize drafts on open and test editing while categories load. Separate the auth hook from the component for fast refresh.
   - **If we skip it:** Drafts can reset and lint remains red.

Verdict: Rotate the widget secret and configure report auth before release. Make settlement and expense writes atomic next.

Lean: -313 lines, -1 direct development dependency removed from the unused hero and obsolete router types alone. The redesigned login and shared report code remove additional duplication.

Not checked: Live Supabase policies and migrations, actual email delivery, OpenRouter responses, a signed-in iPhone session and production configuration. The review sampled secondary forms, report templates and tests. It excluded generated files, dependencies and bundled tool catalogs. No live load test was run.
