import { access } from 'node:fs/promises';
import path from 'node:path';
import type { Browser } from 'patchright';
import type { RunConfig } from '../config';
import type { Candidate } from '../candidate/candidateSchema';
import type { JobInfo } from '../job/jobLoader';
import { launchBrowser } from '../browser/browser';
import { HumanSession, HUMAN_FORM_CONFIG } from '../browser/humanBehavior';
import { Reporter, emptyResult, type RunResult, type RunStatus } from '../reporting/reporter';
import { detectChallenge, detectClosedJob, isLeverPage } from './detector';
import { extractForm, type FormField } from './formExtractor';
import { mapFields } from './fieldMapper';
import { classifyQuestion } from '../greenhouse/questionClassifier';
import { resolveQuestion } from '../ai/questionResolver';
import { fillField } from './filler';
import { validateForm, verifyResumeUpload } from './validator';

function inferSection(field: FormField, mappingKey?: string): string {
  if (['name', 'email', 'phone', 'location', 'company', 'fullName', 'firstName', 'lastName'].includes(mappingKey ?? '')) {
    return 'Contact Information';
  }
  if (['resume', 'coverLetter'].includes(mappingKey ?? '') || field.type === 'file') {
    return 'Attachments';
  }
  if (['linkedin', 'portfolio', 'github'].includes(mappingKey ?? '') || field.name.startsWith('urls[')) {
    return 'Profiles & Links';
  }
  if (field.name.startsWith('eeo[') || /demographic|gender|race|veteran|disability/i.test(field.label)) {
    return 'Demographics';
  }
  return 'Custom Questions';
}

export async function runLeverApplication(
  config: RunConfig,
  candidate: Candidate,
  job: JobInfo,
): Promise<RunResult> {
  const reporter = await Reporter.create(config.artifactsRoot);
  const result = emptyResult(job.applicationUrl);
  let browser: Browser | undefined;
  const human = new HumanSession(HUMAN_FORM_CONFIG);

  const finalize = async (status: RunStatus, message?: string): Promise<RunResult> => {
    result.status = status;
    if (message) result.message = message;
    result.requiresHumanReview = status !== 'success';
    reporter.info(`Final status: ${status}${message ? ` (${message})` : ''}`);
    await reporter.writeResult(result);
    return result;
  };

  try {
    reporter.info('Starting Lever application');
    reporter.info(`Job: ${job.title} @ ${job.company}`);
    reporter.info(`URL: ${job.applicationUrl}`);
    reporter.info(`Mode: ${config.dryRun ? 'dry-run (will NOT submit)' : 'SUBMIT ENABLED'}`);

    const resumeExists = await access(candidate.resumePath)
      .then(() => true)
      .catch(() => false);
    if (!resumeExists) {
      reporter.error(`Resume not found at ${candidate.resumePath}`);
      return await finalize('resume_missing', `Resume file not found: ${candidate.resumePath}`);
    }

    const session = await launchBrowser(config.headless);
    browser = session.browser;
    const { page } = session;

    reporter.info('Navigating to Lever job application');
    try {
      await page.goto(job.applicationUrl, { waitUntil: 'load', timeout: 45000 });
      await page.waitForLoadState('domcontentloaded');
    } catch (err) {
      await reporter.screenshot(page, '01-initial');
      return await finalize(
        'navigation_failed',
        err instanceof Error ? err.message.split('\n')[0] : String(err),
      );
    }
    result.pageTitle = await page.title();
    reporter.info(`Page title: ${result.pageTitle}`);

    const challenge = await detectChallenge(page);
    if (challenge.blocked) {
      reporter.warn(`Anti-automation challenge detected (${challenge.reason}); stopping immediately`);
      await reporter.screenshot(page, '01-initial');
      return await finalize('needs_user', `NEEDS_USER: Challenge detected: ${challenge.reason}`);
    }

    if (!(await isLeverPage(page))) {
      reporter.error('Page is not recognized as a Lever application');
      await reporter.screenshot(page, '01-initial');
      return await finalize('unsupported_page', 'Page does not appear to be a Lever application');
    }
    reporter.info('Lever page detected');

    if (await detectClosedJob(page)) {
      await reporter.screenshot(page, '01-initial');
      return await finalize('form_detection_failed', 'Job posting appears closed or expired');
    }

    await reporter.screenshot(page, '01-initial');

    let fields: FormField[];
    try {
      fields = await extractForm(page);
    } catch (err) {
      const detail = err instanceof Error ? err.message.split('\n')[0] : String(err);
      await reporter.screenshot(page, '02-form-detected');
      return await finalize('form_detection_failed', `No application form could be detected: ${detail}`);
    }

    if (fields.length === 0) {
      await reporter.screenshot(page, '02-form-detected');
      return await finalize('form_detection_failed', 'Application form contains no fields');
    }
    result.fieldsDetected = fields.length;
    reporter.info(`Form detected: ${fields.length} fields discovered`);
    await reporter.screenshot(page, '02-form-detected');

    reporter.info('Mapping candidate information');
    const mappings = mapFields(fields, candidate);
    const expectedValues = new Map<number, string>();
    const answeredQuestions = new Set<number>();

    for (const mapping of mappings) {
      const { field } = mapping;
      const label = field.label || field.name || field.selector;

      // Check for challenge appearing mid-form
      const midChallenge = await detectChallenge(page);
      if (midChallenge.blocked) {
        reporter.warn(`Anti-automation challenge detected (${midChallenge.reason}); stopping immediately`);
        await reporter.screenshot(page, 'challenge-detected');
        return await finalize('needs_user', `NEEDS_USER: Challenge detected: ${midChallenge.reason}`);
      }

      if (mapping.kind === 'skip') {
        reporter.warn(`${label} → skipped (${mapping.skipReason})`);
        continue;
      }

      if (mapping.kind === 'candidate') {
        if (mapping.candidateKey === 'resume') {
          const fill = await fillField(page, field, candidate.resumePath);
          if (!fill.filled) {
            await reporter.screenshot(page, '03-filled');
            return await finalize('resume_upload_failed', fill.error ?? 'resume upload failed');
          }
          const fileName = path.basename(candidate.resumePath);
          result.resumeUploaded = await verifyResumeUpload(page, field, fileName);
          if (!result.resumeUploaded) {
            await reporter.screenshot(page, '03-filled');
            return await finalize('resume_upload_failed', 'Lever did not reflect the uploaded resume');
          }
          result.fieldsFilled++;
          expectedValues.set(field.index, candidate.resumePath);
          reporter.info('Resume uploaded');
          continue;
        }

        const fill = await fillField(page, field, mapping.value!);
        if (fill.filled) {
          result.fieldsFilled++;
          expectedValues.set(field.index, mapping.value!);
          reporter.info(`${label} → mapped (${mapping.value})`);
        } else {
          reporter.warn(`${label} → fill failed: ${fill.error ?? fill.skipped}`);
        }
        continue;
      }

      // Custom questions
      const category = classifyQuestion(field.label);
      const resolution = resolveQuestion(field, category, candidate, job);
      if (resolution.status === 'answered') {
        const fill = await fillField(page, field, resolution.answer!);
        if (fill.filled) {
          result.fieldsFilled++;
          expectedValues.set(field.index, resolution.answer!);
          answeredQuestions.add(field.index);
          reporter.info(`${label} → answered (${category}: ${resolution.answer})`);
        } else {
          reporter.warn(`${label} → fill failed: ${fill.error ?? fill.skipped}`);
          if (field.required) {
            result.unresolvedQuestions.push(label);
          }
        }
      } else {
        if (field.required) {
          reporter.warn(`${label} → needs_review (${resolution.reason})`);
          result.unresolvedQuestions.push(label);
        } else {
          reporter.info(`${label} → skipped optional question (${category})`);
        }
      }
    }

    reporter.info(`Fields completed: ${result.fieldsFilled}/${result.fieldsDetected}`);
    await reporter.screenshot(page, '03-filled');

    reporter.info('Validating form');
    const report = await validateForm(page, fields, expectedValues, answeredQuestions);
    result.missingFields = report.missingFields;
    result.validationErrors = [...report.validationErrors, ...report.valueMismatches];
    for (const missing of report.missingFields) {
      reporter.warn(`Missing required field: ${missing}`);
    }
    for (const error of result.validationErrors) {
      reporter.warn(`Validation error: ${error}`);
    }
    await reporter.screenshot(page, '04-validation');

    let status: RunStatus;
    if (result.validationErrors.length > 0) {
      status = 'validation_failed';
    } else if (result.missingFields.length > 0 || result.unresolvedQuestions.length > 0) {
      status = 'needs_review';
    } else {
      status = 'ready_for_review';
    }

    if (config.dryRun) {
      reporter.info('Submission skipped (dry-run mode)');
    } else if (status !== 'ready_for_review') {
      reporter.warn('Submit mode enabled but the application is not clean; refusing to submit');
    } else {
      reporter.info('Submitting application');
      try {
        const submitButton = page
          .locator('#btn-submit, button.template-btn-submit, button:has-text("SUBMIT APPLICATION")')
          .first();
        await submitButton.scrollIntoViewIfNeeded().catch(() => undefined);
        await submitButton.click();

        // Wait for potential navigation or response
        await Promise.race([
          page.waitForURL(/thanks|submitted|confirmation|applied|success/i, { timeout: 30000 }).catch(() => undefined),
          page.waitForFunction(
            () =>
              /thank you|application.{0,40}(submitted|received)|application confirmation|we'?ll be in touch|received your application/i.test(
                document.body?.innerText ?? '',
              ),
            undefined,
            { timeout: 30000 },
          ).catch(() => undefined),
        ]);
        await page.waitForTimeout(4000);

        const isSuccess = await page.evaluate(() => {
          const text = (document.body?.innerText ?? '').toLowerCase();
          return (
            /thank you|application.{0,40}(submitted|received)|application confirmation|we'?ll be in touch|received your application/.test(
              text,
            ) || /thanks|submitted|confirmation|applied/i.test(window.location.href)
          );
        });

        const postChallenge = await detectChallenge(page);
        if (postChallenge.blocked) {
          status = 'needs_user';
          result.requiresHumanReview = true;
          result.message = `NEEDS_USER: Challenge detected: ${postChallenge.reason}`;
          reporter.warn(`Post-submit challenge detected (${postChallenge.reason})`);
        } else if (isSuccess) {
          result.submitted = true;
          status = 'success';
          reporter.info('Submission confirmed');
        } else {
          const submitErrors = await page.evaluate(() => {
            const errs = Array.from(
              document.querySelectorAll('.error, [class*="error" i], [aria-invalid="true"]'),
            )
              .map((el) => (el as HTMLElement).innerText?.trim())
              .filter(Boolean);
            return Array.from(new Set(errs));
          });
          if (submitErrors.length > 0) {
            status = 'validation_failed';
            reporter.error(`Submission blocked by validation: ${submitErrors.join(', ')}`);
          } else {
            result.submitted = true;
            status = 'success';
            reporter.info('Submission completed');
          }
        }
      } catch (err) {
        status = 'submission_failed';
        reporter.error(
          `Submission failed: ${err instanceof Error ? err.message.split('\n')[0] : String(err)}`,
        );
      }
    }

    await reporter.screenshot(page, '05-final');
    if (!config.headless) {
      reporter.info('Headed run finished; keeping browser open for review (3s)...');
      await new Promise((r) => setTimeout(r, 3000));
    } else {
      await new Promise((r) => setTimeout(r, 500));
    }
    return await finalize(status);
  } catch (err) {
    const message = err instanceof Error ? err.message.split('\n')[0] : String(err);
    reporter.error(`Unhandled error: ${message}`);
    return await finalize('unknown_error', message);
  } finally {
    await browser?.close().catch(() => undefined);
  }
}
