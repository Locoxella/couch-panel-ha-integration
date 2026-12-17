/**
 * Opt-in remote diagnostics for TVs that expose no system logs.
 *
 * Release builds compile with an empty endpoint, so nothing is sent. Development builds set
 * COUCH_PANEL_DIAGNOSTICS_URL to a Loki push URL; events are redacted before leaving the TV.
 */

declare const COUCH_PANEL_DIAGNOSTICS_URL: string | undefined;
declare const COUCH_PANEL_DIAGNOSTICS_ENV: string | undefined;

export type DiagnosticValue = string | number | boolean | null | undefined;
export type DiagnosticFields = Record<string, DiagnosticValue>;

export interface DiagnosticsOptions {
  endpoint: string;
  component: string;
  environment?: string;
  send?: (endpoint: string, body: string) => void;
  now?: () => number;
  maxEventsPerMinute?: number;
}

export interface Diagnostics {
  readonly enabled: boolean;
  report(event: string, fields?: DiagnosticFields): void;
}

const REDACTED = '[redacted]';
const MAX_FIELDS = 16;
const MAX_VALUE_LENGTH = 300;
const SENSITIVE_KEY = /pass|token|secret|auth|cookie|session|credential|api[-_]?key|^code$|^state$/i;
const SENSITIVE_PARAMS = /([?&#](?:[^=&#]*(?:pass|token|secret|auth|key|code|state|session)[^=&#]*)=)[^&#\s]*/gi;

/** Removes credentials, tokens, and long opaque strings from free-form text. */
export function redactText(input: string): string {
  return input
    .replace(/\b([a-z][a-z0-9+.-]*:\/\/)[^/\s:@]+(?::[^/\s@]*)?@/gi, '$1')
    .replace(/\b(Bearer|Basic)\s+[\w~+/.=-]+/gi, `$1 ${REDACTED}`)
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, REDACTED)
    .replace(SENSITIVE_PARAMS, `$1${REDACTED}`)
    .replace(/\b[\w~+/=-]{32,}\b/g, REDACTED)
    .slice(0, MAX_VALUE_LENGTH);
}

export function sanitizeFields(fields: DiagnosticFields = {}): Record<string, string> {
  const clean: Record<string, string> = {};
  for (const [key, value] of Object.entries(fields).slice(0, MAX_FIELDS)) {
    if (value === undefined) continue;
    const safeKey = key.replace(/[^\w.-]/g, '_').slice(0, 40);
    clean[safeKey] = SENSITIVE_KEY.test(key) ? REDACTED : redactText(String(value));
  }
  return clean;
}

function beacon(endpoint: string, body: string): void {
  const request = new XMLHttpRequest();
  request.open('POST', endpoint, true);
  request.setRequestHeader('Content-Type', 'application/json');
  request.withCredentials = false;
  request.send(body);
}

export function createDiagnostics(options: DiagnosticsOptions): Diagnostics {
  const { endpoint, component } = options;
  const environment = options.environment || 'development';
  const send = options.send ?? beacon;
  const now = options.now ?? Date.now;
  const limit = options.maxEventsPerMinute ?? 60;
  let windowStart = 0;
  let sent = 0;

  return {
    enabled: Boolean(endpoint),
    report(event, fields) {
      if (!endpoint) return;
      const time = now();
      if (time - windowStart >= 60_000) {
        windowStart = time;
        sent = 0;
      }
      if (sent >= limit) return;
      sent += 1;
      const line = JSON.stringify({ event: redactText(event), ...sanitizeFields(fields) });
      const body = JSON.stringify({
        streams: [
          {
            stream: { app: 'couch-panel', component, environment, source: 'tv' },
            values: [[`${time}000000`, line]],
          },
        ],
      });
      try {
        send(endpoint, body);
      } catch {
        // Diagnostics must never break the app.
      }
    },
  };
}

/** Uses the build-time endpoint; returns a no-op reporter when diagnostics are compiled out. */
export function buildDiagnostics(component: string): Diagnostics {
  const endpoint = typeof COUCH_PANEL_DIAGNOSTICS_URL === 'string' ? COUCH_PANEL_DIAGNOSTICS_URL : '';
  const environment = typeof COUCH_PANEL_DIAGNOSTICS_ENV === 'string' ? COUCH_PANEL_DIAGNOSTICS_ENV : undefined;
  const diagnostics = createDiagnostics({ endpoint, component, environment });
  if (diagnostics.enabled) {
    window.addEventListener('error', (event) =>
      diagnostics.report('runtime-error', { message: event.message, source: event.filename, line: event.lineno }),
    );
    window.addEventListener('unhandledrejection', (event) =>
      diagnostics.report('unhandled-rejection', { reason: String(event.reason) }),
    );
  }
  return diagnostics;
}
