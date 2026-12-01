import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchLeverField, mapFields } from '../src/lever/fieldMapper';
import type { FormField } from '../src/lever/formExtractor';
import type { Candidate } from '../src/candidate/candidateSchema';

const dummyCandidate: Candidate = {
  firstName: 'Aman',
  lastName: 'Gupta',
  email: 'astayuno9540@gmail.com',
  phone: '+919990883790',
  location: 'New Delhi, India',
  linkedin: 'https://www.linkedin.com/in/aman-gupta-673977414/',
  portfolio: 'https://noobie-sys.vercel.app',
  github: 'https://github.com/noobie-sys',
  resumePath: './resume.pdf',
  workAuthorization: {
    authorized: true,
    requiresSponsorship: false,
  },
  experience: [
    {
      title: 'Full Stack Developer',
      company: 'Devnity Solution',
      period: 'Jan 2026 - Present',
      highlights: ['Building scalable web applications'],
    },
  ],
};

function makeField(overrides: Partial<FormField>): FormField {
  return {
    index: 0,
    label: '',
    type: 'text',
    name: '',
    id: '',
    required: false,
    options: [],
    selector: 'input',
    currentValue: '',
    ...overrides,
  };
}

test('matchLeverField matches standard Lever fields', () => {
  assert.equal(matchLeverField(makeField({ name: 'name', label: 'Full name ✱' })), 'fullName');
  assert.equal(matchLeverField(makeField({ name: 'email', label: 'Email ✱' })), 'email');
  assert.equal(matchLeverField(makeField({ name: 'phone', label: 'Phone ✱' })), 'phone');
  assert.equal(matchLeverField(makeField({ name: 'location', label: 'Current location ✱' })), 'location');
  assert.equal(matchLeverField(makeField({ name: 'org', label: 'Current company' })), 'company');
  assert.equal(matchLeverField(makeField({ name: 'urls[LinkedIn]', label: 'LinkedIn URL' })), 'linkedin');
  assert.equal(matchLeverField(makeField({ name: 'urls[GitHub]', label: 'GitHub URL' })), 'github');
  assert.equal(matchLeverField(makeField({ name: 'urls[Portfolio]', label: 'Portfolio URL' })), 'portfolio');
  assert.equal(matchLeverField(makeField({ name: 'resume', type: 'file', label: 'Resume/CV' })), 'resume');
  assert.equal(matchLeverField(makeField({ name: 'eeo[gender]', label: 'Gender' })), 'eeoGender');
  assert.equal(matchLeverField(makeField({ name: 'eeo[race]', label: 'Race' })), 'eeoRace');
  assert.equal(matchLeverField(makeField({ name: 'eeo[veteran]', label: 'Veteran status' })), 'eeoVeteran');
});

test('mapFields accurately maps candidate fields to Lever fields', () => {
  const fields: FormField[] = [
    makeField({ index: 0, name: 'resume', type: 'file', label: 'Resume/CV', required: true }),
    makeField({ index: 1, name: 'name', label: 'Full name', required: true }),
    makeField({ index: 2, name: 'email', label: 'Email', required: true }),
    makeField({ index: 3, name: 'phone', label: 'Phone', required: true }),
    makeField({ index: 4, name: 'location', label: 'Current location', required: true }),
    makeField({ index: 5, name: 'org', label: 'Current company' }),
    makeField({ index: 6, name: 'urls[LinkedIn]', label: 'LinkedIn URL' }),
    makeField({ index: 7, name: 'urls[GitHub]', label: 'GitHub URL' }),
    makeField({ index: 8, name: 'cards[123][field0]', label: 'Are you authorized to work in the United States?' }),
  ];

  const mappings = mapFields(fields, dummyCandidate);
  assert.equal(mappings.length, 9);
  assert.equal(mappings[0].candidateKey, 'resume');
  assert.equal(mappings[0].value, './resume.pdf');
  assert.equal(mappings[1].candidateKey, 'fullName');
  assert.equal(mappings[1].value, 'Aman Gupta');
  assert.equal(mappings[2].candidateKey, 'email');
  assert.equal(mappings[2].value, 'astayuno9540@gmail.com');
  assert.equal(mappings[3].candidateKey, 'phone');
  assert.equal(mappings[3].value, '+919990883790');
  assert.equal(mappings[4].candidateKey, 'location');
  assert.equal(mappings[4].value, 'New Delhi, India');
  assert.equal(mappings[5].candidateKey, 'company');
  assert.equal(mappings[5].value, 'Devnity Solution');
  assert.equal(mappings[6].candidateKey, 'linkedin');
  assert.equal(mappings[6].value, 'https://www.linkedin.com/in/aman-gupta-673977414/');
  assert.equal(mappings[7].candidateKey, 'github');
  assert.equal(mappings[7].value, 'https://github.com/noobie-sys');
  assert.equal(mappings[8].kind, 'question');
});
