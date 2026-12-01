import {test} from 'node:test';
import assert from 'node:assert/strict';
import {previewFor} from '../functions/assessments/_middleware.js';

const db = rows => ({prepare: () => ({bind: slug => ({first: async () => rows[slug] || null})})});

test('a shared assessment link previews as that assessment, not as the homepage', async () => {
  const env = {ASSESSMENT_DB: db({'hr-assistant-v1': {title: 'HR Assistant'}})};
  assert.equal((await previewFor(env, '/assessments/hr-assistant-v1')).title, 'HR Assistant — Talent Tree Assessments');
  assert.equal((await previewFor(env, '/assessments')).title, 'Talent Tree Assessments');
  // Unknown, unpublished or malformed slugs fall back to the generic preview without querying oddities.
  assert.equal((await previewFor(env, '/assessments/not-published')).title, 'Talent Tree Assessments');
  assert.equal((await previewFor(env, '/assessments/<script>')).title, 'Talent Tree Assessments');
  assert.equal((await previewFor({ASSESSMENT_DB: {prepare() { throw new Error('down'); }}}, '/assessments/x')).title, 'Talent Tree Assessments');
});
