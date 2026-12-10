#!/usr/bin/env node
'use strict';

/**
 * Finds the database engine a project uses, from its files alone.
 *
 * Usage: node detect.js [project-dir]   (default: current directory)
 * Prints JSON: { engine, confidence, evidence: [{ file, line, signal, strength, scope }] }
 *
 * Only PostgreSQL is detected. The scanner reads manifests, ORM and container
 * config, SQL and source files, and .env.example files (for the URL scheme only).
 * It never reads .env or any other .env file, never prints a matched value,
 * makes no network calls and writes nothing. No dependencies.
 *
 * Strength:  strong  - a driver, ORM/config or container that names PostgreSQL
 *            medium  - SQL syntax or a driver import; strengthens, never decides alone
 * Scope:     dev     - the file sits in a test, example, docs or fixture path
 *            prod    - everything else
 */

const fs = require('fs');
const path = require('path');

const SKIP_DIRS = new Set(['node_modules', 'vendor', '.venv', 'dist', 'build', '.git']);
const LOCK_FILES = new Set([
  'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'composer.lock', 'Gemfile.lock',
  'Cargo.lock', 'poetry.lock', 'Pipfile.lock', 'uv.lock', 'go.sum',
]);
const DEV_DIRS = new Set([
  'test', 'tests', '__tests__', 'spec', 'specs', 'examples', 'example',
  'docs', 'doc', 'fixtures', '__fixtures__', '__mocks__',
]);
const MAX_BYTES = 1024 * 1024;

const SOURCE = /\.(js|mjs|cjs|jsx|ts|tsx|py|go|rb|php|java|kt|kts|cs|rs)$/i;
const CONFIG = /\.(json|ya?ml|xml|properties|toml|ini|cfg|conf|gradle|kts|prisma|csproj|txt|sql)$/i;
const TEXT = base => SOURCE.test(base) || CONFIG.test(base);
const isCompose = base => /^(docker-)?compose[^/]*\.ya?ml$/i.test(base);

const RULES = [
  // ---- strong: drivers in dependency manifests
  {
    strength: 'strong', label: 'PostgreSQL driver in package.json',
    files: base => base === 'package.json',
    re: /^\s*"(pg|pg-promise|postgres)"\s*:/,
  },
  {
    strength: 'strong', label: 'PostgreSQL driver in Python dependencies',
    files: base => /^requirements.*\.txt$/i.test(base) || ['Pipfile', 'pyproject.toml', 'setup.cfg', 'setup.py'].includes(base),
    re: /(?:^|["'\s,=])(psycopg2?(?:-binary)?|psycopg-binary|asyncpg|pg8000)(?:\[[^\]]*\])?\s*(?:$|[=<>~!;"',\s\]])/,
  },
  {
    strength: 'strong', label: 'PostgreSQL driver in go.mod',
    files: base => base === 'go.mod',
    re: /github\.com\/(jackc\/pgx|lib\/pq)/,
  },
  {
    strength: 'strong', label: 'PostgreSQL gem in Gemfile',
    files: base => base === 'Gemfile',
    re: /^\s*gem\s+["']pg["']/,
  },
  {
    strength: 'strong', label: 'PostgreSQL extension in composer.json',
    files: base => base === 'composer.json',
    re: /"ext-(pgsql|pdo_pgsql)"/,
  },
  {
    strength: 'strong', label: 'PostgreSQL driver in Maven or Gradle build',
    files: base => base === 'pom.xml' || /^build\.gradle(\.kts)?$/.test(base),
    re: /org\.postgresql|<artifactId>postgresql<\/artifactId>/,
  },
  {
    strength: 'strong', label: 'Npgsql package reference',
    files: base => /\.csproj$/i.test(base),
    re: /Include=["']Npgsql/,
  },
  {
    strength: 'strong', label: 'PostgreSQL crate in Cargo.toml',
    files: base => base === 'Cargo.toml',
    re: /^\s*(tokio-postgres|postgres)\s*=/,
  },
  // ---- strong: ORM and migration config that names PostgreSQL
  {
    strength: 'strong', label: 'Prisma datasource provider postgresql',
    files: base => /\.prisma$/i.test(base),
    re: /provider\s*=\s*["']postgres(ql)?["']/,
  },
  {
    strength: 'strong', label: 'Knex client pg in knexfile',
    files: base => /^knexfile\.(js|ts|mjs|cjs|json)$/.test(base),
    re: /client['"]?\s*:\s*['"](pg|postgres|postgresql)['"]/,
  },
  {
    strength: 'strong', label: 'Django PostgreSQL database backend',
    files: base => base.endsWith('.py'),
    re: /django\.(?:contrib\.gis\.)?db\.backends\.(?:postgresql|postgis)/,
  },
  {
    strength: 'strong', label: 'Alembic database URL with postgresql scheme',
    files: base => base === 'alembic.ini',
    re: /url\s*=\s*postgres(ql)?(\+\w+)?:\/\//,
  },
  {
    strength: 'strong', label: 'Rails database adapter postgresql',
    files: base => base === 'database.yml',
    re: /adapter\s*:\s*["']?postgres(ql)?\b/,
  },
  {
    strength: 'strong', label: 'TypeORM PostgreSQL type in ormconfig',
    files: base => /^ormconfig/.test(base),
    re: /type['"]?\s*:\s*['"]postgres(ql)?['"]/,
  },
  {
    strength: 'strong', label: 'Sequelize PostgreSQL dialect',
    files: base => /\.(js|ts|mjs|cjs|json)$/.test(base),
    re: /dialect['"]?\s*:\s*['"]postgres(ql)?['"]/,
  },
  {
    strength: 'strong', label: 'JDBC PostgreSQL URL in config or source',
    files: TEXT,
    re: /jdbc:postgresql:/,
  },
  // ---- strong: container images
  {
    strength: 'strong', label: 'PostgreSQL container image in compose file',
    files: isCompose,
    re: /^\s*image\s*:\s*["']?(?:[\w.-]+\/)?(?:postgres|postgresql|postgis)(?:[:@"'\s]|$)/,
  },
  {
    strength: 'strong', label: 'PostgreSQL base image in Dockerfile',
    files: base => /^Dockerfile(\..*)?$/i.test(base) || /\.dockerfile$/i.test(base),
    re: /^\s*FROM\s+(?:[\w.-]+\/)?(?:postgres|postgresql|postgis)(?::|@|\s|$)/i,
  },
  // ---- strong: example env file, URL scheme only (the value is never printed)
  {
    strength: 'strong', label: 'PostgreSQL URL scheme in example env file',
    files: base => /^\.env\.(example|sample|template)$/.test(base),
    re: /postgres(ql)?(\+\w+)?:\/\//i,
  },
  // ---- medium: SQL syntax and driver imports
  {
    strength: 'medium', label: 'PostgreSQL-only SQL syntax',
    files: base => /\.sql$/i.test(base),
    re: /\b(BIG)?SERIAL\b|\bTIMESTAMPTZ\b|\bJSONB\b|\bBYTEA\b|CREATE\s+EXTENSION/i,
  },
  {
    strength: 'medium', label: 'PostgreSQL driver import',
    files: SOURCE.test.bind(SOURCE),
    re: /(?:require\(\s*|from\s+|import\s+)["'](pg|pg-promise|postgres)["']|^\s*(?:import|from)\s+(psycopg2?|asyncpg)\b|github\.com\/(jackc\/pgx|lib\/pq)|import\s+org\.postgresql\.|using\s+Npgsql|use\s+(tokio_postgres|postgres)::|require\s+["']pg["']/,
  },
  {
    strength: 'medium', label: 'PostgreSQL connection URL in source code',
    files: SOURCE.test.bind(SOURCE),
    re: /postgres(ql)?(\+\w+)?:\/\//i,
  },
];

// Full-line comments in any supported language, including /* */ and <!-- --> blocks.
function commentedLines(lines) {
  const skip = new Array(lines.length).fill(false);
  let closer = null;
  lines.forEach((raw, i) => {
    const t = raw.trim();
    if (closer) {
      skip[i] = true;
      if (t.includes(closer)) closer = null;
      return;
    }
    if (t.startsWith('/*')) {
      skip[i] = true;
      if (!t.includes('*/', 2)) closer = '*/';
      return;
    }
    if (t.startsWith('<!--')) {
      skip[i] = true;
      if (!t.includes('-->')) closer = '-->';
      return;
    }
    if (/^(#|\/\/|--|;|\*)/.test(t)) skip[i] = true;
  });
  return skip;
}

function isDev(rel) {
  const parts = rel.split('/');
  const base = parts[parts.length - 1];
  return parts.slice(0, -1).some(dir => DEV_DIRS.has(dir))
    || /(\.test|\.spec)\.[^.]+$|^test_|_test\.[^.]+$/.test(base);
}

function* walk(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) yield* walk(full);
    } else if (entry.isFile()) {
      yield full;
    }
  }
}

function collectSignals(root) {
  const signals = [];
  for (const file of walk(root)) {
    const base = path.basename(file);
    if (LOCK_FILES.has(base)) continue;
    // Real env files (.env, .env.local, ...) are never opened, only *.example/sample/template.
    if (/^\.env/.test(base) && !/^\.env\.(example|sample|template)$/.test(base)) continue;
    const rules = RULES.filter(rule => rule.files(base));
    if (rules.length === 0) continue;
    let size;
    try {
      size = fs.statSync(file).size;
    } catch {
      continue;
    }
    if (size > MAX_BYTES) continue;
    const buf = fs.readFileSync(file);
    if (buf.includes(0)) continue; // binary
    const lines = buf.toString('utf8').split(/\r?\n/);
    const skip = commentedLines(lines);
    const rel = path.relative(root, file).split(path.sep).join('/');
    const scope = isDev(rel) ? 'dev' : 'prod';
    for (const rule of rules) {
      lines.forEach((line, i) => {
        if (!skip[i] && rule.re.test(line)) {
          signals.push({ file: rel, line: i + 1, signal: rule.label, strength: rule.strength, scope });
        }
      });
    }
  }
  const order = { strong: 0, medium: 1 };
  signals.sort((a, b) => order[a.strength] - order[b.strength]
    || (a.file < b.file ? -1 : a.file > b.file ? 1 : 0)
    || a.line - b.line
    || (a.signal < b.signal ? -1 : a.signal > b.signal ? 1 : 0));
  return signals;
}

function decide(signals) {
  const strongProd = signals.some(s => s.strength === 'strong' && s.scope === 'prod');
  const strongDev = signals.some(s => s.strength === 'strong' && s.scope === 'dev');
  const mediumProd = signals.some(s => s.strength === 'medium' && s.scope === 'prod');
  if (strongProd) return { engine: 'postgresql', confidence: 'high' };
  if (strongDev) return { engine: 'postgresql', confidence: mediumProd ? 'medium' : 'low' };
  return { engine: null, confidence: 'none' };
}

function detect(root) {
  const evidence = collectSignals(root);
  return { ...decide(evidence), evidence };
}

if (require.main === module) {
  const arg = process.argv[2] || process.cwd();
  const root = path.resolve(arg);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    console.error(`not a directory: ${arg}`);
    process.exit(2);
  }
  process.stdout.write(`${JSON.stringify(detect(root), null, 2)}\n`);
}

module.exports = { detect, commentedLines };
