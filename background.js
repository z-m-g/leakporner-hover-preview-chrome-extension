// Service worker for handling cross-origin fetches
// Background scripts bypass CORS restrictions when host_permissions are granted

const MINUTE = 60 * 1000;

// A host that refuses a request is left alone for a while
const REFUSAL_STATUSES = [403, 429, 503];
const PAUSE_MS = 5 * MINUTE;
const MAX_PAUSE_MS = 60 * MINUTE;

// Images do not expose their HTTP status, so a host is paused on a run of failures.
// A timeout weighs more than a missing image, which is common.
const IMAGE_FAILURE_LIMIT = 6;
const IMAGE_FAILURE_WEIGHTS = { error: 1, timeout: 2 };

// Results persisted by contentScript.js
const STORAGE_PREFIX = 'preview:';
const MAX_STORED_RESULTS = 3000;

const handlers = {
  fetch: async ({ url }) => ({ html: await (await request(url, {
    headers: {
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
    }
  })).text() }),
  stream: async (message) => ({ url: await fetchStreamUrl(message) }),
  isPaused: async ({ host }) => ({ paused: await isPaused(host) }),
  imageResult: async ({ host, status }) => recordImageResult(host, status)
};

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const handler = handlers[message.type];
  if (!handler) return;

  handler(message)
    .then(result => sendResponse({ success: true, ...result }))
    .catch(err => sendResponse({ success: false, error: err.message, status: err.status }));

  // Return true to indicate we'll respond asynchronously
  return true;
});

chrome.runtime.onStartup.addListener(pruneStoredResults);
chrome.runtime.onInstalled.addListener(pruneStoredResults);

// Pauses live in session storage: shared by every tab, they survive the service
// worker being stopped but not a browser restart, and never reach the disk.
async function isPaused(host) {
  const key = `pause:${host}`;
  const until = (await chrome.storage.session.get(key))[key];
  return Boolean(until && until > Date.now());
}

function pause(host, duration = PAUSE_MS) {
  return chrome.storage.session.set({ [`pause:${host}`]: Date.now() + duration });
}

// Counters are updated one after the other, or simultaneous results would be lost
let imageResults = Promise.resolve();

function recordImageResult(host, status) {
  imageResults = imageResults.catch(() => {}).then(async () => {
    const key = `failures:${host}`;
    const weight = IMAGE_FAILURE_WEIGHTS[status];
    if (!weight) {
      await chrome.storage.session.remove(key);
      return;
    }
    const failures = ((await chrome.storage.session.get(key))[key] || 0) + weight;
    if (failures >= IMAGE_FAILURE_LIMIT) {
      await chrome.storage.session.remove(key);
      await pause(host);
    } else {
      await chrome.storage.session.set({ [key]: failures });
    }
  });
  return imageResults;
}

// How long a refusal asks us to wait, within reason
function getPauseDuration(response) {
  const retryAfter = response.headers.get('Retry-After');
  if (!retryAfter) return PAUSE_MS;
  const delay = /^\d+$/.test(retryAfter)
    ? Number(retryAfter) * 1000
    : Date.parse(retryAfter) - Date.now();
  return Number.isNaN(delay) ? PAUSE_MS : Math.min(Math.max(delay, PAUSE_MS), MAX_PAUSE_MS);
}

async function request(url, options) {
  const host = new URL(url).hostname;
  if (await isPaused(host)) {
    throw new Error(`${host} is paused`);
  }

  const response = await fetch(url, { credentials: 'include', ...options });
  if (!response.ok) {
    if (REFUSAL_STATUSES.includes(response.status)) {
      await pause(host, getPauseDuration(response));
    }
    const error = new Error(`HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response;
}

// Same request as the site's own player: trade a player key for its embed URL.
// Resolves with '' when the tab has no source.
async function fetchStreamUrl({ api, nonce, postId, player }) {
  // The endpoint address is read from a fetched page, so only ever post to the site
  const { protocol, hostname } = new URL(api);
  if (protocol !== 'https:' ||
      !(hostname === 'leakporner.com' || hostname.endsWith('.leakporner.com'))) {
    throw new Error('Unexpected stream endpoint');
  }

  const response = await request(api, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-WP-Nonce': nonce
    },
    body: JSON.stringify({ id: postId, p: player })
  });

  const data = await response.json();
  return data && typeof data.u === 'string' ? data.u : '';
}

// Drop expired results, then the ones closest to expiring if too many are left
async function pruneStoredResults() {
  const now = Date.now();
  const entries = Object.entries(await chrome.storage.local.get(null))
    .filter(([key]) => key.startsWith(STORAGE_PREFIX))
    .sort(([, a], [, b]) => b.expires - a.expires);
  const stale = entries
    .filter(([, result], index) => result.expires <= now || index >= MAX_STORED_RESULTS)
    .map(([key]) => key);
  if (stale.length) await chrome.storage.local.remove(stale);
}
