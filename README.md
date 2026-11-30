# OfferVault 🛡️ — India's Offer Letter Trust & Verification Platform

**PromptWars 2026 · Hack2Skill · Codex Monarch Community**

[![CI](https://github.com/G-Jayakiruthika/OfferVault/actions/workflows/ci.yml/badge.svg)](https://github.com/G-Jayakiruthika/OfferVault/actions/workflows/ci.yml) ![Tests](https://img.shields.io/badge/tests-550%20passing-brightgreen) ![Coverage](https://img.shields.io/badge/backend%20coverage-97%25-brightgreen) ![Lighthouse a11y](https://img.shields.io/badge/accessibility-100-brightgreen) ![License](https://img.shields.io/badge/license-MIT-blue)

🔗 **Live app:** https://offervault-theta.vercel.app  
▶️ **Live demo (no sign-up):** https://offervault-theta.vercel.app/pages/demo.html — one-click dashboards, guided 5-step story and a captioned demo video  
📦 **Repository:** https://github.com/G-Jayakiruthika/OfferVault

---

## Table of contents
1. [Problem](#1-problem)
2. [Solution](#2-solution)
3. [Demo credentials](#3-demo-credentials)
4. [PromptWars requirement coverage](#4-promptwars-requirement-coverage)
5. [Architecture](#5-architecture)
6. [API reference](#6-api-reference)
7. [Security report](#7-security-report)
8. [Verification report (tests, Lighthouse, accessibility)](#8-verification-report)
9. [Run locally](#9-run-locally)
10. [Deploying to Vercel](#10-deploying-to-vercel)
11. [Known limitations](#11-known-limitations)

---

## 1. Problem
Fake job offers are a common scam in India. Candidates receive letters on forged letterheads, are asked for a "training deposit", or find out that the WhatsApp promise (₹15 LPA, Bengaluru) differs from the written terms (30% fixed pay, 12-month probation, clawback on the joining bonus). Candidates have no neutral place to check an offer, and genuine employers have no way to prove an offer is real.

## 2. Solution
OfferVault gives every offer letter an **ORN (Offer Registration Number)**, modelled on India's GST IRN, plus a **SHA-256 fingerprint** of its binding terms. Then:

| Who | What they get |
|---|---|
| **Candidate** | All their offers with a **salary band** only (exact CTC never shown unless they consent), accept/decline, DPDP-style consent controls, evidence-backed fraud reports, data export and account erasure |
| **HR** | Issue offers with a live **fake-offer risk pre-scan**, automatic ORN + fingerprint, duplicate blocking, pipeline tracking |
| **Company** | Company-wide pipeline across all lifecycle stages, SHA-256 column, audit log, can **appeal** a blacklist listing with evidence |
| **Admin** | User management, fraud-report review queue, blacklist decisions, **appeals queue**, system audit log |
| **Public (no login)** | **Check an Offer** (ORN lookup, file fingerprint, risk scanner), **AI Agents** page, **Scam Alerts** (public blacklist + appeals), **Public Stats** (transparency dashboard), **Try Demo** |

## 3. Demo credentials
Every demo account uses the password **`demo123`**. On the [Live Demo page](https://offervault-theta.vercel.app/pages/demo.html) every account also has a one-click **Sign in** button.

| Role | Name | Email | What judges will see |
|---|---|---|---|
| Candidate | Arjun Sharma | `candidate@demo.com` | 2 offers (one with risk flags) · a **pending consent request** · Offer Check Agent |
| Candidate | Meera Nair | `meera@demo.com` | Pre-joining at TechCorp · declined Nimbus offer · filed a fraud report |
| Candidate | Rahul Verma | `rahul@demo.com` | Joined — full lifecycle timeline |
| Candidate | Sneha Iyer | `sneha@demo.com` | One revoked offer (reason recorded) · one delayed joining |
| Candidate | Karthik Raja | `karthik@demo.com` | New offer with a long-probation flag |
| HR | Priya Mehra (TechCorp India Ltd) | `hr@demo.com` | 4 offers (accepted, pre-joining, joined, revoked) · issue + risk pre-scan |
| HR | Vikram Rao (Nimbus Analytics Pvt Ltd) | `hr2@demo.com` | 3 offers at a second company |
| Company | TechCorp India | `company@demo.com` | Pipeline tabs, SHA-256 fingerprints, audit log |
| Company | Nimbus Analytics | `company2@demo.com` | Second company pipeline |
| Admin | Admin User | `admin@demo.com` | 2 pending fraud reports, 1 pending appeal, **Fraud Triage Agent**, audit log |

**Sample data:** 10 users, 9 offers covering every stage (offered, accepted, pre-joining, joined, delayed, declined, revoked and one fake), consent requests, lifecycle timelines, 4 fraud reports (strong and weak evidence), 2 blacklisted companies, 1 appeal and a full audit trail. ORNs `ORN-2024-TECH-0001-XJ7K` and `ORN-2026-TECH-0087-RV2L` are genuine; `ORN-2024-FAKE-0099-ZZ0Z` belongs to a blacklisted issuer. **Settings → Reset Demo Data** restores everything.

You can also create your own Candidate, HR or Company account on **Sign Up**. Admin accounts cannot be self-registered.

### What's new in the final version
- **Plain-language menus:** *Check an Offer · AI Agents · Scam Alerts · Public Stats · Try Demo* (were Verify / Transparency / Blacklist / Demo).
- **AI Agents page** (`pages/agents.html`) — the agents are now visible to everyone: type or paste an ORN and the Offer Check Agent runs by itself; the Fraud Triage Agent ranks the demo queue on load.
- **Help 24/7 assistant** on every page (`js/chatbot.js`) — answers from a built-in knowledge base of 26 topics (fee scams, risk flags, salary bands, appeals, your data, demo logins…) and runs the Offer Check Agent when you paste an ORN. Works offline, no API key.
- **Automatic scanners** — ORN lookup, fingerprinting, the risk scanner, HR pre-scan and Scam Alerts search run as you type or paste; no extra button clicks.
- **Dashboard navigation** — sidebar links scroll to and highlight their section (scroll-spy), and public pages show a *Back to my dashboard* bar when you are signed in.
- **New identity** — a "Trust Blue & Verified Green" palette for dark and light mode (blue for trust, green for verified, amber for the main call to action; every text colour passes WCAG AA), Sora + Plus Jakarta Sans type, [Phosphor](https://phosphoricons.com) duotone icons (MIT) instead of emoji, a custom desktop cursor and a slim top-bar preloader that never hides content.

### Agents
Two explainable, rule-based agents (`frontend/js/agents.js`) run entirely in the browser. They need no API keys and give the same answer every time, and **a person always makes the final decision**.

| Agent | Where | What it does |
|---|---|---|
| **Offer Check Agent** | Candidate dashboard | For each offer: looks up the ORN in the registry → compares SHA-256 fingerprints for duplicates → checks the blacklist → reads the risk scan → verdict **Safe / Review / High risk** with reasons and a step-by-step trace |
| **Fraud Triage Agent** | Admin dashboard | For each pending fraud report: measures the evidence → detects fee-scam language → checks the quoted ORN → counts earlier reports and blacklist status → ranks the queue and recommends **confirm / investigate / request evidence** |

## 4. PromptWars requirement coverage

| Requirement | Where | Status |
|---|---|---|
| Candidate portal | `candidate/dashboard.html` — offers, band, consent, lifecycle, fraud report | ✅ |
| HR / Company portals | `hr/dashboard.html`, `company/dashboard.html` | ✅ |
| Admin portal | `admin/dashboard.html` — users, fraud queue, appeals, audit | ✅ |
| All offer statuses | `offered, accepted, declined, withdrawn, pre_joining, joined, delayed, revoked, expired`, enforced by a role-aware state machine (`backend/utils/store.js`) | ✅ |
| Verification statuses | `VERIFIED, REVOKED, EXPIRED, BLACKLISTED_ISSUER, NOT_FOUND, INVALID` (`/api/verify`) | ✅ |
| Duplicate offer detection | SHA-256 over normalised terms. Duplicates are blocked with `409` plus the existing ORN, in both the API and the browser demo | ✅ |
| Fake-offer detection | Risk scanner flags `LOW_FIXED_RATIO, LONG_PROBATION, JOINING_BONUS_CLAWBACK, HIDDEN_OFFICE_CLAUSE, VARIABLE_DISCREPANCY, UPFRONT_FEE` → LOW / MEDIUM / HIGH; blacklisted issuers cannot issue offers | ✅ |
| Consent-gated compensation sharing | Only a band is shown by default. The exact CTC is revealed only after the candidate sets `PATCH /api/offers/:orn/consent {shareExactCtc:true}`, and consent can be withdrawn | ✅ |
| Transparency dashboard | `pages/transparency.html` — status distribution, risk-flag frequency, CTC bands, fraud stats (anonymised) | ✅ |
| Evidence-backed fraud reporting | An evidence description (≥ 20 chars) is required. An optional evidence file is validated (type, magic bytes, ≤ 2 MB) and stored **only as a SHA-256 fingerprint** | ✅ |
| Appeals | The company files an appeal with a statement + evidence → listing shows "Under appeal" → admin upholds (delists) or rejects. Every step is audited | ✅ |
| ISO-aligned Data Privacy tab | `pages/privacy.html` — ISO/IEC 27701 PIMS overview, rights, consent controls, cookies, my data (linked from the footer) | ✅ |
| Legal / consent / deletion controls | Consent required at sign-up; JSON data export; account erasure that pseudonymises offers so ORNs stay verifiable (DPDP Act 2023 §11–12) | ✅ |
| Agents (explainable automation) | Offer Check Agent (candidate) and Fraud Triage Agent (admin); every result shows its reasons and steps, and a human decides | ✅ |
| High-traffic / DB stability | Rate limits, bounded stores, memory guard, `/api/health`; load test: 2,000 concurrent verifications, 300 parallel issuances, 6,000 unique clients | ✅ |

## 5. Architecture

```
frontend/  (static HTML/CSS/JS — no framework, no build step)
  index.html · pages/{demo,verification,transparency,blacklist,privacy,login,signup}.html
  candidate/ hr/ company/ admin/ dashboards
  js/        shared modules: state.js (demo store) · auth.js · api.js · verification.js · consent.js · appeals.js · ui.js · display.js · accessibility.js
  js/pages/  one controller per page (no inline <script> anywhere)
  css/       design tokens + components + theme layer;  css/pages/ page-specific styles
  js/min/, *.min.css  build output from `npm run build` (served to browsers)
backend/  (Vercel serverless functions, Node 18+)
  api/auth.js · offers.js · verify.js · fraud.js · privacy.js
  utils/security.js  — tokens, cookies, CORS, CSRF, rate limiting, headers, body validation
  utils/store.js     — repository (statuses, transitions, fingerprints, hash-chained audit)
  utils/validation.js · utils/hash.js (Argon2id)
testing/  unit · integration · security · load · e2e (browser) · a11y (axe) · server.js
```

**Two layers:**
- **Hardened REST API** (`/api/*`): the production security model. It is fully covered by the integration, security and load tests.
- **Browser demo mode:** the UI keeps demo data in `localStorage` so judges can click through every role with no backend state. When the API returns `401` (no session), the UI falls back to this demo store. All user text is rendered with `textContent`.

## 6. API reference

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/auth` | — | Login → signed token + HttpOnly cookie |
| POST | `/api/auth/register` | — | Register (candidate / hr / company; consent required) |
| POST | `/api/auth/logout` · GET `/api/auth/me` | cookie/Bearer | Session |
| GET | `/api/offers` · `/api/offers/:orn` | any role (scoped) | List / read (exact CTC only for issuer/company/admin) |
| POST | `/api/offers` | hr, company | Issue offer (ORN + SHA-256, duplicate + blacklist checks) |
| PATCH | `/api/offers/:orn` | role-aware | Lifecycle transition |
| PATCH | `/api/offers/:orn/consent` | candidate (owner) | Grant / withdraw exact-CTC sharing |
| GET | `/api/verify?orn=` · `?fingerprint=` | public | Verification status |
| POST | `/api/verify/offer-gap` (alias `/naitei`) | public | Fake-offer risk scan |
| GET | `/api/fraud?q=` | public | Blacklist (reporter identity never exposed) |
| POST | `/api/fraud` | candidate, hr | Evidence-backed report |
| GET | `/api/fraud/queue` · PATCH `/api/fraud/:id` | admin | Review (decision note required) |
| POST | `/api/fraud/:id/appeal` | company, hr | Appeal with statement + evidence |
| GET | `/api/privacy/export` · DELETE `/api/privacy/erase` | owner | DPDP access / erasure |
| GET | `/api/privacy/audit` | admin | Hash-chained audit log |
| GET | `/api/health` | public | Liveness |

## 7. Security report

| Control | Implementation | Verified by |
|---|---|---|
| **Secrets** | No secrets in code. `JWT_SECRET`, `ALLOWED_ORIGIN` and `DEMO_PASSWORD` come from environment variables (`.env.example` lists placeholders only). If `JWT_SECRET` is missing, a random per-instance key is generated, so tokens can never be signed with a known value | `security.test.js` scans every tracked file for AWS/GitHub/Slack/Google/Stripe keys and private keys; `.env`/`*.pem` are git-ignored |
| **Password hashing** | **Argon2id**, m = 65,536 KiB, t = 3, p = 4 (OWASP), salted, automatic rehash. Demo users are hashed at cold start. The old plaintext "stub" fallback was removed (memory-hard scrypt is used only if native argon2 cannot load) | Hash format and params asserted; salts differ |
| **Tokens** | HS256 JWT signed with HMAC-SHA256, `alg` pinned (blocks `alg:none`), `exp` enforced, timing-safe comparison, role allow-list | Forged role-escalation token → 401; `alg:none` and expired tokens rejected |
| **Cookies** | `ov_session`: `HttpOnly; Secure; SameSite=Strict; Path=/api` | Asserted on login |
| **CSRF** | Cookie-authenticated writes must be `application/json` (HTML forms can't send it cross-site) **and** come from an allowed Origin/Referer | Form-post and foreign-Referer attacks → 403 |
| **Auth / RBAC** | Every route checks role + ownership. No admin self-registration. Candidates can only read/act on their own offers (IDOR blocked) | 403 tests for each role boundary |
| **Brute force** | 10 login attempts/min/IP (429 + `Retry-After`); account lockout after 5 failures for 15 min (423); identical errors and timing for unknown user vs wrong password | Rate-limit + lockout tests |
| **Rate limits** | Per-IP sliding window on every API (auth 10/min, fraud 20/min, offers 60/min, verify/blacklist 120/min); bucket memory guard | Load test: single-IP flood throttled at exactly 120 |
| **CORS** | Explicit allow-list (no `*`) plus strict same-origin; disallowed origins → 403 | CORS tests |
| **HTTPS / headers** | HSTS (2 years, preload), CSP with **no inline scripts or styles** (`script-src 'self'`, `style-src 'self'` + one pinned CDN file loaded with **Subresource Integrity**), `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'none'`, `upgrade-insecure-requests`; CORP/COOP, X-Permitted-Cross-Domain-Policies, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, COOP; API responses `Cache-Control: no-store` | Header tests (API + `vercel.json`) |
| **SQLi** | No SQL is built from strings anywhere; all lookups are keyed by validated values. A future DB adapter must use parameterised queries | `store.js` scanned for SQL strings; SQLi payloads rejected by validators |
| **XSS** | Strict allow-list validation (ORN regex, email, lengths); APIs return JSON only; UI renders user data with `textContent` (never `innerHTML`); CSP | XSS payload tests |
| **Input / price validation** | CTC must be a positive number ≤ ₹10 crore; bonus ≤ CTC; probation 0–24; body ≤ 16 KB; JSON object only; `__proto__`/`constructor` keys rejected | Negative/huge/non-numeric CTC, oversized body, prototype-pollution tests |
| **File validation** | Evidence files: PDF/PNG/JPEG only, ≤ 2 MB, **magic bytes must match** the declared type; only the SHA-256 is stored; verify-page uploads ≤ 10 MB and hashed locally | Spoofed `.pdf` rejected in E2E |
| **Error handling / debug** | `NODE_ENV=production`; every handler is wrapped so errors return a generic 500 with no stack trace; no `console.log`, `debugger` or `eval` in API code | Static checks |
| **Audit** | Hash-chained audit log (each entry stores the previous entry's SHA-256) for logins, issuance, duplicates blocked, status changes, consent, fraud decisions, appeals, export, erasure | Chain-integrity test |
| **Privacy** | Salary bands by default; exact CTC only with candidate consent; reporter identity hidden; erasure pseudonymises personal data while keeping the public ORN registry intact | Consent + erasure tests |

## 8. Verification report

**Automated tests — `npm test` (ESLint with zero warnings, then 550 checks, all passing):**

| Suite | File | Checks |
|---|---|---|
| Unit — verification, consent, state (frontend) | `testing/unit/{verification,consent,state}.test.js` | 81 |
| Unit — validation, hashing, store indexes, security helpers (backend) | `testing/unit/backend-utils.test.js` | 62 |
| Unit — Offer Check + Fraud Triage agents | `testing/unit/agents.test.js` | 15 |
| Unit — Help assistant retrieval + ORN answers | `testing/unit/chatbot.test.js` | 13 |
| API integration — full OfferTrust workflows | `testing/integration/api.test.js` | 61 |
| Security — tokens, RBAC/IDOR, CORS/CSRF, injection, rate limit, headers, secrets, CSP / SRI / no inline scripts | `testing/security/security.test.js` | 66 |
| Load & resilience | `testing/load/load.test.js` | 11 |
| Browser E2E (real Chrome) — sign-up → HR issue → duplicate block → candidate band → fraud report with evidence → public verify → admin blacklist → company appeal → admin uphold → export → erasure → theme / A+ → menus, AI Agents page, Help assistant, auto ORN check, toast close, sidebar highlight, back bar | `testing/e2e/workflow.test.js` | 57 |
| Accessibility — axe-core WCAG 2.1 A/AA on 13 pages × light/dark × desktop/mobile, plus zero console errors, meta description, favicon, no mobile horizontal scroll | `testing/a11y/a11y.test.js` | 184 |

**Continuous integration:** `.github/workflows/ci.yml` checks the build is up to date, then runs lint, every suite (including headless-Chrome E2E and axe) and coverage on each push and pull request.

**Backend coverage (`npm run test:coverage`, c8):** 97.3% lines · 98.7% functions · 80.8% branches.

**Lighthouse 12 (mobile + desktop) on all 8 public pages:**
- Accessibility **100**
- SEO **100**
- Best Practices **100**
- Performance **91–100**, measured on an uncompressed local server (Vercel adds Brotli in production)

The four signed-in dashboards are audited with axe-core in the a11y suite (0 WCAG A/AA violations, 0 console errors).

Fixes made: favicon, meta descriptions, non-blocking Google Fonts (`media="print"` swap; the CSS `@import` was removed), three.js lazy-loaded after idle (skipped on mobile and reduced-motion), non-composited `ovGradientShift` animations removed, ARIA role / label-name / contrast / focusable-scroll-region issues.

### Code quality & efficiency
- **Lint:** ESLint (`eslint:recommended` + `eqeqeq`, `prefer-const`, `no-var`, `no-eval`) across backend, tests, build script and frontend JS. It runs first in `npm test` with `--max-warnings 0`.
- **Structure:** one shared security module and one repository module for all API functions (no copy-pasted auth/CORS/header code). Handlers are small, single-purpose and documented with JSDoc.
- **Indexed data access:** O(1) hash-map indexes for duplicate fingerprints and per-candidate / per-issuer offers, so no full-registry scans on hot paths. The blacklist is memoised as a Set and invalidated on every fraud-report change.
- **Lean payloads:** `GET /api/offers` returns summary fields only (no lifecycle / notes). Full detail comes from `GET /api/offers/:orn`, and public verification returns a band-only record.
- **Never-hanging UI:** every API call has a 6-second `AbortController` timeout with an instant rule-based local fallback. Core actions (issue offer, report fraud, verify ORN) lock their button with a busy label and ignore double clicks (`OfferVaultUI.withBusy`).
- **Caching in the browser:** SHA-256 digests are memoised (bounded cache). The blacklist table re-renders only when its data changes (`OfferVaultUI.renderIfChanged`).
- **Build:** `npm run build` (esbuild) minifies CSS 146 KB → 108 KB (6 requests → 2) and JS 95 KB → 49 KB. Pages load content-hashed URLs, so Vercel serves them with a one-year `immutable` cache and Brotli compression.
- **Front-end performance:** non-blocking web fonts; three.js is loaded only on desktop, after idle and never with reduced motion; the demo video uses `preload="none"`; animations are composited-only.

## 9. Run locally

```bash
git clone https://github.com/G-Jayakiruthika/OfferVault.git
cd OfferVault
npm install                      # argon2 + test tooling
cp .env.example .env             # set JWT_SECRET (node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
node testing/server.js 8080      # production-like server (frontend + real API + vercel.json headers)
npm run build                    # minify CSS/JS + update asset URLs (after editing frontend/css or frontend/js)
npm test                         # lint + all suites (browser suites use your installed Chrome; set CHROME_PATH if needed)
```

## 10. Deploying to Vercel
Pushing to `main` deploys automatically. In **Vercel → Project → Settings → Environment Variables** set:
- `JWT_SECRET` — 64 random hex characters. **Required** so tokens issued by `/api/auth` verify in the other functions.
- `ALLOWED_ORIGIN` — optional, extra comma-separated origins.

## Responsible disclosure
See [SECURITY.md](SECURITY.md) and `/.well-known/security.txt`.

## 11. Known limitations
- The API's repository is **in-memory per serverless instance** (the interface is ready for Postgres via `DATABASE_URL`). The browser demo uses `localStorage`, so data is per-browser. Use **Reset Demo Data** to restore it.
- The browser demo store hashes sign-up passwords with salted PBKDF2-SHA256 (Web Crypto, 210k iterations). Argon2id runs on the server API.
- Rate limits are per instance. A shared store (e.g. Upstash Redis) is the next step for multi-region limits.

---
Built for India 🇮🇳 — DPDP Act 2023 · ISO/IEC 27701 · WCAG 2.1 AA · [MIT License](LICENSE)
