import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = name => readFileSync(new URL('../public/' + name, import.meta.url), 'utf8');
const routes = read('_redirects').split('\n').map(line => line.trim().split(/\s+/));
for (const [slug, title, other] of [['terms','Terms of Service','privacy'],['privacy','Privacy Policy','terms']]) {
  test(slug + ' is a public same-site page with working links', () => {
    const page = read(slug + '.html');
    const url = 'https://spinfamilyapp.com/' + slug;
    assert.deepEqual(routes.filter(([path]) => path === '/' + slug), [['/' + slug, '/' + slug + '.html', '200']]);
    for (const entry of ['index.html', 'recreation/index.html', other + '.html']) {
      assert.ok(read(entry).includes('href="/' + slug + '"'), entry);
    }
    assert.ok(read('sitemap.xml').includes('<loc>' + url + '</loc>'));
    assert.ok(page.includes('rel="canonical" href="' + url + '"'));
    assert.ok(page.includes('<h1>' + title + '</h1>'));
    assert.ok(page.includes('mailto:privacy@spinfamilyapp.com'));
    assert.doesNotMatch(page, /<script|<form|noindex|http-equiv="refresh"/i);
    for (const [,id] of page.matchAll(/href="#([^"]+)"/g)) assert.ok(page.includes('id="' + id + '"'), id);
  });
}
test('privacy and subscription choices are available without sign-in', () => {
  assert.match(read('privacy.html'), /myaccount.google.com\/connections/);
  assert.match(read('privacy.html'), /Delete account/);
  assert.match(read('terms.html'), /Manage subscription/);
  assert.match(read('terms.html'), /mailto:support@spinfamilyapp.com/);
  assert.ok(read('legal.css').length > 0);
});
