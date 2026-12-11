import { loadDataset } from '@/lib/jobhunt/load'
import { companyDetail, type PersonWithDraft } from '@/lib/jobhunt/rows'
import { requireOwner } from '@/lib/auth/guards'
import { attempt, json, trackerClient, serverError } from '@/lib/jobhunt/route'
import { PERSON_DETAIL_COLUMNS } from '@/lib/jobhunt/people'
import { trackerError } from '@/lib/jobhunt/waking'

/** GET /api/jobhunt/companies/[key]: every role, the people (with drafted notes) and the owner's notes. Never emails or phones. */
export async function GET(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const guard = await requireOwner(req)
  if (!guard.ok) return guard.response
  const auth = trackerClient()
  if (!auth.ok) return auth.response
  const key = (await params).key
  if (!key || key.length > 200) return json({ error: 'not_found' }, 404)
  try {
    return await attempt(async () => {
      const { companies } = await loadDataset(auth.db)
      const company = companies.find((c) => c.key === key)
      if (!company) return json({ error: 'not_found' }, 404)
      const res = await auth.db.from('people').select(PERSON_DETAIL_COLUMNS).eq('company_key', key)
      if (res.error) throw trackerError('people', res)
      return json(companyDetail(company, (res.data ?? []) as unknown as PersonWithDraft[]))
    })
  } catch (e) {
    return serverError('company', e)
  }
}
