import { describe, expect, it, vi } from 'vitest';
import { buildDiagnostics, createDiagnostics, redactText, sanitizeFields } from '../src/diagnostics';

describe('redactText', () => {
  it('removes tokens, credentials, and sensitive query parameters', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl';
    const text = redactText(
      `GET http://user:pw@ha.local:8123/auth/authorize?client_id=x&code=abc123&access_token=${jwt} ` +
        `Authorization: Bearer abc.def-ghi ${'a'.repeat(40)}`,
    );
    expect(text).not.toMatch(/user:pw|abc123|eyJ|abc\.def-ghi|a{32}/);
    expect(text).toContain('http://ha.local:8123/auth/authorize?client_id=x&code=[redacted]');
    expect(text).toContain('Bearer [redacted]');
  });
});

describe('sanitizeFields', () => {
  it('redacts sensitive keys and caps field values', () => {
    const fields = sanitizeFields({ password: 'hunter2', refresh_token: 'x', path: '/lovelace/0', long: 'x '.repeat(400), skip: undefined });
    expect(fields).toEqual({ password: '[redacted]', refresh_token: '[redacted]', path: '/lovelace/0', long: expect.any(String) });
    expect(fields.long.length).toBeLessThanOrEqual(300);
  });
});

describe('createDiagnostics', () => {
  it('sends nothing when no endpoint is compiled in', () => {
    const send = vi.fn();
    const diagnostics = createDiagnostics({ endpoint: '', component: 'bridge', send });
    diagnostics.report('startup');
    expect(diagnostics.enabled).toBe(false);
    expect(send).not.toHaveBeenCalled();
    expect(buildDiagnostics('bridge').enabled).toBe(false);
  });

  it('pushes redacted Loki streams and rate-limits events', () => {
    const send = vi.fn();
    let now = 1_700_000_000_000;
    const diagnostics = createDiagnostics({ endpoint: 'http://loki/push', component: 'setup', send, now: () => now, maxEventsPerMinute: 2 });
    diagnostics.report('server-check', { token: 'secret', reachable: true });
    diagnostics.report('second');
    diagnostics.report('dropped');
    now += 60_000;
    diagnostics.report('next-window');

    expect(send).toHaveBeenCalledTimes(3);
    const [endpoint, body] = send.mock.calls[0];
    expect(endpoint).toBe('http://loki/push');
    const stream = JSON.parse(body).streams[0];
    expect(stream.stream).toEqual({ app: 'couch-panel', component: 'setup', environment: 'development', source: 'tv' });
    expect(stream.values[0][0]).toBe('1700000000000000000');
    expect(JSON.parse(stream.values[0][1])).toEqual({ event: 'server-check', token: '[redacted]', reachable: 'true' });
  });
});
