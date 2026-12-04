import { observable } from './observable.js';

const PREFIX = 'sinuous:';

// Page-level registry, one shared observable per key.
const registry = new Map();
// Latest values whose write to storage was rejected, retried on page hide.
const retryQueue = new Map();
// Remote records coalesced by key, flushed once per round.
let pendingRemote;

/**
 * Returns the shared observable for the given key. The key is validated and
 * registered as a page-level singleton, so components asking for the same
 * key all read and write the same value. On first creation the value is
 * restored from storage, every local write advances the revision number and
 * is persisted. Remote updates from other tabs are merged in and override
 * older values.
 *
 * @param  {string} key - Non-empty storage key.
 * @param  {*} [initialValue] - Used when nothing is stored yet.
 * @return {Function} Shared observable.
 */
export function shared(key, initialValue) {
  if (typeof key !== 'string' || !key) {
    throw new TypeError('A shared value requires a non-empty string key');
  }

  let entry = registry.get(key);
  if (!entry) {
    entry = createEntry(key, initialValue);
    registry.set(key, entry);
  }
  return entry.data;
}

function createEntry(key, initialValue) {
  const entry = {
    key,
    storageKey: PREFIX + key,
    rev: 0,
    value: initialValue
  };
  restore(entry);

  const obs = observable(entry.value);
  entry.obs = obs;
  entry.data = function(nextValue) {
    if (arguments.length === 0) return obs();
    entry.rev += 1;
    entry.value = nextValue;
    persist(entry);
    return obs(nextValue);
  };
  // Tiny indicator that this is an observable function.
  entry.data.$o = 1;
  return entry;
}

function restore(entry) {
  const ls = storage();
  if (!ls) return;
  try {
    const raw = ls.getItem(entry.storageKey);
    if (raw != null) {
      const record = JSON.parse(raw);
      if (record && typeof record.r === 'number') {
        entry.rev = record.r;
        entry.value = record.v;
      }
    }
  } catch (e) {
    // Corrupted record, keep the initial value.
  }
}

function persist(entry) {
  const ls = storage();
  try {
    if (!ls) throw new Error('Storage unavailable');
    ls.setItem(
      entry.storageKey,
      JSON.stringify({ r: entry.rev, v: entry.value })
    );
    retryQueue.delete(entry.key);
  } catch (e) {
    // Write rejected (quota exceeded, private mode), the latest value
    // stays in memory and is retried when the page is hidden.
    retryQueue.set(entry.key, entry);
  }
}

function flushRetryQueue() {
  retryQueue.forEach(persist);
}

function notify(storageKey, raw) {
  const key = storageKey.slice(PREFIX.length);
  if (!registry.has(key)) return;

  let record;
  try {
    record = JSON.parse(raw);
  } catch (e) {
    return;
  }
  if (!record || typeof record.r !== 'number') return;

  if (!pendingRemote) {
    pendingRemote = new Map();
    Promise.resolve().then(flushRemote);
  }
  // Multiple notifications for one key in the same round, keep the last.
  // Delete first so iteration follows the order notifications came in.
  pendingRemote.delete(key);
  pendingRemote.set(key, record);
}

function flushRemote() {
  const records = pendingRemote;
  pendingRemote = undefined;
  records.forEach((record, key) => {
    const entry = registry.get(key);
    // Out of order arrivals: only apply the newer record.
    if (entry && record.r > entry.rev) {
      entry.rev = record.r;
      entry.value = record.v;
      entry.obs(record.v);
    }
  });
}

function storage() {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch (e) {
    return undefined;
  }
}

if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('storage', (event) => {
    if (
      event.key &&
      event.key.indexOf(PREFIX) === 0 &&
      event.newValue != null &&
      (!event.storageArea || event.storageArea === storage())
    ) {
      notify(event.key, event.newValue);
    }
  });
  window.addEventListener('pagehide', flushRetryQueue);
}

if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushRetryQueue();
  });
}
