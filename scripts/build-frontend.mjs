// Builds the viewer and overlay into the integration, and optionally the HACS/Marketplace release zip.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readDiagnosticsFlag } from './diagnostics-flag.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const integration = join(root, 'custom_components', 'couch_panel');
const out = join(integration, 'frontend');
const { version } = JSON.parse(await readFile(join(integration, 'manifest.json'), 'utf8'));
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
if (pkg.version !== version) throw new Error(`package.json ${pkg.version} != manifest.json ${version}`);

const diagnostics = readDiagnosticsFlag();
// Chromium 76 covers Samsung Tizen 5.5 (2020) and newer TVs.
const common = { bundle: true, minify: true, format: 'iife', target: 'chrome76', legalComments: 'none' };
const define = { ...diagnostics.define, COUCH_PANEL_VERSION: JSON.stringify(version) };

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await Promise.all([
  build({ ...common, define, entryPoints: [join(root, 'frontend/src/index.ts')], outfile: join(out, 'bridge.js') }),
  build({ ...common, define, entryPoints: [join(root, 'frontend/src/viewer.ts')], outfile: join(out, 'viewer.js') }),
  copyFile(join(root, 'frontend/viewer.css'), join(out, 'viewer.css')),
  readFile(join(root, 'frontend/viewer.html'), 'utf8').then((html) =>
    writeFile(join(out, 'viewer.html'), html.replaceAll('__VERSION__', encodeURIComponent(version)))),
]);
console.log(`Built Couch Panel frontend ${version} into ${out}`);

if (process.argv.includes('--zip')) {
  const zip = join(root, 'dist', 'couch_panel.zip');
  await mkdir(join(root, 'dist'), { recursive: true });
  await rm(zip, { force: true });
  // Marketplace/HACS extract the zip into custom_components/couch_panel/.
  execFileSync('zip', ['-r', '-X', zip, '.', '-x', '__pycache__/*', '*/__pycache__/*'], { cwd: integration, stdio: 'inherit' });
  console.log(`Release archive: ${zip}`);
}
