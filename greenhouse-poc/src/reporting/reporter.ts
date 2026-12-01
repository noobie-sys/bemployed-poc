import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Page } from 'patchright';

export type RunStatus =
  | 'success'
  | 'ready_for_review'
  | 'needs_review'
  | 'needs_user'
  | 'navigation_failed'
  | 'unsupported_page'
  | 'form_detection_failed'
  | 'field_mapping_failed'
  | 'resume_missing'
  | 'resume_upload_failed'
  | 'validation_failed'
  | 'blocked_by_challenge'
  | 'submission_failed'
  | 'unknown_error';

export interface RunResult {
  status: RunStatus;
  message?: string;
  jobUrl: string;
  pageTitle?: string;
  fieldsDetected: number;
  fieldsFilled: number;
  missingFields: string[];
  unresolvedQuestions: string[];
  validationErrors: string[];
  resumeUploaded: boolean;
  submitted: boolean;
  requiresHumanReview: boolean;
  screenshots: string[];
  timestamp: string;
}

export function emptyResult(jobUrl: string): RunResult {
  return {
    status: 'unknown_error',
    jobUrl,
    fieldsDetected: 0,
    fieldsFilled: 0,
    missingFields: [],
    unresolvedQuestions: [],
    validationErrors: [],
    resumeUploaded: false,
    submitted: false,
    requiresHumanReview: true,
    screenshots: [],
    timestamp: new Date().toISOString(),
  };
}

export class Reporter {
  readonly runDir: string;
  readonly screenshots: string[] = [];
  private readonly lines: string[] = [];

  private constructor(runDir: string) {
    this.runDir = runDir;
  }

  static async create(root: string): Promise<Reporter> {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const runDir = path.join(root, `run-${stamp}`);
    await mkdir(runDir, { recursive: true });
    return new Reporter(runDir);
  }

  info(message: string): void {
    this.log('INFO', message);
  }

  warn(message: string): void {
    this.log('WARN', message);
  }

  error(message: string): void {
    this.log('ERROR', message);
  }

  private log(level: string, message: string): void {
    const line = `[${level}] ${message}`;
    this.lines.push(`${new Date().toISOString()} ${line}`);
    console.log(line);
  }

  async screenshot(page: Page, name: string): Promise<string | undefined> {
    try {
      const file = `${name}.png`;
      await page.screenshot({ path: path.join(this.runDir, file), fullPage: true });
      this.screenshots.push(file);
      this.info(`Screenshot saved: ${file}`);
      return file;
    } catch (err) {
      this.warn(`Screenshot "${name}" failed: ${err instanceof Error ? err.message : String(err)}`);
      return undefined;
    }
  }

  async writeResult(result: RunResult): Promise<void> {
    result.screenshots = this.screenshots;
    result.timestamp = new Date().toISOString();
    await writeFile(path.join(this.runDir, 'result.json'), JSON.stringify(result, null, 2));
    await writeFile(path.join(this.runDir, 'log.txt'), this.lines.join('\n') + '\n');
    this.info(`Result written to ${path.join(this.runDir, 'result.json')}`);
  }
}
