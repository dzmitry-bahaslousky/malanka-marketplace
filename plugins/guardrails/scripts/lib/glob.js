'use strict';

// File patterns, in the style of .gitignore:
//   "checkstyle.xml"  a name with no slash matches at any depth, file or folder
//   "auth"            so this matches every file inside any folder named auth
//   "config/*.yml"    a pattern with a slash is matched from the project root
//   "**/build/**"     "**" crosses folders, "*" stays inside one
// Matching ignores upper and lower case, because macOS and Windows do.

function escapeRegex(text) {
  return text.replace(/[.+^${}()|[\]\\]/g, '\\$&');
}

function globToRegex(pattern) {
  let p = String(pattern).trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');
  const anywhere = !p.includes('/');
  p = p.replace(/^\//, '');
  let body = '';
  for (let i = 0; i < p.length; i++) {
    if (p.startsWith('**/', i)) {
      body += '(?:.*/)?';
      i += 2;
    } else if (p.startsWith('**', i)) {
      body += '.*';
      i += 1;
    } else if (p[i] === '*') {
      body += '[^/]*';
    } else if (p[i] === '?') {
      body += '[^/]';
    } else {
      body += escapeRegex(p[i]);
    }
  }
  return new RegExp(`^${anywhere ? '(?:.*/)?' : ''}${body}(?:/.*)?$`, 'i');
}

// paths: one or more forward-slash paths for the same file (for example the
// path as written and the path after following links).
function matchesAny(paths, patterns) {
  for (const pattern of patterns) {
    if (typeof pattern !== 'string' || !pattern.trim()) continue;
    const regex = globToRegex(pattern);
    if (paths.some(p => regex.test(p))) return pattern;
  }
  return null;
}

module.exports = { globToRegex, matchesAny };
