// Input stays private: never print payloads, scoring keys, paths or exception details.
// Usage: node scripts/check-assessment-practice.mjs [--slug <slug>] <exported-payload.json>
// With --slug, the format practice and the preparation content for that slug are both checked.
import { readFile } from 'node:fs/promises';
import { assertPracticeIsolation, assertPrepIsolation } from '../functions/lib/practice-isolation.js';
import { practiceForSlug } from '../src/assessments/practice-tables.js';
import { prepForSlug } from '../src/assessments/prep/index.js';
try {
  const args = process.argv.slice(2);
  const slugAt = args.indexOf('--slug');
  const slug = slugAt >= 0 ? args.splice(slugAt, 2)[1] : undefined;
  if (slugAt >= 0 && !slug) throw new Error('missing slug');
  const path = args[0] || process.env.PUBLISHED_ASSESSMENT_PAYLOAD_PATH;
  if (!path) throw new Error('missing input');
  const data = JSON.parse(await readFile(path, 'utf8'));
  if (slug === undefined) assertPracticeIsolation(data.question_payload, data.scoring_key);
  else {
    assertPracticeIsolation(data.question_payload, data.scoring_key, practiceForSlug(slug));
    assertPrepIsolation(data.question_payload, data.scoring_key, prepForSlug(slug));
  }
  console.log('PASS');
} catch {
  console.error('FAIL: Published practice isolation could not be verified.');
  process.exitCode = 1;
}
