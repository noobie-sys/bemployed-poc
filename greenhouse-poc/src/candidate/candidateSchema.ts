import { readFile } from 'node:fs/promises';
import path from 'node:path';

export interface WorkAuthorization {
  authorized?: boolean;
  requiresSponsorship?: boolean;
}

export interface CandidateExperience {
  title: string;
  company: string;
  period: string;
  highlights?: string[];
}

export interface CandidateEducation {
  school: string;
  degree: string;
  period: string;
}

export interface Candidate {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  location: string;
  linkedin?: string;
  portfolio?: string;
  github?: string;
  resumePath: string;
  workAuthorization?: WorkAuthorization;
  summary?: string;
  skills?: string[];
  experience?: CandidateExperience[];
  education?: CandidateEducation[];
  experienceYears?: Record<string, number>;
  expectedSalary?: string;
  consents?: Record<string, boolean>;
}

const REQUIRED_FIELDS = ['firstName', 'lastName', 'email', 'phone', 'location', 'resumePath'] as const;

export async function loadCandidate(filePath: string): Promise<Candidate> {
  const raw = JSON.parse(await readFile(filePath, 'utf8')) as Record<string, unknown>;
  for (const key of REQUIRED_FIELDS) {
    if (typeof raw[key] !== 'string' || (raw[key] as string).length === 0) {
      throw new Error(`candidate file is missing required field: ${key}`);
    }
  }
  const candidate = raw as unknown as Candidate;
  candidate.resumePath = path.resolve(path.dirname(filePath), candidate.resumePath);
  return candidate;
}
