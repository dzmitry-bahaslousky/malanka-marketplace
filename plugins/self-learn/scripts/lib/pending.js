'use strict';

// pending.json: what waits for the user's answer, shown in /self-learn:manage.
// Kinds: "habit" (says the opposite of a saved line), "archive" (a skill a
// session showed to be no longer needed), "enforce" (an automatic check for a
// rule broken twice), "propose" (a change to a skill self-learn did not write,
// which it never edits itself).

const store = require('./store');

const emptyPending = () => ({ next: 1, items: [] });

// A proposal the user dropped is not proposed again: the weekly tidy-up
// would otherwise repeat it every week.
const proposalKey = item => `${item.name}|${item.add}`;
const DROPPED_KEPT = 200;

function drop(items) {
  const keys = items.filter(item => item.type === 'propose').map(proposalKey);
  if (!keys.length) return;
  store.update('pending.json', emptyPending(), pending => {
    pending.dropped = [...(pending.dropped || []), ...keys].slice(-DROPPED_KEPT);
  });
}

function addPending(items) {
  if (!items.length) return;
  store.update('pending.json', emptyPending(), pending => {
    for (const item of items) {
      if (item.type === 'propose' && (pending.dropped || []).includes(proposalKey(item))) continue;
      const same = other => other.type === item.type
        && (item.type === 'habit' ? other.habit === item.habit && other.scope === item.scope
          : item.type === 'propose' ? other.name === item.name && other.add === item.add
            : other.name === item.name);
      // A newer reason to archive a skill replaces the older one.
      pending.items = pending.items.filter(other => !(item.type !== 'habit' && same(other)));
      if (pending.items.some(same)) continue;
      pending.items.push({ id: `P${pending.next++}`, ...item });
    }
  });
}

module.exports = { emptyPending, addPending, drop };
