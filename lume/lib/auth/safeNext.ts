const MAX_NEXT = 200

/**
 * A safe landing path from the `next` parameter, or null. It must be a
 * same-origin relative path: one leading "/", no "//" or "/\\" start, no
 * backslash, "@", scheme colon (in the path part), control character or
 * newline, and at most 200 characters.
 */
export function safeNext(raw: string | null): string | null {
  if (!raw || raw.length > MAX_NEXT) return null
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return null
  // Control characters (including newlines), backslashes and "@" never appear in a landing path.
  if (/[\u0000-\u001f\u007f\\@]/.test(raw)) return null
  // A scheme-like colon in the path part (before any query or fragment).
  if (raw.split(/[?#]/, 1)[0].includes(':')) return null
  return raw
}
