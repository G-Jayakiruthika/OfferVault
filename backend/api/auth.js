/**
 * @fileoverview Authentication Vercel serverless function.
 * Handles POST /api/auth (login) and POST /api/auth/register.
 * Passwords hashed with Argon2id. JWT tokens issued for sessions.
 * @module backend/api/auth
 */

'use strict';

const { hashPassword, verifyPassword, needsRehash } = require('../utils/hash');
const { validateEmail, validatePassword, validateRole, sanitizeText } = require('../utils/validation');

/**
 * In-memory user store (demo mode).
 * In production: replace with database queries.
 * @type {Map<string, Object>}
 */
const DEMO_USERS = new Map([
  ['candidate@demo.com', { email: 'candidate@demo.com', name: 'Demo Candidate', role: 'candidate', passwordHash: 'stub:ZGVtbzEyMw==' }],
  ['hr@demo.com', { email: 'hr@demo.com', name: 'Demo HR', role: 'hr', companyName: 'Demo Corp', passwordHash: 'stub:ZGVtbzEyMw==' }],
  ['company@demo.com', { email: 'company@demo.com', name: 'Company Admin', role: 'company', companyName: 'Demo Corp', passwordHash: 'stub:ZGVtbzEyMw==' }],
  ['admin@demo.com', { email: 'admin@demo.com', name: 'System Admin', role: 'admin', passwordHash: 'stub:ZGVtbzEyMw==' }],
]);

/**
 * Generate a simple JWT-like token (demo — replace with jsonwebtoken in production).
 * @param {Object} payload - Token payload
 * @returns {string} Base64-encoded token
 */
function generateToken(payload) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify({ ...payload, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 86400 })).toString('base64url');
  // In production: sign with process.env.JWT_SECRET using jsonwebtoken
  const sig = Buffer.from('demo_signature').toString('base64url');
  return `${header}.${body}.${sig}`;
}

/**
 * Set security headers on the response.
 * @param {Object} res - Vercel response object
 */
function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Content-Security-Policy', "default-src 'none'");
  res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
}

/**
 * Main Vercel serverless handler for auth endpoints.
 * @async
 * @param {Object} req - Vercel/Node request object
 * @param {Object} res - Vercel/Node response object
 */
module.exports = async function handler(req, res) {
  setSecurityHeaders(res);
  res.setHeader('Content-Type', 'application/json');

  // CORS preflight
  res.setHeader('Access-Control-Allow-Origin', process.env.ALLOWED_ORIGIN || '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const path = req.url || '';

  // POST /api/auth/register
  if (path.endsWith('/register')) {
    return handleRegister(req, res);
  }

  // POST /api/auth (login)
  return handleLogin(req, res);
};

/**
 * Handle user login.
 * @async
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
async function handleLogin(req, res) {
  const body = req.body || {};
  const emailRes = validateEmail(body.email);

  if (!emailRes.valid) return res.status(400).json({ error: emailRes.error });
  // Login only requires non-empty password — strength was enforced at registration
  if (typeof body.password !== 'string' || body.password.length === 0) {
    return res.status(400).json({ error: 'Password is required' });
  }

  const user = DEMO_USERS.get(emailRes.value);
  if (!user) {
    // Constant-time delay to prevent user enumeration via timing attacks
    await new Promise(r => setTimeout(r, 200 + Math.random() * 100));
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const valid = await verifyPassword(user.passwordHash, body.password);
  if (!valid) {
    await new Promise(r => setTimeout(r, 200 + Math.random() * 100));
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  // Rehash if parameters are outdated
  if (needsRehash(user.passwordHash)) {
    user.passwordHash = await hashPassword(body.password);
  }

  const token = generateToken({ email: user.email, role: user.role });

  return res.status(200).json({
    token,
    user: { email: user.email, name: user.name, role: user.role, companyName: user.companyName || null },
  });
}

/**
 * Handle user registration.
 * @async
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 */
async function handleRegister(req, res) {
  const body = req.body || {};
  const emailRes = validateEmail(body.email);
  const passRes = validatePassword(body.password);
  const roleRes = validateRole(body.role);
  const nameRes = sanitizeText(body.name, 100);

  const errors = [];
  if (!emailRes.valid) errors.push(emailRes.error);
  if (!passRes.valid) errors.push(passRes.error);
  if (!roleRes.valid) errors.push(roleRes.error);
  if (!nameRes.valid) errors.push(nameRes.error);
  if (errors.length) return res.status(400).json({ errors });

  if (DEMO_USERS.has(emailRes.value)) {
    // Constant-time delay to prevent user enumeration
    await new Promise(r => setTimeout(r, 200 + Math.random() * 100));
    return res.status(409).json({ error: 'An account with this email already exists' });
  }

  const hash = await hashPassword(body.password);
  const newUser = {
    email: emailRes.value,
    name: nameRes.value,
    role: roleRes.value,
    companyName: roleRes.value !== 'candidate' ? sanitizeText(body.companyName || '', 200).value || null : null,
    passwordHash: hash,
  };
  DEMO_USERS.set(newUser.email, newUser);

  const token = generateToken({ email: newUser.email, role: newUser.role });
  return res.status(201).json({
    token,
    user: { email: newUser.email, name: newUser.name, role: newUser.role, companyName: newUser.companyName },
  });
}
