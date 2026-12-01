import type { Candidate } from '../candidate/candidateSchema';
import type { JobInfo } from '../job/jobLoader';
import type { FieldOption, FormField } from '../greenhouse/formExtractor';
import type { QuestionCategory } from '../greenhouse/questionClassifier';

export interface Resolution {
  status: 'answered' | 'needs_review';
  category: QuestionCategory;
  answer?: string;
  reason?: string;
}

function review(category: QuestionCategory, reason: string): Resolution {
  return { status: 'needs_review', category, reason };
}

function answered(category: QuestionCategory, answer: string): Resolution {
  return { status: 'answered', category, answer };
}

function findOption(options: FieldOption[], desired: boolean): FieldOption | undefined {
  const yes = /^(yes|y|true)\b|\byes\b/i;
  const no = /^(no|n|false)\b|\bno\b/i;
  return options.find((o) => (desired ? yes.test(o.label) || yes.test(o.value) : no.test(o.label) || no.test(o.value)));
}

function booleanAnswer(
  field: FormField,
  category: QuestionCategory,
  value: boolean | undefined,
  missingReason?: string,
): Resolution {
  if (value === undefined) {
    return review(category, missingReason ?? 'answer not provided in candidate.json');
  }
  if (field.type === 'select' || field.type === 'radio') {
    const option = findOption(field.options, value);
    if (!option) return review(category, `no yes/no option found on "${field.label}"`);
    return answered(category, option.label);
  }
  if (field.type === 'checkbox') return answered(category, String(value));
  return answered(category, value ? 'Yes' : 'No');
}

function extractSkill(
  label: string,
  candidate: Candidate,
  extraHaystack?: string,
): { key: string; years?: number } | undefined {
  // Build a combined search string from label + any extra field identifiers (name, value)
  const combined = [label, extraHaystack].filter(Boolean).join(' ').toLowerCase();
  const yearsEntries = Object.entries(candidate.experienceYears ?? {}).filter(
    ([key]) => key !== 'general',
  );
  for (const [key, years] of yearsEntries) {
    if (combined.includes(key.toLowerCase())) return { key, years };
  }
  for (const skill of candidate.skills ?? []) {
    const normalized = skill.toLowerCase().replace(/[^a-z0-9.+#]/g, '');
    if (normalized && combined.includes(normalized)) return { key: skill };
  }
  return undefined;
}

function motivationText(candidate: Candidate, job: JobInfo): string {
  const skills = (candidate.skills ?? []).slice(0, 6).join(', ');
  const summary = candidate.summary ?? '';
  return `${summary} I work primarily with ${skills}. I am interested in the ${job.title} role at ${job.company} because it aligns with my experience building and shipping applications end to end, and I am looking to apply these technical strengths to help build efficient and scalable systems.`;
}

function coverLetterText(candidate: Candidate, job: JobInfo, field?: FormField): string {
  const skills = (candidate.skills ?? []).slice(0, 6).join(', ');
  const current = candidate.experience?.[0];
  const currentLine = current
    ? `I currently work as a ${current.title} at ${current.company}, where ${(current.highlights?.[0] ?? 'I build software').replace(/\.$/, '')}.`
    : '';
  const base = `${candidate.summary ?? ''} ${currentLine} My core skills include ${skills}. I believe my background is a strong fit for the ${job.title} position at ${job.company}.`
    .replace(/\s+/g, ' ')
    .trim();

  // If the question asks for links / portfolio / examples, append the portfolio URL
  const label = (field?.label ?? '').toLowerCase();
  if (/example|portfolio|demo|link|screenshot|application interface|complex ui/i.test(label)) {
    const portfolio = (candidate as any).portfolio ?? '';
    const github = (candidate as any).github ?? '';
    const extra = [portfolio, github].filter(Boolean).join(' | ');
    return extra ? `${base} Portfolio / examples: ${extra}` : base;
  }

  return base;
}

export function resolveQuestion(
  field: FormField,
  category: QuestionCategory,
  candidate: Candidate,
  job: JobInfo,
): Resolution {
  switch (category) {
    case 'work_authorization':
      return booleanAnswer(
        field,
        category,
        candidate.workAuthorization?.authorized,
        'work authorization status not provided in candidate.json',
      );
    case 'sponsorship':
      return booleanAnswer(
        field,
        category,
        candidate.workAuthorization?.requiresSponsorship,
        'sponsorship requirement not provided in candidate.json',
      );
    case 'salary':
      return (candidate as any).expectedSalary
        ? answered(category, (candidate as any).expectedSalary)
        : review(category, 'expected salary not provided in candidate.json');
    case 'experience': {
      const years = candidate.experienceYears?.general;
      return years !== undefined
        ? answered(category, String(years))
        : review(category, 'years of experience not provided in candidate.json');
    }
    case 'technical_experience': {
      const extra = `${field.name} ${field.currentValue}`;
      const skill = extractSkill(field.label, candidate, extra);
      if (!skill) {
        return review(category, 'skill mentioned in question is not present in the candidate profile');
      }
      const asksYears = /year/i.test(field.label);
      if (asksYears) {
        return skill.years !== undefined
          ? answered(category, String(skill.years))
          : review(category, `years of experience with ${skill.key} not provided in candidate.json`);
      }
      if (field.type === 'select' || field.type === 'radio') {
        return booleanAnswer(field, category, true, undefined);
      }
      if (field.type === 'checkbox') {
        return answered(category, 'true');
      }
      return answered(category, skill.years !== undefined ? `${skill.years} years` : 'Yes');
    }
    case 'education': {
      const education = candidate.education?.[0];
      if (!education) return review(category, 'education not provided in candidate.json');
      if (field.type === 'select') {
        const degreeWord = education.degree.split(/[ ,]/)[0];
        const option =
          field.options.find((o) => degreeWord && new RegExp(degreeWord, 'i').test(o.label)) ??
          field.options.find((o) => /bachelor|master|phd|associate|high school/i.test(o.label));
        if (!option) return review(category, `no degree option matching "${education.degree}"`);
        return answered(category, option.label);
      }
      return answered(category, `${education.degree}, ${education.school} (${education.period})`);
    }
    case 'motivation':
      return answered(category, motivationText(candidate, job));
    case 'cover_letter':
      return answered(category, coverLetterText(candidate, job, field));
    case 'legal': {
      const consentKey = /privacy|gdpr|ccpa|data|policy/i.test(field.label)
        ? 'privacyPolicy'
        : /terms/i.test(field.label)
          ? 'termsOfService'
          : undefined;
      if (consentKey && candidate.consents?.[consentKey]) {
        return booleanAnswer(field, category, true, undefined);
      }
      return review(category, 'legal/consent question requires explicit human confirmation');
    }
    case 'personal_information':
      return review(category, `personal field "${field.label}" could not be mapped to candidate data`);
    case 'location': {
      const label = field.label.toLowerCase();
      // "Are you based in the US?" → No (candidate is in India)
      if (/based in (the )?us|are you in the us|us.{0,10}based/i.test(label)) {
        return booleanAnswer(field, category, false, undefined);
      }
      // "Which location are you applying for?" → skip if ambiguous
      if (/applying for/i.test(label)) {
        return review(category, 'location preference not specified in candidate.json');
      }
      return review(category, 'relocation/onsite preference not provided in candidate.json');
    }
    case 'notice_period': {
      const notice = (candidate as any).noticePeriod ?? '2 weeks';
      if (field.type === 'select' || field.type === 'radio') {
        const opt =
          field.options.find((o) => /immed|asap|right away/i.test(o.label)) ??
          field.options.find((o) => /1.{0,4}week|two.{0,4}week|2.{0,4}week/i.test(o.label)) ??
          field.options.find((o) => /1.{0,4}month|30.{0,4}day/i.test(o.label));
        if (opt) return answered(category, opt.label);
      }
      return answered(category, notice);
    }
    case 'referral_source': {
      const source = (candidate as any).referralSource ?? 'LinkedIn';
      if (field.type === 'select' || field.type === 'radio') {
        const opt =
          field.options.find((o) => new RegExp(source, 'i').test(o.label)) ??
          field.options.find((o) => /linkedin/i.test(o.label)) ??
          field.options.find((o) => /job board|online|internet/i.test(o.label)) ??
          field.options.find((o) => /other/i.test(o.label));
        if (opt) return answered(category, opt.label);
      }
      return answered(category, source);
    }
    case 'language': {
      const label = field.label;
      // English → always Yes (≥ B1)
      if (/english/i.test(label)) {
        return booleanAnswer(field, category, true, undefined);
      }
      // Russian → No
      if (/russian/i.test(label)) {
        return booleanAnswer(field, category, false, undefined);
      }
      return review(category, 'language proficiency not specified in candidate.json');
    }
    case 'os_preference': {
      if (field.type === 'select' || field.type === 'radio') {
        const opt =
          field.options.find((o) => /mac/i.test(o.label)) ??
          field.options.find((o) => /linux/i.test(o.label)) ??
          field.options.find((o) => /windows/i.test(o.label));
        if (opt) return answered(category, opt.label);
      }
      return answered(category, 'macOS');
    }
    case 'boolean_yes_no': {
      // For individual checkboxes, also check field.name and field.currentValue
      const extra = `${field.name} ${field.currentValue}`;
      const skill = extractSkill(field.label, candidate, extra);
      if (field.type === 'checkbox') {
        // Only check the box if the candidate actually has this skill
        return skill
          ? answered(category, 'true')
          : review(category, 'skill not present in candidate profile — leaving unchecked');
      }
      return booleanAnswer(field, category, Boolean(skill), undefined);
    }
    case 'demographic':
      return review(category, 'demographic questions are never answered automatically');
    case 'unknown':
    default:
      return review('unknown', 'question not understood; never fabricating an answer');
  }
}
