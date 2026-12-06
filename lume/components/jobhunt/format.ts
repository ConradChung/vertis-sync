const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "Nov 30" for a YYYY-MM-DD date (with the year when it is not this one); null stays null. */
export function postedLabel(iso: string | null, now: Date = new Date()): string | null {
  const m = iso ? /^(\d{4})-(\d{2})-(\d{2})/.exec(iso) : null
  if (!m) return null
  const mon = MONTHS[Number(m[2]) - 1]
  if (!mon) return null
  const base = `${mon} ${Number(m[3])}`
  return Number(m[1]) === now.getFullYear() ? base : `${base}, ${m[1]}`
}

/** Only http(s) links are ever rendered as links: posting and company URLs are third-party data. */
export const isHttp = (u: string | null | undefined): u is string => !!u && /^https?:\/\//i.test(u)

export const usd = (n: number) => `$${n.toFixed(2)}`
