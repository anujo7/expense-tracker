/**
 * Sends one REAL monthly report email for one user.
 * Usage: npx tsx scripts/test-monthly-report.ts user@email.com [recipient@email.com]
 * Needs CRON_SECRET (and the Supabase / email vars) in .env.
 */
import { runReport } from './run-report'

await runReport(() => import('../api/monthly-report'))
