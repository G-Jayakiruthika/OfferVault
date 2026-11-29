/**
 * @fileoverview Verification Vercel serverless function.
 * Public endpoint — no auth required. ORN lookup + SHA-256 fingerprint check.
 * @module backend/api/verify
 */

'use strict';

const crypto = require('crypto');
const { validateOrn } = require('../utils/validation');

/** SHA-256 fingerprint → ORN reverse index (demo). @type {Map<string, string>} */
const FINGERPRINT_INDEX = new Map([
  ['a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2', 'ORN-2026-DEMO-A1B2-C3D4'],
  ['e5f6g7h8e5f6g7h8e5f6g7h8e5f6g7h8e5f6g7h8e5f6g7h8e5f6g7h8e5f6g7h8', 'ORN-2026-DEMO-E5F6-G7H8'],
]);

/** ORN → public summary (no PII — name only as initials, no salary). @type {Map<string, Object>} */
const ORN_REGISTRY = new Map([
  ['ORN-2026-DEMO-A1B2-C3D4', {
    orn: 'ORN-2026-DEMO-A1B2-C3D4',
    companyName: 'Demo Corp',
    roleTitle: 'Software Engineer',
    status: 'accepted',
    issuedAt: '2025-12-01T10:00:00Z',
    candidateInitials: 'D.C.',
    ctcBand: '₹10–15 LPA',
    joiningDate: '2026-01-15',
    fingerprint: 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2',
  }],
  ['ORN-2026-DEMO-E5F6-G7H8', {
    orn: 'ORN-2026-DEMO-E5F6-G7H8',
    companyName: 'Demo Corp',
    roleTitle: 'Product Analyst',
    status: 'offered',
    issuedAt: '2025-12-10T09:30:00Z',
    candidateInitials: 'D.C.',
    ctcBand: '₹6–10 LPA',
    joiningDate: '2026-02-01',
    fingerprint: 'e5f6g7h8e5f6g7h8e5f6g7h8e5f6g7h8e5f6g7h8e5f6g7h8e5f6g7h8e5f6g7h8',
  }],
]);

/**
 * Naitei diff flag labels for API responses.
 */
const NAITEI_LABELS = {
  LOW_FIXED_RATIO: 'Low fixed-to-variable pay ratio',
  LONG_PROBATION: 'Extended probation period',
  JOINING_BONUS_CLAWBACK: 'Potential joining bonus clawback risk',
  HIDDEN_OFFICE_CLAUSE: 'Office location not specified in naitei',
  VARIABLE_DISCREPANCY: 'Variable component exceeds naitei disclosure',
};

/**
 * Run Naitei diff scan on an offer object.
 * Flags gaps between Japan's informal pre-offer (naitei) and binding written terms.
 * @param {Object} offer - Offer data from request body
 * @returns {Array<{flag: string, label: string, description: string}>}
 */
function naiteiDiffScan(offer) {
  const flags = [];
  const ctc = Number(offer.ctc) || 0;
  const fixedCtc = Number(offer.fixedCtc) || ctc;
  const variableCtc = ctc - fixedCtc;

  if (ctc > 0 && fixedCtc / ctc < 0.6) {
    flags.push({ flag: 'LOW_FIXED_RATIO', label: NAITEI_LABELS.LOW_FIXED_RATIO,
      description: `Fixed component is ${Math.round((fixedCtc / ctc) * 100)}% of total CTC — below the 60% threshold.` });
  }
  if (Number(offer.probationMonths) > 6) {
    flags.push({ flag: 'LONG_PROBATION', label: NAITEI_LABELS.LONG_PROBATION,
      description: `Probation period of ${offer.probationMonths} months exceeds the standard 6-month maximum.` });
  }
  if (offer.joiningBonus && Number(offer.joiningBonus) > 0) {
    flags.push({ flag: 'JOINING_BONUS_CLAWBACK', label: NAITEI_LABELS.JOINING_BONUS_CLAWBACK,
      description: 'Joining bonus present — verify clawback terms if employment ends within the specified period.' });
  }
  if (!offer.officeLocation || String(offer.officeLocation).trim() === '') {
    flags.push({ flag: 'HIDDEN_OFFICE_CLAUSE', label: NAITEI_LABELS.HIDDEN_OFFICE_CLAUSE,
      description: 'Work location not specified — hybrid/remote policy or mandatory office should be explicit.' });
  }
  if (variableCtc > 0 && variableCtc / ctc > 0.4) {
    flags.push({ flag: 'VARIABLE_DISCREPANCY', label: NAITEI_LABELS.VARIABLE_DISCREPANCY,
      description: `Variable component (${Math.round((variableCtc / ctc) * 100)}%) exceeds the disclosed 40% cap.` });
  }

  return flags;
}

/**
 * Set security headers on the response.
 * @param {Object} res
 */
function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cache-Control', 'public, max-age=60');
}

/**
 * Main Vercel serverless handler for /api/verify routes.
 * @async
 * @param {Object} req - Request
 * @param {Object} res - Response
 */
module.exports = async function handler(req, res) {
  setSecurityHeaders(res);
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', process.env.ALLOWED_ORIGIN || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();

  const url = req.url || '';
  const params = new URLSearchParams(url.includes('?') ? url.slice(url.indexOf('?') + 1) : '');

  // GET /api/verify?orn=ORN-2026-XXXX-XXXX-XXXX
  if (req.method === 'GET' && params.has('orn')) {
    return verifyOrn(req, res, params.get('orn'));
  }

  // GET /api/verify?fingerprint=<hex>
  if (req.method === 'GET' && params.has('fingerprint')) {
    return verifyFingerprint(req, res, params.get('fingerprint'));
  }

  // POST /api/verify/naitei — scan offer JSON for Naitei flags
  if (req.method === 'POST' && url.includes('/naitei')) {
    return verifyNaitei(req, res);
  }

  return res.status(400).json({ error: 'Provide ?orn=... or ?fingerprint=... or POST /naitei' });
};

/**
 * Look up an offer by ORN and return its public summary.
 * @param {Object} req @param {Object} res @param {string} orn
 */
function verifyOrn(req, res, orn) {
  const ornValidation = validateOrn((orn || '').toUpperCase());
  if (!ornValidation.valid) {
    return res.status(400).json({ verified: false, error: ornValidation.error });
  }
  const record = ORN_REGISTRY.get(ornValidation.value);
  if (!record) {
    return res.status(404).json({ verified: false, error: 'ORN not found in registry' });
  }
  return res.status(200).json({ verified: true, offer: record });
}

/**
 * Look up an offer by its SHA-256 fingerprint.
 * @param {Object} req @param {Object} res @param {string} fingerprint
 */
function verifyFingerprint(req, res, fingerprint) {
  if (!/^[0-9a-f]{64}$/i.test(fingerprint)) {
    return res.status(400).json({ verified: false, error: 'Invalid fingerprint — expected 64-char hex SHA-256' });
  }
  const orn = FINGERPRINT_INDEX.get(fingerprint.toLowerCase());
  if (!orn) {
    return res.status(404).json({ verified: false, error: 'No offer matches this fingerprint' });
  }
  const record = ORN_REGISTRY.get(orn);
  return res.status(200).json({ verified: true, orn, offer: record });
}

/**
 * Run Naitei diff scan and return flags array.
 * @param {Object} req @param {Object} res
 */
function verifyNaitei(req, res) {
  const body = req.body || {};
  if (!body.ctc) {
    return res.status(400).json({ error: 'At minimum, ctc is required for Naitei scan' });
  }
  const flags = naiteiDiffScan(body);
  const riskLevel = flags.length === 0 ? 'LOW' : flags.length <= 2 ? 'MEDIUM' : 'HIGH';
  return res.status(200).json({ flags, riskLevel, scannedAt: new Date().toISOString() });
}
