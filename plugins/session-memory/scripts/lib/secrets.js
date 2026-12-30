'use strict';

// Replaces the values of passwords, tokens, secrets and API keys with "***".
//
// Used on everything that is written to a notes file or sent to the model that
// writes the summary. Call it before a text is cut to a length: the first half
// of a key no longer looks like a key, but is still half of a key.
//
// It finds what looks like a secret. A password in a plain sentence ("the
// password is ...") does not, so this lowers the risk and does not remove it.

const MASK = '***';

// The patterns look only a limited distance ahead and back: this runs after every
// answer, and an unlimited one takes minutes on a long line.

// Keys that are recognised by their own form, wherever they stand.
const KNOWN = [
  // Without its end line (the text was cut) the rest of the text is the key.
  /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----[\s\S]*?(?:-----END [A-Z0-9 ]+-----|$)/g,
  /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g, // AWS
  /\bgh[pousr]_[A-Za-z0-9]{20,}|\bgithub_pat_\w{20,}/g,
  /\bglpat-[\w-]{20,}/g, // GitLab
  /\bxox[abeoprs]-[\w-]{10,}/g, // Slack
  /\bsk-(?=[\w-]{0,200}\d)[\w-]{20,}/g, // OpenAI, Anthropic
  /\bAIza[\w-]{30,}|\bGOCSPX-[\w-]{20,}/g, // Google
  /\b[sr]k_(?:live|test)_[A-Za-z0-9]{16,}/g, // Stripe
  /\bnpm_[A-Za-z0-9]{36}/g,
  /\bpypi-[\w-]{50,}/g,
  /\bhf_[A-Za-z0-9]{30,}/g, // Hugging Face
  /\b\d{8,10}:[\w-]{35}(?![\w-])/g, // Telegram bot
  /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}(?:\.[\w-]*)?/g, // JWT
];
const SLACK_WEBHOOK = /(hooks\.slack\.com\/services\/)[\w/]+/g;
const BEARER = /\b(Bearer\s{1,5})(?=[\w.~+/=-]{0,200}\d)[\w.~+/=-]{8,}/gi;
const BASIC = /(Authorization["'\\]*\s*[:=]\s*["'\\]*(?:Basic|Token)\s+)[^\s"'\\]+/gi;
const URL_PASSWORD = /\b([a-z][a-z0-9+.-]{1,20}:\/\/[^\s:/@"'`]{0,100}:)([^\s/"'`]{1,200})(?=@)/gi;
const CURL_USER = /(\bcurl\b[^\n]{0,200}?\s(?:-u|--user)[ =]?["']?[^\s:"']{1,100}:)([^\s"']+)/g;

// Names whose value is a secret. The part before the word does not matter:
// DB_PASSWORD, clientSecret and spring.datasource.password all end in one.
const PASSWORD_NAMES = 'password|passwd|passphrase|pwd|(?<=[a-z0-9][_-])pass|парол[ьяюе]';
const KEY_NAMES = 'secret|token|(?:api|access|private|secret|auth|encryption|signing)[ _-]?key|токена?|секрета?|api[ -]?ключа?';
const NAME = `(${PASSWORD_NAMES}|${KEY_NAMES})(?:[_-]?(?:prod|production|live|dev|stage|staging|test|old|new|\\d+))?`;
// In quotes: up to the same quote. Without quotes: up to the next space, or to
// the next field of a JSON object written on one line.
const VALUE = '(?:(\\\\?["\'`])((?:(?!\\3)[^\\n]){1,300}?)\\3|(\\$\\{\\{[^}\\n]{0,100}\\}\\}|(?:(?!,\\\\?["\'])\\S)+))';
const ASSIGNED = new RegExp(`${NAME}["'\`\\\\\\]]*([ \\t]*(?::[ \\t]*[\\w<>?]+[ \\t]*=(?!=)|=>|:=|=(?!=)|:(?!:))[ \\t]*)${VALUE}`, 'gi');
const FLAG = new RegExp(`(?<=--[\\w-]{0,40})${NAME}([ \\t]+)(?!-)${VALUE}`, 'gi');
const XML = new RegExp(`${NAME}(>)()()([^<\\n]+)(?=</)`, 'gi');
// "password for the test server: ...": only a value with a digit counts here.
const DESCRIBED = new RegExp(`${NAME}((?:[ \\t]+[\\p{L}\\d_-]{1,30}){1,4}[ \\t]*[:=][ \\t]*)${VALUE}`, 'giu');

// Words that stand after "token:" or "--password" without being the value.
const ORDINARY = /^(?:null|undefined|none|nil|true|false|string|str|boolean|bool|number|int|any|object|required|optional|missing|empty|invalid|expired|wrong|unset|bearer|basic|await|new|flag|option|parameter|argument|field|value|and|or|is|for|in|to|not|no|нет|неверный|истёк|истек)$/i;
// A reference to a value that is kept elsewhere. "${NAME:-value}" is not one.
const REFERENCE = /^(?:\$\{[\w.]+\}|\$\([^)]*\)?|\$[A-Z_][A-Z0-9_]*|\$\w*(?:pass|token|secret|key)\w*|\$?\{\{[^}]*\}*|<[^>]*>|%\w+%|\*+|(?:process\.env|os\.environ|os\.getenv|secrets|env)[.[(].*)$/i;
const IS_PASSWORD = new RegExp(`^(?:${PASSWORD_NAMES.replace('(?<=[a-z0-9][_-])', '')})$`, 'i');

function isSecret(name, value, sure) {
  if (!value || ORDINARY.test(value) || REFERENCE.test(value)) return false;
  // Code: "getToken()", "request.body.password".
  if (/^[A-Za-z_][\w.]*\(/.test(value) || /^[A-Za-z_]+(?:\.[A-Za-z_]+)+$/.test(value)) return false;
  // The shell's current folder.
  if (/^pwd$/i.test(name) && /^[/~]/.test(value)) return false;
  if (sure || IS_PASSWORD.test(name)) return true;
  // "token: refresh" is a remark, "token: 8f2c..." is a token.
  return /\d/.test(value) || value.length >= 16;
}

function hide(text, pattern, isSure) {
  return text.replace(pattern, (whole, name, between, quote, quoted, bare) => {
    if (quote) {
      if (!isSecret(name, quoted, true)) return whole;
      return `${whole.slice(0, whole.length - quoted.length - quote.length)}${MASK}${quote}`;
    }
    const end = /["'`,;.)\]}\\]*$/.exec(bare)[0];
    // "${NAME}" and "getToken()" end in a bracket of their own.
    if (REFERENCE.test(bare)) return whole;
    const value = bare.slice(0, bare.length - end.length);
    if (!isSecret(name, value, isSure(between, value))) return whole;
    return `${whole.slice(0, whole.length - bare.length)}${MASK}${end}`;
  });
}

function mask(input) {
  let text = String(input);
  for (const pattern of KNOWN) text = text.replace(pattern, MASK);
  text = text
    .replace(SLACK_WEBHOOK, `$1${MASK}`)
    .replace(BEARER, `$1${MASK}`)
    .replace(BASIC, `$1${MASK}`)
    .replace(URL_PASSWORD, (whole, before, value) => (REFERENCE.test(value) ? whole : before + MASK))
    .replace(CURL_USER, (whole, before, value) => (REFERENCE.test(value) ? whole : before + MASK));
  // "TOKEN=value" without spaces is an assignment for certain.
  text = hide(text, ASSIGNED, between => between === '=');
  text = hide(text, FLAG, () => false);
  text = hide(text, XML, () => false);
  return text.replace(DESCRIBED, (whole, name, between, quote, quoted, bare) => {
    const value = quote ? quoted : bare;
    return /\d/.test(value) && !/^\d{1,4}\W*$/.test(value) && isSecret(name, value, true) ? `${whole.slice(0, whole.length - value.length - (quote || '').length)}${MASK}${quote || ''}` : whole;
  });
}

module.exports = { mask, MASK };
