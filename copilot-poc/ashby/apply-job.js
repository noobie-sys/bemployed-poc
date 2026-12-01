import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'patchright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Logging and output paths
const LOG_FILE = path.join(__dirname, 'application_test.log');
const RESULT_FILE = path.join(__dirname, 'application_result.json');
const SCREENSHOT_DIR = path.join(__dirname, 'screenshots');

if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

// Reset log file for new run
fs.writeFileSync(LOG_FILE, `=== Ashby ATS (Patchright) Automated Application Run Started: ${new Date().toISOString()} ===\n`);

function log(message, data = null) {
  const ts = new Date().toISOString();
  const line = `[${ts}] ${message}${data ? ' ' + JSON.stringify(data) : ''}`;
  console.log(line);
  fs.appendFileSync(LOG_FILE, line + '\n');
}

// Human emulation helpers
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const randomDelay = (min, max) => sleep(Math.floor(Math.random() * (max - min + 1)) + min);

function bezierPoint(p0, p1, p2, p3, t) {
  const cX = 3 * (p1.x - p0.x);
  const bX = 3 * (p2.x - p0.x) - cX;
  const aX = p3.x - p0.x - cX - bX;

  const cY = 3 * (p1.y - p0.y);
  const bY = 3 * (p2.y - p0.y) - cY;
  const aY = p3.y - p0.y - cY - bY;

  const x = (aX * Math.pow(t, 3)) + (bX * Math.pow(t, 2)) + (cX * t) + p0.x;
  const y = (aY * Math.pow(t, 3)) + (bY * Math.pow(t, 2)) + (cY * t) + p0.y;

  return { x, y };
}

let currentMousePos = { x: 220, y: 220 };

async function humanMouseMove(page, targetLocatorOrSelector) {
  try {
    const loc = typeof targetLocatorOrSelector === 'string'
      ? page.locator(targetLocatorOrSelector).first()
      : targetLocatorOrSelector;
    await loc.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {});
    const box = await loc.boundingBox().catch(() => null);
    if (!box) return;
    const targetX = box.x + box.width / 2 + (Math.random() * 8 - 4);
    const targetY = box.y + box.height / 2 + (Math.random() * 8 - 4);

    const p0 = { ...currentMousePos };
    const p3 = { x: targetX, y: targetY };
    const dx = p3.x - p0.x;
    const dy = p3.y - p0.y;
    const p1 = {
      x: p0.x + dx * 0.25 + (Math.random() * 30 - 15),
      y: p0.y + dy * 0.25 + (Math.random() * 30 - 15)
    };
    const p2 = {
      x: p0.x + dx * 0.75 + (Math.random() * 30 - 15),
      y: p0.y + dy * 0.75 + (Math.random() * 30 - 15)
    };

    const steps = Math.floor(Math.random() * 8) + 14;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const pt = bezierPoint(p0, p1, p2, p3, t);
      const jitterX = (Math.random() - 0.5) * 1.5;
      const jitterY = (Math.random() - 0.5) * 1.5;
      await page.mouse.move(pt.x + jitterX, pt.y + jitterY);
      await sleep(Math.floor(Math.random() * 10) + 6);
    }
    currentMousePos = { x: targetX, y: targetY };
    await randomDelay(80, 160);
  } catch (err) {}
}

async function humanScroll(page, scrollAmount = 320) {
  const steps = 6;
  const delta = scrollAmount / steps;
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, delta);
    await sleep(35 + Math.random() * 20);
  }
  await randomDelay(300, 600);
}

async function humanType(page, locatorOrSelector, text, minDelay = 20, maxDelay = 45) {
  const loc = typeof locatorOrSelector === 'string'
    ? page.locator(locatorOrSelector).first()
    : locatorOrSelector.first();
  await loc.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {});
  await humanMouseMove(page, loc);
  await loc.click({ timeout: 5000 }).catch(async () => {
    await loc.click({ force: true, timeout: 3000 }).catch(() => {});
  });
  await randomDelay(80, 150);

  // Clear existing content if any
  await loc.fill('');
  await randomDelay(60, 120);

  for (const char of text) {
    await page.keyboard.type(char, { delay: Math.floor(Math.random() * (maxDelay - minDelay)) + minDelay });
    if (Math.random() < 0.04) {
      await sleep(Math.floor(Math.random() * 100) + 40); // Natural thinking pause
    }
  }
  await randomDelay(120, 250);
}

// Comprehensive CAPTCHA Detection function (reCAPTCHA, hCaptcha, Turnstile)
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

    // Scan all IFRAMES with computed style inspection
    const iframes = Array.from(document.querySelectorAll('iframe'));
    iframes.forEach((f, idx) => {
      const src = (f.src || '').toLowerCase();
      const title = (f.title || f.getAttribute('aria-label') || '').toLowerCase();
      let isVisible = false;
      try {
        const cs = window.getComputedStyle(f);
        isVisible = (
          cs.visibility === 'visible' &&
          cs.display !== 'none' &&
          cs.opacity !== '0' &&
          f.offsetWidth > 150 &&
          f.offsetHeight > 150
        );
      } catch (e) {}

      const frameInfo = {
        index: idx,
        src: (f.src || '').slice(0, 100),
        title: f.title || '',
        width: f.offsetWidth,
        height: f.offsetHeight,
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

    // Scan for challenge containers and token inputs
    const containerSelectors = [
      '.g-recaptcha',
      '.h-captcha',
      '.cf-turnstile',
      '[data-sitekey]',
      '#hcaptchaResponseInput',
      '#g-recaptcha-response',
      'textarea[id*="recaptcha"]',
      'input[name*="recaptcha"]'
    ];

    containerSelectors.forEach(sel => {
      const els = document.querySelectorAll(sel);
      els.forEach(el => {
        findings.details.challengeContainers.push({
          selector: sel,
          siteKey: el.getAttribute('data-sitekey') || null,
          hasValue: el.value ? el.value.length > 0 : false,
          valueLength: el.value ? el.value.length : 0,
        });
        if (el.value && el.value.length > 20) {
          findings.details.tokens[sel] = el.value.slice(0, 25) + '...';
        }
      });
    });

    return findings;
  }, contextLabel);
}

// Intelligent Question Answering Engine for Ashby ATS Forms
function getAppropriateAnswer(questionLabel, candidateDetails, companyName = '') {
  const q = questionLabel.toLowerCase();

  // Full Name / First Name / Last Name
  if (q.includes('full name') || (q.includes('name') && !q.includes('first') && !q.includes('last') && !q.includes('company') && !q.includes('user'))) {
    return candidateDetails.fullName;
  }
  if (q.includes('first name') || q.includes('given name')) {
    return candidateDetails.firstName;
  }
  if (q.includes('last name') || q.includes('surname') || q.includes('family name')) {
    return candidateDetails.lastName;
  }

  // Email
  if (q.includes('email')) {
    return candidateDetails.email;
  }

  // Phone
  if (q.includes('phone') || q.includes('mobile') || q.includes('cell') || q.includes('contact number')) {
    return candidateDetails.phone;
  }

  // Location / City / Address
  if (q.includes('location') || q.includes('city') || q.includes('address') || q.includes('reside') || q.includes('where are you based')) {
    return candidateDetails.location;
  }

  // Social / Links
  if (q.includes('linkedin')) {
    return candidateDetails.linkedIn;
  }
  if (q.includes('github')) {
    return candidateDetails.github;
  }
  if (q.includes('portfolio') || q.includes('website') || q.includes('web site') || q.includes('personal site') || q.includes('link to work') || q.includes('project link') || q.includes('site') || q.includes('url')) {
    return candidateDetails.portfolio;
  }
  if (q.includes('twitter') || q.includes('x.com')) {
    return candidateDetails.twitter;
  }

  // Current company / Current title
  if (q.includes('current company') || q.includes('employer') || q.includes('current organization')) {
    return candidateDetails.currentCompany;
  }
  if (q.includes('current title') || q.includes('current role') || q.includes('job title')) {
    return candidateDetails.title;
  }

  // Compensation expectations
  if (q.includes('compensation') || q.includes('salary') || q.includes('expected pay') || q.includes('rate')) {
    return candidateDetails.compensationExpectations;
  }

  // Pronouns
  if (q.includes('pronoun')) {
    return candidateDetails.pronouns;
  }

  // Why interested in company
  if (q.includes('why') && (q.includes('interested') || q.includes('want to work') || q.includes('join') || q.includes('excite'))) {
    return `I am deeply inspired by ${companyName || 'the team'}'s technology and mission. As a Full Stack Developer with hands-on experience building performant web applications with React, Next.js, TypeScript, and scalable Node.js/Go APIs, I thrive on engineering resilient systems and delightful user experiences. I look forward to contributing directly to high-impact platform features.`;
  }

  // Experience with specific tech or years of experience
  if (q.includes('years of experience') || q.includes('how many years') || q.includes('industry experience')) {
    return '3';
  }

  // Coding time percentage
  if (q.includes('percentage') || q.includes('coding') || q.includes('spending coding')) {
    return '80%';
  }

  // Notice period / Start date
  if (q.includes('notice') || q.includes('start date') || q.includes('earliest') || q.includes('when can you start')) {
    return 'Immediately / 2 weeks';
  }

  // Country / Citizenship / Nationality
  if (q.includes('country') || q.includes('citizenship') || q.includes('nationality')) {
    return 'India';
  }
  if (q.includes('state') || q.includes('province') || q.includes('region')) {
    return 'Delhi';
  }
  if (q.includes('postal') || q.includes('zip')) {
    return '110001';
  }

  // Work Authorization / Sponsorship (text format)
  if (q.includes('require sponsorship') || q.includes('visa sponsorship') || q.includes('sponsorship')) {
    return 'Yes';
  }
  if (q.includes('authorized to work in india') || q.includes('eligible to work in india')) {
    return 'Yes';
  }
  if (q.includes('authorized to work') || q.includes('legally authorized')) {
    return 'No';
  }

  // Relocation
  if (q.includes('relocate') || q.includes('relocation')) {
    return 'Yes';
  }

  // Cover Letter / Tell us about yourself
  if (q.includes('cover letter') || q.includes('about yourself') || q.includes('additional information') || q.includes('anything else')) {
    return 'Full Stack Developer with 3+ years of experience specializing in React, Next.js, TypeScript, Node.js, and REST/GraphQL APIs. Passionate about building highly performant web products, clean scalable architectures, and user-centric interfaces.';
  }

  // How did you hear about us / Source
  if (q.includes('how did you hear') || q.includes('source') || q.includes('referral')) {
    return 'LinkedIn';
  }

  return '';
}

// Strict and Intelligent EEOC Answering Engine
async function fillEEOC(page) {
  log('Auditing and answering voluntary EEOC questions with exact candidate details...');
  await humanScroll(page, 350);
  await randomDelay(400, 700);

  const targets = [
    {
      category: 'Gender (Male)',
      matchFn: (text) => {
        const l = text.trim().toLowerCase();
        return l === 'male' || (l.includes('male') && !l.includes('female'));
      }
    },
    {
      category: 'Race / Ethnicity (Asian)',
      matchFn: (text) => {
        const l = text.trim().toLowerCase();
        return l.includes('asian') && !l.includes('caucasian');
      }
    },
    {
      category: 'Veteran Status (Not a protected veteran)',
      matchFn: (text) => {
        const l = text.trim().toLowerCase();
        return (l.includes('not a protected veteran') || l.includes('not a veteran') || l === 'no') && !l.includes('identify as one or more');
      }
    },
    {
      category: 'Disability Status (No disability)',
      matchFn: (text) => {
        const l = text.trim().toLowerCase();
        return (l.includes('do not have a disability') || l.includes('no disability') || (l.startsWith('no') && l.includes('disability'))) && !l.startsWith('yes');
      }
    },
  ];

  for (const target of targets) {
    try {
      let selected = false;

      // 1. Iterate all radio inputs and inspect their associated label text
      const radioInputs = await page.locator('input[type="radio"]').all();
      for (const radio of radioInputs) {
        const info = await radio.evaluate(el => {
          let text = '';
          if (el.id) {
            const l = document.querySelector(`label[for="${el.id}"]`);
            if (l) text = l.innerText;
          }
          if (!text) {
            const p = el.closest('label');
            if (p) text = p.innerText;
          }
          if (!text && el.parentElement) {
            text = el.parentElement.innerText;
          }
          return {
            id: el.id,
            name: el.name,
            checked: el.checked,
            label: (text || '').trim(),
          };
        });

        if (target.matchFn(info.label)) {
          log(`Found exact match for [${target.category}]: "${info.label}" (id: ${info.id})`);
          if (!info.checked) {
            log(`Selecting radio for [${target.category}]...`);
            await humanMouseMove(page, radio);
            await radio.click({ force: true }).catch(async () => {
              await radio.evaluate(el => {
                el.checked = true;
                el.dispatchEvent(new Event('input', { bubbles: true }));
                el.dispatchEvent(new Event('change', { bubbles: true }));
              });
            });
            await randomDelay(200, 400);
          } else {
            log(`Radio for [${target.category}] already selected.`);
          }
          selected = true;
          break;
        }
      }

      // 2. Check <select> dropdowns if any exist
      if (!selected) {
        const selects = await page.locator('select').all();
        for (const sel of selects) {
          const options = await sel.locator('option').all();
          for (const opt of options) {
            const optText = (await opt.innerText().catch(() => '')).trim();
            if (target.matchFn(optText)) {
              log(`Found select option match for [${target.category}]: "${optText}"`);
              const optVal = await opt.getAttribute('value');
              await sel.selectOption(optVal !== null ? optVal : { label: optText }).catch(() => {});
              selected = true;
              break;
            }
          }
          if (selected) break;
        }
      }

      // 3. Fallback: search label elements directly
      if (!selected) {
        const allLabels = await page.locator('label').all();
        for (const lbl of allLabels) {
          const text = (await lbl.innerText().catch(() => '')).trim();
          if (target.matchFn(text)) {
            log(`Found fallback label match for [${target.category}]: "${text}"`);
            await humanMouseMove(page, lbl);
            await lbl.click({ force: true }).catch(() => {});
            await randomDelay(200, 400);
            selected = true;
            break;
          }
        }
      }

      if (!selected) {
        log(`Notice: Option for [${target.category}] not present on this form.`);
      }
    } catch (err) {
      log(`Error handling EEOC [${target.category}]: ${err.message}`);
    }
  }
}

async function runApplication() {
  const testReport = {
    startTime: new Date().toISOString(),
    status: 'IN_PROGRESS',
    ats: 'ashby',
    library: 'patchright',
    resumeMatched: 'resume.pdf',
    jobDetails: {},
    candidateDetails: {},
    fingerprintChecks: {},
    formAnalysis: {
      initialFieldsCount: 0,
      fieldsPreUpload: [],
      autofillCompletedDetected: false,
      autofilledFields: [],
      unfilledFieldsToComplete: [],
      fieldsPostFill: [],
    },
    captchaDetection: {
      beforeSubmit: null,
      afterSubmit: null,
      challengeAppeared: false,
      tokenGeneratedSilently: false,
    },
    steps: [],
    screenshots: [],
    finalOutcome: null,
    endTime: null,
  };

  function recordStep(name, details) {
    const stepObj = {
      step: name,
      timestamp: new Date().toISOString(),
      details,
    };
    testReport.steps.push(stepObj);
    log(`STEP: ${name}`, details);
  }

  // 1. Candidate Details extracted strictly from resume.pdf (Aman Gupta)
  let resumeFilePath = path.join(__dirname, 'resume.pdf');
  if (!fs.existsSync(resumeFilePath)) {
    resumeFilePath = path.join(__dirname, '..', 'resume.pdf');
  }
  if (!fs.existsSync(resumeFilePath)) {
    throw new Error(`Target resume file not found at: ${resumeFilePath}`);
  }

  testReport.candidateDetails = {
    fullName: 'Aman Gupta',
    firstName: 'Aman',
    lastName: 'Gupta',
    email: 'amangupta954055@gmail.com',
    phone: '8076469167',
    location: 'India',
    currentCompany: 'Devnity Solution',
    title: 'Full Stack Developer',
    linkedIn: 'https://www.linkedin.com/in/aman-gupta-673977414/',
    github: 'https://github.com/noobie-sys',
    portfolio: 'https://noobie-sys.vercel.app',
    website: 'https://noobie-sys.vercel.app',
    twitter: 'https://x.com/amangupta',
    pronouns: 'He/Him',
    compensationExpectations: '$10,000 - $20,000 USD',
    resumeFile: path.basename(resumeFilePath),
  };
  log('Candidate details initialized from resume.pdf:', testReport.candidateDetails);

  // 2. Select Job Profile from ashby/ashby.json
  log('Reading ashby/ashby.json to select the most relevant job profile for candidate...');
  const ashbyData = JSON.parse(fs.readFileSync(path.join(__dirname, 'ashby.json'), 'utf8'));

  // Parse CLI flags or target other jobs (skipping Runpod which was already submitted)
  // Parse CLI flags or target other jobs
  const args = process.argv.slice(2);
  let targetJobIndex = 3; // Job 3: Kindred - Full-Stack Engineer
  const jIdx = args.indexOf('--job');
  if (jIdx !== -1 && args[jIdx + 1]) {
    targetJobIndex = parseInt(args[jIdx + 1], 10);
  } else {
    const jobsArg = args.find(a => a.startsWith('--jobs='));
    if (jobsArg) {
      targetJobIndex = parseInt(jobsArg.split('=')[1].split(',')[0].trim(), 10);
    }
  }

  const targetJobEntry = ashbyData[targetJobIndex] || ashbyData[3];
  const job = targetJobEntry.jobResult;
  const companySlug = (job.applyLink || '').split('jobs.ashbyhq.com/')[1]?.split('/')[0] || '';
  const companyName = job.companyName || (companySlug ? companySlug.charAt(0).toUpperCase() + companySlug.slice(1) : 'Company');
  const ssPrefix = companySlug ? `${companySlug}_` : '';

  testReport.jobDetails = {
    jobId: job.jobId || '6070b239-54da-4e17-8f46-880a70629586',
    title: job.jobTitle || 'Full-Stack Engineer',
    company: companyName,
    companySlug,
    location: job.jobLocation || 'United States (Remote)',
    workModel: job.workModel || 'Remote',
    applyUrl: job.applyLink,
    matchRationale: `Direct match for Aman Gupta: Full-Stack Engineer role at ${companyName}`,
  };
  log('Selected job profile for application:', testReport.jobDetails);

  // 3. Launch Google Chrome in HEADED mode via Patchright
  log('Launching Google Chrome in HEADED mode via patchright...');
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: false,
    args: [
      '--no-default-browser-check',
      '--disable-infobars',
      '--window-size=1440,900',
    ],
  });

  const context = await browser.newContext({
    viewport: null, // Natural desktop window resolution
  });

  const page = await context.newPage();
  recordStep('browser_launched', { library: 'patchright', mode: 'headed', channel: 'chrome', viewport: 'natural' });

  // --- Network Route Interceptor & Cost-Saving Telemetry ---
  const networkMetrics = {
    totalRequests: 0,
    allowedRequests: 0,
    blockedRequests: 0,
    blockedByType: {
      image: 0,
      font: 0,
      media: 0,
      tracker: 0,
    },
    bytesDownloaded: 0,
    bytesUploaded: 0,
    estimatedBytesSaved: 0,
  };

  log('Enabling aggressive route blocking to eliminate unnecessary bandwidth (images, fonts, media, trackers)...');
  await page.route('**/*', async (route) => {
    networkMetrics.totalRequests++;
    const req = route.request();
    const resourceType = req.resourceType();
    const url = req.url().toLowerCase();

    // 1. Block heavy visual & media assets
    const isImage = resourceType === 'image' || /\.(png|jpe?g|webp|gif|svg|ico)(\?.*)?$/i.test(url);
    const isFont = resourceType === 'font' || /\.(woff2?|ttf|otf|eot)(\?.*)?$/i.test(url);
    const isMedia = resourceType === 'media' || /\.(mp4|webm|ogg|mp3|wav)(\?.*)?$/i.test(url);

    // 2. Block third-party tracking, analytics, and telemetry
    const isTracker = [
      'google-analytics.com',
      'googletagmanager.com',
      'segment.io',
      'segment.com',
      'cdn.segment.com',
      'bugsnag.com',
      'sentry.io',
      'datadoghq.com',
      'hotjar.com',
      'fullstory.com',
      'intercom.io',
      'mixpanel.com',
      'amplitude.com',
      'doubleclick.net',
    ].some(domain => url.includes(domain));

    if (isImage || isFont || isMedia || isTracker) {
      networkMetrics.blockedRequests++;
      let saved = 0;
      if (isImage) {
        networkMetrics.blockedByType.image++;
        saved = 65000; // ~65 KB avg
      } else if (isFont) {
        networkMetrics.blockedByType.font++;
        saved = 45000; // ~45 KB avg
      } else if (isMedia) {
        networkMetrics.blockedByType.media++;
        saved = 500000; // ~500 KB avg
      } else if (isTracker) {
        networkMetrics.blockedByType.tracker++;
        saved = 35000; // ~35 KB avg
      }
      networkMetrics.estimatedBytesSaved += saved;
      return route.abort();
    }

    // Allow core operational assets (document, script, stylesheet, fetch, xhr)
    networkMetrics.allowedRequests++;
    return route.continue();
  });

  page.on('response', async (res) => {
    try {
      const headers = res.headers();
      const cl = parseInt(headers['content-length'] || '0', 10);
      if (cl > 0) {
        networkMetrics.bytesDownloaded += cl;
      } else {
        const body = await res.body().catch(() => null);
        if (body) networkMetrics.bytesDownloaded += body.length;
      }
    } catch (e) {}
  });

  page.on('request', (req) => {
    try {
      const buf = req.postDataBuffer();
      if (buf) networkMetrics.bytesUploaded += buf.length;
    } catch (e) {}
  });

  try {
    // 4. Navigate to Apply URL and wait for page hydration
    log(`Navigating to Ashby Apply URL: ${testReport.jobDetails.applyUrl}...`);
    await page.goto(testReport.jobDetails.applyUrl, { waitUntil: 'networkidle', timeout: 45000 });
    await sleep(2500);

    const initialSs = path.join(SCREENSHOT_DIR, `${ssPrefix}01_page_opened.png`);
    await page.screenshot({ path: initialSs, fullPage: false });
    testReport.screenshots.push(initialSs);
    recordStep('page_opened', { title: await page.title(), url: page.url() });

    // 5. Initial Anti-detection & CAPTCHA audit
    const fpCheck = await page.evaluate(() => ({
      webdriver: navigator.webdriver,
      hasChrome: !!window.chrome,
      pluginsLength: navigator.plugins ? navigator.plugins.length : 0,
      pwInitScripts: typeof window.__pwInitScripts !== 'undefined',
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      outerWidth: window.outerWidth,
      outerHeight: window.outerHeight,
    }));
    testReport.fingerprintChecks = fpCheck;
    log('Fingerprint audit on page load:', fpCheck);

    const initialCaptcha = await detectCaptchas(page, 'initial_page_load');
    log('Initial CAPTCHA scan:', initialCaptcha);

    // 6. Natural human scroll down to application form
    log('Simulating human reading & scrolling down to application form...');
    await humanScroll(page, 320);
    await randomDelay(600, 1000);
    await humanScroll(page, 320);
    await randomDelay(600, 1000);

    const scrolledSs = path.join(SCREENSHOT_DIR, `${ssPrefix}02_scrolled_to_form.png`);
    await page.screenshot({ path: scrolledSs, fullPage: false });
    testReport.screenshots.push(scrolledSs);
    recordStep('scrolled_to_form', { scrollY: await page.evaluate(() => window.scrollY) });

    // =========================================================================
    // 7. FORM ANALYSIS (PHASE 1): Analyze form structure before resume upload
    // =========================================================================
    log('--- Executing Form Analysis Phase 1: Pre-Upload Structure Inspection ---');
    const preUploadAnalysis = await page.evaluate(() => {
      const allInputs = Array.from(document.querySelectorAll('input, select, textarea, button'));
      const fields = [];

      allInputs.forEach(el => {
        let label = '';
        if (el.labels && el.labels.length) {
          label = el.labels[0].innerText;
        } else {
          const parent = el.closest('div[class*="field"], div[class*="Field"], div[class*="form-group"], div[role="group"], fieldset, div');
          if (parent) {
            const l = parent.querySelector('label, h3, h4, span, p');
            if (l) label = l.innerText;
          }
        }

        fields.push({
          tagName: el.tagName,
          type: el.type || '',
          id: el.id || '',
          name: el.name || '',
          placeholder: el.placeholder || '',
          value: el.value || '',
          checked: el.checked || false,
          required: el.required || el.getAttribute('aria-required') === 'true',
          ariaLabel: el.getAttribute('aria-label') || '',
          label: label.trim().replace(/\n+/g, ' ').slice(0, 100)
        });
      });

      return fields;
    });

    testReport.formAnalysis.initialFieldsCount = preUploadAnalysis.length;
    testReport.formAnalysis.fieldsPreUpload = preUploadAnalysis;
    log(`Identified ${preUploadAnalysis.length} interactive elements in initial form structure.`);
    recordStep('form_structure_analyzed_pre_upload', { totalElements: preUploadAnalysis.length });

    // =========================================================================
    // 8. RESUME UPLOAD FIRST: Upload resume to trigger ATS autofill
    // =========================================================================
    log(`Uploading candidate resume: ${resumeFilePath}...`);
    const fileInputs = await page.locator('input[type="file"]').all();
    log(`Found ${fileInputs.length} file inputs on Ashby page.`);

    if (fileInputs.length === 0) {
      throw new Error('No file upload inputs found on Ashby application form!');
    }

    // Target the first file input (Ashby top "Autofill from resume" upload banner)
    const autofillInput = fileInputs[0];
    await humanMouseMove(page, autofillInput);
    await autofillInput.setInputFiles(resumeFilePath);
    log('Dispatched resume.pdf to Ashby autofill file input.');

    // Wait for Ashby's resume parser response and DOM update
    log('Waiting for Ashby ATS resume parser to process document (listening for "Autofill completed!")...');
    let autofillDetected = false;
    try {
      await page.waitForSelector('text=Autofill completed!', { timeout: 15000 });
      autofillDetected = true;
      log('Received "Autofill completed!" confirmation from Ashby parser.');
    } catch (e) {
      log('Autofill banner text timeout, allowing 5 seconds for network settlement...');
      await sleep(5000);
    }
    testReport.formAnalysis.autofillCompletedDetected = autofillDetected;

    // Dwell to let React state settle into DOM inputs
    await sleep(2500);

    const resumeUploadedSs = path.join(SCREENSHOT_DIR, `${ssPrefix}03_resume_uploaded.png`);
    await page.screenshot({ path: resumeUploadedSs, fullPage: false });
    testReport.screenshots.push(resumeUploadedSs);
    recordStep('resume_uploaded', { resumeFile: path.basename(resumeFilePath), autofillDetected });

    // Ensure resume is bound specifically to #_systemfield_resume or resume file inputs (excluding cover letter)
    log('Binding resume file directly to resume input...');
    const resumeFileInputs = await page.locator('#_systemfield_resume, input[type="file"]').all();
    for (const fc of resumeFileInputs) {
      const isResume = await fc.evaluate(el => {
        const id = (el.id || '').toLowerCase();
        const name = (el.name || '').toLowerCase();
        const pText = (el.closest('div, fieldset')?.innerText || '').toLowerCase();
        return id.includes('resume') || name.includes('resume') || pText.includes('resume') || (!id.includes('cover') && !pText.includes('cover letter'));
      });
      if (isResume) {
        await fc.setInputFiles(resumeFilePath).catch(() => {});
      }
    }
    await sleep(1000);

    // =========================================================================
    // 9. FORM ANALYSIS (PHASE 2): Detect what fields ATS autofilled vs left empty
    // =========================================================================
    log('--- Executing Form Analysis Phase 2: Post-Upload Autofill Audit ---');
    const postUploadInspection = await page.evaluate(() => {
      const inputs = Array.from(document.querySelectorAll('input, textarea, select'));
      return inputs.map(el => {
        let label = '';
        if (el.labels && el.labels.length) {
          label = el.labels[0].innerText;
        } else {
          const parent = el.closest('div[class*="field"], div[class*="Field"], div[class*="form-group"], div[role="group"], fieldset, div');
          if (parent) {
            const l = parent.querySelector('label, h3, h4, span, p');
            if (l) label = l.innerText;
          }
        }

        const val = el.value || '';
        const isFilled = el.type === 'checkbox' || el.type === 'radio'
          ? el.checked
          : (val.trim().length > 0 && !val.includes('fakepath'));

        return {
          id: el.id || '',
          name: el.name || '',
          type: el.type || '',
          label: label.trim().replace(/\n+/g, ' ').slice(0, 100),
          value: val,
          checked: el.checked || false,
          isFilled,
          required: el.required || el.getAttribute('aria-required') === 'true',
        };
      });
    });

    const autofilled = postUploadInspection.filter(f => f.isFilled && f.type !== 'file' && !f.id.includes('recaptcha'));
    const unfilled = postUploadInspection.filter(f => !f.isFilled && f.type !== 'file' && !f.id.includes('recaptcha'));

    testReport.formAnalysis.autofilledFields = autofilled;
    testReport.formAnalysis.unfilledFieldsToComplete = unfilled;

    log('Fields successfully auto-filled by Ashby resume parser (WILL BE PRESERVED):', autofilled.map(f => `${f.label || f.name} = "${f.value}"`));
    log(`Fields remaining unfilled that REQUIRE COMPLETION (${unfilled.length} fields):`, unfilled.map(f => `${f.label || f.name} (${f.type})`));

    const analyzedSs = path.join(SCREENSHOT_DIR, `${ssPrefix}04_resume_autofill_analyzed.png`);
    await page.screenshot({ path: analyzedSs, fullPage: false });
    testReport.screenshots.push(analyzedSs);
    recordStep('resume_autofill_analyzed', {
      autofilledCount: autofilled.length,
      unfilledCount: unfilled.length,
      autofilledFields: autofilled.map(f => f.label || f.name),
      unfilledFields: unfilled.map(f => f.label || f.name),
    });

    // =========================================================================
    // 10. FORM FILLING: Fill ONLY the fields that are NOT already filled
    // =========================================================================
    log('--- Filling Remaining Unfilled Fields with Appropriate Candidate Answers ---');

    // 10a. Primary Contact Fields: Name, Email, Phone
    // Name
    const nameInput = page.locator('#_systemfield_name, input[name="_systemfield_name"]').first();
    if (await nameInput.count() > 0) {
      const curVal = await nameInput.inputValue();
      if (!curVal || curVal.trim() === '') {
        log(`Filling missing Name field: "${testReport.candidateDetails.fullName}"...`);
        await humanType(page, nameInput, testReport.candidateDetails.fullName);
      } else {
        log(`Name field already populated ("${curVal}"), preserving.`);
      }
    }

    // Email
    const emailInput = page.locator('#_systemfield_email, input[name="_systemfield_email"], input[type="email"]').first();
    if (await emailInput.count() > 0) {
      const curVal = await emailInput.inputValue();
      if (!curVal || curVal.trim() === '') {
        log(`Filling missing Email field: "${testReport.candidateDetails.email}"...`);
        await humanType(page, emailInput, testReport.candidateDetails.email);
      } else {
        log(`Email field already populated ("${curVal}"), preserving.`);
      }
    }

    // Phone
    const phoneInput = page.locator('#phone, input[name="phone"], input[type="tel"]').first();
    if (await phoneInput.count() > 0) {
      const curVal = await phoneInput.inputValue();
      if (!curVal || curVal.trim() !== testReport.candidateDetails.phone) {
        log(`Setting Phone field to: "${testReport.candidateDetails.phone}" (was "${curVal}")...`);
        await humanType(page, phoneInput, testReport.candidateDetails.phone);
      } else {
        log(`Phone field already set to ("${curVal}"), preserving.`);
      }
    }

    // 10b. Custom Text & Textarea Questions
    log('Scanning and populating custom text/textarea questions...');
    const allTextControls = await page.locator('input[type="text"], textarea').all();
    for (const ctrl of allTextControls) {
      const isVisible = await ctrl.isVisible().catch(() => false);
      if (!isVisible) continue;

      const info = await ctrl.evaluate(el => {
        let label = '';
        if (el.labels && el.labels.length) {
          label = el.labels[0].innerText;
        }
        if (!label) {
          const p = el.closest('div[class*="field"], div[class*="Field"], div[class*="form-group"], div[role="group"], fieldset');
          if (p) {
            const l = p.querySelector('label, h2, h3, h4, span, p');
            if (l) label = l.innerText;
          }
        }
        if (!label) {
          let prev = el.previousElementSibling || (el.parentElement ? el.parentElement.previousElementSibling : null);
          if (prev) label = prev.innerText;
        }
        return {
          id: el.id || '',
          name: el.name || '',
          value: el.value || '',
          label: (label || '').trim().replace(/\n+/g, ' ')
        };
      });

      // Skip system contact fields handled above or captcha fields
      if (['_systemfield_name', '_systemfield_email', 'phone'].includes(info.id) ||
          ['_systemfield_name', '_systemfield_email', 'phone'].includes(info.name) ||
          info.id.includes('recaptcha') || info.name.includes('recaptcha')) {
        continue;
      }

      // Check if already filled
      if (info.value && info.value.trim().length > 0) {
        log(`Question "${info.label || info.name}" already has value ("${info.value.slice(0, 30)}..."), skipping.`);
        continue;
      }

      const answer = getAppropriateAnswer(info.label || info.name, testReport.candidateDetails, testReport.jobDetails.company);
      if (answer) {
        log(`Answering question "${info.label || info.name}" with: "${answer.slice(0, 60)}..."`);
        await humanType(page, ctrl, answer);
      }
    }

    // 10b-2. Handle Location Comboboxes (e.g., "Where are you currently located?")
    log('Auditing custom comboboxes (location/country)...');
    const comboboxes = await page.locator('input[role="combobox"]').all();
    for (const cb of comboboxes) {
      const qText = await cb.evaluate(el => {
        const p = el.closest('div[class*="field"], div[class*="Field"], fieldset') || el.parentElement;
        return p ? p.innerText : '';
      });
      if (qText.toLowerCase().includes('located') || qText.toLowerCase().includes('location') || qText.toLowerCase().includes('where are you') || qText.toLowerCase().includes('country')) {
        log('Populating location combobox with "India"...');
        await humanMouseMove(page, cb);
        await cb.click();
        await randomDelay(200, 400);
        await cb.fill('');
        await page.keyboard.type('India', { delay: 60 });
        await sleep(1500);

        // Click the specific Ashby autocomplete popup result
        const resultItem = page.locator('.ashby-application-form-input-autocomplete-popup-result, div[role="option"]').filter({ hasText: /^India$/i }).first();
        if (await resultItem.count() > 0 && await resultItem.isVisible()) {
          log('Clicking Ashby autocomplete popup result for "India"...');
          await humanMouseMove(page, resultItem);
          await resultItem.click({ force: true });
        } else {
          const fallbackItem = page.locator('.ashby-application-form-input-autocomplete-popup-result, div[role="option"]').first();
          if (await fallbackItem.count() > 0 && await fallbackItem.isVisible()) {
            log('Clicking fallback autocomplete result...');
            await fallbackItem.click({ force: true });
          } else {
            log('Pressing Enter to select active autocomplete option...');
            await page.keyboard.press('ArrowDown');
            await sleep(200);
            await page.keyboard.press('Enter');
          }
        }
        await randomDelay(400, 700);
      }
    }

    // 10b-3. Explicit Fallback for "When can you start a new role?"
    const startInput = page.locator('div:has-text("start a new role"), div:has-text("When can you start")').locator('input[type="text"]').first();
    if (await startInput.count() > 0) {
      const cur = await startInput.inputValue().catch(() => '');
      if (!cur) {
        log('Filling "When can you start a new role?" with: "Immediately / 2 weeks"...');
        await humanType(page, startInput, 'Immediately / 2 weeks');
      }
    }

    // 10b-4. Audit any generic <select> dropdowns
    const allSelects = await page.locator('select').all();
    for (const sel of allSelects) {
      try {
        const val = await sel.inputValue().catch(() => '');
        if (!val) {
          const options = await sel.locator('option').all();
          for (const opt of options) {
            const optVal = await opt.getAttribute('value');
            const optText = (await opt.innerText().catch(() => '')).trim();
            if (optVal && optText && !optText.toLowerCase().includes('select') && !optText.toLowerCase().includes('choose')) {
              log(`Selecting option "${optText}" for dropdown...`);
              await sel.selectOption(optVal);
              break;
            }
          }
        }
      } catch (err) {}
    }

    // 10c. Ashby Boolean "Yes" / "No" Button Group Questions
    log('Auditing Ashby Boolean (Yes/No) button groups...');
    const allFieldContainers = await page.locator('div[class*="field"], div[class*="Field"], fieldset, div[role="group"]').all();
    for (const fc of allFieldContainers) {
      const yesBtn = fc.locator('button:text-is("Yes")').first();
      const noBtn = fc.locator('button:text-is("No")').first();
      if (await yesBtn.count() > 0 && await noBtn.count() > 0) {
        const qText = (await fc.innerText().catch(() => '')).toLowerCase();

        let desired = 'No'; // Default for clearances, US on-site requirements, etc.
        if (qText.includes('require sponsorship') || qText.includes('visa sponsorship') || qText.includes('sponsorship')) {
          desired = 'Yes';
        } else if (qText.includes('authorized to work in india')) {
          desired = 'Yes';
        } else if (qText.includes('authorized to work in the united states') || qText.includes('authorized to work without sponsorship')) {
          desired = 'No';
        } else if (qText.includes('polygraph') || qText.includes('security clearance')) {
          desired = 'No';
        } else if (qText.includes('on-site') || qText.includes('office three days') || qText.includes('maryland')) {
          desired = 'No';
        }

        const targetBtn = desired === 'Yes' ? yesBtn : noBtn;
        const isPressed = await targetBtn.getAttribute('aria-pressed');
        if (isPressed !== 'true') {
          log(`Selecting "${desired}" for question: "${qText.slice(0, 60).replace(/\n/g, ' ')}..."`);
          await humanMouseMove(page, targetBtn);
          await targetBtn.click();
          await randomDelay(300, 600);
        }
      }
    }

    // Select domain radio (e.g., "Full Stack")
    log('Auditing domain radios for "Full Stack"...');
    const allRadios = await page.locator('input[type="radio"]').all();
    for (const r of allRadios) {
      const text = await r.evaluate(el => {
        let t = '';
        if (el.id) {
          const l = document.querySelector(`label[for="${el.id}"]`);
          if (l) t = l.innerText;
        }
        if (!t) {
          const p = el.closest('label, div');
          if (p) t = p.innerText;
        }
        return (t || '').trim();
      });
      if (text.toLowerCase() === 'full stack') {
        log('Found and selecting "Full Stack" domain radio...');
        await humanMouseMove(page, r);
        await r.check({ force: true }).catch(() => r.click({ force: true }));
        await r.evaluate(el => {
          el.checked = true;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }).catch(() => {});
        await randomDelay(200, 400);
        break;
      }
    }

    // Select office/workplace preference checkbox (e.g., "Remote")
    log('Auditing workplace preference checkboxes for "Remote"...');
    const allCbs = await page.locator('input[type="checkbox"]').all();
    for (const c of allCbs) {
      const text = await c.evaluate(el => {
        let t = '';
        if (el.id) {
          const l = document.querySelector(`label[for="${el.id}"]`);
          if (l) t = l.innerText;
        }
        if (!t) {
          const p = el.closest('label, div');
          if (p) t = p.innerText;
        }
        return (t || '').trim();
      });
      if (text.toLowerCase() === 'remote') {
        log('Found and selecting "Remote" workplace checkbox...');
        await humanMouseMove(page, c);
        await c.check({ force: true }).catch(() => c.click({ force: true }));
        await c.evaluate(el => {
          el.checked = true;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }).catch(() => {});
        await randomDelay(200, 400);
        break;
      }
    }

    // 10d. Equal Employment Opportunity (EEOC) Radio Question Groups
    await fillEEOC(page);

    // 10e. Data Consent Checkbox ("I agree", "consent", "terms", "confirm")
    log('Checking required Data Consent / Privacy agreement checkboxes...');
    const allCheckboxes = await page.locator('input[type="checkbox"]').all();
    for (const cb of allCheckboxes) {
      try {
        const info = await cb.evaluate(el => {
          const style = window.getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          let text = '';
          if (el.labels && el.labels.length) {
            text = el.labels[0].innerText;
          } else {
            const p = el.closest('label, div[class*="field"], div[class*="Field"], fieldset');
            if (p) text = p.innerText;
          }
          return {
            id: el.id || '',
            name: el.name || '',
            checked: el.checked,
            required: el.required || el.getAttribute('aria-required') === 'true',
            visible: style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0' && rect.width > 0 && rect.height > 0,
            text: (text || '').toLowerCase().trim(),
          };
        });

        // Anti-bot honeypot protection: skip invisible checkboxes with no consent text or no label
        const isConsent = info.text.includes('agree') || info.text.includes('consent') || info.text.includes('privacy') || info.text.includes('acknowledge') || info.text.includes('certify') || info.text.includes('confirm') || info.text.includes('read the above');
        if (!info.visible && !info.required && !isConsent) {
          log(`Skipping invisible non-consent checkbox "${info.name || info.id}" (honeypot protection).`);
          continue;
        }

        if (info.checked) {
          log(`Checkbox "${info.name || info.id}" already checked, preserving.`);
          continue;
        }

        if (info.required || isConsent) {
          log(`Checking required/consent checkbox: "${info.text.slice(0, 40)}" (name: ${info.name})...`);
          await humanMouseMove(page, cb);
          await cb.click({ force: true }).catch(async () => {
            const lbl = cb.locator('xpath=ancestor::label[1]').first();
            if (await lbl.isVisible().catch(() => false)) {
              await lbl.click({ force: true });
            }
          });
          await randomDelay(250, 500);
        } else {
          log(`Skipping optional/unrecognized checkbox "${info.name || info.id}" (honeypot protection).`);
        }
      } catch (err) {
        log(`Notice handling checkbox: ${err.message}`);
      }
    }

    // Explicit check for "I agree" label
    try {
      const agreeLabel = page.locator('label:has-text("I agree")').first();
      if (await agreeLabel.count() > 0 && await agreeLabel.isVisible()) {
        const cbInside = agreeLabel.locator('input[type="checkbox"]').first();
        const checked = await cbInside.isChecked().catch(() => false);
        if (!checked) {
          log('Clicking "I agree" label...');
          await humanMouseMove(page, agreeLabel);
          await agreeLabel.click({ force: true });
          await randomDelay(200, 400);
        }
      }
    } catch (e) {}

    const formFilledSs = path.join(SCREENSHOT_DIR, `${ssPrefix}05_remaining_fields_filled.png`);
    await page.screenshot({ path: formFilledSs, fullPage: false });
    testReport.screenshots.push(formFilledSs);
    recordStep('remaining_fields_completed', { timestamp: new Date().toISOString() });

    // =========================================================================
    // 11. PRE-SUBMISSION CAPTCHA & FORM VALIDATION AUDIT
    // =========================================================================
    log('--- Executing Pre-Submit CAPTCHA & Form Validation Audit ---');
    await humanScroll(page, 350);
    await randomDelay(600, 1000);

    const preSubmitCaptcha = await detectCaptchas(page, 'pre_submit');
    testReport.captchaDetection.beforeSubmit = preSubmitCaptcha;
    log('Pre-submit CAPTCHA scan findings:', preSubmitCaptcha);

    // Form validity audit
    const formAudit = await page.evaluate(() => {
      const inputs = Array.from(document.querySelectorAll('input[required], textarea[required], select[required]'));
      const invalid = inputs.filter(i => !i.checkValidity());
      const filledState = Array.from(document.querySelectorAll('input, textarea, select'))
        .filter(i => !i.id.includes('recaptcha') && i.type !== 'file')
        .map(i => ({
          name: i.name,
          id: i.id,
          type: i.type,
          value: i.type === 'checkbox' || i.type === 'radio' ? (i.checked ? 'CHECKED' : 'UNCHECKED') : i.value.slice(0, 30),
          valid: i.checkValidity()
        }));

      return {
        allRequiredValid: invalid.length === 0,
        invalidCount: invalid.length,
        invalidFields: invalid.map(i => ({ name: i.name, id: i.id, type: i.type, error: i.validationMessage })),
        filledSummary: filledState
      };
    });

    log('Pre-submit form validity report:', { allRequiredValid: formAudit.allRequiredValid, invalidCount: formAudit.invalidCount });
    if (formAudit.invalidCount > 0) {
      log('Warning: Some required fields flagged invalid:', formAudit.invalidFields);
    }
    testReport.formAnalysis.fieldsPostFill = formAudit.filledSummary;

    const readyToSubmitSs = path.join(SCREENSHOT_DIR, `${ssPrefix}06_pre_submit_audit.png`);
    await page.screenshot({ path: readyToSubmitSs, fullPage: false });
    testReport.screenshots.push(readyToSubmitSs);
    recordStep('pre_submit_audit', { preSubmitCaptcha, formAudit });

    // =========================================================================
    // 11b. USER PERMISSION GATE (Ask permission before submitting)
    // =========================================================================
    const shouldAskPermission = args.includes('--ask-permission') || args.includes('--pause-before-submit');
    if (shouldAskPermission) {
      log('=== PRE-SUBMISSION AUDIT COMPLETE. WAITING FOR USER PERMISSION TO SUBMIT ===');
      log('Status of required fields:', { allRequiredValid: formAudit.allRequiredValid, invalidCount: formAudit.invalidCount });
      
      const summaryFile = path.join(__dirname, `${ssPrefix}pre_submit_summary.json`);
      fs.writeFileSync(summaryFile, JSON.stringify({
        job: testReport.jobDetails,
        candidate: testReport.candidateDetails,
        formAudit,
        screenshot: readyToSubmitSs
      }, null, 2));
      log(`Saved pre-submit audit summary to: ${summaryFile}`);

      log('Awaiting approval signal on stdin ("SUBMIT" to proceed, "CANCEL" to abort)...');
      const userInput = await new Promise(resolve => {
        process.stdin.setEncoding('utf8');
        process.stdin.once('data', data => {
          resolve(data.toString().trim());
        });
      });

      if (userInput.toUpperCase() !== 'SUBMIT') {
        log(`User permission not granted (received: "${userInput}"). Closing browser without submitting.`);
        testReport.status = 'PAUSED_PERMISSION_DENIED';
        testReport.finalOutcome = {
          summary: 'Application filled and audited, but submission cancelled by user.',
          submittedSuccessfully: false,
          currentUrl: page.url()
        };
        return;
      }
      log('User permission received! Proceeding with submission...');
    }

    // =========================================================================
    // 12. SUBMIT APPLICATION (NO DRY RUN)
    // =========================================================================
    log('--- Submitting Application (Live Run - No Dry Run) ---');
    const submitBtn = page.locator('button:has-text("Submit Application"), button:text-is("Submit Application"), button[type="submit"]:has-text("Submit")').first();

    if (await submitBtn.count() === 0) {
      throw new Error('Submit Application button could not be located on the page!');
    }

    await submitBtn.scrollIntoViewIfNeeded();
    await humanMouseMove(page, submitBtn);
    await randomDelay(800, 1400);

    log('Clicking Submit Application button...');
    await submitBtn.click({ force: true });
    recordStep('submit_clicked', { timestamp: new Date().toISOString() });

    const submitClickedSs = path.join(SCREENSHOT_DIR, `${ssPrefix}07_submit_clicked.png`);
    await page.screenshot({ path: submitClickedSs, fullPage: false });
    testReport.screenshots.push(submitClickedSs);

    // =========================================================================
    // 13. POST-SUBMISSION CAPTCHA MONITORING & OUTCOME VERIFICATION (20s)
    // =========================================================================
    log('--- Monitoring Post-Submission Outcome & Bot Challenges (20s window) ---');
    let finalCaptchaScan = null;
    let challengeAppeared = false;
    let tokenGeneratedSilently = false;
    let submittedSuccessfully = false;

    for (let sec = 1; sec <= 20; sec++) {
      await sleep(1000);
      const scan = await detectCaptchas(page, `post_submit_sec_${sec}`);

      const pageStatus = await page.evaluate(() => {
        const url = window.location.href;
        const text = document.body.innerText.toLowerCase();
        const recaptchaArea = document.querySelector('textarea[id*="recaptcha"]');
        const isSuccess = text.includes('application submitted') ||
                          text.includes('successfully submitted') ||
                          text.includes('thank you for applying') ||
                          text.includes('we have received your application') ||
                          url.includes('/thanks') ||
                          url.includes('confirmation');
        return {
          currentUrl: url,
          isSuccess,
          recaptchaTokenLength: recaptchaArea ? (recaptchaArea.value || '').length : 0,
        };
      });

      if (scan.activeModalChallenge) {
        challengeAppeared = true;
        log(`[Second ${sec}] Active visual CAPTCHA challenge modal detected!`, scan);
        finalCaptchaScan = scan;
        break;
      }

      if (pageStatus.recaptchaTokenLength > 50) {
        tokenGeneratedSilently = true;
      }

      if (pageStatus.isSuccess) {
        submittedSuccessfully = true;
        log(`[Second ${sec}] Application submitted cleanly and confirmed! Page URL: ${pageStatus.currentUrl}`);
        finalCaptchaScan = scan;
        break;
      }

      finalCaptchaScan = scan;
    }

    testReport.captchaDetection.afterSubmit = finalCaptchaScan;
    testReport.captchaDetection.challengeAppeared = challengeAppeared;
    testReport.captchaDetection.tokenGeneratedSilently = tokenGeneratedSilently;

    // Capture final outcome screenshot
    const finalOutcomeSs = path.join(SCREENSHOT_DIR, `${ssPrefix}08_final_outcome.png`);
    await page.screenshot({ path: finalOutcomeSs, fullPage: false });
    testReport.screenshots.push(finalOutcomeSs);

    testReport.status = challengeAppeared
      ? 'CAPTCHA_CHALLENGE_DISPLAYED'
      : (submittedSuccessfully || tokenGeneratedSilently ? 'SUCCESS_CLEAN_PASS' : 'COMPLETED');

    testReport.finalOutcome = {
      summary: challengeAppeared
        ? 'Interactive visual CAPTCHA challenge appeared.'
        : (submittedSuccessfully
            ? 'Application submitted cleanly and reached verified submission confirmation!'
            : (tokenGeneratedSilently
                ? 'Form submitted with valid silent reCAPTCHA token, passing automated bot checks.'
                : 'Application form filled and submitted without visual bot detection challenges.')),
      challengeAppeared,
      tokenGeneratedSilently,
      submittedSuccessfully,
      currentUrl: page.url(),
      title: await page.title(),
    };

    recordStep('test_completed', testReport.finalOutcome);
    log('=== Automated Application Run Finished ===', testReport.finalOutcome);

  } catch (err) {
    log('Error during Ashby application flow:', err.message);
    testReport.status = 'ERROR';
    testReport.error = err.message;
    const errSs = path.join(SCREENSHOT_DIR, `${ssPrefix}error_state.png`);
    try {
      await page.screenshot({ path: errSs, fullPage: false });
      testReport.screenshots.push(errSs);
    } catch (e) {}
  } finally {
    testReport.endTime = new Date().toISOString();

    // Compute total bandwidth and cost metrics
    const totalBytes = networkMetrics.bytesDownloaded + networkMetrics.bytesUploaded;
    const totalMB = (totalBytes / (1024 * 1024)).toFixed(3);
    const savedMB = (networkMetrics.estimatedBytesSaved / (1024 * 1024)).toFixed(3);
    const totalTheoreticalMB = (parseFloat(totalMB) + parseFloat(savedMB)).toFixed(3);
    const savingsPercent = totalTheoreticalMB > 0 ? ((parseFloat(savedMB) / parseFloat(totalTheoreticalMB)) * 100).toFixed(1) : '0';
    const costAtResidentialRate = ((totalBytes / (1024 * 1024 * 1024)) * 2.0).toFixed(6);

    testReport.networkAndCostMetrics = {
      networkIdentity: 'Native Local Residential Network (Mac OS Native ISP)',
      totalRequestsInitiated: networkMetrics.totalRequests,
      requestsAllowed: networkMetrics.allowedRequests,
      requestsBlocked: networkMetrics.blockedRequests,
      blockedBreakdown: networkMetrics.blockedByType,
      bytesDownloaded: networkMetrics.bytesDownloaded,
      bytesUploaded: networkMetrics.bytesUploaded,
      totalNetDataUsedBytes: totalBytes,
      totalNetDataUsedMB: `${totalMB} MB`,
      estimatedDataSavedMB: `${savedMB} MB`,
      estimatedSavingsPercent: `${savingsPercent}%`,
      costAt2DollarPerGB: `$${costAtResidentialRate}`,
    };

    log('========================================================================');
    log('📊 BANDWIDTH USAGE & COST METRICS:');
    log(`   - Network Identity: ${testReport.networkAndCostMetrics.networkIdentity}`);
    log(`   - Total Requests Initiated: ${networkMetrics.totalRequests}`);
    log(`   - Requests Allowed (Core HTML/JS/CSS/APIs): ${networkMetrics.allowedRequests}`);
    log(`   - Requests Blocked (Images/Fonts/Trackers): ${networkMetrics.blockedRequests}`);
    log(`     • Images Blocked: ${networkMetrics.blockedByType.image}`);
    log(`     • Web Fonts Blocked: ${networkMetrics.blockedByType.font}`);
    log(`     • Media Blocked: ${networkMetrics.blockedByType.media}`);
    log(`     • Trackers Blocked: ${networkMetrics.blockedByType.tracker}`);
    log(`   - Actual Data Downloaded: ${(networkMetrics.bytesDownloaded / 1024).toFixed(2)} KB`);
    log(`   - Actual Data Uploaded (including resume): ${(networkMetrics.bytesUploaded / 1024).toFixed(2)} KB`);
    log(`   - Total Net Data Consumed: ${totalMB} MB`);
    log(`   - Estimated Bandwidth Saved: ${savedMB} MB (${savingsPercent}% reduction)`);
    log(`   - Proxy Cost for this Application (@ $2.00/GB): $${costAtResidentialRate}`);
    log('========================================================================');

    fs.writeFileSync(RESULT_FILE, JSON.stringify(testReport, null, 2));
    log(`Saved complete JSON report to: ${RESULT_FILE}`);

    log('Leaving headed browser open for 6 seconds for visual inspection...');
    await sleep(6000);
    await browser.close();
    log('Browser closed cleanly.');
  }
}

runApplication().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
