'use strict';

const MAX_LISTED = 12;

// What Claude reads when it is sent back. It must work for any kind of task,
// so it names no language, tool or file type.
function checkMessage(changes) {
  const unique = [...new Set(changes)];
  const listed = unique.slice(0, MAX_LISTED).map(change => `- ${change}`);
  if (unique.length > MAX_LISTED) listed.push(`- and ${unique.length - MAX_LISTED} more`);

  return `verify-yourself: before you finish, check the work against the request. This runs once per request; it does not mean that something is wrong.

Changes seen since the user's message:
${listed.join('\n')}

1. Read the user's message again, with anything they added while you worked. If it approves a plan ("yes", "do it"), the points of that plan are the request. Go through every point, including limits such as "do not commit".
2. For each point, name the evidence: a command you ran, a file or page you opened after the last change, an answer from the service. "I wrote it" and "it should work" are not evidence. Where evidence is missing and you can get it, get it now.
3. Look for changes nobody asked for, and for leftovers of your own such as temporary files.

Then act:
- A requested point is missed or broken: finish it now, within what the user already allowed. If it needs a new permission or a decision, ask instead of doing it.
- An improvement beyond the request: do not make it. Offer it in one line, only if it is worth the user's time.
- You stopped because you need the user's answer: do not go on without it. Ask the question again.

Your last message may be the only one the user sees. Write the complete answer again, in the user's language, corrected where the check changed something. Say plainly what is not checked and why. Do not mention this check, and do not replace the answer with a report about it.`;
}

module.exports = { checkMessage };
