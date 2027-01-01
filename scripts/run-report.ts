// Shared runner for scripts/test-*-report.ts.
import { config } from 'dotenv'
import { resolve } from 'path'

export async function runReport(load: () => Promise<{ default: (req: unknown, res: unknown) => unknown }>) {
  // Load .env before the handler module, which reads process.env at import time
  config({ path: resolve(process.cwd(), '.env') })

  const [target, recipient = target, ...extra] = process.argv.slice(2)
  const isEmail = (s?: string) => !!s && /^[^\s@,;]+@[^\s@,;]+$/.test(s)
  if (!isEmail(target) || !isEmail(recipient) || extra.length) {
    console.error('Usage: <script> user@email.com [recipient@email.com]')
    process.exit(1)
  }
  if (!process.env.CRON_SECRET) {
    console.error('CRON_SECRET is not set (see .env.example)')
    process.exit(1)
  }
  process.env.TEST_EMAIL_OVERRIDE = target
  process.env.TEST_TO_EMAIL = recipient

  const { default: handler } = await load()
  await handler(
    { method: 'GET', headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } },
    {
      status: (code: number) => ({
        json(body: unknown) {
          if (code !== 200) process.exitCode = 1
          console.log(`Status: ${code}`, body)
        },
      }),
    },
  )
}
