/**
 * @fileoverview Offers Vercel serverless function.
 * Handles CRUD for offer letters with ORN generation and SHA-256 fingerprinting.
 * @module backend/api/offers
 */

'use strict';

const crypto = require('crypto');
const { validateOrn, validateOfferPayload, sanitizeText } = require('../utils/validation');

/**
 * ORN format: ORN-{YEAR}-{COMP4}-{RAND4}-{RAND4}
 * Mirrors the GST IRN system applied to offer letters.
 * @param {string} companyName - Issuing company name
 * @returns {string} Generated ORN
 */
function generateOrn(companyName) {
  const year = new Date().getFullYear();
  const comp4 = companyName
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .padEnd(4, 'X')
    .slice(0, 4);
  const rand1 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const rand2 = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `ORN-${year}-${comp4}-${rand1}-${rand2}`;
}

/**
 * Compute SHA-256 fingerprint of an offer object (deterministic).
 * @param {Object} offer - Offer data
 * @returns {string} Hex fingerprint
 */
function computeFingerprint(offer) {
  const canonical = JSON.stringify({
    companyName: offer.companyName,
    candidateEmail: offer.candidateEmail,
    roleTitle: offer.roleTitle,
    ctc: offer.ctc,
    joiningDate: offer.joiningDate,
  });
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

/** In-memory offer store (demo — replace with DB in production). @type {Map<string, Object>} */
const OFFERS = new Map();

// Seed demo offers
[
  {
    orn: 'ORN-2026-DEMO-A1B2-C3D4',
    companyName: 'Demo Corp',
    candidateEmail: 'candidate@demo.com',
    roleTitle: 'Software Engineer',
    ctc: 1200000,
    joiningDate: '2026-01-15',
    status: 'accepted',
    issuedBy: 'hr@demo.com',
    issuedAt: '2025-12-01T10:00:00Z',
  },
  {
    orn: 'ORN-2026-DEMO-E5F6-G7H8',
    companyName: 'Demo Corp',
    candidateEmail: 'candidate@demo.com',
    roleTitle: 'Product Analyst',
    ctc: 900000,
    joiningDate: '2026-02-01',
    status: 'offered',
    issuedBy: 'hr@demo.com',
    issuedAt: '2025-12-10T09:30:00Z',
  },
].forEach(o => {
  o.fingerprint = computeFingerprint(o);
  OFFERS.set(o.orn, o);
});

/**
 * Verify a JWT token and return payload (demo — replace with jsonwebtoken in production).
 * @param {string} authHeader - Authorization header value
 * @returns {{ email: string, role: string }|null}
 */
function verifyToken(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  try {
    const token = authHeader.slice(7);
    const [, body] = token.split('.');
    return JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

/**
 * Set security response headers.
 * @param {Object} res - Response object
 */
function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
}

/**
 * Main Vercel handler for /api/offers routes.
 * @async
 * @param {Object} req - Request
 * @param {Object} res - Response
 */
module.exports = async function handler(req, res) {
  setSecurityHeaders(res);
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', process.env.ALLOWED_ORIGIN || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();

  const user = verifyToken(req.headers.authorization);
  if (!user) return res.status(401).json({ error: 'Authentication required' });

  const { method, url } = req;
  const parts = (url || '').split('/').filter(Boolean);
  // parts: ['api', 'offers'] or ['api', 'offers', ':orn']
  const orn = parts[2] || null;

  if (method === 'GET' && !orn) return listOffers(req, res, user);
  if (method === 'GET' && orn) return getOffer(req, res, user, orn);
  if (method === 'POST' && !orn) return createOffer(req, res, user);
  if (method === 'PATCH' && orn) return updateOfferStatus(req, res, user, orn);

  return res.status(405).json({ error: 'Method not allowed' });
};

/**
 * List offers filtered by role.
 * @param {Object} req @param {Object} res @param {Object} user
 */
function listOffers(req, res, user) {
  let offers = [...OFFERS.values()];

  if (user.role === 'candidate') {
    offers = offers.filter(o => o.candidateEmail === user.email);
  } else if (user.role === 'hr') {
    offers = offers.filter(o => o.issuedBy === user.email);
  }
  // company and admin see all

  // Strip exact CTC for candidate role (selective disclosure — only salary band returned)
  if (user.role === 'candidate') {
    offers = offers.map(o => {
      const { ctc, ...rest } = o;
      return { ...rest, ctcBand: ctcToBand(ctc) };
    });
  }

  return res.status(200).json({ offers, total: offers.length });
}

/**
 * Get a single offer by ORN.
 * @param {Object} req @param {Object} res @param {Object} user @param {string} orn
 */
function getOffer(req, res, user, orn) {
  const ornValidation = validateOrn(orn);
  if (!ornValidation.valid) return res.status(400).json({ error: ornValidation.error });

  const offer = OFFERS.get(orn.toUpperCase());
  if (!offer) return res.status(404).json({ error: 'Offer not found' });

  // Candidates may only view their own offers
  if (user.role === 'candidate' && offer.candidateEmail !== user.email) {
    return res.status(403).json({ error: 'Access denied' });
  }

  const result = user.role === 'candidate'
    ? { ...offer, ctc: undefined, ctcBand: ctcToBand(offer.ctc) }
    : offer;

  return res.status(200).json({ offer: result });
}

/**
 * Create a new offer (HR and company roles only).
 * @param {Object} req @param {Object} res @param {Object} user
 */
function createOffer(req, res, user) {
  if (!['hr', 'company'].includes(user.role)) {
    return res.status(403).json({ error: 'Only HR or company users may issue offers' });
  }

  const body = req.body || {};
  const validation = validateOfferPayload(body);
  if (!validation.valid) return res.status(400).json({ errors: validation.errors });

  const orn = generateOrn(body.companyName || 'CORP');
  const fingerprint = computeFingerprint(body);

  // Duplicate detection — same fingerprint means duplicate offer
  const duplicate = [...OFFERS.values()].find(o => o.fingerprint === fingerprint);
  if (duplicate) {
    return res.status(409).json({
      error: 'Duplicate offer detected',
      existingOrn: duplicate.orn,
      fingerprint,
    });
  }

  const offer = {
    orn,
    fingerprint,
    companyName: sanitizeText(body.companyName, 200).value,
    candidateEmail: body.candidateEmail,
    roleTitle: sanitizeText(body.roleTitle, 200).value,
    ctc: Number(body.ctc),
    joiningDate: body.joiningDate,
    probationMonths: Number(body.probationMonths) || 6,
    joiningBonus: body.joiningBonus ? Number(body.joiningBonus) : null,
    officeLocation: body.officeLocation ? sanitizeText(body.officeLocation, 200).value : null,
    status: 'offered',
    issuedBy: user.email,
    issuedAt: new Date().toISOString(),
    lifecycle: [{ event: 'offered', at: new Date().toISOString(), actor: user.email }],
  };

  OFFERS.set(orn, offer);
  return res.status(201).json({ offer, orn, fingerprint });
}

/**
 * Update offer lifecycle status.
 * @param {Object} req @param {Object} res @param {Object} user @param {string} orn
 */
function updateOfferStatus(req, res, user, orn) {
  const ornValidation = validateOrn(orn);
  if (!ornValidation.valid) return res.status(400).json({ error: ornValidation.error });

  const offer = OFFERS.get(orn.toUpperCase());
  if (!offer) return res.status(404).json({ error: 'Offer not found' });

  const VALID_TRANSITIONS = {
    candidate: { offered: ['accepted', 'declined'] },
    hr: { offered: ['revoked'], accepted: ['revoked', 'pre_joining'], pre_joining: ['joined', 'revoked', 'delayed'] },
    company: { offered: ['revoked'], accepted: ['revoked', 'pre_joining'], pre_joining: ['joined', 'revoked', 'delayed'] },
    admin: { '*': ['*'] },
  };

  const { status } = req.body || {};
  if (!status) return res.status(400).json({ error: 'status is required' });

  const transitions = VALID_TRANSITIONS[user.role] || {};
  const allowed = transitions[offer.status] || transitions['*'] || [];

  if (user.role !== 'admin' && !allowed.includes(status) && !allowed.includes('*')) {
    return res.status(422).json({
      error: `Transition from ${offer.status} to ${status} is not permitted for role ${user.role}`,
    });
  }

  offer.status = status;
  offer.lifecycle = offer.lifecycle || [];
  offer.lifecycle.push({ event: status, at: new Date().toISOString(), actor: user.email });
  OFFERS.set(orn.toUpperCase(), offer);

  return res.status(200).json({ offer, status });
}

/**
 * Map exact CTC to a salary band string (selective disclosure).
 * @param {number} ctc - Annual CTC in INR
 * @returns {string} Salary band label
 */
function ctcToBand(ctc) {
  if (!ctc) return 'Not disclosed';
  if (ctc < 300000) return 'Below ₹3 LPA';
  if (ctc < 600000) return '₹3–6 LPA';
  if (ctc < 1000000) return '₹6–10 LPA';
  if (ctc < 1500000) return '₹10–15 LPA';
  if (ctc < 2000000) return '₹15–20 LPA';
  return 'Above ₹20 LPA';
}
