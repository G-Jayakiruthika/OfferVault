/**
 * @fileoverview Fraud reporting Vercel serverless function.
 * Authenticated users submit fraud reports; admin reviews queue.
 * @module backend/api/fraud
 */

'use strict';

const { validateFraudReportPayload, validateOrn, sanitizeText } = require('../utils/validation');

/** In-memory fraud report store (demo). @type {Array<Object>} */
const FRAUD_REPORTS = [
  {
    id: 'FR-0001',
    reportedCompany: 'FakeHire Solutions',
    orn: null,
    description: 'Issued multiple fake offer letters with fabricated ORNs.',
    evidence: 'Screenshot of offer letters with same ORN for different candidates.',
    reportedBy: 'candidate@demo.com',
    reportedAt: '2025-11-15T08:00:00Z',
    status: 'confirmed',
    reviewNote: 'Verified — company not registered. ORNs are fabricated.',
  },
  {
    id: 'FR-0002',
    reportedCompany: 'GlobalRecruit Scam Co',
    orn: null,
    description: 'Collected processing fees from candidates and disappeared.',
    evidence: 'Bank transfer receipts and email trail.',
    reportedBy: 'hr@demo.com',
    reportedAt: '2025-11-20T14:30:00Z',
    status: 'confirmed',
    reviewNote: 'Multiple victims reported. Escalated to authorities.',
  },
];

/** Monotonic counter for report IDs. */
let reportCounter = FRAUD_REPORTS.length;

/**
 * Verify JWT token (demo).
 * @param {string} authHeader
 * @returns {{ email: string, role: string }|null}
 */
function verifyToken(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  try {
    const [, body] = authHeader.slice(7).split('.');
    return JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

/**
 * Set security response headers.
 * @param {Object} res
 */
function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
}

/**
 * Main Vercel serverless handler for /api/fraud routes.
 * @async
 * @param {Object} req
 * @param {Object} res
 */
module.exports = async function handler(req, res) {
  setSecurityHeaders(res);
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', process.env.ALLOWED_ORIGIN || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();

  const { method, url } = req;
  const parts = (url || '').split('/').filter(Boolean);
  const reportId = parts[2] || null;

  // Public endpoint — GET blacklist (no auth required)
  if (method === 'GET' && !reportId) {
    return listBlacklist(req, res);
  }

  // All other endpoints require authentication
  const user = verifyToken(req.headers.authorization);
  if (!user) return res.status(401).json({ error: 'Authentication required' });

  if (method === 'POST' && !reportId) return submitReport(req, res, user);
  if (method === 'GET' && reportId) return getReport(req, res, user, reportId);
  if (method === 'PATCH' && reportId) return reviewReport(req, res, user, reportId);

  return res.status(405).json({ error: 'Method not allowed' });
};

/**
 * Public blacklist — returns confirmed fraud entries only (anonymized).
 * @param {Object} req @param {Object} res
 */
function listBlacklist(req, res) {
  const url = req.url || '';
  const params = new URLSearchParams(url.includes('?') ? url.slice(url.indexOf('?') + 1) : '');
  const query = (params.get('q') || '').toLowerCase().trim();

  let results = FRAUD_REPORTS
    .filter(r => r.status === 'confirmed')
    .map(r => ({
      id: r.id,
      reportedCompany: r.reportedCompany,
      description: r.description,
      status: r.status,
      reportedAt: r.reportedAt,
      reportCount: FRAUD_REPORTS.filter(x => x.reportedCompany === r.reportedCompany).length,
    }));

  if (query) {
    results = results.filter(r =>
      r.reportedCompany.toLowerCase().includes(query) ||
      r.description.toLowerCase().includes(query)
    );
  }

  // De-duplicate by company name
  const seen = new Set();
  results = results.filter(r => {
    if (seen.has(r.reportedCompany)) return false;
    seen.add(r.reportedCompany);
    return true;
  });

  return res.status(200).json({ results, total: results.length });
}

/**
 * Submit a fraud report (candidates and HR only).
 * @param {Object} req @param {Object} res @param {Object} user
 */
function submitReport(req, res, user) {
  if (!['candidate', 'hr'].includes(user.role)) {
    return res.status(403).json({ error: 'Only candidates and HR may submit fraud reports' });
  }

  const body = req.body || {};
  const validation = validateFraudReportPayload(body);
  if (!validation.valid) return res.status(400).json({ errors: validation.errors });

  // Validate ORN if provided
  if (body.orn) {
    const ornRes = validateOrn(body.orn);
    if (!ornRes.valid) return res.status(400).json({ error: ornRes.error });
  }

  reportCounter += 1;
  const report = {
    id: `FR-${String(reportCounter).padStart(4, '0')}`,
    reportedCompany: sanitizeText(body.reportedCompany, 200).value,
    orn: body.orn ? body.orn.toUpperCase() : null,
    description: sanitizeText(body.description, 2000).value,
    evidence: body.evidence ? sanitizeText(body.evidence, 2000).value : null,
    reportedBy: user.email,
    reportedAt: new Date().toISOString(),
    status: 'pending',
    reviewNote: null,
  };

  FRAUD_REPORTS.push(report);
  // Omit reportedBy from public response (use destructuring, not undefined-spread,
  // so the key is fully absent from the response object)
  const { reportedBy: _r, ...publicReport } = report;
  return res.status(201).json({ report: publicReport });
}

/**
 * Get a specific fraud report (admin only sees all, others see their own).
 * @param {Object} req @param {Object} res @param {Object} user @param {string} reportId
 */
function getReport(req, res, user, reportId) {
  const report = FRAUD_REPORTS.find(r => r.id === reportId.toUpperCase());
  if (!report) return res.status(404).json({ error: 'Report not found' });

  if (user.role !== 'admin' && report.reportedBy !== user.email) {
    return res.status(403).json({ error: 'Access denied' });
  }

  const result = user.role === 'admin'
    ? report
    : { ...report, reportedBy: undefined };

  return res.status(200).json({ report: result });
}

/**
 * Review a fraud report (admin only) — update status and add review note.
 * @param {Object} req @param {Object} res @param {Object} user @param {string} reportId
 */
function reviewReport(req, res, user, reportId) {
  if (user.role !== 'admin') {
    return res.status(403).json({ error: 'Only admins may review fraud reports' });
  }

  const report = FRAUD_REPORTS.find(r => r.id === reportId.toUpperCase());
  if (!report) return res.status(404).json({ error: 'Report not found' });

  const { status, reviewNote } = req.body || {};
  const VALID_STATUSES = ['pending', 'investigating', 'confirmed', 'dismissed'];
  if (status && !VALID_STATUSES.includes(status)) {
    return res.status(400).json({ error: `Status must be one of: ${VALID_STATUSES.join(', ')}` });
  }

  if (status) report.status = status;
  if (reviewNote) report.reviewNote = sanitizeText(reviewNote, 2000).value;
  report.reviewedBy = user.email;
  report.reviewedAt = new Date().toISOString();

  return res.status(200).json({ report });
}
