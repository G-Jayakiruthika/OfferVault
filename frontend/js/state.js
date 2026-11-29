/**
 * @fileoverview OfferVault — Application State Manager
 * Central localStorage-backed store with pub/sub notification.
 * @module state
 */

'use strict';

(function () {

/** @type {string} LocalStorage key for all app data */
const STORAGE_KEY = 'offervault_v1';

/**
 * Default state shape — seeded demo data for evaluators.
 * @returns {Object} Fresh application state
 */
function getDefaultState() {
  return {
    currentUser: null,          // { id, name, email, role, avatar }
    theme: 'dark',              // 'light' | 'dark' | 'system'
    fontSize: 'default',        // 'default' | 'large' | 'larger'
    reduceMotion: false,
    highContrast: false,
    cookieConsent: null,        // null | 'accepted' | 'declined'

    users: getDemoUsers(),
    offers: getDemoOffers(),
    consentRequests: getDemoConsentRequests(),
    lifecycleLogs: getDemoLifecycleLogs(),
    fraudReports: getDemoFraudReports(),
    blacklist: getDemoBlacklist(),
    auditLog: getDemoAuditLog(),
  };
}

/** @returns {Array} Demo user accounts for all roles */
function getDemoUsers() {
  return [
    { id: 'u1', name: 'Arjun Sharma',    email: 'candidate@demo.com', role: 'candidate', passwordHash: 'demo', avatar: 'AS', company: null },
    { id: 'u2', name: 'Priya Mehra',     email: 'hr@demo.com',        role: 'hr',        passwordHash: 'demo', avatar: 'PM', company: 'TechCorp India Ltd' },
    { id: 'u3', name: 'TechCorp India',  email: 'company@demo.com',   role: 'company',   passwordHash: 'demo', avatar: 'TC', company: 'TechCorp India Ltd' },
    { id: 'u4', name: 'Admin User',      email: 'admin@demo.com',     role: 'admin',     passwordHash: 'demo', avatar: 'AD', company: null },
  ];
}

/** @returns {Array} Demo offer letters with ORN, lifecycle, diff flags */
function getDemoOffers() {
  return [
    {
      id: 'off1',
      orn: 'ORN-2024-TECH-0001-XJ7K',
      candidateId: 'u1',
      companyId: 'u3',
      hrId: 'u2',
      companyName: 'TechCorp India Ltd',
      role: 'Senior Software Engineer',
      location: 'Bangalore, India',
      workMode: 'Hybrid',
      ctcHeadline: 24,         // LPA
      ctcFixed: 16,            // LPA
      ctcVariable: 8,          // LPA
      salaryBandMin: 20,
      salaryBandMax: 28,
      joiningDate: '2025-02-01',
      probationMonths: 6,
      status: 'accepted',
      verificationStatus: 'verified',
      diffFlags: [],
      fingerprint: 'sha256-abc123def456',
      createdAt: '2024-11-15T10:30:00Z',
      updatedAt: '2024-11-20T14:00:00Z',
    },
    {
      id: 'off2',
      orn: 'ORN-2024-FINK-0017-MN3P',
      candidateId: 'u1',
      companyId: 'u3',
      hrId: 'u2',
      companyName: 'FinKraft Solutions',
      role: 'Product Manager',
      location: 'Mumbai, India',
      workMode: 'Remote',
      ctcHeadline: 32,
      ctcFixed: 20,
      ctcVariable: 12,
      salaryBandMin: 28,
      salaryBandMax: 36,
      joiningDate: '2025-01-15',
      probationMonths: 3,
      status: 'pending',
      verificationStatus: 'pending',
      diffFlags: ['LOW_FIXED_RATIO', 'JOINING_BONUS_CLAWBACK'],
      fingerprint: 'sha256-xyz789ghi',
      createdAt: '2024-11-18T09:00:00Z',
      updatedAt: '2024-11-18T09:00:00Z',
    },
    {
      id: 'off3',
      orn: 'ORN-2024-FAKE-0099-ZZ0Z',
      candidateId: null,
      companyId: null,
      hrId: null,
      companyName: 'GlobalSoft Technologies',
      role: 'Data Analyst',
      location: 'Delhi, India',
      workMode: 'Onsite',
      ctcHeadline: 18,
      ctcFixed: 18,
      ctcVariable: 0,
      salaryBandMin: 15,
      salaryBandMax: 20,
      joiningDate: '2025-03-01',
      probationMonths: 12,
      status: 'rejected',
      verificationStatus: 'rejected',
      diffFlags: ['LONG_PROBATION', 'CLAWBACK_CLAUSE', 'HIDDEN_OFFICE_CLAUSE'],
      fingerprint: 'sha256-dup123abc',
      createdAt: '2024-11-10T08:00:00Z',
      updatedAt: '2024-11-12T11:00:00Z',
    },
  ];
}

/** @returns {Array} Demo consent requests (field-level disclosure) */
function getDemoConsentRequests() {
  return [
    {
      id: 'cr1',
      offerId: 'off1',
      requesterId: 'u2',
      candidateId: 'u1',
      fields: { salary_band: true, company_name: true, role_title: true, ctc_exact: false, joining_date: true },
      status: 'approved',
      createdAt: '2024-11-16T10:00:00Z',
    },
  ];
}

/** @returns {Array} Demo lifecycle events for Escrow Tracker */
function getDemoLifecycleLogs() {
  return [
    { id: 'll1', offerId: 'off1', event: 'offered',    timestamp: '2024-11-15T10:30:00Z', actor: 'TechCorp India Ltd', note: 'Offer letter issued' },
    { id: 'll2', offerId: 'off1', event: 'accepted',   timestamp: '2024-11-20T14:00:00Z', actor: 'Arjun Sharma',       note: 'Candidate accepted' },
    { id: 'll3', offerId: 'off1', event: 'pre-joining', timestamp: '2024-12-01T09:00:00Z', actor: 'System',            note: 'Pre-joining formalities started' },
    { id: 'll4', offerId: 'off2', event: 'offered',    timestamp: '2024-11-18T09:00:00Z', actor: 'FinKraft Solutions', note: 'Offer issued; diff flags raised' },
  ];
}

/** @returns {Array} Demo fraud reports */
function getDemoFraudReports() {
  return [
    {
      id: 'fr1',
      offerId: 'off3',
      companyName: 'GlobalSoft Technologies',
      reporterId: 'u1',
      reasonCode: 'FAKE_COMPANY',
      description: 'Company does not exist at registered address. GST number invalid.',
      evidence: ['screenshot_01.png', 'gst_lookup.pdf'],
      status: 'confirmed',
      adminNote: 'Verified — company registration fraudulent',
      createdAt: '2024-11-11T12:00:00Z',
    },
  ];
}

/** @returns {Array} Demo company blacklist */
function getDemoBlacklist() {
  return [
    {
      id: 'bl1',
      companyName: 'GlobalSoft Technologies',
      reasons: ['FAKE_COMPANY', 'OFFER_REVOCATION'],
      severity: 'high',
      reportCount: 7,
      confirmedAt: '2024-11-12T11:00:00Z',
      listedBy: 'admin',
    },
  ];
}

/** @returns {Array} Demo audit log entries */
function getDemoAuditLog() {
  return [
    { id: 'al1', userId: 'u1', action: 'LOGIN',           resource: 'auth',   detail: 'Successful login', timestamp: '2024-11-15T09:00:00Z', ip: '203.0.113.1' },
    { id: 'al2', userId: 'u2', action: 'OFFER_CREATED',   resource: 'offers', detail: 'ORN-2024-TECH-0001-XJ7K', timestamp: '2024-11-15T10:30:00Z', ip: '203.0.113.2' },
    { id: 'al3', userId: 'u1', action: 'CONSENT_GRANTED', resource: 'consent', detail: 'Fields: salary_band, company_name', timestamp: '2024-11-16T10:00:00Z', ip: '203.0.113.1' },
    { id: 'al4', userId: 'u1', action: 'OFFER_ACCEPTED',  resource: 'offers', detail: 'ORN-2024-TECH-0001-XJ7K', timestamp: '2024-11-20T14:00:00Z', ip: '203.0.113.1' },
  ];
}

/* =========================================================
   STATE MANAGER
   ========================================================= */

/** @type {Object} In-memory state */
let _state = null;

/** @type {Map<string, Set<Function>>} Subscriber map keyed by slice */
const _subscribers = new Map();

/**
 * Loads state from localStorage, falling back to defaults.
 * @returns {Object} Loaded state
 */
function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      // Merge defaults so new keys are always present
      _state = Object.assign({}, getDefaultState(), parsed);
    } else {
      _state = getDefaultState();
    }
  } catch {
    _state = getDefaultState();
  }
  return _state;
}

/**
 * Persists current state to localStorage.
 */
function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(_state));
  } catch {
    // Storage full — degrade silently
  }
}

/**
 * Returns current state (or a named slice).
 * @param {string} [slice] - Optional top-level key
 * @returns {*}
 */
function get(slice) {
  if (!_state) load();
  return slice ? _state[slice] : _state;
}

/**
 * Updates state, persists, and notifies subscribers.
 * @param {string} slice - Top-level key to update
 * @param {*} value - New value (or updater function)
 */
function set(slice, value) {
  if (!_state) load();
  const prev = _state[slice];
  _state[slice] = typeof value === 'function' ? value(prev) : value;
  persist();
  notify(slice, _state[slice], prev);
}

/**
 * Patches a plain-object slice (shallow merge).
 * @param {string} slice
 * @param {Object} patch
 */
function patch(slice, patch) {
  set(slice, prev => ({ ...prev, ...patch }));
}

/**
 * Resets all state to demo defaults and notifies all subscribers.
 */
function reset() {
  _state = getDefaultState();
  persist();
  for (const [slice] of _subscribers) {
    notify(slice, _state[slice], null);
  }
  console.info('[OfferVault] State reset to demo defaults');
}

/**
 * Subscribes to changes on a named slice.
 * @param {string} slice
 * @param {Function} fn - Called with (newValue, oldValue)
 * @returns {Function} Unsubscribe function
 */
function subscribe(slice, fn) {
  if (!_subscribers.has(slice)) _subscribers.set(slice, new Set());
  _subscribers.get(slice).add(fn);
  return () => _subscribers.get(slice).delete(fn);
}

/**
 * Notifies subscribers for a slice.
 * @param {string} slice
 * @param {*} newVal
 * @param {*} oldVal
 */
function notify(slice, newVal, oldVal) {
  const subs = _subscribers.get(slice);
  if (subs) subs.forEach(fn => fn(newVal, oldVal));
}

/* =========================================================
   CONVENIENCE HELPERS
   ========================================================= */

/**
 * Finds a user by email (case-insensitive).
 * @param {string} email
 * @returns {Object|null}
 */
function findUserByEmail(email) {
  const users = get('users') || [];
  return users.find(u => u.email.toLowerCase() === email.toLowerCase()) || null;
}

/**
 * Finds an offer by ORN.
 * @param {string} orn
 * @returns {Object|null}
 */
function findOfferByOrn(orn) {
  return (get('offers') || []).find(o => o.orn === orn) || null;
}

/**
 * Appends an audit log entry.
 * @param {string} action
 * @param {string} resource
 * @param {string} detail
 */
function addAuditEntry(action, resource, detail) {
  const user = get('currentUser');
  const entry = {
    id: 'al' + Date.now(),
    userId: user ? user.id : 'anonymous',
    action,
    resource,
    detail,
    timestamp: new Date().toISOString(),
    ip: 'client',
  };
  set('auditLog', prev => [entry, ...(prev || [])]);
}

/**
 * Appends a lifecycle event for an offer.
 * @param {string} offerId
 * @param {string} event
 * @param {string} note
 */
function addLifecycleEvent(offerId, event, note = '') {
  const user = get('currentUser');
  const entry = {
    id: 'll' + Date.now(),
    offerId,
    event,
    timestamp: new Date().toISOString(),
    actor: user ? user.name : 'System',
    note,
  };
  set('lifecycleLogs', prev => [...(prev || []), entry]);
}

// Initialize on first import
if (!_state) load();

// Export public API
window.OfferVaultState = {
  get,
  set,
  patch,
  subscribe,
  reset,
  persist,
  load,
  findUserByEmail,
  findOfferByOrn,
  addAuditEntry,
  addLifecycleEvent,
};

})();
