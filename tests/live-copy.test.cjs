'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const html = readFileSync('index.html','utf8');

test('the live planner and its public description use customer-facing copy', () => {
  for (const source of [html, readFileSync('src/tomorrow-client.js','utf8')]) {
    assert.doesNotMatch(source, /prototype|public beta|proof of execution|private preview|this preview|preview features/i);
  }
  assert.ok(html.includes('rel="canonical" href="https://app.spinfamilyapp.com/"'));
});

test('app homepage and account panel link to both published policies', () => {
  const footer = html.match(/<footer\b[^>]*>[\s\S]*?<\/footer>/)[0];
  const panel = html.match(/<section [^>]*id="plusAccountPanel"[\s\S]*?<\/section>/)[0];
  for (const area of [footer,panel]) {
    for (const route of ['terms','privacy']) assert.ok(area.includes('href="https://spinfamilyapp.com/'+route+'"'));
  }
});
