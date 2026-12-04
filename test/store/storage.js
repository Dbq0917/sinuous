import test from 'tape';
import { shared } from 'sinuous/store';

function remoteSet(key, record) {
  window.dispatchEvent(new StorageEvent('storage', {
    key: 'sinuous:' + key,
    newValue: JSON.stringify(record)
  }));
}

test('shared merges remote notifications, newer revision wins', async function(t) {
  const color = shared('storage-remote', 'red');
  color('blue'); // local revision 1, immediately visible
  t.equal(color(), 'blue');

  // Multiple notifications in the same round, only the last is kept.
  remoteSet('storage-remote', { r: 2, v: 'green' });
  remoteSet('storage-remote', { r: 3, v: 'gold' });
  await Promise.resolve();
  t.equal(color(), 'gold', 'last notification of the round is applied');

  // Out of order arrival, the stale record is dropped.
  remoteSet('storage-remote', { r: 2, v: 'green' });
  await Promise.resolve();
  t.equal(color(), 'gold', 'older revision does not override');

  // A newer remote update overrides the current value.
  remoteSet('storage-remote', { r: 9, v: 'pink' });
  await Promise.resolve();
  t.equal(color(), 'pink', 'newer remote update wins');

  color('black');
  t.deepEqual(
    JSON.parse(localStorage.getItem('sinuous:storage-remote')),
    { r: 10, v: 'black' },
    'local writes continue from the remote revision'
  );
  t.end();
});

test('shared keeps rejected writes in memory and retries on page hide', async function(t) {
  const setItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function() {
    throw new DOMException('quota exceeded', 'QuotaExceededError');
  };

  const token = shared('storage-quota', 'a');
  token('b');
  t.equal(token(), 'b', 'rejected write stays visible in memory');
  t.equal(localStorage.getItem('sinuous:storage-quota'), null, 'not persisted');

  token('c');
  Storage.prototype.setItem = setItem;

  window.dispatchEvent(new Event('pagehide'));
  t.deepEqual(
    JSON.parse(localStorage.getItem('sinuous:storage-quota')),
    { r: 2, v: 'c' },
    'latest value is persisted when the page is hidden'
  );
  t.end();
});
