import type { Candidate } from '../candidate/candidateSchema';
import type { FormField } from './formExtractor';

export type CandidateKey =
  | 'firstName'
  | 'lastName'
  | 'fullName'
  | 'email'
  | 'phone'
  | 'location'
  | 'company'
  | 'linkedin'
  | 'portfolio'
  | 'github'
  | 'resume'
  | 'coverLetter'
  | 'eeoGender'
  | 'eeoRace'
  | 'eeoVeteran'
  | 'eeoDisability'
  | 'eeoSignature'
  | 'eeoDate';

export interface FieldMapping {
  field: FormField;
  kind: 'candidate' | 'question' | 'skip';
  candidateKey?: CandidateKey;
  value?: string;
  skipReason?: string;
}

export function normalizeLabel(label: string): string {
  return label
    .toLowerCase()
    .replace(/\(\s*(required|optional)\s*\)/g, ' ')
    .replace(/[*:✱]/g, ' ')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatDate(date: Date): string {
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${mm}/${dd}/${yyyy}`;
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
    case 'company':
      return candidate.experience?.[0]?.company ?? '';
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
    case 'eeoGender':
      return 'Decline to self-identify';
    case 'eeoRace':
      return 'Decline to self-identify';
    case 'eeoVeteran':
      return 'Decline to self-identify';
    case 'eeoDisability':
      return 'I do not want to answer';
    case 'eeoSignature':
      return `${candidate.firstName} ${candidate.lastName}`.trim();
    case 'eeoDate':
      return formatDate(new Date());
  }
}

export function matchLeverField(field: FormField): CandidateKey | undefined {
  const name = field.name.toLowerCase();
  const label = normalizeLabel(field.label);

  if (name === 'resume' || field.type === 'file' && /resume|cv/i.test(label)) return 'resume';
  if (name === 'name' || label === 'full name' || label === 'name' || label === 'your name') return 'fullName';
  if (name === 'email' || label === 'email' || label === 'email address') return 'email';
  if (name === 'phone' || label === 'phone' || label === 'phone number') return 'phone';
  if (name === 'location' || label === 'current location' || label === 'location') return 'location';
  if (name === 'org' || label === 'current company' || label === 'company') return 'company';
  if (name.includes('urls[linkedin]') || label === 'linkedin url' || label === 'linkedin') return 'linkedin';
  if (name.includes('urls[github]') || label === 'github url' || label === 'github') return 'github';
  if (name.includes('urls[portfolio]') || label === 'portfolio url' || label === 'portfolio') return 'portfolio';
  if (name.includes('urls[other]') || name.includes('urls[website]') || label === 'other website' || label === 'other url') return 'portfolio';
  if (name === 'comments' || label === 'additional information') return 'coverLetter';

  if (name === 'eeo[gender]' || label.startsWith('gender')) return 'eeoGender';
  if (name === 'eeo[race]' || label.startsWith('race')) return 'eeoRace';
  if (name === 'eeo[veteran]' || label.startsWith('veteran status')) return 'eeoVeteran';
  if (name === 'eeo[disability]' || label.startsWith('disability status')) return 'eeoDisability';
  if (name === 'eeo[disabilitysignature]' || /disability signature|signature/i.test(name)) return 'eeoSignature';
  if (name === 'eeo[disabilitysignaturedate]' || /signature date/i.test(name)) return 'eeoDate';

  return undefined;
}

export function mapFields(fields: FormField[], candidate: Candidate): FieldMapping[] {
  const mappings = fields.map((field): FieldMapping => {
    // Check if it matches a known Lever candidate field
    const key = matchLeverField(field);
    if (!key) {
      // Optional pronouns or unmapped optional fields
      if (field.name === 'pronouns' || field.label.toLowerCase().includes('pronouns')) {
        return { field, kind: 'skip', skipReason: 'candidate has no custom pronouns specified' };
      }
      // Optional URLs like Twitter that aren't mapped
      if (field.name.includes('urls[Twitter]')) {
        return { field, kind: 'skip', skipReason: 'candidate has no Twitter profile' };
      }
      return { field, kind: 'question' };
    }

    if (key === 'coverLetter') {
      return { field, kind: 'skip', candidateKey: 'coverLetter', skipReason: 'no cover letter required' };
    }

    const value = candidateValueFor(key, candidate);
    if (value === undefined || value === '') {
      if (field.required) {
        return { field, kind: 'question' };
      }
      return { field, kind: 'skip', candidateKey: key, skipReason: `candidate has no value for "${key}"` };
    }

    return { field, kind: 'candidate', candidateKey: key, value };
  });

  // Ensure resume is mapped
  const resumeMapped = mappings.some((m) => m.candidateKey === 'resume');
  if (!resumeMapped) {
    const fileField = mappings.find((m) => m.field.type === 'file');
    if (fileField) {
      fileField.kind = 'candidate';
      fileField.candidateKey = 'resume';
      fileField.value = candidate.resumePath;
    }
  }

  return mappings;
}
