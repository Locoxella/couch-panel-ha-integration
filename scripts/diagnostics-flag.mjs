// Build-time diagnostics flag. Off unless COUCH_PANEL_DIAGNOSTICS_URL is set; never enable it in store builds.
export function readHttpUrl(name) {
  const raw = process.env[name];
  if (!raw) return null;
  const url = URL.canParse(raw) ? new URL(raw) : null;
  if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error(`${name} must be an HTTP(S) URL without credentials, query, or fragment`);
  }
  return url;
}

export function readDiagnosticsFlag() {
  const url = readHttpUrl('COUCH_PANEL_DIAGNOSTICS_URL');
  const environment = process.env.COUCH_PANEL_DIAGNOSTICS_ENV || 'development';
  if (!/^[a-z0-9-]{1,32}$/.test(environment)) {
    throw new Error('COUCH_PANEL_DIAGNOSTICS_ENV must be 1-32 lowercase letters, digits, or dashes');
  }
  if (url) console.warn(`Diagnostics enabled: events go to ${url.href} (environment=${environment})`);
  return {
    url,
    define: {
      COUCH_PANEL_DIAGNOSTICS_URL: JSON.stringify(url?.href ?? ''),
      COUCH_PANEL_DIAGNOSTICS_ENV: JSON.stringify(environment),
    },
  };
}
