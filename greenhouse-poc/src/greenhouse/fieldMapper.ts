import type { Candidate } from '../candidate/candidateSchema';
import type { FormField } from './formExtractor';

export type CandidateKey =
  | 'firstName'
  | 'lastName'
  | 'fullName'
  | 'email'
  | 'phone'
  | 'location'
  | 'country'
  | 'linkedin'
  | 'portfolio'
  | 'github'
  | 'resume'
  | 'coverLetter';

const SYNONYMS: Record<CandidateKey, string[]> = {
  firstName: ['first name', 'given name', 'first', 'fname', 'forename'],
  lastName: ['last name', 'surname', 'family name', 'last', 'lname'],
  fullName: ['full name', 'name', 'your name'],
  email: ['email', 'e mail', 'email address', 'e-mail address'],
  phone: ['phone', 'phone number', 'mobile', 'mobile number', 'telephone', 'contact number', 'cell'],
  location: [
    'location',
    'city',
    'current location',
    'address',
    'location city',
    'where are you located',
    'where do you live',
  ],
  country: ['country'],
  linkedin: ['linkedin', 'linkedin profile', 'linkedin url', 'linkedin profile url'],
  portfolio: [
    'website',
    'portfolio',
    'personal website',
    'portfolio url',
    'website url',
    'personal site',
    'homepage',
  ],
  github: ['github', 'github profile', 'github url'],
  resume: [
    'resume',
    'cv',
    'resume cv',
    'resume/cv',
    'attach resume',
    'upload resume',
    'upload cv',
    'attach cv',
    'curriculum vitae',
  ],
  coverLetter: ['cover letter', 'coverletter', 'attach cover letter', 'upload cover letter'],
};

export function normalizeLabel(label: string): string {
  return label
    .toLowerCase()
    .replace(/\(\s*(required|optional)\s*\)/g, ' ')
    .replace(/[*:]/g, ' ')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchCandidateKey(label: string): CandidateKey | undefined {
  const norm = normalizeLabel(label);
  if (!norm) return undefined;
  const entries = Object.entries(SYNONYMS) as [CandidateKey, string[]][];
  for (const [key, synonyms] of entries) {
    if (synonyms.includes(norm)) return key;
  }
  for (const [key, synonyms] of entries) {
    for (const synonym of synonyms) {
      if (synonym.length < 4) continue;
      const re = new RegExp(`\\b${synonym.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
      if (re.test(norm)) return key;
    }
  }
  return undefined;
}

export function candidateValueFor(key: CandidateKey, candidate: Candidate): string | undefined {
  switch (key) {
    case 'firstName':
      return candidate.firstName;
    case 'lastName':
      return candidate.lastName;
    case 'fullName':
      return `${candidate.firstName} ${candidate.lastName}`.trim();
    case 'email':
      return candidate.email;
    case 'phone':
      return candidate.phone;
    case 'location':
      return candidate.location;
    case 'country':
      return candidate.location.split(',').pop()?.trim();
    case 'linkedin':
      return candidate.linkedin;
    case 'portfolio':
      return candidate.portfolio;
    case 'github':
      return candidate.github;
    case 'resume':
      return candidate.resumePath;
    case 'coverLetter':
      return undefined;
  }
}

export interface FieldMapping {
  field: FormField;
  kind: 'candidate' | 'question' | 'skip';
  candidateKey?: CandidateKey;
  value?: string;
  skipReason?: string;
}

export function mapFields(fields: FormField[], candidate: Candidate): FieldMapping[] {
  const mappings = fields.map((field): FieldMapping => {
    const key = matchCandidateKey(field.label || field.name);
    if (!key) return { field, kind: 'question' };
    if ((key === 'resume' || key === 'coverLetter') && field.type !== 'file') {
      return { field, kind: 'question' };
    }
    const value = candidateValueFor(key, candidate);
    if (value === undefined || value === '') {
      return {
        field,
        kind: 'skip',
        candidateKey: key,
        skipReason: `candidate has no value for "${key}"`,
      };
    }
    return { field, kind: 'candidate', candidateKey: key, value };
  });

  const resumeMapped = mappings.some((m) => m.candidateKey === 'resume');
  if (!resumeMapped) {
    const fileMappings = mappings.filter((m) => m.field.type === 'file' && m.kind === 'question');
    const target =
      fileMappings.find((m) => m.field.required) ?? fileMappings[0];
    if (target) {
      target.kind = 'candidate';
      target.candidateKey = 'resume';
      target.value = candidate.resumePath;
    }
  }

  const coverLetterMapped = mappings.some((m) => m.candidateKey === 'coverLetter');
  if (!coverLetterMapped) {
    const remainingFileMappings = mappings.filter(
      (m) => m.field.type === 'file' && m.kind === 'question',
    );
    const coverTarget = remainingFileMappings[0];
    if (coverTarget) {
      coverTarget.kind = 'candidate';
      coverTarget.candidateKey = 'coverLetter';
      coverTarget.value = undefined;
    }
  }

  return mappings;
}
