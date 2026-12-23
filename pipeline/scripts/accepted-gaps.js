export const ACCEPTED_PERMANENT_GAPS = new Map([
  ['raciborz', { since: '2026-12-13', reason: 'the shared FINN origin drops hosted-runner connections' }],
  ['pszczyna', { since: '2026-12-13', reason: 'its source returns 503 to hosted runners' }],
  ['brzeg', { since: '2026-12-13', reason: 'brzeg.pl serves a bot-verification page to automated clients' }],
  ['pila', { since: '2026-12-23', reason: 'its host answers HTTP 429 with a connection check to automated clients' }],
  ['swietochlowice', { since: '2026-12-23', reason: 'its source times out from hosted runners' }],
]);
