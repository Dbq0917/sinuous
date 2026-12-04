# store

`shared(key, initialValue)` returns an observable that is shared by all
components using the same key, persisted to `localStorage` and synced
across tabs.

- The key is validated and registered as a page-level singleton, components
  asking for the same key all read and write the same value.
- On first creation the value is restored from storage, every local write
  advances a revision number and is persisted.
- Remote updates from other tabs are merged in per key and only applied when
  newer than the current revision.
- When a write to storage is rejected the latest value is kept in memory and
  retried when the page is hidden.

```js
import { shared } from 'sinuous/store';

const theme = shared('theme', 'light');

theme();          // read
theme('dark');    // write, persisted and visible in all tabs
```
