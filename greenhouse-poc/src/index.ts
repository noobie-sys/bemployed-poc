import { loadConfig, type RunConfig } from './config';
import { loadCandidate, type Candidate } from './candidate/candidateSchema';
import { loadJob, loadJobs, type JobInfo } from './job/jobLoader';
import { runApplication as runGreenhouseApplication } from './greenhouse/applicationRunner';
import { runLeverApplication } from './lever/applicationRunner';
import type { RunResult } from './reporting/reporter';

function isLever(url: string, jobPath: string): boolean {
  return /lever\.co/i.test(url) || /lever/i.test(jobPath);
}

async function dispatchApplication(
  config: RunConfig,
  candidate: Candidate,
  job: JobInfo,
): Promise<RunResult> {
  if (isLever(job.applicationUrl, config.jobPath)) {
    return await runLeverApplication(config, candidate, job);
  }
  return await runGreenhouseApplication(config, candidate, job);
}

async function main(): Promise<void> {
  const config = loadConfig(process.argv.slice(2));
  const candidate = await loadCandidate(config.candidatePath);

  if (config.all) {
    const jobs = await loadJobs(config.jobPath);
    console.log(`[INFO] Found ${jobs.length} jobs to apply sequentially.`);
    const results: RunResult[] = [];

    for (let i = 0; i < jobs.length; i++) {
      const job = jobs[i];
      console.log(`\n==================================================`);
      console.log(`[JOB ${i + 1}/${jobs.length}] ${job.title} @ ${job.company}`);
      console.log(`URL: ${job.applicationUrl}`);
      console.log(`==================================================\n`);

      const result = await dispatchApplication(config, candidate, job);
      results.push(result);
      console.log(JSON.stringify(result, null, 2));

      // Pause between applications per AGENTS.md
      if (i < jobs.length - 1) {
        console.log(`[INFO] Pausing 5s before next job application...`);
        await new Promise((resolve) => setTimeout(resolve, 5000));
      }
    }

    const allOk = results.every(
      (r) =>
        r.status === 'success' ||
        r.status === 'ready_for_review' ||
        r.status === 'needs_review',
    );
    process.exit(allOk ? 0 : 1);
  } else {
    const job = await loadJob(config.jobPath, config.jobIndex);
    if (config.url) job.applicationUrl = config.url;

    console.log(`[JOB ${config.jobIndex}] ${job.title} @ ${job.company}`);
    const result = await dispatchApplication(config, candidate, job);
    console.log(JSON.stringify(result, null, 2));

    const ok =
      result.status === 'success' ||
      result.status === 'ready_for_review' ||
      result.status === 'needs_review';
    process.exit(ok ? 0 : 1);
  }
}

main().catch((err) => {
  console.error(`[ERROR] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
