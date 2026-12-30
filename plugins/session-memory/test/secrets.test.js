'use strict';

// All values here are made up. Keys with a known form are put together from
// parts, so that secret scanners do not take this file for a leak.

const test = require('node:test');
const assert = require('node:assert');
const { mask } = require('../scripts/lib/secrets');

const same = texts => { for (const text of texts) assert.strictEqual(mask(text), text); };
const masks = pairs => {
  for (const [text, expected] of pairs) {
    assert.strictEqual(mask(text), expected);
    assert.strictEqual(mask(expected), expected, 'masking twice changes nothing more');
  }
};

test('secrets: the value given to a password, token, secret or key is masked', () => masks([
  ['DB_PASSWORD=hunter2', 'DB_PASSWORD=***'],
  ['DB_PASS=letmein', 'DB_PASS=***'],
  ['spring.datasource.password: letmein', 'spring.datasource.password: ***'],
  ['password: "two words 9"', 'password: "***"'],
  ['{"password":"example","user":"bob"}', '{"password":"***","user":"bob"}'],
  ['{\\"clientSecret\\": \\"abcDEF\\"}', '{\\"clientSecret\\": \\"***\\"}'],
  ['apiKey = "zzzyyyxxx", x-api-key: 9f8e7d6c5b.', 'apiKey = "***", x-api-key: ***.'],
  ['password=ab,cd12;e', 'password=***'],
  ['const password: string = "example"', 'const password: string = "***"'],
  ['${DB_PASSWORD:-hunter2}', '${DB_PASSWORD:***}'],
  ['<password>example</password>', '<password>***</password>'],
  ['password for the test server: qwe123', 'password for the test server: ***'],
  ['пароль: йцукен, токен = 12ab34cd', 'пароль: ***, токен = ***'],
]));

test('secrets: options, headers and addresses are masked', () => masks([
  ['mysql --password s3cret -h db', 'mysql --password *** -h db'],
  ['run --db-password=s3cret --api-key abcd1234', 'run --db-password=*** --api-key ***'],
  ['Authorization: Bearer abc123def456', 'Authorization: Bearer ***'],
  ['Authorization: Basic dXNlcjpwYXNz', 'Authorization: Basic ***'],
  ['postgres://bob:p@ss@db/shop', 'postgres://bob:***@db/shop'],
  ['curl -u bob:letmein http://shop', 'curl -u bob:*** http://shop'],
]));

test('secrets: keys with a known form are masked wherever they stand', () => {
  const key = (...parts) => parts.join('');
  const body = 'a1B2'.repeat(9);
  for (const value of [
    key('gh', 'p_', body), key('github', '_pat_', body), key('gl', 'pat-', body), key('AK', 'IA', 'ABCD'.repeat(4)),
    key('sk', '-ant-api03-', body), key('xo', 'xb-', body), key('AI', 'za', body), key('sk', '_live_', body),
    key('ey', 'J', body, '.ey', 'J', body, '.', body), key('123456789', ':', body.slice(1)),
    key('-----BEGIN ', 'RSA PRIVATE KEY-----\n', body, '\n-----END ', 'RSA PRIVATE KEY-----'),
  ]) assert.strictEqual(mask(`use ${value} here`), 'use *** here');
  assert.strictEqual(mask(key('-----BEGIN ', 'PRIVATE KEY-----\n', body, '\ncut')), '***', 'the end line was cut off');
});

test('secrets: ordinary text, code and references stay', () => same([
  'Fix the password reset page', 'token: expired', 'token: refresh fails after logout', 'the token expired: 401 returned',
  'max_tokens: 4096', '# pass 269', 'token == null', 'const token = getToken()', 'password = request.body.password',
  'password: string', 'DB_PASSWORD=$DB_PASSWORD', 'password: ${DB_PASSWORD}', 'password=${{ secrets.DB_PASSWORD }}',
  'PWD=/work/shop', '--password-stdin', 'run with the --token flag', 'Bearer authentication fails', 'docker run -u 1000:1000 shop',
  '### Keys\nTICKET-7, src/webhook.ts, 6eaea79', 'user@host:/path', 'http://localhost:8080/a@b',
]));

test('secrets: a long line does not hold up the session', () => {
  const start = Date.now();
  for (const part of ['a', 'password ', 'token: ', 'x-', "password='", 'http://', 'curl ', '--a', 'sk-1', 'Bearer ']) mask(part.repeat(20000));
  assert.ok(Date.now() - start < 5000);
});
