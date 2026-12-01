import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifyQuestion } from '../src/greenhouse/questionClassifier';
import { resolveQuestion } from '../src/ai/questionResolver';
import type { Candidate } from '../src/candidate/candidateSchema';
import type { JobInfo } from '../src/job/jobLoader';
import type { FormField } from '../src/greenhouse/formExtractor';

test('classifies standard Greenhouse questions', () => {
  assert.equal(
    classifyQuestion('Are you authorized to work in the United States?'),
    'work_authorization',
  );
  assert.equal(
    classifyQuestion('Will you now or in the future require sponsorship?'),
    'sponsorship',
  );
  assert.equal(classifyQuestion('What is your expected salary?'), 'salary');
  assert.equal(
    classifyQuestion('How many years of experience do you have with React?'),
    'technical_experience',
  );
  assert.equal(classifyQuestion('Why are you interested in this position?'), 'motivation');
  assert.equal(classifyQuestion('Gender'), 'demographic');
  assert.equal(classifyQuestion('Highest degree earned'), 'education');
  assert.equal(classifyQuestion('xyzzy plugh frobnicate'), 'unknown');
});

const candidate: Candidate = {
  firstName: 'Aman',
  lastName: 'Gupta',
  email: 'amangupta954055@gmail.com',
  phone: '+91XXXXXXXXXX',
  location: 'New Delhi, India',
  resumePath: '/tmp/resume.pdf',
  skills: ['React', 'TypeScript'],
  summary: 'Full Stack Developer with hands-on experience.',
  experienceYears: { general: 1.5, react: 1.5 },
};

const job: JobInfo = {
  title: 'Messaging and Risk Software Developer',
  company: 'Tanius Technology, LLC',
  location: 'United States',
  description: 'C++ backend role',
  applicationUrl: 'https://boards.greenhouse.io/embed/job_app?token=7628522002',
};

function field(overrides: Partial<FormField>): FormField {
  return {
    index: 0,
    label: 'Question',
    type: 'text',
    name: 'q',
    id: 'q',
    required: true,
    options: [],
    selector: '#q',
    currentValue: '',
    ...overrides,
  };
}

test('never guesses sponsorship when not provided', () => {
  const noWorkAuth: Candidate = { ...candidate, workAuthorization: undefined };
  const f = field({
    label: 'Will you now or in the future require sponsorship?',
    type: 'select',
    options: [
      { value: '1', label: 'Yes', selector: '' },
      { value: '0', label: 'No', selector: '' },
    ],
  });
  const resolution = resolveQuestion(f, 'sponsorship', noWorkAuth, job);
  assert.equal(resolution.status, 'needs_review');
  assert.equal(resolution.answer, undefined);
});

test('answers sponsorship from explicit candidate data', () => {
  const withAuth: Candidate = {
    ...candidate,
    workAuthorization: { authorized: true, requiresSponsorship: false },
  };
  const f = field({
    label: 'Will you now or in the future require sponsorship?',
    type: 'select',
    options: [
      { value: '1', label: 'Yes', selector: '' },
      { value: '0', label: 'No', selector: '' },
    ],
  });
  const resolution = resolveQuestion(f, 'sponsorship', withAuth, job);
  assert.equal(resolution.status, 'answered');
  assert.equal(resolution.answer, 'No');
});

test('answers years-of-experience only when the skill is in the profile', () => {
  const react = field({ label: 'How many years of experience do you have with React?' });
  assert.deepEqual(resolveQuestion(react, 'technical_experience', candidate, job).answer, '1.5');

  const cpp = field({ label: 'How many years of experience do you have with C++?' });
  assert.equal(resolveQuestion(cpp, 'technical_experience', candidate, job).status, 'needs_review');
});

test('never answers demographic or unknown questions', () => {
  assert.equal(resolveQuestion(field({ label: 'Gender' }), 'demographic', candidate, job).status, 'needs_review');
  assert.equal(resolveQuestion(field({ label: 'Color of the sky?' }), 'unknown', candidate, job).status, 'needs_review');
});

test('motivation answers use only real candidate and job facts', () => {
  const resolution = resolveQuestion(
    field({ label: 'Why are you interested in this position?', type: 'textarea' }),
    'motivation',
    candidate,
    job,
  );
  assert.equal(resolution.status, 'answered');
  assert.match(resolution.answer!, /Messaging and Risk Software Developer/);
  assert.match(resolution.answer!, /Tanius Technology/);
  assert.match(resolution.answer!, /Full Stack Developer/);
});
