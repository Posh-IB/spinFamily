const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
test('SpinFamily installs on the app origin and starts at the planner without an install fragment', () => {
  const origin = 'https://app.spinfamilyapp.com';
  const page = fs.readFileSync('index.html','utf8');
  const path = page.match(/<link rel="manifest" href="([^"]+)"/)[1];
  const manifest = JSON.parse(fs.readFileSync('.' + path));
  assert.equal(new URL(manifest.start_url, new URL(path, origin)).href, origin + '/');
  assert.equal(manifest.display, 'standalone');
  assert.ok(page.includes("location.hash === '#install'"));
  assert.ok(page.includes('Add to Home Screen'));
  for (const icon of manifest.icons) assert.ok(fs.existsSync('.' + icon.src));
});
