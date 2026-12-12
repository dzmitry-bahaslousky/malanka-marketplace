'use strict';

/**
 * Turns one findskills.org search response into the result list shown to the user.
 * Makes no network calls, writes no files, has no dependencies.
 *
 * CLI: the skill pipes curl into it. curl is run with -w "\n%{http_code}", so
 * stdin is the response body followed by a last line with the HTTP status:
 *   curl ... | node format.js
 * Whether a key is set is read from FINDSKILLS_API_KEY (only set/unset; the key
 * itself is never printed). Exit code is the `code` below.
 *
 * Every result keeps its findskills.org link and its author, as the API terms
 * require. When the API sends no author, the line says so instead of being dropped.
 *
 * format(status, body, { hasKey }) -> { code, text }
 *   code 0: results printed (maybe none found), 2: rate limit (429), 1: any other error.
 */

const SITE = 'https://findskills.org';
const SOURCE_LINE = `Источник: FindSkills.org — ${SITE}`;
const DESCRIPTION_MAX = 200;
const NO_AUTHOR = 'автор не передан API';
const NO_AUTHOR_HINT = ' (нужен ключ FINDSKILLS_API_KEY)';

// Splits curl output "<body>\n<status>" into its parts.
function splitCurlOutput(raw) {
  const text = String(raw || '').replace(/\s+$/, '');
  const m = text.match(/(?:^|\n)(\d{3})$/);
  if (!m) return { status: 0, body: text };
  return { status: Number(m[1]), body: text.slice(0, text.length - m[0].length) };
}

function parseBody(body) {
  try { return JSON.parse(body); } catch { return null; }
}

function short(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  return clean.length > DESCRIPTION_MAX ? `${clean.slice(0, DESCRIPTION_MAX - 1)}…` : clean;
}

function pageUrl(skill) {
  return skill.id ? `${SITE}/skills/${encodeURIComponent(skill.id)}` : SITE;
}

function formatSkill(skill, n, hasKey) {
  const noAuthor = hasKey ? NO_AUTHOR : NO_AUTHOR + NO_AUTHOR_HINT;
  const lines = [`${n}. **${skill.name || skill.id || 'без имени'}**`];
  lines.push(skill.author ? `   - Автор: ${skill.author}` : `   - ${noAuthor}`);
  lines.push(`   - На findskills.org: ${pageUrl(skill)}`);
  if (skill.url) lines.push(`   - Исходник: ${skill.url}`);
  const facts = [skill.category, skill.safety_label && `безопасность: ${skill.safety_label}`,
    Number.isInteger(skill.stars) && `★ ${skill.stars}`].filter(Boolean);
  if (facts.length) lines.push(`   - ${facts.join(', ')}`);
  if (skill.description) lines.push(`   - ${short(skill.description)}`);
  return lines.join('\n');
}

function footer(skills, hasKey) {
  const lines = ['', SOURCE_LINE];
  if (!hasKey && skills.some(s => !s.author)) {
    lines.push('Без ключа API не отдаёт авторов и ссылки на исходники. Ключ бесплатный: https://findskills.org/developers');
  }
  return lines.join('\n');
}

function rateLimitText(data, status) {
  const wait = data && Number.isInteger(data.retry_after_seconds) ? data.retry_after_seconds : null;
  const reason = data && data.error ? `\nОтвет сервера: ${data.error}` : '';
  return `findskills.org: лимит запросов исчерпан (HTTP ${status}). Повторять не нужно` +
    `${wait ? `, ждать примерно ${Math.ceil(wait / 60)} мин.` : '.'}${reason}`;
}

function format(status, body, { hasKey = false } = {}) {
  const text = String(body || '');
  const data = parseBody(text);
  if (status === 429) return { code: 2, text: rateLimitText(data, status) };
  if (status !== 200 || !data || !Array.isArray(data.skills)) {
    const why = data && data.error ? data.error : (text.slice(0, 200) || 'пустой ответ');
    return { code: 1, text: `findskills.org: ошибка HTTP ${status || '?'}: ${why}` };
  }
  const skills = data.skills;
  if (skills.length === 0) {
    return { code: 0, text: `Ничего не найдено по запросу «${data.query || ''}».${footer(skills, hasKey)}` };
  }
  const head = `Найдено ${data.total ?? skills.length}, показаны ${skills.length} (запрос «${data.query || ''}»):`;
  const list = skills.map((s, i) => formatSkill(s, i + 1, hasKey)).join('\n\n');
  return { code: 0, text: [head, '', list, footer(skills, hasKey)].join('\n') };
}

function hideKey(text, key) {
  return key ? String(text).split(key).join('***') : String(text);
}

function run(raw, env = process.env) {
  const key = String(env.FINDSKILLS_API_KEY || '').trim();
  const { status, body } = splitCurlOutput(raw);
  if (!status && !body) {
    return { code: 1, text: 'findskills.org: curl ничего не вернул (нет сети или неверная команда).' };
  }
  const { code, text } = format(status, body, { hasKey: Boolean(key) });
  return { code, text: hideKey(text, key) };
}

module.exports = { format, run, splitCurlOutput, SOURCE_LINE };

if (require.main === module) {
  const chunks = [];
  process.stdin.on('data', c => chunks.push(c));
  process.stdin.on('end', () => {
    const { code, text } = run(Buffer.concat(chunks).toString('utf8'));
    process.stdout.write(`${text}\n`);
    process.exitCode = code;
  });
}
