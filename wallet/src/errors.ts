// Chain errors, cleaned up.
//
// Cosmos SDK broadcast failures arrive as a numeric code plus a dense rawLog
// ("failed to execute message; message index: 0: ...; insufficient funds: ..."),
// and network failures arrive as fetch/TypeError noise. Neither is something to
// put in front of a person. This maps the ones a sender actually hits to a plain
// sentence, and otherwise trims the original to something readable instead of
// dumping a 500-character log.

const PATTERNS: { match: (s: string, code?: number) => boolean; text: string }[] = [
  { match: (s) => s.includes('insufficient funds'), text: 'Not enough balance to cover that amount.' },
  {
    match: (s) => s.includes('insufficient fee') || s.includes('insufficient fees'),
    text: 'The network fee came out too low — send again to re-estimate it.',
  },
  {
    match: (s, c) => c === 32 || s.includes('account sequence mismatch'),
    text: 'Account is out of sync (sequence mismatch). Refresh and send again.',
  },
  {
    match: (s, c) => c === 11 || s.includes('out of gas'),
    text: 'The transaction ran out of gas. Re-estimate and resend.',
  },
  {
    match: (s, c) => c === 19 || s.includes('tx already exists') || s.includes('already in mempool'),
    text: 'This transaction is already pending on the network.',
  },
  {
    match: (s) => s.includes('signature verification failed') || s.includes('unauthorized'),
    text: 'Signature rejected — this recovery phrase does not control that account.',
  },
  {
    match: (s) => s.includes('account') && s.includes('not found'),
    text: 'This account has never been funded, so the chain has no record of it yet.',
  },
  {
    match: (s) => s.includes('invalid address') || s.includes('decoding bech32'),
    text: 'The recipient address is not valid for this chain.',
  },
  {
    match: (s) =>
      s.includes('failed to fetch') ||
      s.includes('networkerror') ||
      s.includes('load failed') ||
      s.includes('fetch failed'),
    text: 'Could not reach the chain. Check your connection or the endpoint.',
  },
];

/**
 * Pull a human-readable string out of anything a catch block can hand us.
 *
 * Network and runtime failures may be strings rather than Error objects. This normalizes
 * string | Error | {message} | object so the underlying reason survives to the UI.
 */
export function errText(e: unknown): string {
  if (e == null) return '';
  if (typeof e === 'string') return e;
  if (e instanceof Error) return e.message;
  if (typeof e === 'object') {
    const o = e as Record<string, unknown>;
    if (typeof o.message === 'string') return o.message;
    try {
      return JSON.stringify(e);
    } catch {
      return String(e);
    }
  }
  return String(e);
}

/** Turn a raw chain/network error (rawLog, thrown message, or a raw caught value) into one plain sentence. */
export function cleanChainError(raw?: unknown, code?: number): string {
  const text = errText(raw);
  const haystack = text.toLowerCase();
  for (const p of PATTERNS) {
    if (p.match(haystack, code)) return p.text;
  }
  // Unmatched: surface the most specific clause, trimmed — never the whole dump.
  if (text.trim()) {
    const clause = text.split(':').map((s) => s.trim()).filter(Boolean).pop() ?? text.trim();
    const short = clause.length > 140 ? `${clause.slice(0, 137)}…` : clause;
    return code != null && code !== 0 ? `${short} (code ${code})` : short;
  }
  return code != null && code !== 0 ? `Transaction failed (code ${code}).` : 'Transaction failed.';
}
