import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parsePilot} from '../lib/pilot-welcome.mjs';

const page = readFileSync(new URL('../public/recreation/index.html', import.meta.url), 'utf8');
const redirects = readFileSync(new URL('../public/_redirects', import.meta.url), 'utf8');

test('recreation partner form is a separate Netlify form with attribution fields', () => {
  for (const s of ['name="recreation-partner"', 'data-netlify="true"', 'netlify-honeypot="bot_field"', 'value="recreation-partner"',
    'name="source"', 'name="utm_medium"', 'name="utm_campaign"', 'name="email"', 'name="organization"', 'name="partner_consent"'])
    assert.ok(page.includes(s), s);
});

test('recreation form never carries the pilot schema fields', () => {
  // pilot-welcome and ops-intake run on every submission event; the partner form must never look like a pilot registration.
  for (const s of ['name="children_under_10"', 'name="consent"', 'name="first_name"', 'name="company"', 'name="pilot"'])
    assert.ok(!page.includes(s), s);
});

test('partner submissions are rejected by the pilot parser (no welcome email, no pilot intake)', () => {
  const partner = {'form-name': 'recreation-partner', source: 'crc', utm_medium: 'print', utm_campaign: 'crc_vendor_fair_2027',
    contact_name: 'Test Director', organization: 'Test Rec Center', email: 'director@example.com', partner_consent: 'yes', bot_field: ''};
  assert.equal(parsePilot(partner), null);
  const noName = {...partner}; delete noName['form-name'];
  assert.equal(parsePilot(noName), null);
  assert.equal(parsePilot({...noName, form_name: 'recreation-partner'}), null);
});

test('short /recreation URL is served with its query string', () => {
  assert.match(redirects, /^\/recreation\s+\/recreation\/index\.html\s+200$/m);
});

test('partner page carries Powered by Rootlayer Software and avoids "caregiver"', () => {
  assert.ok(page.includes('Powered by <b>Rootlayer Software</b>'));
  assert.ok(!/caregiver/i.test(page));
});
