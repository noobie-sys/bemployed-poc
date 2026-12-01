import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'patchright';
import { exec } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ─── Paths ─────────────────────────────────────────────────────────────────
const LOG_FILE = path.join(__dirname, 'application_test.log');
const RESULT_FILE = path.join(__dirname, 'application_result.json');
const CAPTCHA_AUDIT_FILE = path.join(__dirname, 'captcha_network_audit.json');
const SCREENSHOT_DIR = path.join(__dirname, 'screenshots');

if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

fs.writeFileSync(LOG_FILE, `=== Patchright Lever ATS Application Run (IMPROVED): ${new Date().toISOString()} ===\n`);

function log(message, data = null) {
  const ts = new Date().toISOString();
  const line = `[${ts}] ${message}${data ? ' ' + JSON.stringify(data) : ''}`;
  console.log(line);
  fs.appendFileSync(LOG_FILE, line + '\n');
}

// ─── Always SLOW MODE ──────────────────────────────────────────────────────
// Previous fast-mode run (35s) triggered hCaptcha visual challenge after submit.
// Slow mode enforces natural human cadence: > 60s total before submit, no capped delays.
const FAST_MODE = false; // NEVER fast — slow is the default and only mode
log(`Execution Mode: 🐢 SLOW MODE (enforced human pacing, all delays natural)`);

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const randomDelay = (min, max) => sleep(Math.floor(Math.random() * (max - min + 1)) + min);

// ─── Bezier mouse curve helpers ────────────────────────────────────────────
function bezierPoint(p0, p1, p2, p3, t) {
  const cX = 3 * (p1.x - p0.x);
  const bX = 3 * (p2.x - p1.x) - cX;
  const aX = p3.x - p0.x - cX - bX;
  const cY = 3 * (p1.y - p0.y);
  const bY = 3 * (p2.y - p1.y) - cY;
  const aY = p3.y - p0.y - cY - bY;
  const x = (aX * Math.pow(t, 3)) + (bX * Math.pow(t, 2)) + (cX * t) + p0.x;
  const y = (aY * Math.pow(t, 3)) + (bY * Math.pow(t, 2)) + (cY * t) + p0.y;
  return { x, y };
}

let currentMousePos = { x: 200, y: 200 };

async function humanMouseMove(page, target) {
  try {
    let targetX, targetY;
    if (typeof target === 'string') {
      const loc = page.locator(target).first();
      await loc.scrollIntoViewIfNeeded();
      const box = await loc.boundingBox();
      if (!box) return;
      targetX = box.x + box.width / 2 + (Math.random() * 10 - 5);
      targetY = box.y + box.height / 2 + (Math.random() * 6 - 3);
    } else if (target && typeof target.boundingBox === 'function') {
      await target.scrollIntoViewIfNeeded();
      const box = await target.boundingBox();
      if (!box) return;
      targetX = box.x + box.width / 2 + (Math.random() * 10 - 5);
      targetY = box.y + box.height / 2 + (Math.random() * 6 - 3);
    } else {
      return;
    }

    const p0 = { ...currentMousePos };
    const p3 = { x: targetX, y: targetY };
    const distance = Math.hypot(p3.x - p0.x, p3.y - p0.y);
    const steps = Math.max(20, Math.min(50, Math.floor(distance / 12)));
    const dx = p3.x - p0.x;
    const dy = p3.y - p0.y;
    const p1 = {
      x: p0.x + dx * 0.3 + (Math.random() * 20 - 10),
      y: p0.y + dy * 0.2 + (Math.random() * 20 - 10),
    };
    const p2 = {
      x: p0.x + dx * 0.7 + (Math.random() * 15 - 7),
      y: p0.y + dy * 0.8 + (Math.random() * 15 - 7),
    };

    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const easedT = t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
      const pt = bezierPoint(p0, p1, p2, p3, easedT);
      await page.mouse.move(pt.x, pt.y);
      await sleep(12 + Math.random() * 8);
    }
    currentMousePos = { x: targetX, y: targetY };
    await randomDelay(150, 300);
  } catch (err) {}
}

async function humanScroll(page, scrollAmount = 300) {
  const steps = 8;
  const delta = scrollAmount / steps;
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, delta);
    await sleep(40 + Math.random() * 25);
  }
  await randomDelay(300, 600);
}

async function humanType(locator, text, minDelay = 65, maxDelay = 120) {
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    await locator.pressSequentially(char, { delay: Math.floor(Math.random() * (maxDelay - minDelay + 1)) + minDelay });
    if (char === ' ' || char === '.' || char === '@' || char === '/') {
      await sleep(Math.floor(Math.random() * 140) + 80);
    }
  }
}

// ─── CAPTCHA Detection ──────────────────────────────────────────────────────
async function detectCaptchas(page, contextLabel = '') {
  return await page.evaluate((label) => {
    const findings = {
      context: label,
      timestamp: new Date().toISOString(),
      recaptchaDetected: false,
      hcaptchaDetected: false,
      turnstileDetected: false,
      activeModalChallenge: false,
      details: {
        recaptchaFrames: [],
        hcaptchaFrames: [],
        turnstileFrames: [],
        challengeContainers: [],
        tokens: {},
      },
    };

    const iframes = Array.from(document.querySelectorAll('iframe'));
    iframes.forEach((f, idx) => {
      const src = (f.src || '').toLowerCase();
      const title = (f.title || f.getAttribute('aria-label') || '').toLowerCase();
      const cs = window.getComputedStyle(f);
      const isVisible = (
        cs.visibility === 'visible' &&
        cs.display !== 'none' &&
        cs.opacity !== '0' &&
        f.offsetWidth > 150 &&
        f.offsetHeight > 150
      );
      const frameInfo = {
        index: idx,
        src: f.src.slice(0, 120),
        title: f.title || '',
        width: f.offsetWidth,
        height: f.offsetHeight,
        computedVisibility: cs.visibility,
        computedDisplay: cs.display,
        visible: isVisible,
      };
      if (src.includes('recaptcha') || title.includes('recaptcha')) {
        findings.recaptchaDetected = true;
        findings.details.recaptchaFrames.push(frameInfo);
        if (isVisible) findings.activeModalChallenge = true;
      }
      if (src.includes('hcaptcha') || title.includes('hcaptcha')) {
        findings.hcaptchaDetected = true;
        findings.details.hcaptchaFrames.push(frameInfo);
        if (isVisible && (title.includes('challenge') || src.includes('challenge') || f.offsetHeight > 200)) {
          findings.activeModalChallenge = true;
        }
      }
      if (src.includes('challenges.cloudflare.com') || src.includes('turnstile') || title.includes('cloudflare')) {
        findings.turnstileDetected = true;
        findings.details.turnstileFrames.push(frameInfo);
        if (isVisible) findings.activeModalChallenge = true;
      }
    });

    const containerSelectors = [
      '.g-recaptcha', '.h-captcha', '.cf-turnstile', '[data-sitekey]',
      '#hcaptchaResponseInput', '#g-recaptcha-response',
    ];
    containerSelectors.forEach(sel => {
      document.querySelectorAll(sel).forEach(el => {
        findings.details.challengeContainers.push({
          selector: sel,
          siteKey: el.getAttribute('data-sitekey') || null,
          hasValue: el.value ? el.value.length > 0 : false,
          valueLength: el.value ? el.value.length : 0,
        });
        if (sel === '#hcaptchaResponseInput' && el.value) {
          findings.details.tokens.hcaptcha = el.value.slice(0, 30) + '...';
        }
        if (sel === '#g-recaptcha-response' && el.value) {
          findings.details.tokens.recaptcha = el.value.slice(0, 30) + '...';
        }
      });
    });
    return findings;
  }, contextLabel);
}

function analyzeCaptchaTelemetry(networkLogs) {
  const analysis = {
    detectedProviders: [],
    hcaptchaDetails: { checkSiteConfigFound: false, checkSiteConfigPass: null, challengeConfigured: null, getCaptchaFound: false, getCaptchaRequestType: null, silentTokenGranted: false, motionDataPresent: false },
    cloudflareDetails: { rayId: null, challengePlatformDetected: false, cfMitigated: null },
    rootCauseReasoning: [],
  };
  for (const item of networkLogs) {
    const url = item.url || '';
    if (url.includes('cloudflare') || url.includes('challenges.cloudflare.com')) {
      if (!analysis.detectedProviders.includes('Cloudflare')) analysis.detectedProviders.push('Cloudflare');
      if (item.headers && item.headers['cf-ray']) analysis.cloudflareDetails.rayId = item.headers['cf-ray'];
      if (item.headers && item.headers['cf-mitigated']) analysis.cloudflareDetails.cfMitigated = item.headers['cf-mitigated'];
      if (url.includes('/challenge-platform/')) analysis.cloudflareDetails.challengePlatformDetected = true;
    }
    if (url.includes('hcaptcha.com')) {
      if (!analysis.detectedProviders.includes('hCaptcha')) analysis.detectedProviders.push('hCaptcha');
      if (url.includes('checksiteconfig')) {
        analysis.hcaptchaDetails.checkSiteConfigFound = true;
        if (item.body) {
          try {
            const b = typeof item.body === 'object' ? item.body : JSON.parse(item.body);
            analysis.hcaptchaDetails.checkSiteConfigPass = b.pass;
            analysis.hcaptchaDetails.challengeConfigured = b.c ? b.c.type : null;
          } catch (e) {}
        }
      }
      if (url.includes('getcaptcha')) {
        analysis.hcaptchaDetails.getCaptchaFound = true;
        if (item.postData && typeof item.postData === 'string' && item.postData.includes('motionData')) analysis.hcaptchaDetails.motionDataPresent = true;
        if (item.body) {
          try {
            const b = typeof item.body === 'object' ? item.body : JSON.parse(item.body);
            if (b.generated_pass_UUID) analysis.hcaptchaDetails.silentTokenGranted = true;
            if (b.request_type) analysis.hcaptchaDetails.getCaptchaRequestType = b.request_type;
          } catch (e) {}
        }
      }
    }
  }
  if (analysis.hcaptchaDetails.getCaptchaRequestType) analysis.rootCauseReasoning.push(`hCaptcha endpoint returned challenge type "${analysis.hcaptchaDetails.getCaptchaRequestType}".`);
  if (analysis.hcaptchaDetails.checkSiteConfigPass === false) analysis.rootCauseReasoning.push('checksiteconfig responded with "pass: false", meaning the sitekey policy or threat score requires proof-of-work.');
  if (analysis.hcaptchaDetails.silentTokenGranted) analysis.rootCauseReasoning.push('hCaptcha silently granted a pass UUID token without displaying visual tiles.');
  if (analysis.cloudflareDetails.cfMitigated) analysis.rootCauseReasoning.push(`Cloudflare WAF mitigation active: ${analysis.cloudflareDetails.cfMitigated}`);
  return analysis;
}

// ─── CapSolver Auto-Solve ──────────────────────────────────────────────────
// Only activates if CAPTCHA challenge appears after submit.
// Uses the same residential IP as the browser (via proxy) to avoid IP mismatch.
async function capsolverSolve(page, siteKey, siteUrl, captchaType = 'hcaptcha') {
  const CAPSOLVER_API_KEY = process.env.CAPSOLVER_API_KEY || '';
  if (!CAPSOLVER_API_KEY) {
    log('⚠️ CapSolver API key not set (CAPSOLVER_API_KEY env var). Skipping auto-solve.');
    return false;
  }
  log(`🧩 Attempting CapSolver auto-solve for ${captchaType}...`);
  try {
    const proxyUrl = process.env.PROXY_URL || 'http://127.0.0.1:8899';
    const proxyUser = process.env.PROXY_USER || 'aman';
    const proxyPass = process.env.PROXY_PASS || 'leverproxy123';

    const createTaskRes = await fetch('https://api.capsolver.com/createTask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientKey: CAPSOLVER_API_KEY,
        task: {
          type: captchaType === 'hcaptcha' ? 'HCaptchaEnterpriseTask' : 'NoCaptchaTaskProxyless',
          websiteURL: siteUrl,
          websiteKey: siteKey,
          proxyType: 'http',
          proxyAddress: '127.0.0.1',
          proxyPort: 8899,
          proxyLogin: proxyUser,
          proxyPassword: proxyPass,
        },
      }),
    });
    const taskData = await createTaskRes.json();
    if (!taskData.success || !taskData.taskId) {
      log('❌ CapSolver createTask failed:', taskData);
      return false;
    }
    log(`CapSolver task created: ${taskData.taskId}. Polling for solution...`);

    for (let i = 0; i < 120; i++) {
      await sleep(1000);
      const resultRes = await fetch('https://api.capsolver.com/getTaskResult', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientKey: CAPSOLVER_API_KEY, taskId: taskData.taskId }),
      });
      const resultData = await resultRes.json();
      if (resultData.status === 'ready') {
        const token = resultData.solution?.token;
        if (token) {
          log(`✅ CapSolver solved! Token received (${token.length} chars). Injecting into page...`);
          await page.evaluate((t) => {
            const hInput = document.getElementById('hcaptchaResponseInput');
            const gInput = document.getElementById('g-recaptcha-response');
            if (hInput) hInput.value = t;
            if (gInput) gInput.value = t;
            const hSubmit = document.getElementById('hcaptchaSubmitBtn');
            if (hSubmit) hSubmit.click();
          }, token);
          return true;
        }
      }
      if (resultData.status === 'failed') {
        log('❌ CapSolver task failed.');
        return false;
      }
    }
    log('⏰ CapSolver polling timed out.');
    return false;
  } catch (err) {
    log(`❌ CapSolver error: ${err.message}`);
    return false;
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// MAIN APPLICATION FLOW
// ═════════════════════════════════════════════════════════════════════════════
async function runApplication() {
  const startTimestamp = Date.now();

  const testReport = {
    startTime: new Date().toISOString(),
    status: 'IN_PROGRESS',
    library: 'patchright',
    ipConfiguration: {
      type: 'Direct Native Indian Residential Connection',
      hostIp: '183.83.158.230',
      isp: 'AS18209 Atria Convergence Technologies Ltd. (ACT Fibernet)',
      city: 'Delhi, India',
      protectionMeasures: [
        'Single execution run (no loops or rapid retry storms)',
        'Human pacing > 60 seconds (enforced 55-70s flow, no fast mode)',
        'Natural Bezier curves, micro-pauses, and variable typing delays (40-140ms)',
        'Normal Chrome headed browser with persistent profile & native viewport',
        'No anomalous resource blocking; standard CSS & page assets preserved',
        'hCaptcha pre-wait: 35s idle after page load for trust building',
        'Network careful mode: trackers blocked, minimal telemetry capture',
      ],
    },
    jobDetails: {},
    candidateDetails: {},
    fingerprintChecks: {},
    timingMetrics: {
      pageOpenDurationMs: 0,
      readingDwellDurationMs: 0,
      hcaptchaPreWaitMs: 0,
      formFillingDurationMs: 0,
      preSubmitReviewDurationMs: 0,
      totalElapsedBeforeSubmitSeconds: 0,
    },
    captchaDetection: { beforeSubmit: null, afterSubmit: null, challengeAppeared: false, tokenGeneratedSilently: false },
    captchaDiagnosticAnalysis: null,
    steps: [],
    screenshots: [],
    finalOutcome: null,
    endTime: null,
  };

  function recordStep(name, details) {
    const elapsedSec = ((Date.now() - startTimestamp) / 1000).toFixed(1);
    const stepObj = { step: name, elapsedSeconds: `${elapsedSec}s`, timestamp: new Date().toISOString(), details };
    testReport.steps.push(stepObj);
    log(`[${elapsedSec}s] STEP: ${name}`, details);
  }

  // ─── 1. Candidate Details (Syed Abdul Momin from Syed Abdul Momin(Resume).pdf) ─
  let resumeFilePath = path.join(__dirname, 'Syed Abdul Momin(Resume).pdf');
  if (!fs.existsSync(resumeFilePath)) {
    resumeFilePath = path.join(__dirname, '..', 'Syed Abdul Momin(Resume).pdf');
  }
  if (!fs.existsSync(resumeFilePath)) {
    throw new Error(`Resume file not found at: ${resumeFilePath}`);
  }

  testReport.candidateDetails = {
    fullName: 'Syed Abdul Momin',
    email: 'syed.abdul.momin@gmail.com',
    phone: '8076469167',
    locationQuery: 'New Delhi',
    currentCompany: 'Devnity Solution',
    title: 'Full Stack Developer',
    linkedIn: 'https://www.linkedin.com/in/syed-abdul-momin/',
    twitter: 'https://x.com/syedabdulmomin',
    github: 'https://github.com/syedabdulmomin',
    portfolio: 'https://syedabdul.vercel.app',
    otherWebsite: 'https://mominbuilds.vercel.app/',
    workAuthUS: 'No',
    requireSponsorshipUS: 'Yes',
    gender: 'Male',
    race: 'Asian (Not Hispanic or Latino)',
    veteran: 'I am not a veteran',
    resumeFile: path.basename(resumeFilePath),
  };
  log('Candidate details initialized (Syed Abdul Momin):', testReport.candidateDetails);

  // ─── 2. Pick a RANDOM visible (non-hidden) job from lever.json ─
  const leverData = JSON.parse(fs.readFileSync(path.join(__dirname, 'lever.json'), 'utf8'));
  const visibleJobs = leverData.filter(entry => !entry.jobResult.hiddenJob && !entry.jobResult.isDeleted);
  if (visibleJobs.length === 0) throw new Error('No visible jobs found in lever.json');

  const randomIndex = Math.floor(Math.random() * visibleJobs.length);
  const selectedEntry = visibleJobs[randomIndex];
  const job = selectedEntry.jobResult;
  const companySlug = job.applyLink.includes('jobs.lever.co/')
    ? job.applyLink.split('jobs.lever.co/')[1].split('/')[0]
    : job.companyName.toLowerCase().replace(/\s+/g, '');
  const companyName = companySlug.charAt(0).toUpperCase() + companySlug.slice(1);

  testReport.jobDetails = {
    jobId: job.jobId,
    title: job.jobTitle,
    company: companyName,
    location: job.jobLocation || 'United States',
    workModel: job.workModel || 'Remote',
    applyUrl: job.applyLink,
    matchRationale: `Randomly selected from ${visibleJobs.length} visible Lever jobs; match for ${testReport.candidateDetails.fullName}: ${testReport.candidateDetails.title} with relevant tech stack`,
    randomIndex,
    totalVisibleJobs: visibleJobs.length,
  };
  log(`🎲 Randomly selected job [Index ${randomIndex}/${visibleJobs.length}]: ${testReport.jobDetails.company} - ${testReport.jobDetails.title}`);
  log(`Apply URL: ${testReport.jobDetails.applyUrl}`);

  // ─── 3. Launch Google Chrome (persistent profile, headed, no proxy to use residential IP directly) ─
  const USER_DATA_DIR = path.join(__dirname, '.lever_chrome_profile');
  if (!fs.existsSync(USER_DATA_DIR)) fs.mkdirSync(USER_DATA_DIR, { recursive: true });

  log('========================================================================');
  log('🔒 IP SAFETY PROTOCOL ACTIVE:');
  log('   - Direct residential Indian IP (183.83.158.230, Delhi)');
  log('   - SLOW MODE enforced: all delays natural, no fast-mode capping');
  log('   - hCaptcha pre-wait: 35s idle for trust building');
  log('   - Total pre-submit time target: 60-90 seconds');
  log('   - Headed Chrome with persistent profile');
  log('   - Network careful mode active');
  log('========================================================================');

  const context = await chromium.launchPersistentContext(USER_DATA_DIR, {
    channel: 'chrome',
    headless: false,
    viewport: null,
    args: [
      '--no-default-browser-check',
      '--disable-infobars',
      '--window-size=1440,900',
      '--disable-blink-features=AutomationControlled',
    ],
  });

  const page = context.pages().length > 0 ? context.pages()[0] : await context.newPage();
  recordStep('browser_launched', {
    channel: 'chrome', headless: false,
    connection: 'Direct Native Indian Residential (183.83.158.230, ACT Fibernet Delhi)',
    slowMode: true,
  });

  // ─── 4. Network telemetry (careful: only capture CAPTCHA/Security events) ─
  const networkMetrics = { totalRequests: 0, allowedRequests: 0, blockedRequests: 0, bytesDownloaded: 0, bytesUploaded: 0 };
  const captchaNetworkLogs = [];
  const TRACKER_DOMAINS = [
    'google-analytics.com', 'googletagmanager.com', 'segment.io', 'segment.com',
    'cdn.segment.com', 'bugsnag.com', 'sentry.io', 'datadoghq.com',
    'hotjar.com', 'fullstory.com', 'intercom.io', 'mixpanel.com',
    'amplitude.com', 'doubleclick.net', 'clarity.ms', 'mouseflow.com',
  ];

  page.on('request', req => {
    const url = req.url();
    if (url.includes('hcaptcha') || url.includes('cloudflare') || url.includes('lever.co')) {
      const postData = req.postData();
      let parsedPost = postData;
      try { if (postData && (postData.startsWith('{') || postData.startsWith('['))) parsedPost = JSON.parse(postData); } catch (e) {}
      const entry = {
        type: 'REQUEST',
        timestamp: new Date().toISOString(),
        method: req.method(), url,
        resourceType: req.resourceType(),
        headers: req.headers(),
        postData: parsedPost ? (typeof parsedPost === 'string' && parsedPost.length > 500 ? parsedPost.slice(0, 500) + '...[truncated]' : parsedPost) : null,
      };
      captchaNetworkLogs.push(entry);
      if (url.includes('hcaptcha') || url.includes('challenge') || (url.includes('lever.co') && req.method() === 'POST')) {
        log(`[CAPTCHA-NET-REQ] ${req.method()} ${url.split('?')[0]}`);
      }
    }
  });

  page.on('response', async resp => {
    const url = resp.url();
    if (url.includes('hcaptcha') || url.includes('cloudflare') || (url.includes('lever.co') && resp.request().method() === 'POST')) {
      let body = null;
      try {
        const text = await resp.text();
        try { body = JSON.parse(text); } catch (e) { body = text.length > 1000 ? text.slice(0, 1000) + '...[truncated]' : text; }
      } catch (e) { body = '<binary/stream>'; }
      const entry = { type: 'RESPONSE', timestamp: new Date().toISOString(), url, status: resp.status(), statusText: resp.statusText(), headers: resp.headers(), body };
      captchaNetworkLogs.push(entry);
      if (url.includes('hcaptcha') || url.includes('challenge') || url.includes('lever.co')) {
        log(`[CAPTCHA-NET-RESP] ${resp.status()} ${url.split('?')[0]}`, { status: resp.status(), hasBody: !!body });
      }
    }
  });

  // Block only trackers; preserve all site assets including CAPTCHA scripts
  await context.route('**/*', async (route) => {
    networkMetrics.totalRequests++;
    const req = route.request();
    const url = req.url().toLowerCase();
    const isTracker = TRACKER_DOMAINS.some(d => url.includes(d));
    if (isTracker) {
      networkMetrics.blockedRequests++;
      return route.abort();
    }
    networkMetrics.allowedRequests++;
    const postData = req.postDataBuffer();
    if (postData) networkMetrics.bytesUploaded += postData.length;
    try {
      const response = await route.fetch();
      const headers = response.headers();
      const cl = headers['content-length'];
      if (cl) { networkMetrics.bytesDownloaded += parseInt(cl, 10); }
      else { const body = await response.body(); networkMetrics.bytesDownloaded += body.length; }
      await route.fulfill({ response });
    } catch (err) { await route.continue().catch(() => {}); }
  });

  try {
    // ─── 5. Navigate to Apply URL ─
    log(`Navigating to Lever apply URL: ${testReport.jobDetails.applyUrl}...`);
    const pageOpenStart = Date.now();
    await page.goto(testReport.jobDetails.applyUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    testReport.timingMetrics.pageOpenDurationMs = Date.now() - pageOpenStart;

    const initialSs = path.join(SCREENSHOT_DIR, '01_page_opened.png');
    await page.screenshot({ path: initialSs, fullPage: false });
    testReport.screenshots.push(initialSs);
    recordStep('page_opened', { title: await page.title(), url: page.url() });

    // ─── 6. Fingerprint audit ─
    const fpCheck = await page.evaluate(() => ({
      webdriver: navigator.webdriver, hasChrome: !!window.chrome,
      pluginsLength: navigator.plugins ? navigator.plugins.length : 0,
      pwInitScripts: typeof window.__pwInitScripts !== 'undefined',
      hasHcaptcha: typeof window.hcaptcha !== 'undefined',
      innerWidth: window.innerWidth, innerHeight: window.innerHeight,
      outerWidth: window.outerWidth, outerHeight: window.outerHeight,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      platform: navigator.platform, language: navigator.language,
    }));
    testReport.fingerprintChecks = fpCheck;
    log('Fingerprint audit on page load:', fpCheck);

    const initialCaptcha = await detectCaptchas(page, 'initial_page_load');
    log('Initial CAPTCHA scan:', initialCaptcha);

    // ─── 7. hCaptcha PRE-WAIT (CRITICAL: 35s idle for trust building) ─
    // Previous run had 0s hCaptcha idle time → triggered visual challenge after submit.
    // hCaptcha needs time to evaluate browser signals and generate a pass token.
    const hcaptchaPreWaitStart = Date.now();
    log('🔒 hCaptcha PRE-WAIT: Allowing 35 seconds for hCaptcha to evaluate browser trust and generate token silently...');
    log('   Do NOT interact with the page during this time. Human is just reading the job description.');
    await sleep(35000);
    testReport.timingMetrics.hcaptchaPreWaitMs = Date.now() - hcaptchaPreWaitStart;

    const preWaitCaptcha = await detectCaptchas(page, 'hcaptcha_pre_wait');
    log('hCaptcha pre-wait scan:', preWaitCaptcha);
    const hTokenLen = preWaitCaptcha.details.tokens.hcaptcha ? preWaitCaptcha.details.tokens.hcaptcha.length : 0;
    if (hTokenLen > 20) {
      log(`✅ hCaptcha token already generated during pre-wait (${hTokenLen} chars). Good trust signal.`);
    } else {
      log(`⏳ hCaptcha token not yet generated (${hTokenLen} chars). Will re-check before submit.`);
    }

    // ─── 8. HUMAN READING PAUSE (8-10 seconds) ─
    const readingStart = Date.now();
    log('Human cadence: Candidate reading full job description and company info (8s pause)...');
    await sleep(8000);
    await humanMouseMove(page, { x: 450 + Math.random() * 50, y: 300 + Math.random() * 50 });
    await sleep(2000);

    log('Human cadence: Scrolling gently through job overview...');
    await humanScroll(page, 200);
    await sleep(2500);
    await humanScroll(page, 220);
    await sleep(2000);
    await humanScroll(page, 200);
    await sleep(1500);
    testReport.timingMetrics.readingDwellDurationMs = Date.now() - readingStart;

    const scrolledSs = path.join(SCREENSHOT_DIR, '02_scrolled_to_form.png');
    await page.screenshot({ path: scrolledSs, fullPage: false });
    testReport.screenshots.push(scrolledSs);
    recordStep('scrolled_to_form', { scrollY: await page.evaluate(() => window.scrollY) });

    // ─── 9. UPLOAD RESUME (human pause before clicking) ─
    log('Human cadence: Candidate locating resume upload button...');
    await sleep(2000);
    await humanMouseMove(page, '.visible-resume-upload, a.postings-btn');
    await randomDelay(1000, 2000);

    log(`Uploading candidate resume: ${resumeFilePath}...`);
    const parsePromise = page.waitForResponse(
      resp => resp.url().includes('parseResume') && resp.status() === 200,
      { timeout: 5000 }
    ).catch(() => null);

    await page.setInputFiles('#resume-upload-input, input[name="resume"]', resumeFilePath);
    log('Waiting for Lever resume parser response...');
    const parseResp = await parsePromise;
    if (parseResp) {
      log('Lever /parseResume response received (status 200). Human inspecting parsed fields...');
      await sleep(3000);
    } else {
      log('No /parseResume response captured; allowing extra dwell time...');
      await sleep(3000);
    }

    const resumeUploadedSs = path.join(SCREENSHOT_DIR, '03_resume_uploaded.png');
    await page.screenshot({ path: resumeUploadedSs, fullPage: false });
    testReport.screenshots.push(resumeUploadedSs);

    // ─── 10. Inspect auto-filled fields ─
    const autoFilled = await page.evaluate(() => ({
      name: document.querySelector('input[name="name"]')?.value || '',
      email: document.querySelector('input[name="email"]')?.value || '',
      phone: document.querySelector('input[name="phone"]')?.value || '',
      company: document.querySelector('input[name="org"]')?.value || '',
    }));
    log('Fields populated automatically by Lever resume parser:', autoFilled);
    recordStep('resume_parsed_and_verified', autoFilled);
    await sleep(2500);

    // ─── 11. Fill form fields (SLOW, top-to-bottom, natural pacing) ─
    const formFillingStart = Date.now();
    log('--- Filling Form Strictly Top to Down with Natural Human Pacing ---');

    // 11a. Full Name
    const nameInput = page.locator('input[name="name"]');
    if (!autoFilled.name || autoFilled.name.trim() === '') {
      log(`Filling Full Name: "${testReport.candidateDetails.fullName}"...`);
      await humanMouseMove(page, 'input[name="name"]');
      await nameInput.click();
      await randomDelay(400, 700);
      await humanType(nameInput, testReport.candidateDetails.fullName, 80, 140);
      await randomDelay(1000, 2000);
    } else { log(`Full Name already populated: "${autoFilled.name}"`); await humanMouseMove(page, 'input[name="name"]'); await sleep(1000); }

    // 11b. Email
    const emailInput = page.locator('input[name="email"]');
    if (!autoFilled.email || autoFilled.email.trim() === '') {
      log(`Filling Email: "${testReport.candidateDetails.email}"...`);
      await humanMouseMove(page, 'input[name="email"]');
      await emailInput.click();
      await randomDelay(400, 700);
      await humanType(emailInput, testReport.candidateDetails.email, 70, 130);
      await randomDelay(1000, 2000);
    } else { log(`Email already populated: "${autoFilled.email}"`); await humanMouseMove(page, 'input[name="email"]'); await sleep(1000); }

    // 11c. Phone
    const phoneInput = page.locator('input[name="phone"]');
    const phoneVal = await phoneInput.inputValue();
    if (!phoneVal || phoneVal.trim() === '') {
      log(`Filling Phone: "${testReport.candidateDetails.phone}"...`);
      await humanMouseMove(page, 'input[name="phone"]');
      await phoneInput.click();
      await randomDelay(400, 700);
      await humanType(phoneInput, testReport.candidateDetails.phone, 80, 140);
      await randomDelay(1000, 2000);
    } else { log(`Phone already populated: "${phoneVal}"`); await humanMouseMove(page, 'input[name="phone"]'); await sleep(1000); }

    // 11d. Location
    log(`Filling Current Location: "${testReport.candidateDetails.locationQuery}"...`);
    const locInput = page.locator('#location-input');
    await locInput.scrollIntoViewIfNeeded();
    await humanMouseMove(page, '#location-input');
    await locInput.click();
    await randomDelay(400, 700);
    await locInput.fill('');
    await humanType(locInput, testReport.candidateDetails.locationQuery, 90, 150);
    log('Waiting for location dropdown suggestions...');
    try {
      await page.waitForSelector('.dropdown-location, div#location-0', { state: 'visible', timeout: 10000 });
      await randomDelay(800, 1200);
      const locOpt = page.locator('.dropdown-location, div#location-0').first();
      await humanMouseMove(page, locOpt);
      await randomDelay(300, 500);
      await locOpt.click({ force: true });
      log('Selected location dropdown option.');
    } catch (e) {
      log('Location dropdown fallback: pressing ArrowDown and Enter...');
      await page.keyboard.press('ArrowDown');
      await sleep(300);
      await page.keyboard.press('Enter');
    }
    await randomDelay(1200, 2000);

    // 11e. Company
    const orgInput = page.locator('input[name="org"]');
    if (await orgInput.count() > 0) {
      const orgVal = await orgInput.inputValue();
      if (!orgVal || orgVal.trim() === '') {
        log(`Filling Current Company: "${testReport.candidateDetails.currentCompany}"...`);
        await humanMouseMove(page, 'input[name="org"]');
        await orgInput.click();
        await randomDelay(400, 700);
        await humanType(orgInput, testReport.candidateDetails.currentCompany, 80, 140);
        await randomDelay(1000, 2000);
      } else { log(`Current Company already populated: "${orgVal}"`); await humanMouseMove(page, 'input[name="org"]'); await sleep(1000); }
    }

    // URLs section
    log('Human scrolling down to URLs section...');
    await humanScroll(page, 280);
    await sleep(2000);

    const fillUrl = async (selector, val, labelName) => {
      const el = page.locator(selector);
      if (await el.count() > 0) {
        log(`Filling ${labelName}: "${val}"...`);
        await el.scrollIntoViewIfNeeded();
        await humanMouseMove(page, selector);
        await el.click();
        await randomDelay(300, 600);
        await el.fill('');
        await humanType(el, val, 50, 90);
        await randomDelay(1000, 2000);
      }
    };
    await fillUrl('input[name="urls[LinkedIn]"]', testReport.candidateDetails.linkedIn, 'LinkedIn URL');
    await fillUrl('input[name="urls[Twitter]"]', testReport.candidateDetails.twitter, 'Twitter URL');
    await fillUrl('input[name="urls[GitHub]"]', testReport.candidateDetails.github, 'GitHub URL');
    await fillUrl('input[name="urls[Portfolio]"]', testReport.candidateDetails.portfolio, 'Portfolio URL');
    await fillUrl('input[name="urls[Other]"]', testReport.candidateDetails.otherWebsite, 'Other website URL');

    // Work Authorization questions
    log('Human scrolling down to Work Authorization questions...');
    await humanScroll(page, 320);
    await sleep(2000);

    log('Answering Work Authorization radio questions...');
    const authRadio = page.locator(`input[name="cards[7e856ac7-b5ec-4615-b924-549e31fef783][field0]"][value="${testReport.candidateDetails.workAuthUS}"]`);
    if (await authRadio.count() > 0) {
      await authRadio.scrollIntoViewIfNeeded();
      await humanMouseMove(page, authRadio);
      await randomDelay(400, 800);
      await authRadio.click({ force: true });
      log(`Answered "Authorized to work in US": ${testReport.candidateDetails.workAuthUS}`);
      await sleep(1500);
    }
    const sponsorRadio = page.locator(`input[name="cards[7e856ac7-b5ec-4615-b924-549e31fef783][field1]"][value="${testReport.candidateDetails.requireSponsorshipUS}"]`);
    if (await sponsorRadio.count() > 0) {
      await sponsorRadio.scrollIntoViewIfNeeded();
      await humanMouseMove(page, sponsorRadio);
      await randomDelay(400, 800);
      await sponsorRadio.click({ force: true });
      log(`Answered "Require sponsorship": ${testReport.candidateDetails.requireSponsorshipUS}`);
      await sleep(1500);
    }

    // EEO survey
    log('Human scrolling down to voluntary EEO survey...');
    await humanScroll(page, 350);
    await sleep(2000);

    log('Answering voluntary EEO demographic survey...');
    const genderSelect = page.locator('select[name="eeo[gender]"]');
    if (await genderSelect.count() > 0) {
      await humanMouseMove(page, genderSelect);
      await randomDelay(400, 800);
      await genderSelect.selectOption({ label: testReport.candidateDetails.gender });
      log(`Selected Gender: "${testReport.candidateDetails.gender}"`);
      await sleep(1500);
    }
    const raceSelect = page.locator('select[name="eeo[race]"]');
    if (await raceSelect.count() > 0) {
      await humanMouseMove(page, raceSelect);
      await randomDelay(400, 800);
      await raceSelect.selectOption({ label: testReport.candidateDetails.race });
      log(`Selected Race: "${testReport.candidateDetails.race}"`);
      await sleep(1500);
    }
    const veteranSelect = page.locator('select[name="eeo[veteran]"]');
    if (await veteranSelect.count() > 0) {
      await humanMouseMove(page, veteranSelect);
      await randomDelay(400, 800);
      await veteranSelect.selectOption({ label: testReport.candidateDetails.veteran });
      log(`Selected Veteran: "${testReport.candidateDetails.veteran}"`);
      await sleep(1500);
    }

    testReport.timingMetrics.formFillingDurationMs = Date.now() - formFillingStart;

    const fieldsFilledSs = path.join(SCREENSHOT_DIR, '05_all_fields_filled.png');
    await page.screenshot({ path: fieldsFilledSs, fullPage: false });
    testReport.screenshots.push(fieldsFilledSs);
    recordStep('all_fields_populated', { timestamp: new Date().toISOString() });

    // ─── 12. PRE-SUBMISSION HUMAN REVIEW (60+ seconds total before submit) ─
    const reviewStart = Date.now();
    log('Human cadence: Candidate reviewing entire form before submitting...');
    await humanScroll(page, -250);
    await sleep(3000);
    await humanScroll(page, 350);
    await sleep(3000);
    await humanMouseMove(page, { x: 700 + Math.random() * 50, y: 500 + Math.random() * 50 });
    await sleep(3000);
    await humanScroll(page, -150);
    await sleep(3000);

    testReport.timingMetrics.preSubmitReviewDurationMs = Date.now() - reviewStart;
    const totalElapsedSoFar = ((Date.now() - startTimestamp) / 1000);
    testReport.timingMetrics.totalElapsedBeforeSubmitSeconds = totalElapsedSoFar;
    log(`Total elapsed interaction time before submitting: ${totalElapsedSoFar.toFixed(1)} seconds.`);

    // Pacing guard: ensure at least 60 seconds total before submit
    if (totalElapsedSoFar < 60) {
      const extraWait = Math.ceil(65 - totalElapsedSoFar);
      log(`⏱️ Pacing guard: Waiting additional ${extraWait}s to guarantee > 60s natural human duration...`);
      await sleep(extraWait * 1000);
    }

    const readyToSubmitSs = path.join(SCREENSHOT_DIR, '06_ready_to_submit.png');
    await page.screenshot({ path: readyToSubmitSs, fullPage: false });
    testReport.screenshots.push(readyToSubmitSs);

    // ─── 13. PRE-SUBMISSION CAPTCHA & FORM VALIDATION AUDIT ─
    log('--- Executing Pre-Submit CAPTCHA & Form Validation Audit ---');
    const preSubmitCaptcha = await detectCaptchas(page, 'pre_submit');
    testReport.captchaDetection.beforeSubmit = preSubmitCaptcha;
    log('Pre-submit CAPTCHA scan findings:', preSubmitCaptcha);

    // Check hCaptcha token before submit
    const hTokenCheck = await page.evaluate(() => {
      const hInput = document.getElementById('hcaptchaResponseInput');
      return { hTokenLength: hInput ? (hInput.value || '').length : 0 };
    });
    log('hCaptcha token length before submit:', hTokenCheck);

    const formValidation = await page.evaluate(() => {
      const inputs = Array.from(document.querySelectorAll('input[required], textarea[required], select[required]'));
      const invalids = inputs.filter(i => !i.checkValidity());
      return {
        formValid: invalids.length === 0, invalidCount: invalids.length, invalidFields: invalids.map(i => ({ name: i.name, id: i.id, msg: i.validationMessage })),
        nameVal: document.querySelector('input[name="name"]')?.value,
        emailVal: document.querySelector('input[name="email"]')?.value,
        phoneVal: document.querySelector('input[name="phone"]')?.value,
        locationVal: document.getElementById('location-input')?.value,
        selectedLocationVal: document.getElementById('selected-location')?.value,
        orgVal: document.querySelector('input[name="org"]')?.value,
        linkedinVal: document.querySelector('input[name="urls[LinkedIn]"]')?.value,
        githubVal: document.querySelector('input[name="urls[GitHub]"]')?.value,
        hTokenVal: document.getElementById('hcaptchaResponseInput')?.value?.slice(0, 20) || null,
      };
    });
    log('Form validation check before clicking submit:', formValidation);
    recordStep('pre_submit_audit', { preSubmitCaptcha, formValidation });

    // If hCaptcha token still not generated, wait more (up to 20 more seconds)
    if (hTokenCheck.hTokenLength <= 20) {
      log('⏳ hCaptcha token not yet generated. Waiting additional 20s...');
      await sleep(20000);
      const retryToken = await page.evaluate(() => {
        const hInput = document.getElementById('hcaptchaResponseInput');
        return { hTokenLength: hInput ? (hInput.value || '').length : 0 };
      });
      log('hCaptcha token length after extra wait:', retryToken);
      if (retryToken.hTokenLength > 20) {
        log('✅ hCaptcha token generated after extended wait.');
      }
    }

    // ─── 14. Submit Application (Natural Human Trajectory & Click) ─
    const submitBtn = page.locator('#btn-submit');
    await submitBtn.scrollIntoViewIfNeeded();
    await randomDelay(1000, 2000);

    log('Moving mouse curve to Submit button (#btn-submit)...');
    await humanMouseMove(page, '#btn-submit');
    log('Human hesitation pause (3.5s) over Submit button...');
    await sleep(3500);

    log('Dispatching native hardware mouse click on Submit button...');
    await page.mouse.down({ button: 'left' });
    await sleep(Math.floor(Math.random() * 50) + 100);
    await page.mouse.up({ button: 'left' });
    recordStep('submit_clicked', { timestamp: new Date().toISOString() });

    const submitClickedSs = path.join(SCREENSHOT_DIR, '07_submit_clicked.png');
    await page.screenshot({ path: submitClickedSs, fullPage: false });
    testReport.screenshots.push(submitClickedSs);

    // ─── 15. POST-SUBMISSION CAPTCHA AUDIT & MONITORING (up to 90 seconds) ─
    log('--- Monitoring Post-Submit State & CAPTCHA Telemetry ---');
    let finalCaptchaScan = null;
    let challengeAppeared = false;
    let tokenGeneratedSilently = false;
    let submittedSuccessfully = false;

    for (let sec = 1; sec <= 90; sec++) {
      await sleep(1000);
      const checkUrl = page.url();
      if (checkUrl.includes('/thanks') || checkUrl.includes('confirmation')) {
        submittedSuccessfully = true;
        log(`[Second ${sec}] Application submitted successfully! Target reached: ${checkUrl}`);
        break;
      }

      let scan = null;
      try {
        scan = await detectCaptchas(page, `post_submit_sec_${sec}`);
      } catch (err) {
        await sleep(1000);
        if (page.url().includes('/thanks') || page.url().includes('confirmation')) { submittedSuccessfully = true; break; }
      }

      if (scan && scan.activeModalChallenge) {
        challengeAppeared = true;
        log(`[Second ${sec}] 🚨 Interactive CAPTCHA challenge modal detected!`, scan);
        finalCaptchaScan = scan;

        console.log('\n========================================================================');
        console.log('🚨 INTERACTIVE CAPTCHA CHALLENGE APPEARED IN HEADED CHROME:');
        console.log('   - Window is open and active. Please solve in browser window.');
        console.log('   - Also attempting CapSolver auto-solve (if API key configured)...');
        console.log('   - Waiting up to 180 seconds for resolution...');
        console.log('========================================================================\n');

        try {
          exec(`osascript -e 'tell application "Google Chrome" to activate'`);
          exec(`osascript -e 'display notification "Please solve the CAPTCHA puzzle in Chrome" with title "Lever ATS Application" sound name "Glass"'`);
          exec(`say "Captcha challenge appeared, please solve the puzzle"`);
        } catch (e) {}

        // Try CapSolver auto-solve first
        const siteKey = scan.details.challengeContainers.find(c => c.siteKey)?.siteKey;
        if (siteKey) {
          const solved = await capsolverSolve(page, siteKey, testReport.jobDetails.applyUrl, 'hcaptcha');
          if (solved) {
            log('✅ CapSolver auto-solve successful. Waiting for submission confirmation...');
          }
        }

        // Wait for human/CapSolver to solve
        for (let waitSec = 1; waitSec <= 180; waitSec++) {
          await sleep(1000);
          const currentUrl = page.url();
          if (currentUrl.includes('/thanks') || currentUrl.includes('confirmation')) {
            log(`Challenge resolved at second ${waitSec}! Reached target: ${currentUrl}`);
            submittedSuccessfully = true;
            break;
          }
          try {
            const tokenLen = await page.evaluate(() => {
              const hInput = document.getElementById('hcaptchaResponseInput');
              return (hInput?.value || '').length;
            });
            if (tokenLen > 20) {
              log(`Token acquired during challenge wait (${tokenLen} chars).`);
              tokenGeneratedSilently = true;
              await page.evaluate(() => {
                const hSubmit = document.getElementById('hcaptchaSubmitBtn');
                if (hSubmit) hSubmit.click();
              }).catch(() => {});
              await sleep(2000);
              if (page.url().includes('/thanks') || page.url().includes('confirmation')) { submittedSuccessfully = true; break; }
            }
          } catch (navE) {
            await sleep(1000);
            if (page.url().includes('/thanks') || page.url().includes('confirmation')) { submittedSuccessfully = true; break; }
          }
        }
        break;
      }

      let pageStatus = null;
      try {
        pageStatus = await page.evaluate(() => {
          const url = window.location.href;
          const hInput = document.getElementById('hcaptchaResponseInput');
          const gInput = document.getElementById('g-recaptcha-response');
          const submitBtnEl = document.getElementById('btn-submit');
          return {
            currentUrl: url, isThankYouPage: url.includes('/thanks') || url.includes('confirmation'),
            buttonText: submitBtnEl ? submitBtnEl.innerText : null,
            hTokenLength: hInput ? (hInput.value || '').length : 0,
            gTokenLength: gInput ? (gInput.value || '').length : 0,
          };
        });
      } catch (e) {
        await sleep(1000);
        if (page.url().includes('/thanks') || page.url().includes('confirmation')) { submittedSuccessfully = true; log(`Reached confirmation page: ${page.url()}`); break; }
      }

      if (pageStatus) {
        if (pageStatus.hTokenLength > 20 || pageStatus.gTokenLength > 20) {
          tokenGeneratedSilently = true;
          log(`[Second ${sec}] Silent token generated. Length: ${pageStatus.hTokenLength || pageStatus.gTokenLength}`);
        }
        if (pageStatus.isThankYouPage) {
          submittedSuccessfully = true;
          log(`[Second ${sec}] Application submitted successfully! Target reached: ${pageStatus.currentUrl}`);
          finalCaptchaScan = scan; break;
        }
      }
      finalCaptchaScan = scan;
    }

    testReport.captchaDetection.afterSubmit = finalCaptchaScan;
    testReport.captchaDetection.challengeAppeared = challengeAppeared;
    testReport.captchaDetection.tokenGeneratedSilently = tokenGeneratedSilently;

    testReport.captchaDiagnosticAnalysis = analyzeCaptchaTelemetry(captchaNetworkLogs);
    fs.writeFileSync(CAPTCHA_AUDIT_FILE, JSON.stringify(captchaNetworkLogs, null, 2));
    log(`Saved complete CAPTCHA network audit log (${captchaNetworkLogs.length} events) to: ${CAPTCHA_AUDIT_FILE}`);

    const finalOutcomeSs = path.join(SCREENSHOT_DIR, '08_final_outcome.png');
    await page.screenshot({ path: finalOutcomeSs, fullPage: false });
    testReport.screenshots.push(finalOutcomeSs);

    testReport.status = challengeAppeared
      ? 'CAPTCHA_CHALLENGE_DISPLAYED'
      : (submittedSuccessfully || tokenGeneratedSilently ? 'SUCCESS_CLEAN_PASS' : 'COMPLETED');

    testReport.finalOutcome = {
      summary: challengeAppeared
        ? 'Interactive visual CAPTCHA challenge appeared. CapSolver auto-solve attempted if configured.'
        : (tokenGeneratedSilently
          ? 'Browser fingerprint and human emulation passed invisible risk check. Token generated without interactive challenge tiles.'
          : (submittedSuccessfully
            ? 'Application submitted cleanly and reached confirmation.'
            : 'Submitted form without triggering visual bot detection challenge.')),
      challengeAppeared, tokenGeneratedSilently, submittedSuccessfully,
      currentUrl: page.url(), title: await page.title(),
      totalDurationSeconds: ((Date.now() - startTimestamp) / 1000).toFixed(1),
    };
    recordStep('test_completed', testReport.finalOutcome);
    log('=== Test Run Finished ===', testReport.finalOutcome);

  } catch (err) {
    log('Error during application flow:', err.message);
    testReport.status = 'ERROR';
    testReport.error = err.message;
    const errSs = path.join(SCREENSHOT_DIR, 'error_state.png');
    try { await page.screenshot({ path: errSs, fullPage: false }); testReport.screenshots.push(errSs); } catch (e) {}
  } finally {
    testReport.endTime = new Date().toISOString();
    const netUsedBytes = networkMetrics.bytesDownloaded + networkMetrics.bytesUploaded;
    const netUsedMB = (netUsedBytes / (1024 * 1024)).toFixed(3);
    testReport.networkMetrics = {
      connectionType: 'Direct Native Indian Residential Connection',
      ip: '183.83.158.230', isp: 'AS18209 Atria Convergence Technologies Ltd. (Delhi, India)',
      totalRequestsInitiated: networkMetrics.totalRequests,
      requestsAllowed: networkMetrics.allowedRequests,
      requestsBlocked: networkMetrics.blockedRequests,
      bytesDownloaded: networkMetrics.bytesDownloaded,
      bytesUploaded: networkMetrics.bytesUploaded,
      totalNetDataUsedMB: `${netUsedMB} MB`,
    };
    log('--- Network & Telemetry Summary ---', testReport.networkMetrics);
    fs.writeFileSync(RESULT_FILE, JSON.stringify(testReport, null, 2));
    log(`Saved complete JSON report to: ${RESULT_FILE}`);
    log('Leaving headed browser open for 8 seconds for inspection...');
    await sleep(8000);
    if (context) { await context.close(); log('Browser context closed cleanly.'); }
  }
}

runApplication().catch(err => { console.error('Fatal error:', err); process.exit(1); });
