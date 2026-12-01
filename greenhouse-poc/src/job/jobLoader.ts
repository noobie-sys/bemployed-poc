import { readFile } from 'node:fs/promises';

export interface JobInfo {
  title: string;
  company: string;
  location: string;
  description: string;
  applicationUrl: string;
}

interface ScrapedJobResult {
  jobTitle?: string;
  jobLocation?: string;
  jobSummary?: string;
  jdResponsibilitySummary?: string;
  coreResponsibilities?: string[];
  skillSummaries?: string[];
  applyLink?: string;
  originalUrl?: string;
}

interface ScrapedJobFile {
  jobResult?: ScrapedJobResult;
  companyResult?: { companyName?: string };
  title?: string;
  company?: string;
  location?: string;
  description?: string;
  application_url?: string;
  applicationUrl?: string;
  url?: string;
}

function parseSingleJob(raw: ScrapedJobFile): JobInfo {
  if (raw.jobResult) {
    const j = raw.jobResult;
    const applicationUrl = j.applyLink ?? j.originalUrl;
    if (!applicationUrl) {
      throw new Error('job JSON has no application URL (jobResult.applyLink / jobResult.originalUrl)');
    }
    const description = [
      j.jobSummary,
      j.jdResponsibilitySummary,
      ...(j.coreResponsibilities ?? []),
      ...(j.skillSummaries ?? []),
    ]
      .filter(Boolean)
      .join('\n');
    return {
      title: j.jobTitle ?? '',
      company: raw.companyResult?.companyName ?? '',
      location: j.jobLocation ?? '',
      description,
      applicationUrl,
    };
  }

  const applicationUrl = raw.application_url ?? raw.applicationUrl ?? raw.url;
  if (!applicationUrl) {
    throw new Error('job JSON has no application_url field');
  }
  return {
    title: raw.title ?? '',
    company: raw.company ?? '',
    location: raw.location ?? '',
    description: raw.description ?? '',
    applicationUrl,
  };
}

export async function loadJobs(filePath: string): Promise<JobInfo[]> {
  const content = await readFile(filePath, 'utf8');
  const parsed = JSON.parse(content) as ScrapedJobFile | ScrapedJobFile[];
  if (Array.isArray(parsed)) {
    return parsed.map((item) => parseSingleJob(item));
  }
  return [parseSingleJob(parsed)];
}

export async function loadJob(filePath: string, index = 0): Promise<JobInfo> {
  const jobs = await loadJobs(filePath);
  if (jobs.length === 0) {
    throw new Error(`No jobs found in ${filePath}`);
  }
  if (index < 0 || index >= jobs.length) {
    throw new Error(`Job index ${index} out of range (0 to ${jobs.length - 1}) in ${filePath}`);
  }
  return jobs[index];
}
