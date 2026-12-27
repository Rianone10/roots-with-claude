/* Nothing of the family's website is seen without its password. Usage: node tests/door.mjs _worker.mjs PASSWORD (test_tree.py calls it) */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const { default: door } = await import(pathToFileURL(process.argv[2])), password = process.argv[3];
const env = { ASSETS: { fetch: async () => new Response('the family', { headers: { 'Content-Type': 'text/html' } }) } };
const ask = (path, options) => door.fetch(new Request('https://family.example' + path, options), env);
const type = (word, path = '/') => ask(path, { method: 'POST', body: new URLSearchParams({ word }) });

for (const path of ['/', '/index.html', '/img/record.webp', '/_worker.js']) {
  const answer = await ask(path), text = await answer.text();
  assert.equal(answer.status, 401);
  assert.ok(!text.includes('the family') && !text.includes(password));
}
for (const word of ['', 'other', password.slice(1)]) assert.equal((await type(word)).status, 401);
assert.equal((await ask('/', { method: 'POST', body: 'x', headers: { 'Content-Type': 'text/plain' } })).status, 401);
assert.equal((await ask('/', { headers: { Cookie: '__Host-family=' } })).status, 401);
for (const word of [password, ` ${password.toUpperCase()} `, password.replace('-', ' '), password.replace('-', '')]) {
  const entered = await type(word, '//elsewhere.example');
  assert.equal(entered.status, 303);
  assert.equal(entered.headers.get('Location'), '/');
  const cookie = entered.headers.get('Set-Cookie');
  assert.ok(/HttpOnly; Secure/.test(cookie) && !cookie.includes(password));
  const answer = await ask('/', { headers: { Cookie: 'a=b; ' + cookie.split(';')[0] } });
  assert.equal(await answer.text(), 'the family');
  assert.match(answer.headers.get('X-Robots-Tag'), /noindex/);
  assert.match(answer.headers.get('Cache-Control'), /private/);
}
