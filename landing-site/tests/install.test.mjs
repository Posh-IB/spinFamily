import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

for (const file of ['index.html','recreation/index.html']) {
  const html = readFileSync(new URL('../public/' + file, import.meta.url), 'utf8');
  test(file + ' offers installation exclusively on the planner origin', () => {
    assert.doesNotMatch(html, /rel="(?:manifest|apple-touch-icon)"/);
    assert.ok(html.includes('href="https://app.spinfamilyapp.com/#install"'));
  });
  test(file + ' rescues old standalone launches while preserving browser visitors', () => {
    const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(m => m[1].includes('navigator.standalone'))[1];
    function launch(ios, standalone, hash = '') {
      const urls = [];
      runInNewContext(script, {
        location: {hash, replace: url => urls.push(url)},
        navigator: {standalone: ios},
        window: {matchMedia: query => ({matches: standalone && query === '(display-mode: standalone)'})}
      });
      return urls;
    }
    const app = 'https://app.spinfamilyapp.com/';
    assert.deepEqual(launch(false,false,'#pilot'), []);
    assert.deepEqual(launch(true,false), [app]);
    assert.deepEqual(launch(false,true), [app]);
    if (file === 'index.html') assert.deepEqual(launch(true,false,'#confirmation_token=sample'), [app+'#confirmation_token=sample']);
  });
}
