import { loadDataset } from '@/lib/jobhunt/load'
import { requireOwner } from '@/lib/auth/guards'
import { attempt, json, trackerClient, serverError } from '@/lib/jobhunt/route'
import { buildSummary, countNotes, exaSpend } from '@/lib/jobhunt/summary'

/** GET /api/jobhunt/summary: the six progress stats with 56-day series, spend, and when the tracker last changed. */
export async function GET(req: Request) {
  const guard = await requireOwner(req)
  if (!guard.ok) return guard.response
  const auth = trackerClient()
  if (!auth.ok) return auth.response
  try {
    const body = await attempt(async () => {
      const data = await loadDataset(auth.db)
      const [notes, exa] = await Promise.all([countNotes(auth.db), exaSpend(auth.db, new Set(data.companies.map((c) => c.key)))])
      return buildSummary(data, { ...notes, exa })
    })
    return json(body)
  } catch (e) {
    return serverError('summary', e)
  }
}
