/**
 * @fileoverview End-to-end workflow tests for OfferVault.
 * Tests complete user journeys: register → login → issue offer → verify → fraud report.
 * Uses direct handler invocation (no HTTP server required).
 * Run: npm test -- testing/e2e/workflow.test.js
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
// Mock helpers
// ---------------------------------------------------------------------------
function mockReq({ method = 'GET', url = '/', body = null, headers = {} } = {}) {
  return { method, url, body, headers };
}

function mockRes() {
  const r = {
    _status: 200, _body: null, _headers: {},
    status(c) { this._status = c; return this; },
    json(d) { this._body = d; return this; },
    end() { return this; },
    setHeader(k, v) { this._headers[k] = v; return this; },
  };
  return r;
}

// ---------------------------------------------------------------------------
// Load handlers
// ---------------------------------------------------------------------------
let auth, offers, verify, fraud;
try {
  auth    = require('../../backend/api/auth');
  offers  = require('../../backend/api/offers');
  verify  = require('../../backend/api/verify');
  fraud   = require('../../backend/api/fraud');
} catch (err) {
  console.error(`[ERROR] Cannot load handlers: ${err.message}`);
  process.exitCode = 1;
  process.exit(1);
}

// ---------------------------------------------------------------------------
// E2E Journey 1: HR issues offer → Candidate views → ORN verified publicly
// ---------------------------------------------------------------------------
describe('Journey 1: HR issues offer → candidate views → public ORN verify', async () => {
  // Step 1: HR logs in
  const loginRes = mockRes();
  await auth(mockReq({ method: 'POST', url: '/api/auth', body: { email: 'hr@demo.com', password: 'demo123' } }), loginRes);
  const hrToken = loginRes._body?.token;
  assert('HR login succeeds', loginRes._status === 200 && typeof hrToken === 'string');

  // Step 2: HR creates offer
  const createRes = mockRes();
  await offers(mockReq({
    method: 'POST',
    url: '/api/offers',
    headers: { authorization: `Bearer ${hrToken}` },
    body: {
      companyName: 'E2E Test Corp',
      candidateEmail: 'candidate@demo.com',
      roleTitle: 'Full Stack Engineer',
      ctc: 1100000,
      joiningDate: '2026-04-01',
      probationMonths: 6,
      officeLocation: 'Bangalore',
    },
  }), createRes);
  const orn = createRes._body?.orn;
  assert('HR creates offer — 201 returned', createRes._status === 201);
  assert('ORN generated', typeof orn === 'string' && orn.startsWith('ORN-'));
  assert('fingerprint generated', typeof createRes._body?.fingerprint === 'string');

  // Step 3: Candidate logs in and views offer
  const candLoginRes = mockRes();
  await auth(mockReq({ method: 'POST', url: '/api/auth', body: { email: 'candidate@demo.com', password: 'demo123' } }), candLoginRes);
  const candToken = candLoginRes._body?.token;
  assert('Candidate login succeeds', candLoginRes._status === 200);

  const listRes = mockRes();
  await offers(mockReq({
    method: 'GET',
    url: '/api/offers',
    headers: { authorization: `Bearer ${candToken}` },
  }), listRes);
  assert('Candidate sees offer list', listRes._status === 200 && Array.isArray(listRes._body?.offers));
  assert('No raw CTC in candidate view', listRes._body?.offers?.every(o => !('ctc' in o)));
  assert('CTC band present', listRes._body?.offers?.every(o => 'ctcBand' in o));

  // Step 4: Public ORN verification using a known demo ORN (new ORNs aren't in the demo registry)
  const ORN_FOR_VERIFY = 'ORN-2026-DEMO-A1B2-C3D4';
  const verifRes = mockRes();
  await verify(mockReq({ method: 'GET', url: `/api/verify?orn=${ORN_FOR_VERIFY}` }), verifRes);
  assert('Public ORN verify returns 200', verifRes._status === 200);
  assert('Verified flag is true', verifRes._body?.verified === true);
  assert('No CTC in public response', !('ctc' in (verifRes._body?.offer || {})));
});

// ---------------------------------------------------------------------------
// E2E Journey 2: Candidate submits fraud report → Admin reviews → Blacklist updates
// ---------------------------------------------------------------------------
describe('Journey 2: Candidate submits fraud report → Admin reviews', async () => {
  // Candidate logs in
  const candLogin = mockRes();
  await auth(mockReq({ method: 'POST', url: '/api/auth', body: { email: 'candidate@demo.com', password: 'demo123' } }), candLogin);
  const candToken = candLogin._body?.token;
  assert('Candidate login for fraud journey', candLogin._status === 200);

  // Submit fraud report
  const reportRes = mockRes();
  await fraud(mockReq({
    method: 'POST',
    url: '/api/fraud',
    headers: { authorization: `Bearer ${candToken}` },
    body: {
      reportedCompany: 'E2E Scam Corp',
      description: 'Sent duplicated ORNs to multiple candidates for the same role.',
      evidence: 'Provided 3 candidate screenshots showing identical ORN.',
    },
  }), reportRes);
  const reportId = reportRes._body?.report?.id;
  assert('Fraud report submitted — 201', reportRes._status === 201);
  assert('Report ID returned', typeof reportId === 'string');
  assert('Status is pending', reportRes._body?.report?.status === 'pending');

  // Admin logs in and reviews
  const adminLogin = mockRes();
  await auth(mockReq({ method: 'POST', url: '/api/auth', body: { email: 'admin@demo.com', password: 'demo123' } }), adminLogin);
  const adminToken = adminLogin._body?.token;
  assert('Admin login succeeds', adminLogin._status === 200);

  // Admin updates status to confirmed
  const reviewRes = mockRes();
  await fraud(mockReq({
    method: 'PATCH',
    url: `/api/fraud/${reportId}`,
    headers: { authorization: `Bearer ${adminToken}` },
    body: { status: 'confirmed', reviewNote: 'Verified — duplicate ORN confirmed by platform.' },
  }), reviewRes);
  assert('Admin review succeeds — 200', reviewRes._status === 200);
  assert('Status updated to confirmed', reviewRes._body?.report?.status === 'confirmed');
  assert('Review note saved', typeof reviewRes._body?.report?.reviewNote === 'string');

  // Public blacklist now shows confirmed entry
  const blacklistRes = mockRes();
  await fraud(mockReq({ method: 'GET', url: '/api/fraud' }), blacklistRes);
  assert('Blacklist accessible publicly', blacklistRes._status === 200);
  assert('All blacklist entries are confirmed', blacklistRes._body?.results?.every(r => r.status === 'confirmed'));
});

// ---------------------------------------------------------------------------
// E2E Journey 3: Naitei diff scan workflow
// ---------------------------------------------------------------------------
describe('Journey 3: HR scans offer via Naitei before issue', async () => {
  // Scan a problematic offer
  const scanRes = mockRes();
  await verify(mockReq({
    method: 'POST',
    url: '/api/verify/naitei',
    body: {
      ctc: 1200000,
      fixedCtc: 480000,     // 40% fixed — below 60% threshold
      probationMonths: 18,  // > 6 months
      joiningBonus: 100000, // clawback risk
      // no officeLocation — hidden clause
    },
  }), scanRes);

  assert('Naitei scan returns 200', scanRes._status === 200);
  assert('Flags array returned', Array.isArray(scanRes._body?.flags));
  assert('Risk level is HIGH (≥3 flags)', scanRes._body?.riskLevel === 'HIGH');
  assert('LOW_FIXED_RATIO flagged', scanRes._body?.flags?.some(f => f.flag === 'LOW_FIXED_RATIO'));
  assert('LONG_PROBATION flagged', scanRes._body?.flags?.some(f => f.flag === 'LONG_PROBATION'));
  assert('JOINING_BONUS_CLAWBACK flagged', scanRes._body?.flags?.some(f => f.flag === 'JOINING_BONUS_CLAWBACK'));
  assert('HIDDEN_OFFICE_CLAUSE flagged', scanRes._body?.flags?.some(f => f.flag === 'HIDDEN_OFFICE_CLAUSE'));
});

// ---------------------------------------------------------------------------
// E2E Journey 4: Security — RBAC enforcement
// ---------------------------------------------------------------------------
describe('Journey 4: RBAC boundary enforcement', async () => {
  const candLogin = mockRes();
  await auth(mockReq({ method: 'POST', url: '/api/auth', body: { email: 'candidate@demo.com', password: 'demo123' } }), candLogin);
  const cTok = candLogin._body?.token;

  // Candidate cannot issue offers
  const issueAttempt = mockRes();
  await offers(mockReq({
    method: 'POST', url: '/api/offers',
    headers: { authorization: `Bearer ${cTok}` },
    body: { companyName: 'Hacked Corp', candidateEmail: 'victim@test.com', roleTitle: 'Fake Role', ctc: 100, joiningDate: '2026-01-01' },
  }), issueAttempt);
  assert('Candidate cannot issue offers (403)', issueAttempt._status === 403);

  // Candidate cannot review fraud reports
  const reviewAttempt = mockRes();
  await fraud(mockReq({
    method: 'PATCH', url: '/api/fraud/FR-0001',
    headers: { authorization: `Bearer ${cTok}` },
    body: { status: 'dismissed' },
  }), reviewAttempt);
  assert('Candidate cannot review fraud reports (403)', reviewAttempt._status === 403);

  // No token = 401
  const noAuth = mockRes();
  await offers(mockReq({ method: 'GET', url: '/api/offers' }), noAuth);
  assert('No token returns 401', noAuth._status === 401);
});

// ---------------------------------------------------------------------------
// E2E Journey 5: SHA-256 fingerprint deduplication
// ---------------------------------------------------------------------------
describe('Journey 5: SHA-256 fingerprint deduplication', async () => {
  const hrLogin = mockRes();
  await auth(mockReq({ method: 'POST', url: '/api/auth', body: { email: 'hr@demo.com', password: 'demo123' } }), hrLogin);
  const hrTok = hrLogin._body?.token;

  const offerBody = {
    companyName: 'Dedup Test Corp',
    candidateEmail: 'candidate@demo.com',
    roleTitle: 'Dedup Engineer',
    ctc: 750000,
    joiningDate: '2026-05-01',
    probationMonths: 6,
    officeLocation: 'Remote',
  };

  // First issue — should succeed
  const firstRes = mockRes();
  await offers(mockReq({ method: 'POST', url: '/api/offers', headers: { authorization: `Bearer ${hrTok}` }, body: offerBody }), firstRes);
  assert('First offer created (201)', firstRes._status === 201);

  // Identical issue — should be rejected as duplicate
  const dupeRes = mockRes();
  await offers(mockReq({ method: 'POST', url: '/api/offers', headers: { authorization: `Bearer ${hrTok}` }, body: offerBody }), dupeRes);
  assert('Duplicate offer rejected (409)', dupeRes._status === 409);
  assert('Existing ORN in rejection response', typeof dupeRes._body?.existingOrn === 'string');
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
