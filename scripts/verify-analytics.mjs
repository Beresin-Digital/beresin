/**
 * Analytics event wiring audit of the built output.
 *
 * Why a script: the GA4 click listener and the directory click attributes
 * fail silently — if a refactor drops either, the site looks fine and the
 * funnel data just stops. These checks assert both halves ship in the
 * build, with or without the GA4 env vars set (the banner itself is
 * env-gated, the listener code is not).
 *
 * Run after `pnpm build`. Exits non-zero on any failure.
 *
 * Usage: node scripts/verify-analytics.mjs
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = 'dist/client';
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

// 1. The CTA click listener is in a shipped JS bundle.
const astroDir = join(ROOT, '_astro');
const bundles = existsSync(astroDir)
  ? readdirSync(astroDir).filter((name) => name.endsWith('.js'))
  : [];
const bundleText = bundles.map((name) => readFileSync(join(astroDir, name), 'utf8')).join('\n');
for (const eventName of ['whatsapp_click', 'contact_form_submit']) {
  check(bundleText.includes(eventName), `no JS bundle contains the '${eventName}' event`);
}

// 2. Directory pages still carry their click-event attributes.
const tentangData = join(ROOT, 'sekolah', 'tentang-data', 'index.html');
check(
  existsSync(tentangData) && readFileSync(tentangData, 'utf8').includes('data-directory-click="profile_claim_click"'),
  'sekolah/tentang-data is missing data-directory-click="profile_claim_click"',
);

function firstProfilePage() {
  const sekolahDir = join(ROOT, 'sekolah');
  if (!existsSync(sekolahDir)) return null;
  for (const provinsi of readdirSync(sekolahDir)) {
    const provinsiDir = join(sekolahDir, provinsi);
    if (!statSync(provinsiDir).isDirectory()) continue;
    for (const kabupaten of readdirSync(provinsiDir)) {
      const kabupatenDir = join(provinsiDir, kabupaten);
      if (!statSync(kabupatenDir).isDirectory()) continue;
      for (const npsn of readdirSync(kabupatenDir)) {
        const page = join(kabupatenDir, npsn, 'index.html');
        if (existsSync(page)) return page;
      }
    }
  }
  return null;
}

const profilePage = firstProfilePage();
check(profilePage !== null, 'no school profile page found under dist/client/sekolah');
if (profilePage) {
  check(
    readFileSync(profilePage, 'utf8').includes('data-directory-click="whatsapp_consult_click"'),
    `${profilePage} is missing data-directory-click="whatsapp_consult_click"`,
  );
}

if (failures.length > 0) {
  console.error(`verify-analytics: ${failures.length} failure(s)`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}
console.log('verify-analytics: OK (CTA listener shipped, directory click attributes present)');
