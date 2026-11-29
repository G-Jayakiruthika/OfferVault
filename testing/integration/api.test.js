/**
 * @fileoverview Integration tests for backend API serverless functions.
 * Tests HTTP handler logic by directly invoking module exports
 * without spinning up a real server (no port needed).
 * Run: npm test -- testing/integration/api.test.js
 */

'use strict';

// ---------------------------------------------------------------------------
// Minimal test harness
// ---------------------------------------------------------------------------
let passed = 0;
let failed = 0;
const results = [];

function assert(name, condition, message) {
  if (condition) {
    passed++;
    results.push(`  ✓ ${name}`);
  } else {
    failed++;
    results.push(`  ✗ ${name}${message ? ` — ${message}` : ''}`);
  }
}

/** Collect suites; run sequentially so results stay in order. */
const suites = [];
function describe(label, fn) {
  suites.push({ label, fn });
}

// ---------------------------------------------------------------------------
// Mock request/response builders
// ---------------------------------------------------------------------------

/**
 * Create a mock Vercel-style req object.
 * @param {Object} opts
 * @returns {Object}
 */
function mockReq({ method = 'GET', url = '/', body = null, headers = {} } = {}) {
  return { method, url, body, headers };
}

/**
 * Create a mock res object that captures calls.
 * @returns {Object}
 */
function mockRes() {
  const res = {
    _status: 200,
    _body: null,
    _headers: {},
    status(code) { this._status = code; return this; },
    json(data) { this._body = data; return this; },
    end() { return this; },
    setHeader(k, v) { this._headers[k] = v; return this; },
  };
  return res;
}

/**
 * Generate a demo JWT token (matches auth.js token format).
 * @param {{ email: string, role: string }} payload
 * @returns {string}
 */
function demoToken(payload) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify({ ...payload, iat: Math.floor(Date.now() / 1000) })).toString('base64url');
  const sig = Buffer.from('demo_signature').toString('base64url');
  return `${header}.${body}.${sig}`;
}

// ---------------------------------------------------------------------------
// Load API handlers
// ---------------------------------------------------------------------------
let authHandler, offersHandler, verifyHandler, fraudHandler;

try {
  authHandler = require('../../backend/api/auth');
  offersHandler = require('../../backend/api/offers');
  verifyHandler = require('../../backend/api/verify');
  fraudHandler = require('../../backend/api/fraud');
} catch (err) {
  results.push(`\n[ERROR] Could not load API handlers: ${err.message}`);
  results.push('[SKIP] Remaining integration tests skipped.\n');
  results.forEach(r => console.log(r));
  process.exitCode = 1;
  process.exit(1);
}

// ---------------------------------------------------------------------------
// auth.js integration tests
// ---------------------------------------------------------------------------

describe('POST /api/auth — login', async () => {
  const req = mockReq({
    method: 'POST',
    url: '/api/auth',
    body: { email: 'candidate@demo.com', password: 'demo123' },
  });
  const res = mockRes();
  await authHandler(req, res);

  assert('200 on valid credentials', res._status === 200);
  assert('returns token', typeof res._body?.token === 'string');
  assert('returns user object', typeof res._body?.user === 'object');
  assert('user.role is candidate', res._body?.user?.role === 'candidate');
  assert('no password in response', !('password' in (res._body?.user || {})));
});

describe('POST /api/auth — wrong password', async () => {
  const req = mockReq({
    method: 'POST',
    url: '/api/auth',
    body: { email: 'candidate@demo.com', password: 'wrongpassword' },
  });
  const res = mockRes();
  await authHandler(req, res);
  assert('401 on wrong password', res._status === 401);
  assert('generic error message (no user enumeration)', typeof res._body?.error === 'string');
});

describe('POST /api/auth/register', async () => {
  const req = mockReq({
    method: 'POST',
    url: '/api/auth/register',
    body: {
      email: 'newuser@test.com',
      password: 'SecurePass1!',
      name: 'New User',
      role: 'candidate',
    },
  });
  const res = mockRes();
  await authHandler(req, res);
  assert('201 on registration', res._status === 201);
  assert('returns token', typeof res._body?.token === 'string');
});

describe('POST /api/auth/register — duplicate email', async () => {
  const req = mockReq({
    method: 'POST',
    url: '/api/auth/register',
    body: { email: 'candidate@demo.com', password: 'SecurePass1!', name: 'Dup', role: 'candidate' },
  });
  const res = mockRes();
  await authHandler(req, res);
  assert('409 on duplicate email', res._status === 409);
});

// ---------------------------------------------------------------------------
// offers.js integration tests
// ---------------------------------------------------------------------------

describe('GET /api/offers — unauthenticated', async () => {
  const req = mockReq({ method: 'GET', url: '/api/offers' });
  const res = mockRes();
  await offersHandler(req, res);
  assert('401 without token', res._status === 401);
});

describe('GET /api/offers — candidate sees own offers', async () => {
  const token = demoToken({ email: 'candidate@demo.com', role: 'candidate' });
  const req = mockReq({
    method: 'GET',
    url: '/api/offers',
    headers: { authorization: `Bearer ${token}` },
  });
  const res = mockRes();
  await offersHandler(req, res);
  assert('200 on authenticated request', res._status === 200);
  assert('returns offers array', Array.isArray(res._body?.offers));
  assert('no raw ctc in candidate response', !res._body?.offers?.some(o => 'ctc' in o));
  assert('ctcBand present for each offer', res._body?.offers?.every(o => 'ctcBand' in o));
});

describe('POST /api/offers — HR creates offer', async () => {
  const token = demoToken({ email: 'hr@demo.com', role: 'hr' });
  const req = mockReq({
    method: 'POST',
    url: '/api/offers',
    headers: { authorization: `Bearer ${token}` },
    body: {
      companyName: 'Integration Test Corp',
      candidateEmail: 'candidate@demo.com',
      roleTitle: 'Integration Test Engineer',
      ctc: 800000,
      joiningDate: '2026-03-01',
      probationMonths: 6,
      officeLocation: 'Remote',
    },
  });
  const res = mockRes();
  await offersHandler(req, res);
  assert('201 on offer creation', res._status === 201);
  assert('ORN returned', typeof res._body?.orn === 'string');
  assert('fingerprint returned', typeof res._body?.fingerprint === 'string');
  assert('ORN matches pattern', /^ORN-\d{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(res._body?.orn));
});

describe('POST /api/offers — candidate cannot create', async () => {
  const token = demoToken({ email: 'candidate@demo.com', role: 'candidate' });
  const req = mockReq({
    method: 'POST',
    url: '/api/offers',
    headers: { authorization: `Bearer ${token}` },
    body: { companyName: 'Corp', candidateEmail: 'other@test.com', roleTitle: 'Dev', ctc: 500000, joiningDate: '2026-03-01' },
  });
  const res = mockRes();
  await offersHandler(req, res);
  assert('403 when candidate tries to create offer', res._status === 403);
});

// ---------------------------------------------------------------------------
// verify.js integration tests
// ---------------------------------------------------------------------------

describe('GET /api/verify?orn= — valid ORN', async () => {
  const req = mockReq({ method: 'GET', url: '/api/verify?orn=ORN-2026-DEMO-A1B2-C3D4' });
  const res = mockRes();
  await verifyHandler(req, res);
  assert('200 on valid ORN', res._status === 200);
  assert('verified flag is true', res._body?.verified === true);
  assert('offer data returned', typeof res._body?.offer === 'object');
  assert('no raw ctc in public response', !('ctc' in (res._body?.offer || {})));
});

describe('GET /api/verify?orn= — invalid format', async () => {
  const req = mockReq({ method: 'GET', url: '/api/verify?orn=INVALID' });
  const res = mockRes();
  await verifyHandler(req, res);
  assert('400 on invalid ORN format', res._status === 400);
  assert('verified false', res._body?.verified === false);
});

describe('GET /api/verify?orn= — not found', async () => {
  const req = mockReq({ method: 'GET', url: '/api/verify?orn=ORN-2026-XXXX-9999-9999' });
  const res = mockRes();
  await verifyHandler(req, res);
  assert('404 on unknown ORN', res._status === 404);
});

describe('POST /api/verify/naitei — scan with flags', async () => {
  const req = mockReq({
    method: 'POST',
    url: '/api/verify/naitei',
    body: { ctc: 1000000, fixedCtc: 400000, probationMonths: 12 },
  });
  const res = mockRes();
  await verifyHandler(req, res);
  assert('200 on naitei scan', res._status === 200);
  assert('flags array returned', Array.isArray(res._body?.flags));
  assert('at least one flag detected', res._body?.flags?.length >= 1);
  assert('riskLevel present', typeof res._body?.riskLevel === 'string');
});

// ---------------------------------------------------------------------------
// fraud.js integration tests
// ---------------------------------------------------------------------------

describe('GET /api/fraud — public blacklist', async () => {
  const req = mockReq({ method: 'GET', url: '/api/fraud' });
  const res = mockRes();
  await fraudHandler(req, res);
  assert('200 on public blacklist', res._status === 200);
  assert('results array returned', Array.isArray(res._body?.results));
  assert('only confirmed entries in blacklist', res._body?.results?.every(r => r.status === 'confirmed'));
});

describe('POST /api/fraud — submit report (authenticated)', async () => {
  const token = demoToken({ email: 'candidate@demo.com', role: 'candidate' });
  const req = mockReq({
    method: 'POST',
    url: '/api/fraud',
    headers: { authorization: `Bearer ${token}` },
    body: {
      reportedCompany: 'Scam Corp Ltd',
      description: 'Sent fake offer letters with promises of relocation but no binding agreement.',
      evidence: 'Email screenshots and bank transfer proof.',
    },
  });
  const res = mockRes();
  await fraudHandler(req, res);
  assert('201 on fraud report submission', res._status === 201);
  assert('report ID returned', typeof res._body?.report?.id === 'string');
  assert('status is pending', res._body?.report?.status === 'pending');
  assert('reportedBy not in response', !('reportedBy' in (res._body?.report || {})));
});

describe('POST /api/fraud — company cannot submit', async () => {
  const token = demoToken({ email: 'company@demo.com', role: 'company' });
  const req = mockReq({
    method: 'POST',
    url: '/api/fraud',
    headers: { authorization: `Bearer ${token}` },
    body: { reportedCompany: 'Corp', description: 'Test.' },
  });
  const res = mockRes();
  await fraudHandler(req, res);
  assert('403 when company tries to submit report', res._status === 403);
});

describe('Security headers present', async () => {
  const req = mockReq({ method: 'GET', url: '/api/verify?orn=ORN-2026-DEMO-A1B2-C3D4' });
  const res = mockRes();
  await verifyHandler(req, res);
  assert('X-Content-Type-Options header set', res._headers['X-Content-Type-Options'] === 'nosniff');
  assert('X-Frame-Options header set', res._headers['X-Frame-Options'] === 'DENY');
});

// ---------------------------------------------------------------------------
// Runner + Report — await all suites before printing
// ---------------------------------------------------------------------------
(async () => {
  for (const { label, fn } of suites) {
    results.push(`\n${label}`);
    try {
      await fn();
    } catch (err) {
      failed++;
      results.push(`  ✗ [uncaught] ${label} — ${err.message}`);
    }
  }

  results.forEach(r => console.log(r));
  console.log(`\n${'─'.repeat(50)}`);
  console.log(`Total: ${passed + failed} | Passed: ${passed} | Failed: ${failed}`);
  if (failed > 0) {
    console.error(`\n${failed} test(s) failed.`);
    process.exitCode = 1;
  } else {
    console.log('\nAll tests passed.');
  }
})();
