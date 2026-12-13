'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createVeritasClient, normalizeVeritasURL, VeritasError } = require('../src/veritas-client');

function fakeFetch(handler) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options, body: options.body ? JSON.parse(options.body) : undefined });
    return handler(url, options);
  };
  return { fetchImpl, calls };
}
const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

test('only Veritas servers on this computer are accepted', () => {
  assert.equal(normalizeVeritasURL(''), 'http://127.0.0.1:8000');
  assert.equal(normalizeVeritasURL('http://localhost:8000/'), 'http://localhost:8000');
  assert.equal(normalizeVeritasURL('http://127.0.0.1:9000/api'), 'http://127.0.0.1:9000');
  assert.equal(normalizeVeritasURL('http://[::1]:8000'), 'http://[::1]:8000');
  for (const bad of ['https://veritas.example.com', 'http://192.168.1.5:8000', 'http://127.0.0.1.evil.com', 'file:///etc', 'http://user:pw@localhost:8000', 'not a url']) {
    assert.throws(() => normalizeVeritasURL(bad), VeritasError, bad);
  }
});

test('rewrite sends text, goal and mode, and normalises the reply', async () => {
  const { fetchImpl, calls } = fakeFetch(() => json(200, {
    revision: 'Better text.', models: ['qwen3.5:2b'], passes: 2, repair: 'applied',
    preservation: { passed: true, needs_review: false, warnings: [] }, note: 'Review it.'
  }));
  const client = createVeritasClient({ fetchImpl });
  const result = await client.rewrite('http://127.0.0.1:8000', { text: 'Worse text.', tone: 'concise', strategy: 'fast' });
  assert.equal(calls[0].url, 'http://127.0.0.1:8000/api/rewrite');
  assert.equal(calls[0].options.method, 'POST');
  assert.deepEqual(calls[0].body, { text: 'Worse text.', tone: 'concise', strategy: 'fast' });
  assert.deepEqual(result, { revision: 'Better text.', models: ['qwen3.5:2b'], passes: 2, repair: 'applied', preservation: { passed: true, needs_review: false, warnings: [] }, note: 'Review it.' });
});

test('input is validated before anything is sent', async () => {
  const { fetchImpl, calls } = fakeFetch(() => json(200, {}));
  const client = createVeritasClient({ fetchImpl });
  await assert.rejects(client.rewrite(undefined, { text: '   ' }), /Select or type/);
  await assert.rejects(client.rewrite(undefined, { text: 'x'.repeat(100_001) }), /up to 100,000/);
  await assert.rejects(client.rewrite(undefined, { text: 'ok', tone: 'pirate' }), /Unknown writing goal/);
  await assert.rejects(client.rewrite('https://remote.example', { text: 'ok' }), /must run on this computer/);
  assert.equal(calls.length, 0);
});

test('server errors and outages become readable messages', async () => {
  const notConfigured = createVeritasClient({ fetchImpl: async () => json(503, { detail: 'Local rewriting is not configured. Install Ollama, pull a model, then set OLLAMA_MODEL.' }) });
  await assert.rejects(notConfigured.rewrite(undefined, { text: 'Hello.' }), /Install Ollama/);
  const offline = createVeritasClient({ fetchImpl: async () => { throw new TypeError('fetch failed'); } });
  await assert.rejects(offline.rewrite(undefined, { text: 'Hello.' }), (error) => error.code === 'offline' && /not running/.test(error.message));
  const slow = createVeritasClient({ fetchImpl: async () => { throw Object.assign(new Error('t'), { name: 'TimeoutError' }); } });
  await assert.rejects(slow.review(undefined, { text: 'Hello.' }), (error) => error.code === 'timeout');
  const validation = createVeritasClient({ fetchImpl: async () => json(422, { detail: [{ msg: 'String should have at least 1 character' }] }) });
  await assert.rejects(validation.review(undefined, { text: 'Hi' }), /at least 1 character/);
});

test('health check confirms the server really is Veritas', async () => {
  const good = createVeritasClient({ fetchImpl: async () => json(200, { ok: true, app: 'Veritas', version: '0.3.0' }) });
  assert.deepEqual(await good.health(), { ok: true, version: '0.3.0' });
  const other = createVeritasClient({ fetchImpl: async () => json(200, { ok: true, app: 'Something else' }) });
  await assert.rejects(other.health(), /not Veritas/);
});

test('review maps the rule-based feedback', async () => {
  const { fetchImpl, calls } = fakeFetch(() => json(200, {
    summary: { words: 12, sentences: 1, average_sentence_words: 12 },
    suggestions: [{ kind: 'phrase', original: 'alot', suggestion: 'a lot', explanation: 'Spelling.' }],
    long_sentences: [], limitations: 'Rules only.'
  }));
  const result = await createVeritasClient({ fetchImpl }).review('http://localhost:8000', { text: 'I like it alot.' });
  assert.equal(calls[0].url, 'http://localhost:8000/api/review');
  assert.equal(result.suggestions[0].suggestion, 'a lot');
  assert.equal(result.summary.words, 12);
});
