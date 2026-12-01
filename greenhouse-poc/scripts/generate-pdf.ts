import { chromium } from 'rebrowser-playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const outputPath = path.join(rootDir, 'BUSINESS_AND_TECHNICAL_BLUEPRINT.pdf');

const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>AI Automated Job Application & Talent Marketplace Blueprint</title>
  <style>
    @page {
      size: A4;
      margin: 18mm 16mm 18mm 16mm;
      @bottom-right {
        content: counter(page);
      }
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #1e293b;
      line-height: 1.55;
      font-size: 13px;
      margin: 0;
      padding: 0;
    }
    h1 {
      font-size: 24px;
      font-weight: 800;
      color: #0f172a;
      border-bottom: 3px solid #3b82f6;
      padding-bottom: 8px;
      margin-top: 0;
      margin-bottom: 6px;
    }
    .subtitle {
      font-size: 14px;
      font-weight: 600;
      color: #64748b;
      margin-bottom: 24px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    h2 {
      font-size: 17px;
      font-weight: 700;
      color: #1e3a8a;
      border-bottom: 1.5px solid #e2e8f0;
      padding-bottom: 5px;
      margin-top: 28px;
      margin-bottom: 12px;
      page-break-after: avoid;
    }
    h3 {
      font-size: 14px;
      font-weight: 700;
      color: #334155;
      margin-top: 18px;
      margin-bottom: 8px;
      page-break-after: avoid;
    }
    p {
      margin-top: 0;
      margin-bottom: 10px;
    }
    ul, ol {
      margin-top: 0;
      margin-bottom: 12px;
      padding-left: 20px;
    }
    li {
      margin-bottom: 5px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 12px;
      margin-bottom: 16px;
      font-size: 11.5px;
      page-break-inside: avoid;
    }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 7px 10px;
      text-align: left;
    }
    th {
      background-color: #f1f5f9;
      color: #0f172a;
      font-weight: 700;
    }
    tr:nth-child(even) {
      background-color: #f8fafc;
    }
    .highlight-row {
      background-color: #eff6ff !important;
      font-weight: 600;
    }
    .callout {
      background-color: #f8fafc;
      border-left: 4px solid #3b82f6;
      padding: 10px 14px;
      margin: 14px 0;
      border-radius: 0 6px 6px 0;
      font-size: 12px;
    }
    .callout.warning {
      background-color: #fffbeb;
      border-left-color: #f59e0b;
      color: #92400e;
    }
    .callout.success {
      background-color: #f0fdf4;
      border-left-color: #22c55e;
      color: #166534;
    }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 11px;
      background-color: #f1f5f9;
      color: #0f172a;
      padding: 2px 4px;
      border-radius: 4px;
    }
    pre {
      background-color: #0f172a;
      color: #f8fafc;
      padding: 12px;
      border-radius: 6px;
      font-size: 11px;
      line-height: 1.45;
      overflow-x: auto;
      margin: 10px 0;
      page-break-inside: avoid;
    }
    .page-break {
      page-break-before: always;
    }
    .badge {
      display: inline-block;
      padding: 2px 6px;
      border-radius: 4px;
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
    }
    .badge-blue { background-color: #dbeafe; color: #1e40af; }
    .badge-green { background-color: #dcfce7; color: #15803d; }
    .badge-amber { background-color: #fef3c7; color: #b45309; }
  </style>
</head>
<body>

  <h1>AI Automated Job Application & Talent Marketplace</h1>
  <div class="subtitle">Comprehensive Technical, Architectural & Business Blueprint</div>

  <div class="callout success">
    <strong>Executive Summary:</strong> This blueprint documents the end-to-end architecture, technical evasion mechanisms, scaling calculations, pricing quotas, and business strategy for evolving an automated job application runner (Greenhouse, Workday, Lever) into a highly profitable two-sided talent marketplace.
  </div>

  <h2>1. Technical Deep Dive: Overcoming OTP & Anti-Bot Verification</h2>

  <h3>1.1 Root Causes of OTP & Challenges</h3>
  <p>Anti-bot systems (Cloudflare Turnstile, DataDome) and ATS platforms (Greenhouse, Workday) evaluate risk signals on submission. Email verification codes (OTP) and challenges trigger primarily due to:</p>
  <ul>
    <li><strong>Fresh / Disposable Browser Profiles:</strong> Unseeded browser storage without cookies or history.</li>
    <li><strong>Automation Flags:</strong> Standard Playwright exposing <code>navigator.webdriver = true</code> and software-based GPU emulation.</li>
    <li><strong>Submission Velocity:</strong> Multiple applications hitting the same employer board or IP subnet in a short window.</li>
    <li><strong>Employer Policy:</strong> Specific Greenhouse companies mandate "Candidate Email Verification" for all applicants to filter spam.</li>
  </ul>

  <h3>1.2 Production Architectures to Resolve OTP</h3>
  <table>
    <thead>
      <tr>
        <th>Level</th>
        <th>Approach</th>
        <th>Mechanism</th>
        <th>Best Fit</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Level 1</strong></td>
        <td><strong>Interactive CLI Hand-off</strong></td>
        <td>Worker alerts user via terminal chime, prompts via CLI <code>readline</code>, user types OTP, worker autofills and finishes submission.</td>
        <td>Local headed POC & developer debugging.</td>
      </tr>
      <tr>
        <td><strong>Level 2</strong></td>
        <td><strong>Inbound Email Webhook</strong></td>
        <td>Candidate gets alias (<code>user@apply.platform.com</code>). Inbound webhook (Postmark/Mailgun/Cloudflare) receives ATS email, parses 6-digit regex <code>/\\b\\d{6}\\b/</code>, and publishes code to Redis.</td>
        <td>Autonomous cloud runner without needing personal Gmail credentials.</td>
      </tr>
      <tr>
        <td><strong>Level 3</strong></td>
        <td><strong>Gmail / Outlook OAuth</strong></td>
        <td>User connects personal email via OAuth during onboarding. Worker queries Gmail API (<code>q="from:greenhouse code"</code>) upon challenge and autofills within 2 seconds.</td>
        <td>Direct personal email automation (used by JobCopilot, Sonara).</td>
      </tr>
      <tr>
        <td><strong>Level 4</strong></td>
        <td><strong>Persistent Contexts</strong></td>
        <td>Use <code>launchPersistentContext(userDataDir)</code> or import/export <code>storageState.json</code> to maintain device-trust tokens across runs.</td>
        <td>Preventing repeat OTP triggers on the same ATS.</td>
      </tr>
    </tbody>
  </table>

  <h3>1.3 The Greenhouse API Reality</h3>
  <ul>
    <li><strong>Harvest API (<code>harvest.greenhouse.io</code>):</strong> Internal ATS management API. Rate limit is strictly <strong>50 requests per 10 seconds</strong> (or 20 req/10s for unlisted partners).</li>
    <li><strong>Job Board Ingestion API (<code>boards-api.greenhouse.io</code>):</strong> <code>POST /v1/boards/{board_token}/jobs/{id}</code> allows submitting candidate applications directly, <strong>but requires the employer's private Base64-encoded Job Board API Key</strong>. External applicants do not possess this key.</li>
    <li><strong>Web Form Tier:</strong> Must be automated via browser emulation adhering to natural human pacing.</li>
  </ul>

  <h2>2. The Anti-Bot Layer: Playwright-Extra & Stealth Internals</h2>
  <p>Standard Playwright Chromium differs significantly from real desktop Google Chrome. Anti-bot engines run fingerprinting scripts to identify discrepancies:</p>

  <table>
    <thead>
      <tr>
        <th>Fingerprint Metric</th>
        <th>Vanilla Headless Playwright</th>
        <th>Real Desktop Google Chrome</th>
        <th>Stealth Plugin Fix</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><code>navigator.webdriver</code></td>
        <td><code>true</code></td>
        <td><code>undefined</code></td>
        <td>Deletes property descriptor, forces <code>undefined</code>.</td>
      </tr>
      <tr>
        <td><code>window.chrome</code></td>
        <td>Missing or empty runtime</td>
        <td>Full object (<code>runtime, csi, app</code>)</td>
        <td>Synthesizes authentic Chrome runtime objects.</td>
      </tr>
      <tr>
        <td><strong>WebGL Renderer</strong></td>
        <td><code>Google SwiftShader</code> (CPU software)</td>
        <td><code>Apple M-Series / NVIDIA GeForce</code></td>
        <td>Spoofs unmasked WebGL vendor/renderer strings.</td>
      </tr>
      <tr>
        <td><code>navigator.plugins</code></td>
        <td>Length = 0 (empty array)</td>
        <td>Array of standard PDF plugins</td>
        <td>Mocks installed PDF reader & mime-types.</td>
      </tr>
      <tr>
        <td><strong>Permissions API</strong></td>
        <td>Throws error on notification query</td>
        <td>Returns <code>state: 'prompt'</code></td>
        <td>Normalizes permission query behavior.</td>
      </tr>
    </tbody>
  </table>

  <div class="page-break"></div>

  <h2>3. The Scale Challenge: 300 Applicants to a Single Job</h2>

  <div class="callout warning">
    <strong>The Threat Model:</strong> Submitting 300 applications simultaneously to the same job triggers Cloudflare WAF IP bans, triggers mandatory OTPs on all candidates, and alerts the employer recruiter to an automated bot attack, causing bulk candidate disqualification.
  </div>

  <h3>3.1 The Drip-Queue Pacing Architecture</h3>
  <ul>
    <li><strong>Per-Job Throttle:</strong> Limit submissions to <strong>1 application every 3 to 5 minutes per company</strong>. 300 applications are smoothly staggered over an <strong>18 to 22-hour window</strong>.</li>
    <li><strong>Match-Score Prioritization:</strong> Sort candidates by match score. Top 10% highest-matching candidates submit in Hours 0–2; lower scores stagger across subsequent hours.</li>
    <li><strong>Sticky Residential Proxies:</strong> Route each worker through a residential IP geolocated to the candidate's home city (Bright Data, Oxylabs). Never use datacenter IPs.</li>
    <li><strong>Dynamic Resume & LLM Variations:</strong> Randomize typography, margins, and LLM answer phrasing to avoid identical submissions.</li>
  </ul>

  <h2>4. Architectural Comparison: Cloud Autopilot vs. Client-Side Copilot</h2>

  <table>
    <thead>
      <tr>
        <th>Dimension</th>
        <th>Cloud Autopilot (Server-Side)</th>
        <th>Client Copilot (Chrome Extension)</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Execution Location</strong></td>
        <td>Central Cloud Servers (Docker / VMs)</td>
        <td>User's Local Machine</td>
      </tr>
      <tr>
        <td><strong>Residential Proxy Cost</strong></td>
        <td><strong>High</strong> (~$20k–$140k/mo at scale)</td>
        <td><strong>$0.00</strong> (Uses user's authentic home ISP)</td>
      </tr>
      <tr>
        <td><strong>Server Browser Compute</strong></td>
        <td><strong>High</strong> (Hundreds of headless browsers)</td>
        <td><strong>$0.00</strong> (Client CPU/RAM)</td>
      </tr>
      <tr>
        <td><strong>Anti-Bot & CAPTCHA Risk</strong></td>
        <td>Moderate to High (Requires stealth evasion)</td>
        <td><strong>Virtually Zero</strong> (Authentic user browser)</td>
      </tr>
      <tr>
        <td><strong>OTP Resolution</strong></td>
        <td>Requires OAuth or Inbound Webhook</td>
        <td>User pastes code in 1 click or autofills</td>
      </tr>
      <tr>
        <td><strong>Monthly COGS per User</strong></td>
        <td><strong>~$3.00 – $5.00 / user</strong></td>
        <td><strong>~$0.50 – $1.20 / user</strong></td>
      </tr>
      <tr>
        <td><strong>Gross Margin</strong></td>
        <td><strong>~74% – 94%</strong></td>
        <td><strong>>95%</strong></td>
      </tr>
      <tr>
        <td><strong>User Experience</strong></td>
        <td>100% passive ("Applies while you sleep")</td>
        <td>Semi-active (Requires browser open)</td>
      </tr>
    </tbody>
  </table>

  <h3>4.1 How JobCopilot & Competitors Actually Work</h3>
  <p>Despite using the name "Copilot", products like <strong>JobCopilot, Sonara, and LoopCV</strong> are built as <strong>Cloud Autopilots</strong>. They mandate Gmail OAuth during onboarding to read incoming ATS OTPs automatically and charge $60–$100/month to cover server and proxy bandwidth costs.</p>

  <h2>5. Pricing Strategy & The 50 Applications/Day Ceiling</h2>

  <h3>5.1 Why 50 Applications/Day is the Hard Maximum Cap</h3>
  <ol>
    <li><strong>ATS Anti-Spam Threshold:</strong> Candidates submitting >50 applications in 24 hours are flagged in cross-company ATS spam databases, causing automatic rejections.</li>
    <li><strong>Finite Supply of High-Match Roles:</strong> In any tech niche, there are only 20–40 new legitimate jobs posted per day. Forcing 100/day forces the engine to apply to completely irrelevant roles.</li>
    <li><strong>Browser Execution Time:</strong> At 2.5 minutes per human-paced application, 50 applications require <strong>2.5 hours of dedicated browser compute per day</strong>. 100 apps would require 5 hours/day.</li>
    <li><strong>Unit Margin Protection:</strong> 100 applications/day incurs ~$99/month in raw proxy and LLM compute, destroying subscription margins.</li>
  </ol>

  <h3>5.2 Recommended Subscription Tiers</h3>
  <table>
    <thead>
      <tr>
        <th>Tier</th>
        <th>Price</th>
        <th>Daily Cap</th>
        <th>Monthly Apps</th>
        <th>Included Features</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Starter</strong></td>
        <td>$39 / mo</td>
        <td>10 apps / day</td>
        <td>~250 / mo</td>
        <td>Greenhouse & Lever, standard AI Q&A, standard queue.</td>
      </tr>
      <tr class="highlight-row">
        <td><strong>Pro (Best Seller)</strong></td>
        <td>$69 / mo</td>
        <td>25 apps / day</td>
        <td>~600 / mo</td>
        <td>All ATSs + Workday, automated OTP webhook, tailored cover letters.</td>
      </tr>
      <tr>
        <td><strong>Power</strong></td>
        <td>$129 / mo</td>
        <td>50 apps / day</td>
        <td>~1,200 / mo</td>
        <td>All ATSs, priority queue, dedicated proxy pool, human review fallback.</td>
      </tr>
    </tbody>
  </table>

  <div class="page-break"></div>

  <h2>6. Infrastructure Sizing & Cost Modeling at Scale</h2>
  <p>Assumes blended ARPU of <strong>$66/user/mo</strong>, blended average of <strong>20 completed apps/user/day</strong>, and <strong>2 MB network payload</strong> per application (media and images blocked).</p>

  <table>
    <thead>
      <tr>
        <th>Metric</th>
        <th>1,000 Paid Users</th>
        <th>10,000 Paid Users</th>
        <th>100,000 Paid Users</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Monthly Gross Revenue</strong></td>
        <td><strong>$66,000</strong></td>
        <td><strong>$660,000</strong></td>
        <td><strong>$6,600,000</strong></td>
      </tr>
      <tr>
        <td><strong>Annual Run Rate (ARR)</strong></td>
        <td>$792,000</td>
        <td>$7,920,000</td>
        <td>$79,200,000</td>
      </tr>
      <tr>
        <td><strong>Daily Applications</strong></td>
        <td>20,000 / day</td>
        <td>200,000 / day</td>
        <td>2,000,000 / day</td>
      </tr>
      <tr>
        <td><strong>Monthly Applications</strong></td>
        <td>600,000 / mo</td>
        <td>6,000,000 / mo</td>
        <td>60,000,000 / mo</td>
      </tr>
      <tr>
        <td><strong>Concurrent Browser Workers</strong></td>
        <td>~45 workers</td>
        <td>~450 workers</td>
        <td>~4,500 workers</td>
      </tr>
      <tr>
        <td><strong>Compute Infrastructure</strong></td>
        <td>$250 / mo</td>
        <td>$2,200 / mo</td>
        <td>$20,000 / mo</td>
      </tr>
      <tr>
        <td><strong>Residential Proxy Bandwidth</strong></td>
        <td>$3,600 / mo (1.2 TB)</td>
        <td>$24,000 / mo (12 TB)</td>
        <td>$144,000 / mo (120 TB)</td>
      </tr>
      <tr>
        <td><strong>LLM Inference Costs</strong></td>
        <td>$900 / mo</td>
        <td>$9,000 / mo</td>
        <td>$48,000 / mo (Self-hosted)</td>
      </tr>
      <tr>
        <td><strong>Database, Queue & Storage</strong></td>
        <td>$250 / mo</td>
        <td>$1,950 / mo</td>
        <td>$15,000 / mo</td>
      </tr>
      <tr class="highlight-row">
        <td><strong>Total Monthly COGS</strong></td>
        <td><strong>$5,000 / mo</strong></td>
        <td><strong>$37,150 / mo</strong></td>
        <td><strong>$227,000 / mo</strong></td>
      </tr>
      <tr>
        <td><strong>COGS per User</strong></td>
        <td>$5.00 / user</td>
        <td>$3.71 / user</td>
        <td>$2.27 / user</td>
      </tr>
      <tr class="highlight-row">
        <td><strong>Net Gross Profit</strong></td>
        <td><strong>$61,000 / mo</strong></td>
        <td><strong>$622,850 / mo</strong></td>
        <td><strong>$6,373,000 / mo</strong></td>
      </tr>
      <tr>
        <td><strong>Gross Profit Margin</strong></td>
        <td><strong>92.4%</strong></td>
        <td><strong>94.4%</strong></td>
        <td><strong>96.5%</strong></td>
      </tr>
    </tbody>
  </table>

  <h2>7. Multi-ATS Extensibility Roadmap</h2>
  <p>To support all major platforms, decouple candidate resolution from platform drivers using the <code>AtsDriver</code> interface:</p>
  <ul>
    <li><strong>Lever (<code>jobs.lever.co</code>):</strong> Low complexity. Single-page, straightforward DOM, quick execution (~60–90s).</li>
    <li><strong>Ashby (<code>jobs.ashbyhq.com</code>):</strong> Medium complexity. React SPA with obfuscated class names and shadow DOM fields.</li>
    <li><strong>Workday (<code>*.myworkdayjobs.com</code>):</strong> High complexity. Requires per-company account registration, email activation link clicks, and 5-step wizard navigation (~4–6 min).</li>
    <li><strong>iCIMS & Taleo:</strong> High complexity. Nested legacy iframes requiring frame traversal and cookie persistence.</li>
  </ul>

  <h2>8. The Two-Sided Marketplace: Recruiter Job Postings ($99/Job)</h2>

  <h3>8.1 Financial Breakdown: 100 Companies × 3 Jobs @ $99</h3>
  <ul>
    <li><strong>Direct Revenue:</strong> 300 jobs × $99 = <strong>$29,700 / month</strong>.</li>
    <li><strong>Direct COGS:</strong> ~$1,050 / month (database, transactional emails, and Stripe 2.9% + 30¢ processing).</li>
    <li><strong>Gross Profit Margin:</strong> <strong>~96.5%</strong>.</li>
  </ul>

  <h3>8.2 Why Native Job Postings Cost $0 in Automation</h3>
  <p>When candidates apply to a job hosted natively on your platform, <strong>no Playwright browser, residential proxies, or OTPs are required</strong>. It executes as a direct internal database write: <code>INSERT INTO applications (...)</code>, saving substantial infrastructure costs.</p>

  <h3>8.3 The "Curated AI Shortlist" Model (Avoiding the Spam Trap)</h3>
  <div class="callout warning">
    <strong>The Trap:</strong> If a recruiter pays $99 and gets 300 auto-applied bot resumes within 10 minutes, they will feel spammed and demand a refund.
  </div>
  <p><strong>The Solution:</strong> The AI matching engine screens the entire 10,000-candidate database and curates the <strong>Top 10 to 15 highest-matching candidates</strong> directly into the recruiter's shortlist. Recruiters receive pre-screened talent instantly without sorting through 400 random applicants, while candidates bypass external ATS algorithms.</p>

</body>
</html>
`;

async function main() {
  console.log('Launching Chromium to generate PDF...');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  
  await page.setContent(htmlContent, { waitUntil: 'load' });
  await page.pdf({
    path: outputPath,
    format: 'A4',
    margin: {
      top: '16mm',
      bottom: '16mm',
      left: '14mm',
      right: '14mm'
    },
    printBackground: true
  });
  
  await browser.close();
  console.log(`PDF successfully generated at: ${outputPath}`);
}

main().catch(err => {
  console.error('Failed to generate PDF:', err);
  process.exit(1);
});
