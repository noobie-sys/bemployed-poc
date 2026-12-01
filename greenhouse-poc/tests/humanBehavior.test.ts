import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HumanSession, DEFAULT_HUMAN_CONFIG } from '../src/browser/humanBehavior';

test('HumanSession initializes with valid defaults', () => {
  const session = new HumanSession();
  assert.ok(session);
  assert.equal(DEFAULT_HUMAN_CONFIG.minFieldWaitMs, 0);
  assert.equal(DEFAULT_HUMAN_CONFIG.maxFieldWaitMs, 0);
  assert.equal(DEFAULT_HUMAN_CONFIG.sectionPauseMinMs, 0);
  assert.equal(DEFAULT_HUMAN_CONFIG.sectionPauseMaxMs, 0);
});

test('HumanSession pacing respects configured minimums', async () => {
  const fastConfig = {
    ...DEFAULT_HUMAN_CONFIG,
    minFieldWaitMs: 10,
    maxFieldWaitMs: 25,
    readingPauseMinMs: 30,
    readingPauseMaxMs: 50,
    sectionPauseMinMs: 15,
    sectionPauseMaxMs: 30,
    randomStopMinMs: 20,
    randomStopMaxMs: 40,
    thoughtfulExtraMinMs: 10,
    thoughtfulExtraMaxMs: 20,
  };

  const session = new HumanSession(fastConfig);
  const start = Date.now();
  await session.beforeField(false);
  const elapsed = Date.now() - start;
  assert.ok(elapsed >= 10, `Elapsed time ${elapsed}ms should be >= 10ms`);
});
