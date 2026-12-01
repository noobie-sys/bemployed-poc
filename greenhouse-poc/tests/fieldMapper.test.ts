import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchCandidateKey, normalizeLabel } from '../src/greenhouse/fieldMapper';

test('normalizeLabel strips asterisks, punctuation, and case', () => {
  assert.equal(normalizeLabel('First Name *'), 'first name');
  assert.equal(normalizeLabel('EMAIL (required)'), 'email');
  assert.equal(normalizeLabel('  LinkedIn   Profile  '), 'linkedin profile');
});

test('maps first-name label variants', () => {
  assert.equal(matchCandidateKey('First Name'), 'firstName');
  assert.equal(matchCandidateKey('First name'), 'firstName');
  assert.equal(matchCandidateKey('Given Name'), 'firstName');
  assert.equal(matchCandidateKey('Given name'), 'firstName');
  assert.equal(matchCandidateKey('First Name *'), 'firstName');
});

test('maps last-name label variants', () => {
  assert.equal(matchCandidateKey('Last Name'), 'lastName');
  assert.equal(matchCandidateKey('Surname'), 'lastName');
  assert.equal(matchCandidateKey('Family Name'), 'lastName');
});

test('maps contact and profile fields', () => {
  assert.equal(matchCandidateKey('Email'), 'email');
  assert.equal(matchCandidateKey('Email Address'), 'email');
  assert.equal(matchCandidateKey('Phone'), 'phone');
  assert.equal(matchCandidateKey('Phone Number'), 'phone');
  assert.equal(matchCandidateKey('LinkedIn Profile'), 'linkedin');
  assert.equal(matchCandidateKey('Website'), 'portfolio');
  assert.equal(matchCandidateKey('GitHub'), 'github');
  assert.equal(matchCandidateKey('Location'), 'location');
  assert.equal(matchCandidateKey('Country'), 'country');
  assert.equal(matchCandidateKey('Name'), 'fullName');
});

test('maps file fields', () => {
  assert.equal(matchCandidateKey('Resume'), 'resume');
  assert.equal(matchCandidateKey('Resume/CV'), 'resume');
  assert.equal(matchCandidateKey('Attach Resume'), 'resume');
  assert.equal(matchCandidateKey('Cover Letter'), 'coverLetter');
});

test('does not map unknown or ambiguous labels', () => {
  assert.equal(matchCandidateKey('Why do you want to work here?'), undefined);
  assert.equal(matchCandidateKey('How many years of experience do you have?'), undefined);
  assert.equal(matchCandidateKey(''), undefined);
});
