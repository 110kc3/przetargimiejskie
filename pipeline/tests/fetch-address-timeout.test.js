import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import '../src/core/fetch.js';

const TWO_SYN_RETRANSMISSIONS_MS = 3000;
const TOTAL_CONNECT_TIMEOUT_MS = 10000;

test('a host with IPv4 and IPv6 addresses gets time for lost connection packets', () => {
  const attemptTimeout = net.getDefaultAutoSelectFamilyAttemptTimeout();
  assert.ok(attemptTimeout > TWO_SYN_RETRANSMISSIONS_MS);
  assert.ok(attemptTimeout < TOTAL_CONNECT_TIMEOUT_MS / 2);
});
