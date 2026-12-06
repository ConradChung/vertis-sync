import { buildCompanies, type TrackerJob, type TrackerPerson } from '@/lib/jobhunt/model'

let n = 0
export function job(o: Partial<TrackerJob> = {}): TrackerJob {
  n += 1
  return {
    id: n, company_key: `co${n}`, company: `Co ${n}`, title: 'GTM Engineer', link: `https://x.test/${n}`, fit_tier: 1, status: 'new',
    company_website: null, company_linkedin: null, company_employees: 50, company_size: null, posted_at: '2026-11-20', liveness: 'live', section: 'main',
    location: 'New York, NY', notes: null, classify_cost: '0.01', classify_reason: 'Builds outbound systems', classify_title_only: null, classify_method: null,
    created_at: '2026-11-22T10:00:00Z', status_changed_at: null, updated_at: '2026-11-22T10:00:00Z',
    category: 'gtm_eng', category_confidence: 'high', seniority: 'entry', work_mode: 'onsite', work_locations: ['New York, NY'], start_requirement: 'flexible', start_date: null,
    company_city: null, closing_required: null, industries: null, ...o,
  }
}
export function person(companyKey: string, o: Partial<TrackerPerson> = {}): TrackerPerson {
  n += 1
  return { id: n, company_key: companyKey, full_name: `Person ${n}`, title: 'Recruiter', linkedin_url: `https://linkedin.com/in/p${n}`, branch: 'recruiting', rank: 1, is_ucla: false, in_blockchain_ucla: false, outreach_status: 'none', last_contacted_at: null, draft_cost_usd: null, updated_at: null, ...o }
}

/** Seven companies: T1 x2 (one with referrals + people, one mid-level), T2, T3, two blocked (engineer, staffing), one dead-only. */
export function fixtureCompanies() {
  const jobs = [
    job({ company_key: 'a', company: 'Alpha', title: 'GTM Engineer', section: 'main', company_employees: 12 }),
    job({ company_key: 'a', company: 'Alpha', title: 'Growth Engineer', category: 'growth_eng_product', section: 'referrals' }),
    job({ company_key: 'b', company: 'Beta', title: 'GTM Engineer II', seniority: 'mid', section: 'referrals', company_employees: 500 }),
    job({ company_key: 'c', company: 'Gamma', title: 'SDR', category: 'sdr', company_employees: 60, status: 'applied' }),
    job({ company_key: 'd', company: 'Delta', title: 'RevOps Analyst', category: 'revops', company_employees: null, company_size: '51-200 employees', status: 'interviewing' }),
    job({ company_key: 'e', company: 'Epsilon', title: 'Backend Engineer', category: 'engineering', company_employees: 20 }),
    job({ company_key: 'f', company: 'Robert Half', title: 'GTM Engineer', status: 'not_fit' }),
    job({ company_key: 'g', company: 'Zeta', title: 'GTM Engineer', liveness: 'dead', company_employees: 5 }),
  ]
  const people = [
    person('a', { full_name: 'Ada Lovelace', outreach_status: 'approved' }),
    person('a', { full_name: 'Grace Hopper', branch: 'alumni', outreach_status: 'sent', last_contacted_at: '2026-12-01T20:00:00Z' }),
    person('c', { outreach_status: 'approved' }),
    person('e'),
  ]
  return { jobs, people, companies: buildCompanies(jobs, people) }
}
