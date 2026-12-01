# Copilot POC — Anti-Detection Job Application Automation

A proof-of-concept automated job application copilot utilizing **`patchright`** (an undetected Playwright fork) and **Google Chrome** in headed mode to complete online job applications (such as Lever ATS) while passing modern anti-bot and CAPTCHA detection systems.

---

## What Triggers CAPTCHAs

Modern anti-bot systems (including **Cloudflare Turnstile**, **hCaptcha Enterprise**, and **Google reCAPTCHA v2/v3 / Enterprise**) analyze dozens of environmental, behavioral, and cryptographic signals to calculate a risk score. Understanding what triggers CAPTCHAs is crucial for building robust automation:

### 1. IP Reputation & Network Topology
* **Datacenter vs. Residential IPs**: Traffic originating from AWS, GCP, DigitalOcean, or Azure IP ranges is immediately flagged with high risk scores. Consumer websites expect traffic from residential ISPs.
* **ASN History & Abuse Scores**: Subnets listed in public spam or bot databases (Spamhaus, Project Honey Pot, AbuseIPDB) or IP pools previously associated with aggressive scraping trigger instant visual challenges.
* **IP/Timezone Mismatch**: When the client's IP geolocation indicates one country or timezone, but the browser reports a conflicting timezone (e.g., IP in Germany but `Intl.DateTimeFormat().resolvedOptions().timeZone` is `America/New_York`), bot detectors elevate the risk score.
* **Subnet Bursting**: Multiple concurrent sessions or high request volumes originating from the same `/24` subnet in a short period.

### 2. Fresh / Cold Browser Profiles
* **Zero History & Clean State**: Brand-new, ephemeral browser sessions without cookies, localStorage, indexedDB, or browser cache represent anomalous behavior compared to typical human users who maintain persistent cookies and browsing history.
* **Absence of Google / Identity Sessions**: For reCAPTCHA specifically, users logged into active Google accounts with history receive higher trust scores (reCAPTCHA v3 score `0.9` vs `0.1`–`0.3` for anonymous fresh profiles).

### 3. Velocity & Behavioral Cadence
* **Superhuman Typing Speed**: Programmatic input (`page.fill()` or instantaneous property assignment) populates form fields in milliseconds without triggering natural `keydown`, `keyup`, and `input` event intervals.
* **Instant Form Submission (Zero Dwell Time)**: Navigating to a page and submitting the application within 2–3 seconds without time spent reading or scrolling indicates an automated script.
* **Missing or Linear Mouse Movements**: Genuine human users produce erratic, curved mouse paths with varying velocities, micro-jitters, and hover states. Automated clicks generated via synthetic DOM events without preceding cursor coordinates are a key tell.
* **Lack of Natural Scrolling**: Real users scroll down the page in increments to read questions before interacting with them.

### 4. Fingerprint Mismatches & Automation Signals
* **`navigator.webdriver` Flag**: Default automation frameworks set `navigator.webdriver = true`, which is the simplest automated detection signal.
* **CDP `Runtime.enable` Leak**: Standard Puppeteer and Playwright emit the Chrome DevTools Protocol (CDP) command `Runtime.enable` to execute scripts in the browser. Anti-bot systems (Cloudflare, DataDome) hook JavaScript evaluation contexts to detect this signal.
* **Playwright Internal Artifacts (`__pwInitScripts`)**: Modern Playwright versions inject internal tracking objects like `window.__pwInitScripts` and `window.__playwright_builtins__` into the page context.
* **Error Stack Trace Inspection**: Bot detection scripts often intentionally trigger or catch errors (e.g., in `document.getElementById`) to inspect `Error().stack` for keywords like `UtilityScript`, `puppeteer`, or `playwright`.
* **User-Agent vs. Client Hints Mismatch**: If `navigator.userAgent` claims a specific browser version, but `navigator.userAgentData.brands` reports "Chromium" or "Google Chrome for Testing", the discrepancy triggers immediate blocking.
* **Headless Shell Fingerprints**: Headless Chrome lacks standard window objects (`window.chrome`), valid plugin arrays (`navigator.plugins.length === 0`), and exposes software WebGL renderers like SwiftShader or ANGLE Software.
* **Viewport Emulation Discrepancies**: Overriding viewports via `setDeviceMetricsOverride` causes discrepancies between `window.outerWidth`/`outerHeight` and `window.innerWidth`/`innerHeight`.

### 5. Time-of-Day & Cron Burst Patterns
* Executing batches of requests at exact round timestamps (e.g., `00:00:00`) or during off-peak hours for the target jurisdiction creates detectable traffic anomalies.

### 6. Greenhouse Spam Protection & Email Verification Codes (OTPs)
* **Why Greenhouse Sends OTPs**: Greenhouse Recruiting combines Google reCAPTCHA Enterprise with an internal **Spam Protection** module configured under `Configure > Job boards & posts > Board Settings > Spam protection`.
* **Proof of Inbox Ownership**: Because AI vision models and commercial captcha-solving APIs can easily bypass traditional image tiles (crosswalks, fire hydrants), Greenhouse issues an **8-character security code** sent to the applicant's email address (`no-reply@greenhouse.io`).
* **Trigger Factors**:
  1. **Strict Employer Policy**: High-volume employers (like Pushpay, Airbnb, Stripe) often toggle spam sensitivity to "Strict", which mandates email verification for *all* external applicants regardless of risk score.
  2. **Ambiguous reCAPTCHA Enterprise Score**: Discrepancies between browser IP geolocation, applicant phone country code, or a fresh browser session without established Google account cookies.
  3. **Stopping AI Auto-Apply Bots**: Prevents mass headless scrapers and auto-apply extensions (e.g., LazyApply, Simplify) from flooding job boards with unverified candidate applications.
* **Worker Handling**: `greenhouse-ats-poc/apply-job.js` detects the 8-slot security code screen, supports entering the OTP via the `GREENHOUSE_OTP` environment variable or interactive terminal prompt, types the code with human keystroke intervals, and captures the verified confirmation state.

---

## Mitigations Implemented in This Codebase

| Threat / Detection Factor | Mitigation Implemented | File Reference |
| :--- | :--- | :--- |
| **Automation Framework Leaks** | Migrated to **`patchright`** (custom un-instrumented Chromium driver) eliminating `Runtime.enable`, `__pwInitScripts`, and CDP leaks. | [package.json](file:///Users/aman/Developer/poc/copilot-poc/package.json) |
| **`navigator.webdriver` Tell** | Masked to `false` and launched with `--disable-blink-features=AutomationControlled`. | [apply-job.js](file:///Users/aman/Developer/poc/copilot-poc/apply-job.js) |
| **Viewport Emulation Tell** | Used `viewport: null` in browser context to preserve natural desktop window metrics. | [apply-job.js](file:///Users/aman/Developer/poc/copilot-poc/apply-job.js) |
| **"Chrome for Testing" UserAgent Tell** | Configured `channel: 'chrome'` to launch installed stable Google Chrome. | [apply-job.js](file:///Users/aman/Developer/poc/copilot-poc/apply-job.js) |
| **Headless Shell Fingerprints** | Ran in **headed mode** (`headless: false`) with real macOS display metrics and Retina scale factors. | [apply-job.js](file:///Users/aman/Developer/poc/copilot-poc/apply-job.js) |
| **Superhuman Typing** | Implemented human typing with randomized character delays (50–110ms) and natural thinking pauses. | [lever-ats-poc/apply-job.js](file:///Users/aman/Developer/poc/copilot-poc/lever-ats-poc/apply-job.js) |
| **Linear Mouse Movements** | Implemented realistic **Cubic Bezier curve** trajectories with random control points, velocity ramping, and micro-jitters. | [lever-ats-poc/apply-job.js](file:///Users/aman/Developer/poc/copilot-poc/lever-ats-poc/apply-job.js) |
| **Lever Resume Parser Race Condition** | Awaited Lever's `/parseResume` API response (status 200) and DOM update settlement before inspecting fields. Preserved all auto-filled fields without re-typing. | [lever-ats-poc/apply-job.js](file:///Users/aman/Developer/poc/copilot-poc/lever-ats-poc/apply-job.js) |
| **Form Integrity & Required-Only Field Policy** | Only populated the single remaining required field (`#location-input`), selecting from the autocomplete dropdown with attached place metadata. Left all optional fields untouched to avoid triggering validation anomalies. | [lever-ats-poc/apply-job.js](file:///Users/aman/Developer/poc/copilot-poc/lever-ats-poc/apply-job.js) |
| **Invisible hCaptcha Enclave Overlay Intercept** | Used `{ force: true }` click dispatches to prevent Playwright actionability checks from hanging on hCaptcha's full-viewport invisible fixed enclave iframe (`z-index: 2147483647`). | [lever-ats-poc/apply-job.js](file:///Users/aman/Developer/poc/copilot-poc/lever-ats-poc/apply-job.js) |
| **Pre/Post-Submit CAPTCHA Audit** | Comprehensive `detectCaptchas()` scanning for reCAPTCHA, hCaptcha, Cloudflare Turnstile iframes, containers, silent tokens, and active challenge modals. | [lever-ats-poc/apply-job.js](file:///Users/aman/Developer/poc/copilot-poc/lever-ats-poc/apply-job.js) |

---

## Project Structure

* **`lever-ats-poc/`**:
  * **[apply-job.js](file:///Users/aman/Developer/poc/copilot-poc/lever-ats-poc/apply-job.js)**: Main automated Lever job application runner with headed Chrome, human emulation, resume upload, and CAPTCHA detection.
  * **[lever.json](file:///Users/aman/Developer/poc/copilot-poc/lever-ats-poc/lever.json)**: Job feed data containing job titles, companies, locations, and apply URLs.
  * **`screenshots/`**: Step-by-step visual audit captures throughout navigation, form filling, and submission.
  * **`application_test.log`**: Detailed timestamped execution log.
  * **`application_result.json`**: Structured JSON test summary report.
* **`greenhouse-ats-poc/`**:
  * **[apply-job.js](file:///Users/aman/Developer/poc/copilot-poc/greenhouse-ats-poc/apply-job.js)**: Main automated Greenhouse ATS runner tailored for candidate **Syed Abdul Momin** (`Syed Abdul Momin(Resume).pdf`). Handles modern Greenhouse dynamic React-Select dropdowns, async location search, reCAPTCHA Enterprise auditing, and email security code detection.
  * **[greenhouse.json](file:///Users/aman/Developer/poc/copilot-poc/greenhouse-ats-poc/greenhouse.json)**: Greenhouse job dataset.
  * **`screenshots/`**: Step-by-step visual audit captures (`01_page_opened.png` through `08_final_outcome.png`).
  * **`application_test.log`**: Detailed timestamped execution log.
  * **`application_result.json`**: Structured JSON run report documenting reCAPTCHA Enterprise silent token generation (`2,532 chars`), zero visual challenges, and clean application progression.
* **Root Workspace**:
  * **[package.json](file:///Users/aman/Developer/poc/copilot-poc/package.json)**: Global dependencies (`patchright`, `rebrowser-playwright`) and npm scripts (`test`, `test:lever`, `test:greenhouse`).
  * **[test-detection.js](file:///Users/aman/Developer/poc/copilot-poc/test-detection.js)**: Anti-bot verification test suite testing against `bot-detector.rebrowser.net` and `bot.sannysoft.com`.
  * **[resume.pdf](file:///Users/aman/Developer/poc/copilot-poc/resume.pdf)** & **[Syed Abdul Momin(Resume).pdf](file:///Users/aman/Developer/poc/copilot-poc/Syed%20Abdul%20Momin(Resume).pdf)**: Candidate resumes.

---

## Running the Automation

### 1. Test Anti-Bot Fingerprint
Verify that your browser passes modern leak tests:
```bash
npm run test
```

### 2. Run Lever Application Automation
Execute the Lever ATS application flow in headed Google Chrome:
```bash
npm run test:lever
```

### 3. Run Greenhouse Application Automation
Execute the Greenhouse ATS application flow in headed Google Chrome for **Syed Abdul Momin**:
```bash
npm run test:greenhouse
```
The browser will launch visibly on your desktop, scroll through the job posting, upload the resume, audit Greenhouse auto-fill behavior, populate standard and custom React-Select questions, verify pre-submit validity, and audit Google reCAPTCHA Enterprise responses before generating visual audit screenshots.
