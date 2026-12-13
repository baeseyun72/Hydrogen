'use strict';

// Client for a locally running Veritas writing server
// (https://github.com/baeseyun72/Veritas_The-Greatest-Humanizer-and-Detector).
// It runs in the main process so page text never leaves the machine and the
// Veritas server's CORS policy does not need to trust the browser chrome.

const DEFAULT_VERITAS_URL = 'http://127.0.0.1:8000';
const MAX_TEXT_LENGTH = 100_000;
const TONES = Object.freeze(['clearer', 'concise', 'formal', 'conversational', 'academic']);
const STRATEGIES = Object.freeze(['fast', 'balanced', 'reviewed']);
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

class VeritasError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'VeritasError';
    this.code = code;
  }
}

// Only loopback servers are accepted: the sidebar sends whatever the user
// selects, including text from private tabs, and that must stay on-device.
function normalizeVeritasURL(input) {
  const raw = String(input || '').trim() || DEFAULT_VERITAS_URL;
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new VeritasError('Enter the Veritas address as a full URL, for example http://127.0.0.1:8000.', 'invalid-url');
  }
  if (!['http:', 'https:'].includes(url.protocol) || !LOOPBACK_HOSTS.has(url.hostname) || url.username || url.password) {
    throw new VeritasError('For privacy, Veritas must run on this computer (127.0.0.1 or localhost).', 'not-local');
  }
  return `${url.protocol}//${url.host}`;
}

function validateText(text) {
  if (typeof text !== 'string' || !text.trim()) throw new VeritasError('Select or type some text first.', 'empty');
  if (text.length > MAX_TEXT_LENGTH) throw new VeritasError(`Veritas accepts up to ${MAX_TEXT_LENGTH.toLocaleString('en-US')} characters at a time.`, 'too-long');
  return text;
}

function friendlyNetworkError(error) {
  if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
    return new VeritasError('Veritas took too long to answer. Try a shorter passage or the Fast mode.', 'timeout');
  }
  return new VeritasError('Veritas is not running. Start it (for example with "make run" in the Veritas folder), then try again.', 'offline');
}

async function readError(response) {
  try {
    const body = await response.json();
    if (typeof body?.detail === 'string') return body.detail;
    if (Array.isArray(body?.detail) && body.detail[0]?.msg) return String(body.detail[0].msg);
  } catch { /* Non-JSON error body. */ }
  return `Veritas returned HTTP ${response.status}.`;
}

function createVeritasClient({ fetchImpl = globalThis.fetch, timeouts = {} } = {}) {
  const limits = { health: 4_000, review: 20_000, rewrite: 170_000, ...timeouts };

  async function request(baseURL, path, { method = 'GET', body, timeout }) {
    const origin = normalizeVeritasURL(baseURL);
    let response;
    try {
      response = await fetchImpl(origin + path, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(timeout)
      });
    } catch (error) {
      throw friendlyNetworkError(error);
    }
    if (!response.ok) throw new VeritasError(await readError(response), `http-${response.status}`);
    try {
      return await response.json();
    } catch {
      throw new VeritasError('Veritas sent a response Hydrogen could not read.', 'bad-response');
    }
  }

  return {
    async health(baseURL) {
      const body = await request(baseURL, '/health', { timeout: limits.health });
      if (body?.app !== 'Veritas') throw new VeritasError('The server at that address is not Veritas.', 'not-veritas');
      return { ok: true, version: typeof body.version === 'string' ? body.version : null };
    },
    async rewrite(baseURL, { text, tone = 'clearer', strategy = 'balanced' } = {}) {
      validateText(text);
      if (!TONES.includes(tone)) throw new VeritasError('Unknown writing goal.', 'bad-tone');
      if (!STRATEGIES.includes(strategy)) throw new VeritasError('Unknown revision mode.', 'bad-strategy');
      const body = await request(baseURL, '/api/rewrite', { method: 'POST', body: { text, tone, strategy }, timeout: limits.rewrite });
      if (typeof body?.revision !== 'string') throw new VeritasError('Veritas returned no revision.', 'bad-response');
      return {
        revision: body.revision,
        models: Array.isArray(body.models) ? body.models.map(String) : [],
        passes: Number.isInteger(body.passes) ? body.passes : 1,
        repair: typeof body.repair === 'string' ? body.repair : 'not_needed',
        preservation: body.preservation && typeof body.preservation === 'object' ? body.preservation : null,
        note: typeof body.note === 'string' ? body.note : ''
      };
    },
    async review(baseURL, { text } = {}) {
      validateText(text);
      const body = await request(baseURL, '/api/review', { method: 'POST', body: { text }, timeout: limits.review });
      return {
        summary: body?.summary || {},
        suggestions: Array.isArray(body?.suggestions) ? body.suggestions : [],
        longSentences: Array.isArray(body?.long_sentences) ? body.long_sentences : [],
        limitations: typeof body?.limitations === 'string' ? body.limitations : ''
      };
    }
  };
}

module.exports = { createVeritasClient, normalizeVeritasURL, VeritasError, DEFAULT_VERITAS_URL, TONES, STRATEGIES, MAX_TEXT_LENGTH };
