# OfferVault 🛡️

> **International Offer Letter Trust & Verification Platform**  
> *PromptWars 2026 · Hack2Skill · Codex Monarch Community*

[![Vercel](https://img.shields.io/badge/Deployed%20on-Vercel-black?logo=vercel)](https://offervault.vercel.app)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-brightgreen?logo=node.js)](https://nodejs.org)
[![License](https://img.shields.io/badge/License-MIT-blue)](LICENSE)
[![WCAG](https://img.shields.io/badge/Accessibility-WCAG%202.1%20AA-green)](https://www.w3.org/WAI/WCAG21/quickref/)

---

## Table of Contents

1. [Problem Statement](#1-problem-statement)
2. [Solution Overview](#2-solution-overview)
3. [Features](#3-features)
4. [Architecture & Tech Stack](#4-architecture--tech-stack)
5. [Installation & Setup](#5-installation--setup)
6. [Usage Guide](#6-usage-guide)
7. [Security & Compliance](#7-security--compliance)

---

## 1. Problem Statement

The modern hiring ecosystem is plagued by a trust deficit that harms all parties:

- **Candidates** receive informal verbal offers (common in India, from fake recruiters to inflated CTC claims) that differ significantly from final written terms — variable pay ratios, hidden probation clauses, and joining-bonus clawbacks catch them off guard.
- **HR teams and companies** face duplicate offer fraud, candidates holding multiple competing offers simultaneously, and no tamper-proof audit trail.
- **The ecosystem** lacks a transparent, standards-based mechanism for candidates to share verified compensation data without exposing private salary figures to unauthorized parties.
- **Regulators and auditors** cannot verify offer authenticity or track the lifecycle of offers from issuance to onboarding.

No existing platform combines **offer verification**, **selective data disclosure**, **lifecycle tracking**, and **fraud reporting** into a single, standards-aligned product.

---

## 2. Solution Overview

**OfferVault** is a web platform that integrates three international legal/trust frameworks into a unified offer letter ecosystem:

| Framework | What It Solves |
|-----------|---------------|
| 🔐 **DPDP-style Selective Disclosure** | Candidates share only the fields they consent to — salary is always returned as a band/range, never the raw CTC figure |
| 🔎 **Fake-Offer Gap Scanner** | Flags gaps between informal offers and binding written terms (LOW_FIXED_RATIO, LONG_PROBATION, JOINING_BONUS_CLAWBACK, HIDDEN_OFFICE_CLAUSE, VARIABLE_DISCREPANCY) |
| 🌐 **OfferEscrow Lifecycle Tracker** | Tracks the full offer lifecycle — `offered → accepted → pre_joining → joined / delayed / revoked` — with tamper-evident timestamps and actor attribution |

Every offer is assigned an **OfferIRN (ORN)** — a unique reference number in the format `ORN-{YEAR}-{COMP4}-{RAND4}-{RAND4}` — inspired by India's GST Invoice Reference Number system, adapted for employment offers.

---

## 3. Features

### Role-Based Dashboards

| Role | Capabilities |
|------|-------------|
| **Candidate** | View personal offers, manage consent/disclosure, download data (DPDP Act 2023), track lifecycle |
| **HR** | Issue offers with live Offer-gap pre-scan, generate ORNs, manage offer pipeline |
| **Company** | View all company offers, SHA-256 fingerprint dedup column, full audit log |
| **Admin** | User management, fraud report queue, system-wide audit log, manual status overrides |

### Public Pages

| Page | Purpose |
|------|---------|
| `/pages/verification.html` | Public ORN lookup + SHA-256 fingerprint checker + Offer-gap scanner |
| `/pages/transparency.html` | Aggregated stats portal with accessible bar charts |
| `/pages/blacklist.html` | Fraud registry with company search and evidence-based reporting |
| `/pages/privacy.html` | ISO 27701 / DPDP Act 2023 rights portal — 5 tabs: Overview, Rights, Process, Data Map, Contact |

### Key Technical Differentiators

- 🔐 **Argon2id** password hashing (memory=64 MiB, timeCost=3, parallelism=4) — OWASP 2024
- 🧮 **SHA-256 fingerprinting** via Web Crypto API for deterministic duplicate detection
- 🔒 **DPDP-style Selective Disclosure** — `salary_band` range only, raw CTC never exposed
- 🕵️ **Offer-gap Diff Scanner** — 5 risk flags with LOW/MEDIUM/HIGH scoring
- ♿ **WCAG 2.1 AA** — full keyboard nav, ARIA live regions, focus traps, high-contrast mode
- 🌙 **Light / Dark / High-Contrast** themes via CSS custom properties (`data-theme`)
- 🎨 **Three.js 3D hero** — rotating octahedron shield with orbital ring and particle field
- 📦 **Demo mode** — all API calls fall back to localStorage when server is unavailable
- 🏃 **Zero build step** — pure HTML/CSS/JS + Vercel serverless functions

---

## 4. Architecture & Tech Stack

```
offervault/
├── frontend/                    # Static HTML/CSS/JS (served by Vercel CDN)
│   ├── css/
│   │   ├── variables.css        # CSS custom properties, light/dark themes
│   │   ├── base.css             # Reset, Inter + JetBrains Mono typography
│   │   ├── components.css       # Full component library
│   │   ├── animations.css       # Keyframes, Three.js canvas, scroll reveal
│   │   └── accessibility.css   # focus-visible, ARIA regions, high contrast
│   ├── js/
│   │   ├── state.js             # localStorage-backed state store with pub/sub
│   │   ├── auth.js              # RBAC + PBKDF2-SHA256 (210k iterations) demo
│   │   ├── verification.js      # SHA-256 fingerprint, ORN generator, Offer-gap scan
│   │   ├── consent.js           # DPDP-style Selective Disclosure engine
│   │   ├── ui.js                # XSS-safe helpers (textContent only), toasts
│   │   ├── accessibility.js     # Theme + font-size management
│   │   └── api.js               # AbortController timeout, demo fallback
│   ├── candidate/dashboard.html
│   ├── hr/dashboard.html
│   ├── company/dashboard.html
│   ├── admin/dashboard.html
│   ├── pages/
│   │   ├── verification.html
│   │   ├── transparency.html
│   │   ├── blacklist.html
│   │   ├── privacy.html
│   │   ├── login.html
│   │   └── signup.html
│   └── index.html               # Landing page with Three.js 3D hero
│
├── backend/                     # Vercel serverless functions (Node.js 18)
│   ├── api/
│   │   ├── auth.js              # POST /api/auth (login/register)
│   │   ├── offers.js            # GET/POST/PATCH /api/offers
│   │   ├── verify.js            # GET /api/verify (public, no auth)
│   │   └── fraud.js             # GET/POST/PATCH /api/fraud
│   └── utils/
│       ├── hash.js              # Argon2id hashing (OWASP params)
│       └── validation.js        # Allowlist-based input validation
│
├── testing/                     # Test suite (Node.js built-ins only)
│   ├── unit/
│   │   ├── verification.test.js # ORN, Offer-gap, SHA-256, salary bands
│   │   ├── consent.test.js      # DPDP consent disclosure packet + adversarial
│   │   └── state.test.js        # State store pub/sub + CRUD
│   ├── integration/
│   │   └── api.test.js          # Direct handler invocation tests
│   └── e2e/
│       └── workflow.test.js     # 5 complete user journey tests
│
├── vercel.json                  # Routing + security headers
├── package.json
├── .env.example
├── .gitignore
└── README.md
```

### Data Flow

```
Browser → Vercel CDN (static)
       → /api/* → Vercel Serverless (Node.js 18)
                → In-memory Maps (demo) / DB (production)
```

### Security Headers (all routes)

```
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
Content-Security-Policy: default-src 'self'; script-src 'self' cdnjs + unpkg
```

---

## 5. Installation & Setup

### Prerequisites

- Node.js 18+
- npm 9+
- Vercel CLI (`npm i -g vercel`)

### Quick Start

```bash
# 1. Clone the repository
git clone https://github.com/your-org/offervault.git
cd offervault

# 2. Install dependencies (argon2 + dev tools)
npm install

# 3. Configure environment
cp .env.example .env
# Edit .env — set JWT_SECRET to a random 32-char hex string

# 4. Run tests (no external services needed)
npm test

# 5. Start local development server
npm run dev
# → http://localhost:3000
```

### Demo Accounts

| Email | Password | Role |
|-------|----------|------|
| `candidate@demo.com` | `demo123` | Candidate |
| `hr@demo.com` | `demo123` | HR |
| `company@demo.com` | `demo123` | Company |
| `admin@demo.com` | `demo123` | Admin |

> **Note:** Demo mode uses localStorage for persistence. All API calls fall back gracefully when the backend is unavailable.

### Deploy to Vercel

```bash
# First deploy (creates project)
vercel

# Production deploy
vercel --prod
```

---

## 6. Usage Guide

### For Candidates

1. **Sign up / Log in** at `/pages/login.html`
2. **View your offers** on the dashboard — lifecycle timeline shown per offer
3. **Manage consent** — choose exactly which fields to share (DPDP consent Selective Disclosure)
4. **Accept or decline** offers directly from the dashboard
5. **Export your data** as JSON (DPDP Act 2023 Data Portability)

### For HR Teams

1. **Issue offers** using the HR dashboard form
   - Live Offer-gap pre-scan fires before submission
   - SHA-256 fingerprint computed automatically to prevent duplicates
   - ORN generated on successful issue
2. **Track pipeline** — filter by status (offered / accepted / pre_joining / joined / revoked)
3. **View audit log** for all actions on company offers

### For Administrators

1. **User management** — view all accounts, force role changes if needed
2. **Fraud report queue** — review pending reports, mark as investigating / confirmed / dismissed
3. **System audit log** — full tamper-evident record of all mutations

### Public Verification (No Account Required)

Navigate to `/pages/verification.html` to:

- **Look up an ORN** — verify any offer reference number
- **Check a fingerprint** — paste a SHA-256 hash to detect duplicates
- **Run a Offer-gap scan** — paste offer JSON to get a risk assessment

---

## 7. Security & Compliance

### Password Security

| Layer | Algorithm | Parameters |
|-------|-----------|-----------|
| Frontend demo | PBKDF2-SHA256 | 210,000 iterations (NIST 2024) |
| Backend (production) | Argon2id | memory=64 MiB, timeCost=3, parallelism=4 |

### XSS Prevention

All user-supplied strings are set via `textContent` — **never `innerHTML`**. The `sanitizeText()` utility in `backend/utils/validation.js` strips HTML tags via regex allowlist before any string reaches storage or logs.

### Anti-Enumeration

Login and registration endpoints add a **constant-time delay** (200 ms + random jitter) for failed attempts. This prevents timing-based email enumeration attacks.

### Input Validation

`backend/utils/validation.js` provides allowlist-based validators for every input type:

- `validateEmail()` — RFC 5321 format
- `validatePassword()` — NIST 800-63B length + entropy
- `validateOrn()` — `ORN-\d{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}`
- `validateOfferPayload()` — full offer schema with CTC range checks
- `sanitizeText()` — strips HTML/script tags

### DPDP-style Selective Disclosure

The consent engine (`frontend/js/consent.js`) implements the core principle of DPDP consent Selective Disclosure:

- Candidates explicitly consent to each field before it is shared
- **Raw CTC is never disclosed** — only `salary_band` (a computed range) is in the DISCLOSABLE_FIELDS array
- Disclosure packets include version, timestamp, and framework reference (`EU_EIDAS2_SD_1.0`)
- Adversarial test: attacker consenting to field `ctc` still never receives the raw value

### Offer Gap Scanner (India fake-offer fraud)

The Offer-gap diff scanner detects 5 high-risk patterns in offer letters:

| Flag | Condition | Risk |
|------|-----------|------|
| `LOW_FIXED_RATIO` | Fixed pay < 60% of total CTC | Medium |
| `LONG_PROBATION` | Probation > 6 months | Medium |
| `JOINING_BONUS_CLAWBACK` | Joining bonus present (clawback risk) | High |
| `HIDDEN_OFFICE_CLAUSE` | Office location not specified | Low |
| `VARIABLE_DISCREPANCY` | Variable component > 40% of total CTC | High |

**Risk Level:** LOW (0 flags), MEDIUM (1–2 flags), HIGH (3+ flags)

### ISO/IEC 27701 Privacy Information Management

The Privacy Portal (`/pages/privacy.html`) implements the full DPDP Act 2023 rights suite aligned with ISO 27701:

- **Art. 15** — Right to Access
- **Art. 16** — Right to Rectification
- **Art. 17** — Right to Erasure ("Right to be Forgotten")
- **Art. 18** — Right to Restrict Processing
- **Art. 20** — Right to Data Portability (JSON export)
- **Art. 21** — Right to Object
- **Art. 22** — Rights regarding automated decision-making

### WCAG 2.1 AA Accessibility

- Full keyboard navigation with visible focus indicators (3px outline)
- ARIA live regions for dynamic content updates
- Focus trap inside modals
- Skip-to-content link
- High-contrast mode (forced-colors / prefers-contrast)
- Font-size scaling (small / medium / large / x-large)
- All interactive elements meet 44×44 px touch target requirement
- Color is never the sole means of conveying information

---

## Acknowledgements

Built for **PromptWars 2026** · **Hack2Skill** · **Codex Monarch Community**  
Hackathon deadline: **29 November 2026, 5:00 PM IST**

Frameworks referenced:
- DPDP consent Regulation (Selective Disclosure Credentials)
- India Digital Personal Data Protection Act, 2023 (MeitY)
- DigiLocker consent-based document sharing
- India GST Invoice Reference Number (IRN) system — adapted for OfferIRN
- ISO/IEC 27701:2019 — Privacy Information Management
- OWASP Password Storage Cheat Sheet (Argon2id parameters)
- WCAG 2.1 Level AA — W3C Web Accessibility Initiative
