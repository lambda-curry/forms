---
'@lambdacurry/forms': patch
---

Fix `useOnFormValueChange` passing the new value as `prevValue`. The hook now keeps one subscription across renders, so `prevValue` stays correct when a change is reported after a re-render (e.g. `useFieldArray`), and it no longer calls `onChange` when a notification leaves the value unchanged. Also speed up data-table filter array helpers (`uniq`, `intersection`, `removeUniq`, `getColumnValues`).
