import test from 'tape';
import { shared } from 'sinuous/store';

test('shared requires a non-empty string key', function(t) {
  t.throws(() => shared(), /non-empty string key/);
  t.throws(() => shared(''), /non-empty string key/);
  t.throws(() => shared(42), /non-empty string key/);
  t.end();
});

test('shared registers one singleton per key', function(t) {
  const a = shared('value-singleton', 'initial');
  const b = shared('value-singleton', 'other');

  t.equal(a, b, 'same key returns the same observable');
  t.equal(a(), 'initial', 'first creation wins');

  a('changed');
  t.equal(b(), 'changed', 'a write via one handle is visible via the other');
  t.end();
});

test('shared restores the value from storage on first creation', function(t) {
  localStorage.setItem('sinuous:value-restore', JSON.stringify({ r: 7, v: 'stored' }));

  const title = shared('value-restore', 'initial');
  t.equal(title(), 'stored');
  t.end();
});

test('shared advances the revision and persists on each write', function(t) {
  localStorage.setItem('sinuous:value-rev', JSON.stringify({ r: 3, v: 'old' }));

  const count = shared('value-rev', 0);
  count(1);
  t.deepEqual(
    JSON.parse(localStorage.getItem('sinuous:value-rev')),
    { r: 4, v: 1 },
    'revision is pushed and the record is persisted'
  );

  count(2);
  t.deepEqual(
    JSON.parse(localStorage.getItem('sinuous:value-rev')),
    { r: 5, v: 2 }
  );
  t.end();
});
