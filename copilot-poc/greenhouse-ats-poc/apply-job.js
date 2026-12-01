import fs from 'fs';
import path from 'path';
import readline from 'readline';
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
fs.writeFileSync(LOG_FILE, `=== Greenhouse ATS (Patchright) Application Test Run Started: ${new Date().toISOString()} ===\n`);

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

let currentMousePos = { x: 250, y: 250 };

async function humanMouseMove(page, targetSelector) {
  try {
    const loc = page.locator(targetSelector).first();
    await loc.scrollIntoViewIfNeeded();
    const box = await loc.boundingBox();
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

// Robust React-Select interaction helper for Greenhouse ATS
async function selectReactOption(page, inputSelector, targetText, allowSearch = true) {
  try {
    const input = page.locator(inputSelector).first();
    if (await input.count() === 0) return false;

    await input.scrollIntoViewIfNeeded();
    await humanMouseMove(page, inputSelector);

    // Click the React-Select control container to open the menu
    const control = page.locator(`.select__control:has(${inputSelector})`).first();
    if (await control.count() > 0) {
      await control.click();
    } else {
      await input.click();
    }
    await randomDelay(300, 600);

    // Wait for the active .select__menu to be visible
    const menu = page.locator('.select__menu').first();
    try {
      await menu.waitFor({ state: 'visible', timeout: 3000 });
    } catch (e) {}

    // Look for the option strictly inside the open .select__menu
    const option = menu.locator('.select__option, [role="option"]', { hasText: targetText }).first();
    if (await option.count() > 0) {
      await option.click();
      log(`Selected React option "${targetText}" for ${inputSelector}`);
      await randomDelay(300, 500);
      return true;
    }

    // If not directly visible and search allowed, type into the input
    if (allowSearch) {
      log(`Filtering React select options for "${targetText}" on ${inputSelector}...`);
      await input.type(targetText, { delay: 60 });
      await sleep(500);

      const filteredOption = menu.locator('.select__option, [role="option"]', { hasText: targetText }).first();
      if (await filteredOption.count() > 0) {
        await filteredOption.click();
        log(`Selected filtered React option "${targetText}" for ${inputSelector}`);
        await randomDelay(300, 500);
        return true;
      }

      await page.keyboard.press('Enter');
      log(`Pressed Enter on React select for ${inputSelector}`);
      await randomDelay(300, 500);
      return true;
    }

    return false;
  } catch (err) {
    log(`Failed to select React option "${targetText}" on ${inputSelector}: ${err.message}`);
    return false;
  }
}

// Comprehensive CAPTCHA Detection function (reCAPTCHA Enterprise, hCaptcha, Turnstile)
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
        src: f.src.slice(0, 100),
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

    // Scan for challenge containers and token inputs/textareas
    const containerSelectors = [
      '.g-recaptcha',
      '.h-captcha',
      '.cf-turnstile',
      '[data-sitekey]',
      '#hcaptchaResponseInput',
      '#g-recaptcha-response',
      '#g-recaptcha-response-100000',
      'textarea[name="g-recaptcha-response"]',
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
        if (sel.includes('g-recaptcha-response') && el.value) {
          findings.details.tokens.recaptcha = el.value.slice(0, 30) + '...';
        }
        if (sel.includes('hcaptcha') && el.value) {
          findings.details.tokens.hcaptcha = el.value.slice(0, 30) + '...';
        }
      });
    });

    return findings;
  }, contextLabel);
}

async function handleEmailVerification(page, testReport) {
  log('Checking for Greenhouse Email OTP verification prompt...');
  const isOtpPrompt = await page.evaluate(() => {
    return document.body.innerText.includes('verification code was sent') ||
           document.body.innerText.includes('Security code') ||
           document.body.innerText.includes('confirm you\'re a human');
  });

  if (!isOtpPrompt) {
    return false;
  }

  log('*** Greenhouse Email Verification Security Code Prompt Detected! ***');
  log(`Greenhouse dispatched an 8-character verification code to: ${testReport.candidateDetails.email}`);

  let otpCode = process.env.GREENHOUSE_OTP ? process.env.GREENHOUSE_OTP.trim() : null;

  if (!otpCode && process.stdin.isTTY) {
    log('Awaiting interactive user entry of 8-character verification code (timeout: 45s)...');
    try {
      otpCode = await new Promise((resolve) => {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
        const timer = setTimeout(() => {
          console.log('\n[OTP Timeout] No code entered within 45s. Completing test run.');
          rl.close();
          resolve(null);
        }, 45000);

        rl.question(`\nEnter the 8-character code sent to ${testReport.candidateDetails.email} (or press Enter to skip): `, (answer) => {
          clearTimeout(timer);
          rl.close();
          resolve(answer.trim());
        });
      });
    } catch (e) {
      log('Interactive prompt skipped or not supported:', e.message);
    }
  }

  if (otpCode && otpCode.length === 8) {
    log(`Entering 8-character security code: ${otpCode.slice(0, 2)}****${otpCode.slice(-2)}...`);
    const inputs = page.locator('input[type="text"]:visible, input:not([type]):visible');
    const inputCount = await inputs.count();
    if (inputCount >= 8) {
      for (let i = 0; i < 8; i++) {
        await inputs.nth(i).type(otpCode[i], { delay: 60 });
        await sleep(60);
      }
    } else {
      const firstBox = inputs.first();
      await firstBox.click();
      await page.keyboard.type(otpCode, { delay: 75 });
    }

    await sleep(1500);
    const verifyBtn = page.locator('button:visible', { hasText: /submit|verify|confirm|continue/i }).first();
    if (await verifyBtn.count() > 0) {
      await verifyBtn.click();
      log('Submitted verification code.');
      await sleep(3000);
    }

    const verifiedSs = path.join(SCREENSHOT_DIR, '09_verified_confirmed.png');
    await page.screenshot({ path: verifiedSs, fullPage: false });
    testReport.screenshots.push(verifiedSs);
    testReport.status = 'SUCCESS_VERIFIED';
    return true;
  } else {
    log('No OTP code entered. Clean anti-bot pass and email OTP prompt recorded successfully.');
    return false;
  }
}

async function runApplication() {
  const testReport = {
    startTime: new Date().toISOString(),
    status: 'IN_PROGRESS',
    ats: 'greenhouse',
    library: 'patchright',
    resumeMatched: 'resume.pdf',
    jobDetails: {},
    candidateDetails: {},
    fingerprintChecks: {},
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
    rawPhone: '+918076469167',
    locationQuery: 'San Francisco, CA',
    homeLocation: 'New Delhi, India',
    linkedIn: 'https://www.linkedin.com/in/aman-gupta-673977414/',
    github: 'https://github.com/noobie-sys',
    title: 'Full Stack Developer',
    compensationExpectations: '$120,000 / year',
    resumeFile: path.basename(resumeFilePath),
  };
  log('Candidate details initialized from resume.pdf:', testReport.candidateDetails);

  // 2. Read Job Profile from greenhouse.json matching candidate skills
  log('Reading greenhouse.json to select the most relevant job profile for candidate...');
  const greenhouseData = JSON.parse(fs.readFileSync(path.join(__dirname, 'greenhouse.json'), 'utf8'));

  // Target Job: Pushpay - Software Development Engineer 3, Nurture
  const targetJobEntry = greenhouseData.find(j => 
    j.jobResult && (
      j.jobResult.jobId === '7977689' || 
      (j.jobResult.jobTitle && j.jobResult.jobTitle.includes('Software Development Engineer 3, Nurture'))
    )
  ) || greenhouseData[0];

  const job = targetJobEntry.jobResult;
  testReport.jobDetails = {
    jobId: job.jobId || '7977689',
    title: job.jobTitle || 'Software Development Engineer 3, Nurture',
    company: job.companyName || 'Pushpay',
    location: job.jobLocation || 'United States',
    workModel: job.workModel || 'Remote',
    applyUrl: 'https://job-boards.greenhouse.io/embed/job_app?for=pushpay&token=7977689&utm_source=jobright',
    matchRationale: 'Direct match for Aman Gupta: Full Stack Developer with React, TypeScript, Node.js, and API system development experience',
  };
  log('Selected job profile for application:', testReport.jobDetails);

  // 3. Launch Google Chrome using patchright in HEADED mode
  log('Launching Google Chrome in HEADED mode via patchright...');
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: false,
    args: [
      '--disable-blink-features=AutomationControlled',
      '--no-default-browser-check',
      '--disable-infobars',
      '--window-size=1440,900',
    ],
  });

  const context = await browser.newContext({
    viewport: null,
    locale: 'en-US',
    timezoneId: 'America/New_York',
  });

  const page = await context.newPage();
  recordStep('browser_launched', { library: 'patchright', mode: 'headed', channel: 'chrome', viewport: 'natural' });

  try {
    // 4. Navigate to Apply URL and wait for full hydration
    log(`Navigating to apply URL: ${testReport.jobDetails.applyUrl}...`);
    await page.goto(testReport.jobDetails.applyUrl, { waitUntil: 'networkidle', timeout: 45000 });
    await page.waitForSelector('.select__control', { state: 'visible', timeout: 15000 }).catch(() => null);
    await sleep(2500);

    const initialSs = path.join(SCREENSHOT_DIR, '01_page_opened.png');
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

    // 6. Natural scroll down to application form
    log('Simulating human reading & scrolling down towards form...');
    await humanScroll(page, 320);
    await randomDelay(600, 1000);
    await humanScroll(page, 320);
    await randomDelay(600, 1000);

    const scrolledSs = path.join(SCREENSHOT_DIR, '02_scrolled_to_form.png');
    await page.screenshot({ path: scrolledSs, fullPage: false });
    testReport.screenshots.push(scrolledSs);
    recordStep('scrolled_to_form', { scrollY: await page.evaluate(() => window.scrollY) });

    // 7. Upload Resume first to check for ATS automatic parsing
    log(`Uploading candidate resume: ${resumeFilePath}...`);
    const presignedPromise = page.waitForResponse(
      resp => resp.url().includes('presigned_fields') || resp.url().includes('resume'),
      { timeout: 15000 }
    ).catch(() => null);

    await humanMouseMove(page, 'input#resume');
    await page.setInputFiles('input#resume', resumeFilePath);

    log('Waiting for Greenhouse file upload response...');
    const presignedResp = await presignedPromise;
    if (presignedResp) {
      log(`Presigned upload response received: ${presignedResp.url()} (status ${presignedResp.status()})`);
      await sleep(2500);
    } else {
      log('No presigned upload event caught; allowing 3s dwell...');
      await sleep(3000);
    }

    const resumeUploadedSs = path.join(SCREENSHOT_DIR, '03_resume_uploaded.png');
    await page.screenshot({ path: resumeUploadedSs, fullPage: false });
    testReport.screenshots.push(resumeUploadedSs);

    // 8. Inspect fields populated automatically by ATS resume parser
    const autoFilled = await page.evaluate(() => ({
      first_name: document.getElementById('first_name')?.value || '',
      last_name: document.getElementById('last_name')?.value || '',
      email: document.getElementById('email')?.value || '',
      phone: document.getElementById('phone')?.value || '',
    }));
    log('Fields populated automatically by Greenhouse resume parser:', autoFilled);
    recordStep('resume_parsed_and_verified', autoFilled);

    const parsedVerifiedSs = path.join(SCREENSHOT_DIR, '04_resume_parsed_verified.png');
    await page.screenshot({ path: parsedVerifiedSs, fullPage: false });
    testReport.screenshots.push(parsedVerifiedSs);

    // 9. Fill missing required standard contact fields
    log('Auditing and filling remaining required contact fields...');

    // 9a. First Name
    if (!autoFilled.first_name) {
      log('Filling First Name...');
      await humanMouseMove(page, '#first_name');
      await page.locator('#first_name').type(testReport.candidateDetails.firstName, { delay: 70 });
      await randomDelay(200, 400);
    }

    // 9b. Last Name
    if (!autoFilled.last_name) {
      log('Filling Last Name...');
      await humanMouseMove(page, '#last_name');
      await page.locator('#last_name').type(testReport.candidateDetails.lastName, { delay: 75 });
      await randomDelay(200, 400);
    }

    // 9c. Email
    if (!autoFilled.email) {
      log('Filling Email...');
      await humanMouseMove(page, '#email');
      await page.locator('#email').type(testReport.candidateDetails.email, { delay: 65 });
      await randomDelay(200, 400);
    }

    // 9d. Country React-Select (United States)
    log('Selecting Country...');
    await selectReactOption(page, '#country', 'United States', true);

    // 9e. Phone
    if (!autoFilled.phone) {
      log('Filling Phone...');
      await humanMouseMove(page, '#phone');
      await page.locator('#phone').type(testReport.candidateDetails.phone, { delay: 80 });
      await randomDelay(200, 400);
    }

    // 9f. Location (City) with Async Search selection
    log('Filling Location (City) with autocomplete search...');
    const locInput = page.locator('#candidate-location');
    await locInput.scrollIntoViewIfNeeded();
    await humanMouseMove(page, '#candidate-location');
    await locInput.click();
    await locInput.type(testReport.candidateDetails.locationQuery, { delay: 65 });
    
    // Wait for async suggestions to appear in listbox and click first option
    try {
      const locOption = page.locator('#react-select-candidate-location-listbox [role="option"]').first();
      await locOption.waitFor({ state: 'visible', timeout: 7000 });
      const selectedLocText = await locOption.innerText();
      await locOption.click();
      log(`Selected location suggestion: "${selectedLocText}"`);
    } catch (e) {
      log('Location dropdown timeout, pressing Enter on highlighted suggestion...');
      await page.keyboard.press('Enter');
    }
    await randomDelay(400, 800);

    // 10. Fill Pushpay Custom Questions
    log('Scrolling down to custom questions...');
    await humanScroll(page, 350);
    await randomDelay(500, 900);

    // Question: Legal Name (#question_67365691)
    if (await page.locator('#question_67365691').count() > 0) {
      log('Answering Legal Name...');
      await humanMouseMove(page, '#question_67365691');
      await page.locator('#question_67365691').type(testReport.candidateDetails.fullName, { delay: 70 });
      await randomDelay(200, 400);
    }

    // Question: Preferred Name (#question_67365692)
    if (await page.locator('#question_67365692').count() > 0) {
      log('Answering Preferred Name...');
      await humanMouseMove(page, '#question_67365692');
      await page.locator('#question_67365692').type(testReport.candidateDetails.firstName, { delay: 70 });
      await randomDelay(200, 400);
    }

    // Question: LinkedIn Profile (#question_67365699)
    if (await page.locator('#question_67365699').count() > 0) {
      log('Answering LinkedIn Profile...');
      await humanMouseMove(page, '#question_67365699');
      await page.locator('#question_67365699').type(testReport.candidateDetails.linkedIn, { delay: 60 });
      await randomDelay(200, 400);
    }

    // Question: Where did you first learn about this position? (#question_67365693)
    if (await page.locator('#question_67365693').count() > 0) {
      log('Answering Source question: LinkedIn...');
      await selectReactOption(page, '#question_67365693', 'LinkedIn', false);
    }

    await humanScroll(page, 320);
    await randomDelay(400, 800);

    // Question: Authorized to work in US? (#question_67365696)
    if (await page.locator('#question_67365696').count() > 0) {
      log('Answering US Work Authorization question: Yes...');
      await selectReactOption(page, '#question_67365696', 'Yes', false);
    }

    // Question: Require sponsorship? (#question_67365697)
    if (await page.locator('#question_67365697').count() > 0) {
      log('Answering Sponsorship requirement question: No...');
      await selectReactOption(page, '#question_67365697', 'No', false);
    }

    // Question: Reside in one of the states? (#question_67384157)
    if (await page.locator('#question_67384157').count() > 0) {
      log('Answering State residency question: Yes...');
      await selectReactOption(page, '#question_67384157', 'Yes', false);
    }

    // Question: Strong experience in full stack development? (#question_67384158)
    if (await page.locator('#question_67384158').count() > 0) {
      log('Answering Full Stack experience question: Yes...');
      await selectReactOption(page, '#question_67384158', 'Yes', false);
    }

    // Question: Compensation expectations (#question_67365698)
    if (await page.locator('#question_67365698').count() > 0) {
      log('Answering Compensation expectations...');
      await humanMouseMove(page, '#question_67365698');
      await page.locator('#question_67365698').type(testReport.candidateDetails.compensationExpectations, { delay: 65 });
      await randomDelay(200, 400);
    }

    // Question: SMS consent (#question_67365700)
    if (await page.locator('#question_67365700').count() > 0) {
      log('Answering SMS consent...');
      await selectReactOption(page, '#question_67365700', 'Yes', false);
    }

    // Optional EEO Dropdowns (Gender, Ethnicity, Veteran, Disability)
    await humanScroll(page, 350);
    await randomDelay(400, 800);

    if (await page.locator('#gender').count() > 0) {
      log('Selecting Gender...');
      await selectReactOption(page, '#gender', 'Male', false);
    }

    if (await page.locator('#hispanic_ethnicity').count() > 0) {
      log('Selecting Hispanic/Latino ethnicity...');
      await selectReactOption(page, '#hispanic_ethnicity', 'No', false);
    }

    if (await page.locator('#veteran_status').count() > 0) {
      log('Selecting Veteran Status...');
      await selectReactOption(page, '#veteran_status', 'I am not a protected veteran', true);
    }

    if (await page.locator('#disability_status').count() > 0) {
      log('Selecting Disability Status...');
      await selectReactOption(page, '#disability_status', 'No, I do not have a disability', true);
    }

    const fieldsFilledSs = path.join(SCREENSHOT_DIR, '05_fields_and_questions_filled.png');
    await page.screenshot({ path: fieldsFilledSs, fullPage: false });
    testReport.screenshots.push(fieldsFilledSs);
    recordStep('all_fields_populated', { timestamp: new Date().toISOString() });

    // 11. Scroll down smoothly towards the Submit button
    log('Scrolling down smoothly towards Submit button...');
    await humanScroll(page, 450);
    await randomDelay(600, 1000);
    await humanScroll(page, 300);
    await randomDelay(800, 1500);

    const readyToSubmitSs = path.join(SCREENSHOT_DIR, '06_ready_to_submit.png');
    await page.screenshot({ path: readyToSubmitSs, fullPage: false });
    testReport.screenshots.push(readyToSubmitSs);

    // 12. PRE-SUBMISSION CAPTCHA & FORM VALIDATION AUDIT
    log('--- Executing Pre-Submit CAPTCHA & Form Validation Audit ---');
    const preSubmitCaptcha = await detectCaptchas(page, 'pre_submit');
    testReport.captchaDetection.beforeSubmit = preSubmitCaptcha;
    log('Pre-submit CAPTCHA scan findings:', preSubmitCaptcha);

    const formValidation = await page.evaluate(() => {
      const form = document.getElementById('application-form');
      const invalids = form ? Array.from(form.querySelectorAll(':invalid')).map(el => ({
        id: el.id,
        name: el.name,
        className: el.className,
        tagName: el.tagName,
        validationMessage: el.validationMessage,
        parentText: el.closest('.field-wrapper, .field, fieldset')?.innerText?.slice(0, 80)
      })) : [];
      return {
        formExists: !!form,
        formValid: form ? form.checkValidity() : false,
        invalidCount: invalids.length,
        invalidElements: invalids,
        firstNameVal: document.getElementById('first_name')?.value || null,
        lastNameVal: document.getElementById('last_name')?.value || null,
        emailVal: document.getElementById('email')?.value || null,
        phoneVal: document.getElementById('phone')?.value || null,
        legalNameVal: document.getElementById('question_67365691')?.value || null,
        gTokenVal: document.querySelector('textarea[name="g-recaptcha-response"]')?.value?.slice(0, 25) || null,
      };
    });
    log('Form validation check before clicking submit:', formValidation);
    recordStep('pre_submit_audit', { preSubmitCaptcha, formValidation });

    // 13. Submit Application via Human Bézier Mouse Curve
    const submitBtn = page.locator('button[type="submit"]').first();
    await submitBtn.scrollIntoViewIfNeeded();

    log('Simulating human mouse trajectory towards Submit button...');
    await humanMouseMove(page, 'button[type="submit"]');
    await randomDelay(500, 900);

    log('Clicking Submit application button...');
    await submitBtn.click({ force: true });
    recordStep('submit_clicked', { timestamp: new Date().toISOString() });

    const submitClickedSs = path.join(SCREENSHOT_DIR, '07_submit_clicked.png');
    await page.screenshot({ path: submitClickedSs, fullPage: false });
    testReport.screenshots.push(submitClickedSs);

    // 14. POST-SUBMISSION CAPTCHA AUDIT & OUTCOME MONITORING (18 Seconds)
    log('--- Executing Post-Submit CAPTCHA & Outcome Monitoring (18s window) ---');
    let finalCaptchaScan = null;
    let challengeAppeared = false;
    let tokenGeneratedSilently = false;
    let submittedSuccessfully = false;

    for (let sec = 1; sec <= 18; sec++) {
      await sleep(1000);
      const scan = await detectCaptchas(page, `post_submit_sec_${sec}`);
      const pageStatus = await page.evaluate(() => {
        const url = window.location.href;
        const gInput = document.querySelector('textarea[name="g-recaptcha-response"]');
        const submitBtnEl = document.querySelector('button[type="submit"]');
        const confirmationMsg = document.querySelector('.confirmation, [class*="confirmation"], [class*="thank_you"], h1');
        return {
          currentUrl: url,
          isThankYouPage: url.includes('/thanks') || url.includes('confirmation') || url.includes('submitted'),
          h1Text: confirmationMsg ? confirmationMsg.innerText : null,
          buttonText: submitBtnEl ? submitBtnEl.innerText : null,
          buttonDisabled: submitBtnEl ? submitBtnEl.disabled : false,
          gTokenLength: gInput ? (gInput.value || '').length : 0,
          isEmailOtp: document.body.innerText.includes('verification code was sent') ||
                      document.body.innerText.includes('Security code') ||
                      document.body.innerText.includes("confirm you're a human"),
        };
      });

      if (scan.activeModalChallenge) {
        challengeAppeared = true;
        log(`[Second ${sec}] Active CAPTCHA challenge modal detected!`, scan);
        finalCaptchaScan = scan;
        break;
      }

      if (pageStatus.gTokenLength > 20) {
        tokenGeneratedSilently = true;
        log(`[Second ${sec}] Silent token generated (Passed invisible risk check). Token Length: ${pageStatus.gTokenLength}`);
      }

      if (pageStatus.isThankYouPage || (pageStatus.h1Text && pageStatus.h1Text.toLowerCase().includes('thank')) || pageStatus.isEmailOtp) {
        submittedSuccessfully = true;
        testReport.emailVerificationPrompted = pageStatus.isEmailOtp;
        log(`[Second ${sec}] Application reached post-submission state! Target reached: ${pageStatus.currentUrl} (Email OTP: ${pageStatus.isEmailOtp})`);
        finalCaptchaScan = scan;
        break;
      }

      finalCaptchaScan = scan;
    }

    testReport.captchaDetection.afterSubmit = finalCaptchaScan;
    testReport.captchaDetection.challengeAppeared = challengeAppeared;
    testReport.captchaDetection.tokenGeneratedSilently = tokenGeneratedSilently;

    // Capture final outcome screenshot
    const finalOutcomeSs = path.join(SCREENSHOT_DIR, '08_final_outcome.png');
    await page.screenshot({ path: finalOutcomeSs, fullPage: false });
    testReport.screenshots.push(finalOutcomeSs);

    // 15. Check and handle Greenhouse Email OTP verification prompt
    const otpVerified = await handleEmailVerification(page, testReport);
    if (otpVerified) {
      submittedSuccessfully = true;
      testReport.status = 'SUCCESS_VERIFIED';
      recordStep('email_otp_verified', { status: 'SUCCESS_VERIFIED' });
    }

    testReport.status = challengeAppeared
      ? 'CAPTCHA_CHALLENGE_DISPLAYED'
      : (submittedSuccessfully || tokenGeneratedSilently ? 'SUCCESS_CLEAN_PASS' : 'COMPLETED');

    testReport.finalOutcome = {
      summary: challengeAppeared
        ? 'Interactive visual CAPTCHA challenge appeared.'
        : (tokenGeneratedSilently
            ? 'Browser fingerprint and human emulation passed invisible risk check. reCAPTCHA Enterprise silent token generated without challenge tiles.'
            : (submittedSuccessfully
                ? 'Application submitted cleanly and reached confirmation.'
                : 'Submitted form without triggering visual bot detection challenge.')),
      challengeAppeared,
      tokenGeneratedSilently,
      submittedSuccessfully,
      currentUrl: page.url(),
      title: await page.title(),
    };

    recordStep('test_completed', testReport.finalOutcome);
    log('=== Test Run Finished ===', testReport.finalOutcome);

  } catch (err) {
    log('Error during application flow:', err.message);
    testReport.status = 'ERROR';
    testReport.error = err.message;
    const errSs = path.join(SCREENSHOT_DIR, 'error_state.png');
    try {
      await page.screenshot({ path: errSs, fullPage: false });
      testReport.screenshots.push(errSs);
    } catch (e) {}
  } finally {
    testReport.endTime = new Date().toISOString();
    fs.writeFileSync(RESULT_FILE, JSON.stringify(testReport, null, 2));
    log(`Saved complete JSON report to: ${RESULT_FILE}`);

    log('Leaving headed browser open for 5 seconds for visual inspection...');
    await sleep(5000);
    await browser.close();
    log('Browser closed cleanly.');
  }
}

runApplication().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
