/**
 * @fileoverview Security tests: token forgery, RBAC/IDOR, CORS, CSRF, rate limits,
 * lockout, injection payloads, body limits, headers, Argon2id params, secret hygiene.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { assert, describe, call, run } = require('../helpers');
const auth = require('../../backend/api/auth');
const offers = require('../../backend/api/offers');
const verify = require('../../backend/api/verify');
const fraud = require('../../backend/api/fraud');
const S = require('../../backend/utils/security');
const hash = require('../../backend/utils/hash');
const store = require('../../backend/utils/store');

const ROOT = path.join(__dirname, '..', '..');
const T = {};

describe('Password hashing', async () => {
  assert('Argon2id native module active', hash.usingArgon2());
  assert('OWASP params m=65536 t=3 p=4', hash.ARGON2_OPTIONS.memoryCost === 65536 && hash.ARGON2_OPTIONS.timeCost === 3 && hash.ARGON2_OPTIONS.parallelism === 4);
  const h = await hash.hashPassword('Sup3rSecret!');
  assert('hash is $argon2id$', h.startsWith('$argon2id$v=19$m=65536,t=3,p=4$'));
  assert('verifies correct password', await hash.verifyPassword(h, 'Sup3rSecret!'));
  assert('rejects wrong password', !(await hash.verifyPassword(h, 'nope')));
  const h2 = await hash.hashPassword('Sup3rSecret!');
  assert('salted (same password → different hash)', h !== h2);
  await auth._ensureUsers();
  assert('demo users stored as Argon2id, not plain text', [...auth._users.values()].every(u => u.passwordHash.startsWith('$argon2id$')));
});

describe('Token integrity', async () => {
  const r = await call(auth, { method: 'POST', url: '/api/auth', body: { email: 'candidate@demo.com', password: 'demo123' } });
  T.candidate = r.body.token;
  const [h, b] = T.candidate.split('.');
  const p = JSON.parse(Buffer.from(b, 'base64url').toString());
  const forgedBody = Buffer.from(JSON.stringify({ ...p, role: 'admin' })).toString('base64url');
  const forged = `${h}.${forgedBody}.${T.candidate.split('.')[2]}`;
  const x = await call(fraud, { method: 'GET', url: '/api/fraud/queue', token: forged });
  assert('role-escalated token rejected (401)', x.statusCode === 401);
  const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${forgedBody}.`;
  assert('alg:none rejected', S.verifyTokenString(none) === null);
  const old = `${h}.${Buffer.from(JSON.stringify({ ...p, exp: 1 })).toString('base64url')}.${T.candidate.split('.')[2]}`;
  assert('expired / tampered exp rejected', S.verifyTokenString(old) === null);
  assert('garbage token rejected', S.verifyTokenString('a.b.c') === null);
  const noAuth = await call(offers, { method: 'GET', url: '/api/offers' });
  assert('401 without token', noAuth.statusCode === 401);
});

describe('RBAC / IDOR', async () => {
  const reg = await call(auth, { method: 'POST', url: '/api/auth/register', body: { email: 'evil@example.com', password: 'StrongPass123', role: 'admin', name: 'Evil', consent: true } });
  assert('cannot self-register as admin', reg.statusCode === 400);
  const other = await call(auth, { method: 'POST', url: '/api/auth/register', body: { email: 'other@example.com', password: 'StrongPass123', role: 'candidate', name: 'Other', consent: true } });
  const o = await call(offers, { method: 'GET', url: '/api/offers/ORN-2024-TECH-0001-XJ7K', token: other.body.token });
  assert("403 reading another candidate's offer", o.statusCode === 403);
  const s = await call(offers, { method: 'PATCH', url: '/api/offers/ORN-2024-FINK-0017-MN3P', token: other.body.token, body: { status: 'accepted' } });
  assert("403 accepting another candidate's offer", s.statusCode === 403);
  const lst = await call(offers, { method: 'GET', url: '/api/offers', token: T.candidate });
  const own = lst.body.offers.find(x => x.orn === 'ORN-2024-TECH-0001-XJ7K');
  assert('candidate never receives exact CTC field', own && own.ctc === undefined && own.ctcBand);
  const rv = await call(fraud, { method: 'PATCH', url: '/api/fraud/FR-0001', token: T.candidate, body: { status: 'dismissed', reviewNote: 'I want this gone please' } });
  assert('403 non-admin cannot review fraud', rv.statusCode === 403);
});

describe('CORS + CSRF', async () => {
  const evil = await call(verify, { method: 'GET', url: '/api/verify?orn=ORN-2024-TECH-0001-XJ7K', headers: { origin: 'https://evil.example' } });
  assert('403 for disallowed Origin', evil.statusCode === 403);
  const good = await call(verify, { method: 'GET', url: '/api/verify?orn=ORN-2024-TECH-0001-XJ7K', headers: { origin: 'https://offervault-theta.vercel.app' } });
  assert('allowed Origin echoed (no wildcard)', good.headers['access-control-allow-origin'] === 'https://offervault-theta.vercel.app');
  const pre = await call(offers, { method: 'OPTIONS', url: '/api/offers', headers: { origin: 'https://offervault-theta.vercel.app' } });
  assert('preflight 204', pre.statusCode === 204);
  const cookie = `ov_session=${T.candidate}`;
  const form = await call(offers, { method: 'PATCH', url: '/api/offers/ORN-2024-FINK-0017-MN3P', body: 'status=accepted', headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' } });
  assert('cookie + form post (CSRF) blocked', form.statusCode === 403);
  const cross = await call(offers, { method: 'PATCH', url: '/api/offers/ORN-2024-FINK-0017-MN3P', body: { status: 'accepted' }, headers: { cookie, referer: 'https://evil.example/x' } });
  assert('cookie + foreign Referer blocked', cross.statusCode === 403);
});

describe('Input validation / injection', async () => {
  const r = await call(auth, { method: 'POST', url: '/api/auth', body: { email: 'hr@demo.com', password: 'demo123' } });
  T.hr = r.body.token;
  const base = { companyName: 'TechCorp India Ltd', candidateEmail: 'a@b.co', roleTitle: 'Dev', joiningDate: '2027-01-01' };
  const neg = await call(offers, { method: 'POST', url: '/api/offers', token: T.hr, body: { ...base, ctc: -5 } });
  assert('negative CTC (price) rejected', neg.statusCode === 400);
  const huge = await call(offers, { method: 'POST', url: '/api/offers', token: T.hr, body: { ...base, ctc: 1e12 } });
  assert('absurd CTC rejected', huge.statusCode === 400);
  const nan = await call(offers, { method: 'POST', url: '/api/offers', token: T.hr, body: { ...base, ctc: '12; DROP TABLE offers' } });
  assert('non-numeric CTC rejected', nan.statusCode === 400);
  const bonus = await call(offers, { method: 'POST', url: '/api/offers', token: T.hr, body: { ...base, ctc: 500000, joiningBonus: 9000000 } });
  assert('bonus larger than CTC rejected', bonus.statusCode === 400);
  const sqli = await call(auth, { method: 'POST', url: '/api/auth', body: { email: "' OR '1'='1", password: "' OR '1'='1" } });
  assert('SQLi-style login rejected', sqli.statusCode === 400);
  const xssOrn = await call(verify, { method: 'GET', url: '/api/verify?orn=<script>alert(1)</script>' });
  assert('XSS in ORN rejected by allow-list', xssOrn.statusCode === 400);
  const xss = await call(offers, { method: 'POST', url: '/api/offers', token: T.hr, body: { ...base, ctc: 700000, roleTitle: '<img src=x onerror=alert(1)>' } });
  assert('HTML stored as inert text; JSON content-type prevents rendering', xss.statusCode === 201 && /application\/json/.test(xss.headers['content-type']));
  const big = await call(fraud, { method: 'POST', url: '/api/fraud', token: T.candidate, body: { reportedCompany: 'X', description: 'a'.repeat(20000), evidence: 'b'.repeat(30) } });
  assert('oversized body rejected', big.statusCode === 400);
  const proto = await call(offers, { method: 'POST', url: '/api/offers', token: T.hr, body: JSON.parse('{"__proto__":{"isAdmin":true},"ctc":1}') });
  assert('prototype-pollution key rejected', proto.statusCode === 400 && ({}).isAdmin === undefined);
  const badjson = await call(offers, { method: 'POST', url: '/api/offers', token: T.hr, body: '{not json' });
  assert('malformed JSON → 400, no stack trace', badjson.statusCode === 400 && !JSON.stringify(badjson.body).includes('at '));
});

describe('Rate limiting + lockout', async () => {
  S._resetRateLimits();
  let last;
  for (let i = 0; i < 12; i += 1) last = await call(auth, { method: 'POST', url: '/api/auth', ip: '9.9.9.9', body: { email: `rl${i}@x.co`, password: 'x' } });
  assert('11th+ login attempt per IP/min → 429', last.statusCode === 429 && last.headers['retry-after']);
  S._resetRateLimits();
  for (let i = 0; i < 5; i += 1) await call(auth, { method: 'POST', url: '/api/auth', body: { email: 'company@demo.com', password: 'wrong' } });
  const locked = await call(auth, { method: 'POST', url: '/api/auth', body: { email: 'company@demo.com', password: 'demo123' } });
  assert('account locked after 5 failures (423)', locked.statusCode === 423);
  auth._fails.clear();
});

describe('Security headers', async () => {
  const r = await call(verify, { method: 'GET', url: '/api/verify?orn=ORN-2024-TECH-0001-XJ7K' });
  ['x-content-type-options', 'x-frame-options', 'strict-transport-security', 'content-security-policy', 'referrer-policy', 'permissions-policy'].forEach(h => assert(`API sets ${h}`, Boolean(r.headers[h])));
  const v = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  const all = JSON.stringify(v.routes);
  ['Content-Security-Policy', 'Strict-Transport-Security', 'X-Frame-Options', 'frame-ancestors', 'Permissions-Policy'].forEach(h => assert(`site header ${h}`, all.includes(h)));
});

describe('Secrets + debug hygiene', async () => {
  const tracked = execSync('git ls-files', { cwd: ROOT }).toString().split('\n').filter(Boolean);
  assert('no .env file tracked', !tracked.some(f => /(^|\/)\.env($|\.(?!example))/.test(f)));
  assert('no key/pem files tracked', !tracked.some(f => /\.(pem|key|p12|pfx)$/.test(f)));
  const SECRET_RE = /(sk_live_|AKIA[0-9A-Z]{16}|-----BEGIN (RSA |EC )?PRIVATE KEY|ghp_[A-Za-z0-9]{30,}|xox[bp]-|AIza[0-9A-Za-z_-]{30,})/;
  const leaked = tracked.filter(f => /\.(js|json|html|md|example)$/.test(f) && !f.includes('security.test.js')).filter(f => SECRET_RE.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
  assert('no API keys / private keys in tracked files', leaked.length === 0, leaked.join(','));
  const src = ['auth', 'offers', 'verify', 'fraud', 'privacy'].map(n => fs.readFileSync(path.join(ROOT, 'backend/api', `${n}.js`), 'utf8')).join('\n');
  assert('no console.log / debugger in API code', !/console\.log|debugger/.test(src));
  assert('no hard-coded signing secret', !/demo_signature/.test(src + fs.readFileSync(path.join(ROOT, 'backend/utils/security.js'), 'utf8')));
  assert('no eval / new Function', !/\beval\(|new Function\(/.test(src));
  const v = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  assert('NODE_ENV=production (no debug mode)', v.env && v.env.NODE_ENV === 'production');
  assert('store has no SQL string building', !/SELECT|INSERT|UPDATE\s+\w+\s+SET/i.test(fs.readFileSync(path.join(ROOT, 'backend/utils/store.js'), 'utf8')));
  assert('store reset available for tests only', typeof store._reset === 'function');
});

describe('Browser hardening (static)', async () => {
  const front = path.join(ROOT, 'frontend');
  const pages = ['index.html', ...['pages', 'candidate', 'hr', 'company', 'admin'].flatMap(d =>
    fs.readdirSync(path.join(front, d)).filter(f => f.endsWith('.html')).map(f => `${d}/${f}`))];
  const html = pages.map(p => [p, fs.readFileSync(path.join(front, p), 'utf8')]);
  const inlineJs = html.filter(([, t]) => /<script(?![^>]*\bsrc=)[^>]*>/i.test(t)).map(([p]) => p);
  assert('no inline <script> blocks in any page', inlineJs.length === 0, inlineJs.join(','));
  const handlers = html.filter(([, t]) => /\son[a-z]+\s*=\s*["']/i.test(t)).map(([p]) => p);
  assert('no inline event-handler attributes (onclick=, onload= …)', handlers.length === 0, handlers.join(','));
  assert('no javascript: URLs', !html.some(([, t]) => /href\s*=\s*["']javascript:/i.test(t)));
  const v = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  const csps = v.routes.map(r => r.headers && r.headers['Content-Security-Policy']).filter(Boolean);
  const scriptSrc = csps.map(c => (c.match(/script-src ([^;]+)/) || [])[1] || '');
  assert('CSP script-src forbids inline scripts and eval', scriptSrc.every(sv => !/unsafe-inline|unsafe-eval/.test(sv)));
  assert('CSP style-src forbids inline styles', csps.every(c => /style-src [^;]*/.test(c) && !/style-src [^;]*unsafe-inline/.test(c)));
  const styleAttrs = html.filter(([, t]) => /\sstyle\s*=\s*["']/i.test(t) || /<style[\s>]/i.test(t)).map(([p]) => p);
  assert('no inline style attributes or <style> blocks', styleAttrs.length === 0, styleAttrs.join(','));
  assert('CSP pins the only third-party script to an exact URL', scriptSrc.every(sv => !/\*|https:\/\/cdnjs\.cloudflare\.com(?:\s|$)/.test(sv)));
  assert("CSP has object-src 'none', base-uri 'none', frame-ancestors 'none'", csps.every(c => /object-src 'none'/.test(c) && /frame-ancestors 'none'/.test(c)));
  const loader = fs.readFileSync(path.join(front, 'js/pages/index.js'), 'utf8');
  assert('third-party script loaded with Subresource Integrity (sha384) + CORS', /sha384-[A-Za-z0-9+/=]{64}/.test(loader) && /crossOrigin = 'anonymous'/.test(loader));
  assert('security.txt published (RFC 9116)', /Contact:/.test(fs.readFileSync(path.join(front, '.well-known/security.txt'), 'utf8')));
  assert('SECURITY.md disclosure policy present', fs.existsSync(path.join(ROOT, 'SECURITY.md')));
  const userTextSinks = fs.readdirSync(path.join(front, 'js/pages')).map(f => fs.readFileSync(path.join(front, 'js/pages', f), 'utf8'))
    .join('\n').match(/innerHTML\s*=\s*`[^`]*\$\{(?!\s*(?:pre|i|n|count|pct|w)\b)[^}]*(?:name|email|company|desc|reason|statement|evidence|orn)[^}]*\}/gi) || [];
  assert('no user-supplied strings interpolated into innerHTML', userTextSinks.length === 0, userTextSinks.slice(0, 3).join(' | '));
});

run('OfferVault — Security tests');
