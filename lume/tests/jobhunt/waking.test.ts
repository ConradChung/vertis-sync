import { describe, expect, it } from 'vitest'
import { TrackerDbError, isWakingBody, isWakingError, isWakingStatus, trackerError } from '@/lib/jobhunt/waking'

const CLOUDFLARE_526 = '<!DOCTYPE html>\n<html lang="en-US"><head><title>db.example.supabase.co | 526: Invalid SSL certificate</title></head><body>Invalid SSL certificate</body></html>'

describe('detecting a waking tracker database', () => {
  it('a 526 with Cloudflare\'s HTML page is waking', () => {
    const err = trackerError('jobs', { error: { message: CLOUDFLARE_526 }, status: 526 })
    expect(err).toBeInstanceOf(TrackerDbError)
    expect(isWakingError(err)).toBe(true)
  })

  it.each([520, 522, 523, 524, 525, 526, 530])('HTTP %i from the host is waking, whatever the body says', (status) => {
    expect(isWakingError(trackerError('people', { error: { message: 'whatever' }, status }))).toBe(true)
    expect(isWakingStatus(status)).toBe(true)
  })

  it('an HTML page where JSON was expected is waking even without a status', () => {
    expect(isWakingError(new Error(`jobhunt jobs: ${CLOUDFLARE_526}`))).toBe(true)
    expect(isWakingError(new Error('jobhunt jobs: <html><body>Bad gateway</body></html>'))).toBe(true)
    expect(isWakingBody("Unexpected token '<', \"<!DOCTYPE \"... is not valid JSON")).toBe(true)
  })

  it('the hibernation host name in the body is waking', () => {
    expect(isWakingError(new Error('jobhunt jobs: failed to reach db.hibernation-pool-us-west-1.supabase.com'))).toBe(true)
  })

  it('a JSON error from a healthy database is a real failure, not waking', () => {
    expect(isWakingError(trackerError('jobs', { error: { message: 'relation "jobs" does not exist' }, status: 404 }))).toBe(false)
    expect(isWakingError(trackerError('jobs', { error: { message: 'permission denied for table jobs' }, status: 401 }))).toBe(false)
    expect(isWakingError(trackerError('jobs', { error: { message: 'boom' }, status: 500 }))).toBe(false)
    expect(isWakingError(trackerError('jobs', { error: { message: 'boom' } }))).toBe(false)
  })

  it('ordinary errors and non-errors are not waking', () => {
    expect(isWakingError(new Error('jobhunt company_settings: timeout'))).toBe(false)
    expect(isWakingError(null)).toBe(false)
    expect(isWakingError('526')).toBe(false)
    expect(isWakingStatus(200)).toBe(false)
    expect(isWakingStatus(519)).toBe(false)
    expect(isWakingStatus(531)).toBe(false)
    expect(isWakingBody('{"message":"ok"}')).toBe(false)
    expect(isWakingBody(undefined)).toBe(false)
  })

  it('keeps a whole HTML page out of the error message', () => {
    expect(trackerError('jobs', { error: { message: 'x'.repeat(5000) }, status: 526 }).message.length).toBeLessThan(400)
  })
})
