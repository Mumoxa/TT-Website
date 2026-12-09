# Assessment Preparation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Before each AP, AR and HR assessment, offer a five-minute preparation path (notice → recap → practice with explanations) that the server shows only when it cannot overlap the live content.

**Architecture:** Prep content is plain data in `src/assessments/prep/*.js`, chosen by slug with `prepForSlug`. A new `assertPrepIsolation` in `functions/lib/practice-isolation.js` checks prep against a live battery; the catalogue returns `prep_available` per slug and the publish route refuses a version that collides. `AssessmentWelcome` gains `prep` and `practice` views driven by the catalogue flag; the existing format-only practice stays as the fallback and as the server's start check.

**Tech Stack:** React (Vite), Cloudflare Pages Functions, D1 (node:sqlite in tests), node:test, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-09-assessment-prep-design.md`

## Global Constraints

- Public repo: no live question wording, options, answers, keys, scenario names, document codes or figures in any file.
- `practiceForSlug` and `PRACTICE_TABLES` behaviour unchanged; the start route never runs the prep check.
- `prepForSlug`: `ap-*`, `''`/`undefined` → AP; `ar-*` → AR; `hr-*` → HR; anything else → `null`.
- Recap ≤ 650 words per family (outcome + brushUp + notes + method, all sections); practice 5–6 items, each with `explanation`.
- Notice must not match `/\b(decid\w*|pass(es|ed)?|fail\w*|rank\w*|shortlist\w*|influenc\w*|score decides)\b/i`.
- Each module: `status: 'draft'`, a `standardFigures` array, section `expectedTitle`s matching the live titles in spec §6.1.
- Numbers below 10 and `standardFigures` are exempt from the number-collision rule.
- Catalogue adds `prep_available` (boolean) only for slugs with prep; never any prep or key content.
- Candidates never see pass/fail. No records written by prep or practice. No new dependencies.

## Review Focus

1. Live section title differs only by prefix style ("1." vs "1 ·") or case → note still matches (Task 1 test `matchesSectionTitle`).
2. Live catalogue has a section the module lacks, or a renamed section → that section shows no note, others still show (Task 4 unit test on `recapSections`).
3. Typed practice amount in South African formats ("R 1 150,00", "1150") → marked correct like the live assessment (Task 4 test using `parseAmount`-based feedback).
4. Catalogue unavailable (fetch error) or `prep_available` false → welcome shows today's flow, with no Prepare button and no crash (Task 4 browser/unit test).
5. A battery whose key answer is a string number ("1150.00") vs prep figure 1150 → collision detected (Task 2 test).

---

### Task 1: Prep module shape, lookup and AP content

**Files:**
- Create: `src/assessments/prep/index.js`, `src/assessments/prep/ap.js`
- Test: `tests/assessment-prep.test.mjs`

**Interfaces:**
- Produces: `prepForSlug(slug: string|undefined) => Prep|null`; `PREP_MODULES: Prep[]`; `recapWordCount(prep) => number`; `matchesSectionTitle(live: string, expected: string) => boolean` (strip leading `\d+\s*[.·:]\s*`, normalise case/space); `recapSections(prep, liveTitles: string[]) => Array<{number, title, outcome, brushUp, notes, method?, practical}>` (only sections whose live title matches).
- `Prep` = `{ family, status, minutes, notice, standardFigures:number[], sections:[{number, expectedTitle, practical:boolean, outcome, brushUp:string[], notes:string, method?:string[]}], practice:{docTitle, docHeaders:string[], rows:string[][], items:[{id, type:'single'|'multi'|'cell', prompt, options?, answer, explanation, sectionNumber, example?}]}}`. Cell answers are numbers.

- [ ] **Step 1: Write failing tests** in `tests/assessment-prep.test.mjs`: mapping (`ap-clerk-v1`, `ap-clerk-v2`, `''`, `undefined` → AP; `ar-clerk-v1` → AR; `hr-assistant-v1` → HR; `workplace-personality-profile`, `bookkeeping-to-trial-balance` → `null`); for every module in `PREP_MODULES`: `recapWordCount ≤ 650`, 5–6 practice items, every item has non-empty `explanation` and a valid `sectionNumber`, single/multi answers reference existing option ids `o1…`, notice does not match the banned-word regex, `status === 'draft'`; `matchesSectionTitle('1 · Employee records','Employee records')` and `matchesSectionTitle('5. Practical: supplier statement reconciliation','Practical: supplier statement reconciliation')` true; `recapSections` drops a section whose live title differs.
- [ ] **Step 2: Run** `node --test tests/assessment-prep.test.mjs` → FAIL (module not found).
- [ ] **Step 3: Implement `index.js`** (AR/HR imported once they exist; until Task 3 the mapping test for them is skipped with `test.todo`) **and `ap.js`** content per spec §6.2: six sections with the live AP titles, method lists for sections 5 and 6, a new fictional supplier statement scenario (names and codes not used anywhere in the live AP content), 6 practice items (2 knowledge, 4 practical), `standardFigures: [15, 115, 30, 60, 90, 120]`, notice text from spec §6.3.
- [ ] **Step 4: Run** `node --test tests/assessment-prep.test.mjs` → PASS.
- [ ] **Step 5: Commit** `feat(assessments): AP preparation content and prep lookup`.

### Task 2: Prep isolation check

**Files:**
- Modify: `functions/lib/practice-isolation.js` (add export), `scripts/check-assessment-practice.mjs` (`--slug`)
- Test: `tests/assessment-prep-isolation.test.mjs`

**Interfaces:**
- Consumes: `prepForSlug`, `Prep`.
- Produces: `assertPrepIsolation(payload, key, prep) => true` (throws `Error('Preparation content overlaps the published battery.')`, never including content). Reuse `overlapsTable` for practice items by adapting prep practice to `{items, source}` (source from `rows`); then: collect live answer values (cell/text numbers, option texts of keyed answers, match `alternatives`), collect live document codes `/\b[A-Z]{2,5}-\d{2,}\b/` and capitalised multi-word names from `payload.workbook.source` values and item prompts; tokenise all prep text (notice, outcomes, brushUp, notes, method, prompts, options, explanations, rows); fail on any number ≥ 10 not in `standardFigures` equal to a live numeric answer (compare `Number(token.replace(/[ ,]/g,''))`), on any live code, or any live name of ≥ 2 words.

- [ ] **Step 1: Write failing tests** against `tests/fixtures/synthetic-battery.mjs`: real AP/AR/HR prep pass against it; a battery copy whose key answer is `'1150.00'` fails when a prep explanation contains `1 150`; a battery whose source contains code `ZZ-4411` fails when prep text mentions `ZZ-4411`; a battery prompt containing a prep practice prompt verbatim fails; `15` in prep text never fails (standard figure); thrown message contains no prep or battery text.
- [ ] **Step 2: Run** `node --test tests/assessment-prep-isolation.test.mjs` → FAIL.
- [ ] **Step 3: Implement** `assertPrepIsolation`; script: `--slug <slug>` selects `practiceForSlug(slug)` and `prepForSlug(slug)`, runs both, prints only `PASS`/`FAIL`.
- [ ] **Step 4: Run** the test and `npm test` → PASS.
- [ ] **Step 5: Commit** `feat(assessments): isolation check for preparation content`.

### Task 3: AR and HR content

**Files:**
- Create: `src/assessments/prep/ar.js`, `src/assessments/prep/hr.js`; Modify: `src/assessments/prep/index.js`
- Test: `tests/assessment-prep.test.mjs` (replace the `todo`s)

- [ ] **Step 1: Turn the AR/HR mapping `todo`s into tests**; the per-module loop now covers three modules.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Write `ar.js`** (six live AR titles, methods for sections 5–6, fictional customer scenario, `standardFigures: [15, 115, 30, 60, 90, 120]`) **and `hr.js`** (five live HR titles; BCEA: annual leave 21 consecutive days a cycle, 1 day per 17 worked or 1 hour per 17 hours; sick leave 30 days in a 36-month cycle for a 5-day week, 1 day per 26 worked in the first 6 months; family responsibility leave 3 days a year after 4 months for those working ≥ 4 days a week; payroll worksheet method gross → deductions → net, totals check, cents; `standardFigures: [17, 21, 26, 30, 36]`). Top comment in each file lists claims needing expert sign-off.
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat(assessments): AR and HR preparation content (draft, needs SME review)`.

### Task 4: Server flag and publish guard

**Files:**
- Modify: `functions/lib/assessment-catalog.js` (select `v.scoring_key_json`, add `prep_available`), `functions/api/assessment/[[path]].js` (publish route, after the existing practice check)
- Test: `tests/assessment-catalog.test.mjs` (add tests), `tests/assessment-prep-isolation.test.mjs`

- [ ] **Step 1: Write failing tests:** seeding `ap-clerk-v2` with the synthetic battery returns `prep_available: true` and the response text never matches `/scoring_key|answer|explanation|brushUp/`; a seeded battery whose key collides with AP prep returns `prep_available: false`; slug `public` has no `prep_available` key (existing deepEqual test unchanged); publish of a colliding `ap-*` draft returns 400 `Preparation content overlaps this assessment. Review preparation before publishing.`; the start route does not consult prep (a colliding but otherwise valid battery still starts).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement**: in the battery branch, `const prep = prepForSlug(row.slug); ...(prep ? { prep_available: safeCheck() } : {})` where `safeCheck` returns `false` on any throw and logs `console.warn('prep overlap', row.slug)` only.
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat(assessments): catalogue reports when preparation is safe to show`.

### Task 5: Candidate UI

**Files:**
- Create: `src/assessments/AssessmentPrep.jsx` (notice panel component + recap view), `src/assessments/prep-feedback.js` (`prepFeedback(item, response) => {correct, answer, explanation}`; cell answers read with `parseAmount` from `functions/lib/battery.js` or its existing client equivalent, tolerance 0.005)
- Modify: `src/assessments/AssessmentApp.jsx` (`AssessmentWelcome`: new prop `prepAvailable`; views `welcome` → `prep` → `prep-practice` → `form`), `src/assessments/AssessmentPractice.jsx` (optional `explanation` line, `rows` table, header/step label props; default behaviour unchanged), `src/assessments/CandidateAssessment.jsx` (pass `prepAvailable={Boolean(catalogItem?.prep_available)}`), `src/assessments/AssessmentCatalog.jsx` ("Lets you practise first" copy per spec §6.3), `src/assessments/candidate-ui.css` (`ca-prep-*` styles using existing tokens)
- Test: `tests/assessment-prep-ui.test.mjs` (`prepFeedback`, `recapSections` with live titles), `tests/browser/prep.spec.mjs`

- [ ] **Step 1: Write failing unit tests:** `prepFeedback` marks `'R 1 150,00'`, `'1150'`, `'1,150.00'` correct for answer 1150 and `'1105'` wrong, and always returns the item's `explanation`; multi needs the exact set.
- [ ] **Step 2: Write failing browser test** (`tests/browser/prep.spec.mjs`, local sandbox as in `assessment.spec.mjs`): publish synthetic battery under slug `ap-prep-browser-<ts>` with live AP titles; welcome shows "Prepare first"; click → heading "Recap" and "Step 1 of 2"; Continue → "Step 2 of 2", answer one item → explanation visible in a `role=status`; Continue → details form; at 390 px no horizontal scroll; keyboard-only Tab/Enter reaches Continue. Second test: slug `synthetic-*` (no prep) shows "Try the practice" and no "Prepare first".
- [ ] **Step 3: Run** both → FAIL.
- [ ] **Step 4: Implement.** Welcome with `prepAvailable && prep`: notice panel (heading "Prepare before you start (about 5 minutes)", `prep.notice`, primary "Prepare first · about 5 min", quiet "Skip to your details"). Details form's "Try the practice" link goes to `prep` when available. Without prep: unchanged.
- [ ] **Step 5: Run** `npm test`, `npm run build`, `npx playwright test tests/browser/prep.spec.mjs` → PASS.
- [ ] **Step 6: Commit** `feat(assessments): preparation path on the assessment welcome page`.

### Task 6: Verify and hand over

- [ ] Run `npm test`, `npm run build`, full browser suite; screenshot recap and practice at 1280 px and 390 px.
- [ ] Run `node scripts/check-assessment-practice.mjs --slug ap-clerk-v1 <path>` against the Talza-mirrored AP package exported to the scratchpad (never committed) → `PASS`.
- [ ] Update `docs/assessments/PRODUCT_HANDOFF.md` §4 with a "Preparation (draft content)" row; commit `docs: record assessment preparation`; push branch.
