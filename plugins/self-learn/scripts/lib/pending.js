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

// A proposal of the weekly tidy-up: "these skills of ours do the job of that
// one". Its text differs a little on every run, because a model names the
// tool, so it is known by the skill it is for, and a dropped one also by the
// skills of ours it names. Before 0.9.1 such an item had no "ours".
const isTwins = item => item.type === 'propose' && (Array.isArray(item.ours) || /^self-learn's skills? /.test(item.add || ''));
const twinsKey = item => `twins|${item.name}|${[...(item.ours || [])].sort().join(',')}`;
const dropKey = item => (Array.isArray(item.ours) ? twinsKey(item) : proposalKey(item));

function drop(items) {
  const keys = items.filter(item => item.type === 'propose').map(dropKey);
  if (!keys.length) return;
  store.update('pending.json', emptyPending(), pending => {
    pending.dropped = [...(pending.dropped || []), ...keys].slice(-DROPPED_KEPT);
  });
}

function addPending(items) {
  if (!items.length) return;
  store.update('pending.json', emptyPending(), pending => {
    for (const item of items) {
      if (item.type === 'propose' && [proposalKey(item), dropKey(item)].some(key => (pending.dropped || []).includes(key))) continue;
      if (isTwins(item)) {
        // One per skill: the newest text takes the place of the older ones.
        const older = pending.items.filter(other => isTwins(other) && other.name === item.name);
        pending.items = pending.items.filter(other => !older.includes(other));
        pending.items.push({ id: older.length ? older[0].id : `P${pending.next++}`, ...item });
        continue;
      }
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
