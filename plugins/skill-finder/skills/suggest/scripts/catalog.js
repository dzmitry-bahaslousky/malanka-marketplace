'use strict';

/**
 * Shortens `claude plugin list --available --json` (several megabytes when a big
 * marketplace is added) to the plugins of one marketplace.
 * Makes no network calls, writes no files, has no dependencies.
 *
 * CLI: claude plugin list --available --json | node catalog.js [marketplace]
 *      codex plugin list --marketplace <name> --available --json | node catalog.js <name>
 *
 * catalog(raw, { marketplace, cwd }) -> { code, text }
 *   code 0: list printed, 1: bad input or an unknown marketplace.
 */

const path = require('path');

const DEFAULT_MARKETPLACE = 'malanka-marketplace';

const oneLine = text => String(text || '').replace(/\s+/g, ' ').trim();

// A plugin installed with scope local or project belongs to one folder only.
function belongsHere(plugin, cwd) {
  if (!plugin.projectPath) return true;
  const rel = path.relative(plugin.projectPath, cwd);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

function catalog(raw, { marketplace = DEFAULT_MARKETPLACE, cwd = process.cwd() } = {}) {
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    data = null;
  }
  if (!data || !Array.isArray(data.installed) || !Array.isArray(data.available)) {
    return { code: 1, text: 'Could not read the plugin list. Check that `claude plugin list --available --json` works.' };
  }

  const suffix = `@${marketplace}`;
  const installed = data.installed
    .map(p => ({ ...p, id: String(p.id || p.pluginId) })) // Codex calls it pluginId
    .filter(p => p.id.endsWith(suffix))
    .map(p => ({ ...p, name: p.id.slice(0, -suffix.length) }));
  const available = data.available.filter(p => p.marketplaceName === marketplace);

  if (!installed.length && !available.length) {
    const known = [...new Set(data.available.map(p => p.marketplaceName))].filter(Boolean).sort();
    return {
      code: 1,
      text: `No plugins from the marketplace "${marketplace}". Marketplaces with plugins here: ${known.join(', ') || 'none'}.`,
    };
  }

  const names = list => [...new Set(list.map(p => p.name))].sort();
  const on = names(installed.filter(p => p.enabled));
  const off = names(installed.filter(p => !p.enabled && belongsHere(p, cwd))).filter(n => !on.includes(n));
  const rest = available
    .filter(p => !on.includes(p.name) && !off.includes(p.name))
    .sort((a, b) => (a.name < b.name ? -1 : 1));

  // An installed plugin can also be in `available`; then its description is known.
  const described = name => {
    const found = available.find(p => p.name === name);
    return found ? `- ${name}: ${oneLine(found.description)}` : `- ${name}`;
  };

  return {
    code: 0,
    text: [
      `Marketplace: ${marketplace}`,
      `Already on for this project: ${on.join(', ') || 'none'}`,
      ...(off.length ? ['', 'Installed but switched off here:', ...off.map(described)] : []),
      '',
      'Can be installed:',
      ...(rest.length ? rest.map(p => described(p.name)) : ['- none']),
    ].join('\n'),
  };
}

if (require.main === module) {
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', chunk => { raw += chunk; });
  process.stdin.on('end', () => {
    const { code, text } = catalog(raw, { marketplace: process.argv[2] || undefined });
    console.log(text);
    process.exitCode = code;
  });
}

module.exports = { catalog };
