# Accounts Receivable assessment — duplicate of the payable assessment

Status: **platform verified locally; AR content rebuilt to the Talza Assessment Blueprint and privately authored; every point scored automatically; not published, not piloted, not validated.**
Last updated: 2026-11-05. **Superseded in part on 2026-11-23 — read section 0 first.**

## 0f. Per-form score comparison

Admin page, **Form comparison** tab (`GET /api/assessment/admin/forms`, `functions/lib/form-comparison.js`), computed
from live results each time it is opened. For every assessment with parallel forms it shows, per live form: first
attempts, average score with its 95% range, spread, and knowledge and reconciliation averages.

- **Rule (owner decision):** compare once every live form has 30 first attempts; a gap of more than 5 marks between the
  highest and lowest form average is flagged "Review".
- Only first attempts count (second attempts carry practice). Replaced versions are listed separately, not compared.
- Each gap is shown with an approximate 95% margin. At about 30 results per form the margin is several marks, so a
  flagged gap whose margin still includes no difference is reported as possibly chance ("keep collecting"); one
  larger than its margin is reported as unlikely to be chance ("compare the two forms item by item").
- Taking the highest and lowest of three forms slightly exaggerates the gap; the margin does not correct for that.

## 0e. AP strict forms and integrity checks (owner instruction after 0d)

- **AP forms now live:** A **v6**, B **v7**, C **v8** (earlier versions inactive under their labels). The definition's
  current version is v6. Built privately the same way as AR (section 0c); all builder checks pass.
- **Form A changed in one place:** the amount-format example in its instructions happened to equal one of its own
  answers. All three forms now use the same neutral example, which is not an answer on any form. The publish checked
  that nothing else in form A changed.
- **Builder defect found and fixed before publishing:** a date swap matched part of a longer word and produced a
  misspelt month in AP form B. Swaps are now whole-word only, and a new check fails any word in B or C that is neither
  in form A nor in the swap table. Rebuilding AR with the fixed builder gave byte-identical AR forms, so live AR never
  had this defect.
- **Correction to an earlier finding:** in AP the correct choice is the longest option less often than chance would
  give, so there is no longest-answer cue.
- **Integrity checks on for AP** (`INTEGRITY_SLUGS` now `ar-clerk-v1`, `ap-clerk-v2`). The privacy notice of an
  integrity-checked assessment now also says what is recorded (page leaves and their length, outside pastes, blocked
  copies; no screen, camera or keystrokes).
- Real attempts on the replaced AP forms keep their results.

## 0d. 2026-11-27: integrity checks (AR only)

Why: candidates can copy questions into AI tools. This cannot be prevented (a phone camera defeats any page), so the
aim is friction, deterrence and a record for the recruiter. On for `ar-clerk-v1` only (`INTEGRITY_SLUGS` in
`src/assessments/integrity.js`); AP and the personality profile are unchanged.

- **Honesty statement** (`INTEGRITY_STATEMENT`, version `honesty-statement-2026-11-27`): a second checkbox on the
  details form; Start stays disabled until it is ticked, and the server refuses a start without it. The accepted
  version is stored on the attempt (`attempts.integrity_statement_version`, migration 0011). The "What to expect"
  list says copying is off and leaving the page is recorded.
- **Copy blocking** (`src/assessments/useIntegrity.js`): while an attempt is active, question and document text cannot
  be selected, copied, cut, dragged or right-clicked, and printing shows a blank page. Answer boxes and workbook cells
  still allow typing and their own copy and paste. A blocked copy shows "Copying is switched off for this assessment."
- **Page-leave record**: leaving the page (another tab or window, minimising, closing, reloading) and returning are
  sent to `POST /api/assessment/integrity`; the server times them with its own clock (`attempts.integrity_json`:
  leaves, time away, longest, leaves over 30 s, an absence still open at the deadline counted up to the deadline).
  Also counted: pastes into answer boxes of text not copied inside the assessment, and blocked copies. No content or
  keystrokes are stored.
- **Shown to recruiters**: "Page integrity" panel in the admin report, and a line in the result email. Attempts made
  before this change show no record (not a clean one). It never changes a score.
- **Limits** (stated in the report): cannot see a second device; people leave pages for innocent reasons; a candidate
  who disables JavaScript sends no events. Use it to ask questions, for example a two-minute call on one item.
- Verified: 439 unit and API tests (5 new), new browser test (statement gates Start; copy of question text blocked
  and clipboard unchanged; answer-box copy and paste work and are not counted; outside paste counted; right-click
  blocked; hidden-tab and lost-focus leaves recorded with the right duration). Playwright keeps every page visible and
  focused, so the test drives the browser's own visibility and focus events. Browser suites: 29 pass; the same 7 fail
  on unchanged `main`. Production: migration 0011 applied and recorded before deploy.

## 0c. 2026-11-27: AR forms B and C rebuilt as strict copies of form A

Why: the owner asked for the same assessment with different numbers, companies and answer order, not different
questions. The first B and C (v4, v5) changed the scenario of about nine knowledge items. They were replaced.

- **Live AR forms now:** A v3, **B v6, C v7** (v4 and v5 inactive, kept under labels B and C so anyone who took them is
  never given that label again). Audit `assessment.published` for v6 and v7 records the owner instruction.
- **How B and C are made** (`private/assessments/strict-clone.mjs`, `private/assessments/ar-clerk-v1/build-strict.mjs`):
  form A's own text with a fixed swap table (customer names, document numbers, dates, ledger descriptions, amounts in the
  format they had in A). No sentence is written by hand. Then the order of choice options is shuffled with a fixed seed.
  The marked practical answers are recomputed from the swapped documents.
- **Checks (42, all pass):** wording identical to A once names, numbers and dates are masked; no A name, document
  number, description or amount survives; same blueprint; days overdue, ageing buckets, ranking of balances, limit
  breaches, transposition and reconciliation relationships the same as A; no marked amount appears in any prompt; no
  answer figure shared between B and C; a perfect sheet scores 100. Local end-to-end through the real API with A, B and
  C (30 people x 2 attempts): no repeated form, every third start refused, 60/60 perfect sheets scored 100, all forms drawn.
- **Live check:** a test person drew C (v7) then B (v6); a third start was refused. Records deleted (not submitted, no
  emails; audit `assessment.test_records_deleted`).
- **Real attempts on the replaced forms:** one candidate took C v5 (timed out, 59) and then B v4 (completed, 79) before
  the replacement. Their results stand as recorded; they have used both attempts.
- Psychometric status: strict isomorphs, still not statistically equated. Compare form averages after about 30 attempts
  per form and investigate a gap of more than 5 marks.
- AP: not yet rebuilt this way (AP B v3 and C v4 remain the earlier, non-strict forms).

## 0b. 2026-11-27: two attempts and parallel forms

Why: repeat attempts on the same questions raised scores by memory, not skill (one AR candidate: 39, 65, 96 on the same
form within an hour; one AP candidate: 46 to 81 over nine starts).

- **Two attempts** per ID number (was three); the second is final. All candidate copy and the refusal message say so.
- **Parallel forms** (`migrations/assessments/0010_assessment_forms.sql`, `functions/lib/assessment-forms.js`). An
  assessment may hold forms A, B, C: the same blueprint (sections, item types, points, option and line counts, enforced
  at publish) with different parties, figures, dates and answer positions. A start draws at random from the active
  forms the ID number has not taken; nobody is given the same form twice, and a corrected form keeps its label so a
  correction is never re-exposed. No forms configured means the old behaviour. The recruiter list, report and result
  email name the form. The public catalogue exposes only a `parallel_forms` yes/no, used to tell candidates that a
  second attempt uses different questions.
- **AR:** forms A (v3), B (v4), C (v5) active in production; **signed off by the owner 2026-11-27** (audit `assessment.forms_activated`). B and C built privately
  (`private/assessments/ar-clerk-v1/build-forms.mjs`, 46 checks incl. same blueprint, no shared parties, document numbers
  or answer figures with A, answer positions differing, no marked amount in any prompt).
- **AP:** forms B (v3) and C (v4) are built (`private/assessments/ap-clerk-v2/build-forms.mjs`, 41 checks) and stored in
  production. Switched off at first ("finish AR first"), then **signed off by the owner and switched on 2026-11-27**:
  AP forms A (v2), B (v3), C (v4) are active; v1 stays an inactive A so its takers count as having had A. Live check:
  a test person drew A then B, and a third start was refused; the records were deleted (not submitted, no emails).
- Finding for the owner: live AP form A has 13 of 15 choice answers in position 1 or 2 (7 in position 2).
- Production: migration 0010 applied and recorded. Migration `0008_hr_pilot_state.sql` (HR pilot) is not applied in
  production; not part of this change.
- Verified: unit and API tests; local end-to-end with the real packages (60 people x 2 attempts: no repeated form,
  every third start refused, every perfect sheet 100 on its own form). Browser suites: 28 pass; 7 fail identically on
  `main` (pre-existing). Forms are isomorphs, not statistically equated: compare form-level averages once real data
  exists.

## 0a. 2026-11-24: changes after go-live

Current live version: **`ar-clerk-v1` v3**. Not SME-reviewed, not piloted.

| Change | Where | Evidence |
| --- | --- | --- |
| Question 6.4 no longer free text. The written follow-up email was scored by keyword markers, which gave full marks to keyword-stuffed nonsense and under-scored correct answers (abbreviations, other languages). It is now a fixed-key line-matching item (one point per line), live as v2, with its third choice label shortened in v3 so it is readable in the dropdown. No free-text item remains in the AR form. | Private builder; production D1 (`v2`, `v3`, audit events) | Builder 18 checks; local end-to-end 14 checks; live run scored exactly as predicted (99/100 with one deliberate 6.4 error). |
| Amount boxes: 180 typed formats (30 per box, including `R12'500`, `12500`, `R12 500`, `R12,500.00`, `12.500,00`, `12500 rand`, `R12500,-`) all scored correct. The "Read as" line uses the same parser. | `functions/lib/battery.js` (unchanged) | Local run against the real package. |
| 2-month assignment question removed from the candidate form for AP and AR; earlier answers kept and shown only where recorded. | PR #73 | Tests; live form checked in Chromium. |
| Duplicate result emails: a result is claimed in D1 before it is sent, so two simultaneous requests cannot both send it. | PR #74 | Concurrency test; live run sent one email. |
| Submit confirmation dialog (answered count, unanswered warning, defaults to going back, shows "Submitting…"); start dialog says a start uses one of three attempts; scrolled content stops below the sticky bar. | PR #76 | Browser suites 30/31 (the answer-table spec fails identically on `main`: its setup call gets 403). |
| Progress counter counts written-note and document-code items. | PR #72 | Live counter reached 22 of 22. |
| Test records: the four "Practice / Test Candidate" attempts were deleted from production on owner instruction, with every dependent row; one `assessment.test_records_deleted` audit event records it. | Production D1 | 30 → 26 attempts. |

Release checks run locally with the real AR package (17 of 17 passed): reload keeps answers and the timer; at 0:00 the attempt closes as timed out and is scored from the last save; a failed save is shown and blocks Submit, then recovers; a double-click submits once; full run at 390 px with no overflow; a 4th start with one ID is refused before the timer; keyboard selection of 1.1 stays below the top bar.

Still open: AR SME sign-off of the answer keys (private `APPROVAL.md`); the 20-minute limit is untimed with real candidates; AP Version 2 was not run end to end after these changes (its content exists only in production); screen-reader testing.

## 0. 2026-11-23: AR content re-ported from Talza, AP layout, speed and accuracy

Status: **LIVE since 2026-11-23 20:06 UTC on owner instruction** (`/assessments/ar-clerk-v1`, version v1). **Not SME-reviewed, not piloted.**

How it went live: PR #71 merged and deployed (`568d640`); migrations `0004` and `0005` applied to production `tt-assessments` and recorded in `d1_migrations`; the package was written to D1 with the same rows the admin draft and publish routes write (definition, version v1, validated key, `assessment.draft_saved` and `assessment.published` audit events). The SHA-256 hashes of the payload and key were checked against the locally validated package before writing. The audit approval reference says: owner instruction to publish now, AR SME review pending. Live checks: catalogue API lists both AP and AR; the AR welcome page renders on desktop and at 390 px with no page overflow. No production attempt was started.

Owner request: take the Accounts Receivable assessment in Talza (the published "Debtors Administration"
battery), copy it to this site, and present it with the same palette and UI as the Accounts Payable
assessment; also measure speed and accuracy.

What was done:

1. **Content.** A new private builder, `private/assessments/ar-clerk-v1/build.mjs` (git-ignored), ports every
   Talza debtors construct into the battery-v2 layout the AP assessment uses: six sections, four question
   sections then two practical sections worked from documents on the right, knowledge 40 / practical 60, no
   section caps, 20 minutes. It has 22 activities, including a line-by-line ledger correction (`match`) and
   the Talza follow-up message as an automatically scored `note`. It was not copied verbatim: the Talza
   battery shows a candidate 11 one-point items and no document set, which cannot show a hiring manager that
   the candidate can do the work. The item-by-item mapping and the reasons are in the private `APPROVAL.md`.
2. **Same UI and palette.** No UI fork. A battery-v2 package renders through the same runner, documents
   panel and stylesheet as AP. Checked in Chromium side by side with a local copy of the AP package.
3. **Speed and accuracy** (public code, applies to every battery, AP included):
   `functions/lib/speed-accuracy.js`. From the server's own start and close timestamps and the existing
   grading, the recruiter report and result email now show accuracy on answered work (separate from the
   score), activities answered, time used of the limit, time per answered activity and a descriptive
   profile. It never changes a score and is not shown to candidates. **The profile thresholds are design
   assumptions, labelled as such in the report; re-set them from pilot data.**
4. **Phone layout fix** (public code, AP and AR): at 390 px the documents panel pushed the whole page
   sideways (91 px on AP, 200 px on AR) instead of scrolling each table inside its own panel. Fixed in
   `candidate-ui.css`; page overflow is now 0 on both.

Slug: `ar-clerk-v1`. Importing this package makes it the **latest draft** of that slug, ahead of the earlier
unpublished private draft (whose builder is not in this working copy). Nothing is published until the owner
publishes it from `/admin/assessments` (section 5, unchanged).

Verified on 2026-11-23 (local only):

| Check | Result |
| --- | --- |
| `build.mjs` self-checks | 19 passed: production validator; practice isolation; brand review; no key material in the candidate payload; no AP party names; correct option the uniquely longest in 2 of 14 choice items; answer positions spread; perfect sheet 100 with no flag; alternative duplicate reading accepted; three amount formats; careless sheet lower with unsafe flags; note criteria |
| `verify-local.mjs` through the real API | 14 passed: draft, identical read-back, publish, metadata-only catalogue (22 activities, 20 min), start, no key material, 20-minute server limit, 100/100, percentages only for the candidate, 40/60 in the report, speed and accuracy present; an unfinished careful paper reports 100 % accuracy and "Did not finish"; a careless paper reports lower accuracy and 3 unsafe flags |
| `npm test` | 374 passed, 0 failed |
| Chromium, local Pages stack | AR welcome, runner and documents render with the AP layout; recruiter report shows the speed and accuracy panel; no page overflow at 390 px for AP or AR |

Not verified: no remote or production behaviour; no SME review; no pilot or timing study; the result email
was rendered in tests but not sent through a provider; `tests/browser/*` suites were not run.

Talza: the speed and accuracy profile is report code, not the grading engine, so the Talza copy of the
engine does not need a re-port for scores to stay identical. Talza was not changed.

This document describes how the accounts receivable (AR) assessment was produced by duplicating the
existing accounts payable (AP) assessment, what was reused, what had to change, and what is still
outstanding. Read [PRODUCT_HANDOFF.md](PRODUCT_HANDOFF.md) first: the product rules there (brand,
retained results, numbered attempts, open starts, candidate-visible percentages only, content lives
only in the protected database) apply unchanged to the AR assessment.

**This repository is public.** No AR question wording, option text, marked answer or marking key is
in git. The draft package is generated from a private builder that is git-ignored (see section 4).

## 1. What was duplicated, and how

The AP assessment is not a self-contained unit: it is (a) a shared candidate/admin platform and
(b) one private content package published into it. Duplicating the whole platform would have created
a second copy of timing, atomic save/submit, grading, screening, privacy, email and reporting — the
exact duplication `AGENTS.md` rule 3 forbids. The duplicate therefore reuses the platform and adds a
second content package plus the small number of places that were hard-coded to one family.

| Layer | Reused as-is | Made family-aware |
| --- | --- | --- |
| Routing (`/assessments`, `/assessments/<slug>`, `/assessment`, `/admin/assessments`) | yes — already slug-driven | — |
| Start/save/submit, deadlines, atomic state, revision conflicts | yes | — |
| Grading (`battery-v2`, server-side, server-re-evaluated formulas) | yes | stored engine name is now `battery-v2` (was `ap-battery-v2`) |
| Screening, ID encryption/masking, attempt numbering, privacy notice | yes | — |
| Result email, recruiter report, catalogue | yes | two hard-coded AP labels removed, see section 3 |
| Public practice (three formats, untimed) | yes | selects its table from the assessment slug |
| Content: questions, documents, marking key | new for AR | — |
| Database | same `ASSESSMENT_DB` (`tt-assessments`), slug `ar-clerk-v1` | — |

## 2. Entry points

- Catalogue: `/assessments` now lists both published assessments.
- Welcome: `/assessments/ar-clerk-v1` (title "Accounts Receivable Clerk Assessment", client
  "Talent Tree", 20-minute server-enforced limit, 6 sections).
- No invitation is needed; the existing optional invitation links keep working.
- Recruiter: `/admin/assessments` — the candidate list, report, printable PDF and result email are
  the same surfaces, filtered by assessment.

**Nothing is published.** The catalogue shows the AR assessment only after the owner publishes an
approved version (section 5). Until then `/assessments/ar-clerk-v1` correctly reports that the
assessment is not open.

## 2a. Conformance to the Talza Assessment Blueprint

The content is authored against the blueprint supplied by the owner (A.0.2, 5 November 2026). The
blueprint is a specification, not evidence: where it states a rule it is implemented, and where it
states something that only local evidence can settle (timing, weights, difficulty labels, cut score)
this document records the gap in section 6 instead of asserting a result.

| Blueprint requirement | How the build satisfies it |
| --- | --- |
| Component weights A 20 / B 60 / C 20 | Four scoring components: A Foundations 20, B Work sample 60 (B1 16, B2 24, B3 20), C Controls and handoff 20 (C1 12, C2 8). A section's `cap` is now a point weight, and the validator refuses a section whose authored points do not equal its cap, so a component cannot drift away from its share. |
| Named tasks A1–A6, B1–B3, C1–C3 | Item ids carry the blueprint task: `a1`–`a6`, `b1a`–`b1d`, `b2a`–`b2f`, `b3a`–`b3e`, `c2a`–`c2c`, `c2d`. |
| 25 fields, 12 scored tasks | 25 activities in 6 sections worth **100** points. All 25 are scored by the server; none waits for a person. |
| Wording tiers and difficulty labels | Items carry `level`: 25 points foundation, 59 core, 16 stretch, exactly the blueprint's authored mix. The level is a quiet label in the candidate UI, never a hint or a score. |
| Unsigned amounts as exact cents | Amount fields are `format: "rand"`. `cleanBatteryWorkbook` refuses a minus sign or brackets on entry, so a signed figure never becomes a wrong answer. `R2 300,00`, `2,300.00` and `2300` all parse to the same cents. |
| A reference field takes a single document code | New item type `ref`, compared on letters and digits only (`GRN-77` = `GRN 77` = `grn77`). An amount typed in a code box scores zero, and the box warns before submission. |
| Zero or full points per field; a blank submitted field is 0 | Unchanged engine behaviour; a blank is scored as wrong rather than skipped, so a submitted form is always out of the full mark. |
| Written handoff on four anchors | New item type `note`, **scored automatically**. The four anchors (facts, status, next action with owner, timing) are encoded as evidence markers in the scoring key, never in the candidate payload. Each criterion is worth 2 points, all or nothing within that criterion, so a compliant note earns 8 and a note that misses the timing loses exactly 2. Negation is understood: "do not release the refund" satisfies the status criterion, "release it" fails it. |
| Every point automated, no manual marking | There is no reviewer route, no pending state and no way for a person to set a score. The per-criterion award and the marker that matched are reported, so the mark is auditable without being editable. |
| Manual decisions kept separate from the score | `assessment_decisions` records `advance` / `hold` / `not_advance` with an author and a reason, and never writes to a score column. |
| A decision is not a score | `assessment_decisions` records `advance` / `hold` / `not_advance` with an author and a reason, and never writes to a score column. |
| A submitted attempt is always final | `combineScores` now always returns `status: "scored"` with a total, because every item is scored on submission. The old `pending_review` state is retired. |
| No cascading errors | Reference, disposition and result are separate fields, the two adjusted balances are separate dependent fields, and no field borrows another exhibit's figure. |
| No keys, anchors or rationale in the candidate payload | `publicBattery` emits id, type, prompt, level, instructions, options, cell ref, and amount format only. A test asserts the words `rubric` and `anchors` never appear in the candidate payload. |
| Rejects a 70 % convention as a cut score | No cut score is applied or displayed. `passed` / `pass_percent` remain computed and unsurfaced (see section 7). |
| AR is a later expansion profile needing its own matrix, form version and validation record | This form is version `ar-clerk-v1` with its own content, its own practice table and its own approval record; it makes no claim to inherit the AP form's validity. |
| An owner decision supersedes the blueprint's human handoff | The blueprint expects the handoff to be marked by a trained reviewer. The owner has directed that **all scoring be automated**, so the handoff is machine-scored instead (see deviation 4). |

### Deviations and open items against the blueprint

Recorded rather than papered over:

1. **No cut score, no pilot, no Angoff study.** The blueprint asks for independent South African SMEs
   and a 100–200 attempt pilot per stable form. Neither exists. The form is labelled **draft/pilot**
   and no validity claim is made anywhere in the product.
2. **Timing is unproven.** 25 fields in 20 minutes is a design assumption, not a measurement. The
   blueprint's own ~28-minute figure is a design target; this form keeps the platform's existing
   20-minute limit and needs a timed pilot before either number is repeated as fact.
3. **The difficulty mix is now exactly 25/59/16**, matching the blueprint. The item-review bands
   (foundation .75–.95, core .45–.80, stretch .30–.65) still cannot be applied until real responses
   exist, so the labels remain author intent.
4. **The handoff is machine-scored, not human-marked.** This is a deliberate departure from the
   blueprint at the owner's direction. It buys full automation and removes the operational step, and
   it costs something that must be stated plainly: a written answer is now judged on the presence of
   evidence, not on the quality of the reasoning or the accuracy of the figures quoted. A candidate
   who names the document, states the hold, promises an action and a time earns all 8 even if the
   surrounding explanation is poor; a candidate who explains the situation beautifully but forgets to
   promise an update time loses 2. The markers are tuned to the facts the
   note is asked to contain, and every mark names the marker that produced it, so the trade-off is
   visible rather than hidden. **If the owner ever wants a judgement of quality rather than content,
   that is the point where a human mark has to return.**
5. **The handoff is C2 only.** The blueprint's handoff is a single written note worth 8 points on the
   four anchors. It is one item, not one per component.
6. **B1's documents are restated inside the prompts.** The workbook has one documents tab, so the
   purchase order, goods-received note and invoice for B1 appear in the task text rather than as a
   separate sheet. This is a presentation compromise, not a change to the task.

## 3. What had to change in shared code

Small, and each was required for correctness rather than preference:

1. **Practice selection** (`src/assessments/practice-tables.js`, `practice.js`, `practice-ar.js`).
   Practice content is checked against the published assessment for reuse, and the guard compares
   *one* practice table. Publishing an AR battery against the AP practice table would therefore be
   both wrong (AR practice would be payable-flavoured) and trivially collision-prone. Practice is now
   chosen by slug: `ar-*` uses the receivable table, everything else — including every existing AP
   slug and older invitation links — uses the payable table unchanged. The evaluator is shared, not
   copied (`practiceFeedbackFor`).
2. **Practice scope on the server** (`functions/lib/practice-isolation.js`, start and publish routes).
   `assertPracticeIsolation` takes the assessment's own scope; a new `assertNoPracticeReuse` checks
   every table for callers that do not know the family. The start route now also selects `d.slug`.
3. **Family-neutral wording** (`AssessmentAdmin.jsx`, `assessment-email.js`). The report said
   "not independent proof of full-function **AP** competence … verify **Sage 300** usage" and the
   score columns said "Technical knowledge / Reconciliation". The caveat now follows the assessment
   title, and the columns read "Knowledge / Practical work", which is accurate for both families
   (the reconciliation column has always held every practical activity, not only reconciliation).
4. **Catalogue sample** (`AssessmentCatalog.jsx`). The illustrative task on the public catalogue —
   labelled a sample — was payable-specific on a page that now lists two families. It is unchanged
   in substance, sourced from one constant.
5. **Stored engine name** (`functions/lib/battery.js`). `ap-battery-v2` → `battery-v2`, because the
   same engine grades every family. History is unaffected: the value is only written to new rows.

6. **Automatic handoff scoring** (`functions/lib/assessment-review.js`, `migrations/assessments/0005_automated_note_scoring.sql`).
   A `note` is scored by matching the candidate's own words against evidence markers in the key, on a
   whole-word and negation-aware basis, two points per criterion and all-or-nothing within each. The
   per-criterion award and the matched marker are reported with the result so the mark can be audited.
   **Reviewer marking has been removed**: the `admin/review` route is gone (404) and `0005` marks any
   mark recorded by a person under `0004` as `source = 'reviewer'`, never used for scoring.
7. **Hiring decision** (`assessment_decisions`, `admin/decision/<id>`). Admin-only, audited, needs a
   reason, and never writes to a score column.
7. **Level and format payload** (`functions/lib/battery.js`). The candidate payload now carries an
   item's `level` and optional `hint`; neither is key material. `practice-isolation.js` now treats a
   `note` item as carrying no answer to leak, instead of failing the key as incomplete.

**Migrations 0004 and 0005 must be applied** to `tt-assessments` (`node scripts/assessment-local.mjs
migrate`, or `wrangler d1 migrations apply`). `0005` adds the note-evidence table and the `source`
column; until both are applied, the decision route returns a 500 and the report cannot list handoff
evidence. Nothing else was touched: no binding, secret, `wrangler.toml` entry or offers code changed.
Both migrations are additive and are safe to apply before anything is published.

## 4. Where the AR content lives

Private, git-ignored (`.gitignore` → `private/`):

```
private/assessments/ar-clerk-v1/
  build.mjs          # draft wording, documents and marking key; computes every marked figure
  package.json       # generated package (import through the admin form)
  build-summary.json # generated structure and marking figures
  verify-local.mjs   # end-to-end proof through the real API, prints verdicts only
  APPROVAL.md        # SME review checklist and sign-off table
```

Why a builder rather than a hand-written package: every marked number (totals, buckets, the
provision, the short payments, the post-application balance) is computed from the same source records
that the candidate reads, so a key cannot drift from its documents. The builder then runs the
production validator, grades a perfect answer sheet (must score 100 with no critical flag) and a
deliberately wrong one (must score lower and raise a flag), and refuses to write the package if
either check fails.

```sh
node private/assessments/ar-clerk-v1/build.mjs        # rebuild + self-check
node private/assessments/ar-clerk-v1/verify-local.mjs # end-to-end through the real function
```

Draft shape (25 activities in 6 sections, 100 points, every one scored by the server):

| Section | Blueprint task | Weight | Activities |
| --- | --- | --- | --- |
| Part A · Foundations | A1–A6 | 20 | 6 single-choice (credit purchase, 14-day terms, VAT inside a gross amount, a possible duplicate, a cut-off exception, a credit note) |
| B1 · Check an invoice against delivery | B1 | 16 | 3 typed results (units received, undelivered value, document code) and 1 disposition |
| B2 · Reconcile a supplier statement | B2 | 24 | 4 typed amounts (invoice value, claimed discount, discount allowed by the terms, balance outstanding), 1 disposition, 1 document choice |
| B3 · Reconcile the ledger to the cashbook | B3 | 20 | 4 typed amounts (ledger total, 61–90 bucket, 2 % provision, misallocated receipt) and 1 typed count |
| C1 · Payment controls and priority | C1–C3 | 12 | 3 single-choice (bank-detail change, verification evidence, what comes first before a payment run locks) |
| C2 · Written handoff | C2 | 8 | 1 written note (8 points), scored automatically on four evidence anchors |

The weight is the section's points, and the validator enforces `sum(item points) == section cap`, so
the composite is a plain sum out of 100 rather than a ratio that can drift. Composite = A/20 + B/60 +
C/20 exactly as the blueprint specifies, and all 100 points are awarded on submission.

### How the written handoff is scored

The note is worth 8 points: four criteria at 2 points each, all or nothing within a criterion, so a
candidate loses exactly the criteria their note does not evidence.

| Criterion | Earned by | Disqualified by |
| --- | --- | --- |
| Facts | naming the invoice **and** the bank-detail change **and** calling it unverified | — |
| Payment status | hold / held / holding / withhold / exclude | "release the refund", "release it" (unless negated) |
| Next action with owner | "will" plus an action (call, contact, verify, confirm, escalate…) | — |
| Timing | "update" plus a time today | — |

Matching is whole-word, case- and punctuation-insensitive, and negation-aware: "we will **not**
release it" satisfies the status criterion while "release it" fails it. A negation is scoped to its
own clause, so a negation intended for one phrase cannot suppress a different phrase's disqualifier.

**Known limits, stated rather than hidden:**

1. This measures content, not quality. A well-formed but shallow note earns its 8 points; a thoughtful
   note that never promises an update time loses 2.
2. A negation that *follows* the word it retracts ("hold it? no, do not hold") is not detected. No
   realistic note is written that way, and tuning against invented phrasing would be fitting the
   marker set to the test rather than to candidates.
3. Markers are language-dependent: a candidate who writes isiZulu or Afrikaans prose around the
   document codes is not accredited by these markers, even when their reasoning is right. **This is the
   strongest argument for either multilingual markers or returning to a human mark**, and it belongs in
   the SME review.

Item types, opaque option ids (`o1`…`o8`), per-item instructions, `format: "rand"` / `"count"` answer
boxes, the amount read-back, and `display: "documents"` all mirror the AP battery. The scenario uses
fictional customers, a fictional supplier and a fictional ledger; it shares no prompt, option, table or
answer with the live AP content, and reuses the blueprint's own fictional task scenarios, which were
written for this form. The practice guard enforces non-overlap with the public practice items.

## 5. How to publish (owner action, needs approval)

1. Have a receivables SME work through `private/assessments/ar-clerk-v1/APPROVAL.md` and record a
   decision on each point. Do not publish on the strength of this document alone.
2. Rebuild and verify: `node private/assessments/ar-clerk-v1/build.mjs` then `verify-local.mjs`.
3. Sign in at `/admin/assessments`, open the publish tab, and use **Import a private package file** to
   load `package.json`. Check the slug (`ar-clerk-v1`) and title before saving the draft.
4. Read the draft back (`Edit latest`) and compare the activities with the approved text.
5. Publish with both approval boxes and an approval reference. Publishing is what makes
   `/assessments/ar-clerk-v1` live in the catalogue; there is no separate deploy for content.
6. Check `GET /api/assessment/catalog?slug=ar-clerk-v1` returns the expected section and activity
   counts, and open the welcome page.

Publishing a new AR version never affects attempts already started, which keep the version they began
on. The same is true in reverse: the AP assessment keeps its published version and its practice
content.

## 6. Verification performed (2026-11-05)

| Check | Result |
| --- | --- |
| `npm test` | **353 passed, 0 failed** (the new tests cover the negation scope, the earnable-marker rule and the audit ordering) |
| `npm run build` | Pass |
| Migrations | `0004` and `0005` apply cleanly in order to a fresh SQLite database. **Not applied to any remote database** — see section 3. |
| Private package self-check (`build.mjs`) | Validator pass; weights 20/60/20 enforced; perfect sheet = **100/100** with no critical flag and nothing pending; handoff checks: compliant 8, no time 6, no owner 6, releases the refund 6, blank 0; a signed amount is refused; `R2 300,00`, `2,300.00` and `2300` all read to the same cents; the candidate payload leaks no criterion |
| Private end-to-end (`verify-local.mjs`) | **PASS, 26 checks** — sign-in, draft, read-back identical to the intended payload and key, publish, catalogue metadata only, start, 20-minute server deadline, no key material in the candidate payload, opaque option ids, autosave, submit, **100/100 with nothing pending**, an amount typed as `R 1 234,50` still scores, the candidate is not told how the handoff is marked, the report reproduces 100/100 and lists the handoff's four criteria with the markers that earned them, a paper with a vague handoff scores 92 with only the handoff losing points, **marking by hand returns 404**, a hiring decision is recorded without moving the score (100/100), and a decision without a real reason is refused |
| Rendering (React `renderToStaticMarkup`, real components) | AR practice renders the receivable table and **not** the payable one; AP practice renders its three original items unchanged; the runner renders the written-handoff textarea, the single-code input and the level labels, and tells the candidate the note is checked for facts, action and time rather than style; the report's handoff-evidence panel renders 6/8 with the four criteria, the matched marker and the missing one; no key material in the DOM |
| Cross-family safety | A new AR battery that reuses AR practice cannot be published (400); a battery reusing any practice table is refused by `assertNoPracticeReuse` |

### Not verified — do not claim these

- **No browser run.** Chromium is not installed in this environment and the Playwright browser CDN is
  not reachable, so `tests/browser/*` were not executed for AR. The existing AP browser suites also
  did not run here. Verify the AR welcome, practice, runner, results and report in a real browser
  before publishing.
- **No remote/deployed behaviour.** Nothing was drafted, published, invited or started against
  preview or production D1. No Cloudflare account was used.
- **No real content approval, no SME review, no pilot.** The content is a draft written by an
  engineer, not by a receivables specialist.
- **No validity evidence.** Nothing shows the score predicts job performance. Do not describe it as a
  pass/fail or predictive cut-off; the 75% figure in the key is unused by any view. The blueprint's
  modified-Angoff study and its 100–200 attempt pilot have not been done, so no cut score may be set.
- **No reviewer workflow rehearsal.** Marking was exercised by the local verifier and the unit tests,
  not by a real reviewer on a real attempt. The admin marking and decision panels render, but no
  browser run confirmed them end to end.
- **Result email** for an AR attempt was not sent through a live provider.

### Independent review of the automatic handoff scoring (2026-11-05)

The handoff scorer was re-read adversarially after it was written, on the principle that a marker set
which only passes its own examples has not been tested. Six defects were found and fixed; each is now
covered by a test that fails without the fix.

| # | Defect | Fix |
| --- | --- | --- |
| 1 | `matchMarker` ignored negation, so "do **not** hold it" earned the hold criterion. | Negation is applied wherever a *choice* is read: `any` and `none`. |
| 2 | The negation window was 28 characters, so a negation meant for one phrase suppressed a different phrase's disqualifier ("do not touch the ledger, release the refund" passed). | The window is scoped to the marker's own clause; a comma, full stop, or "but/and/so" ends it. |
| 3 | A criterion with disqualifiers only awarded its points to **any** text that avoided the wrong word, including text that said nothing. | A criterion must have a positive marker (`all` or `any`), enforced at build time and refused at scoring time. |
| 4 | Clause-scoped negation then over-reached the other way: "Do **not** hold the invoice refund" made the invoice number itself "negated", losing the facts criterion. | `all` markers are facts and are presence-only; only choices respect negation. |
| 5 | A decision wrote the free-text `decided_by` name into the audit trail's `actor_id`, so a caller could write any string there. | The audit actor is the authenticated admin; the typed name stays in `decided_by`. |
| 6 | The recruiter report ordered audit events by `created_at` alone, which has one-second resolution, so two events in the same second could come back in an arbitrary order. | Ordered by `created_at, rowid`, with a test that pins submit-before-decision. |

Two findings were **not** fixed, and are recorded as limits rather than patched over: a negation that
follows the word it retracts, and the fact that markers are English-only. Both are described in "Known
limits" above. Nothing was changed on the strength of an invented example.

## 7. Risks and decisions needed

1. **Content quality is the main risk.** 24 auto-scored fields and one written handoff were written
   without SME review, including VAT inside a gross amount and settlement-discount treatment under
   South African practice. Three points need a decision: the 2 % provision rate is an exercise rate
   (the task says so), the settlement discount depends on a written agreement that the advice restates
   rather than the ledger recording, and the reviewer anchors for "timing" must be read the same way by
   every reviewer. All three are on the `APPROVAL.md` checklist.
2. **Time limit.** 25 fields in 20 minutes is a design assumption. The written handoff alone will take
   several minutes. Time a real attempt before relying on the limit, and consider 25 minutes if the
   pilot shows the handoff is rushed.
3. **The handoff now measures content, not quality.** Automation removed the operational step and
   the risk of inconsistent marking, but a machine can see whether a note names the invoice, states a
   hold, names an action with an owner and gives a time; it cannot see whether the reasoning is sound
   or the figures quoted are right. Read the handoff when the score matters. The evidence report makes
   that cheap: it shows the matched marker per criterion next to what the candidate wrote.
4. **Two assessments share one catalogue and one admin list.** Recruiters must filter. If that becomes
   a problem, an explicit filter control in `/admin/assessments` is a small follow-up; the API already
   returns the assessment per attempt.
5. **Party names can collide with the live AP assessment.** The first draft of this content
   independently chose customer names that the live AP assessment already uses (the AP versions are
   recorded in `PRODUCT_HANDOFF.md` section 4), which would have shown the same organisations in two
   assessments in one catalogue. They were renamed. Anyone drafting a further family should read that
   table first: the AP battery is not in git, but its party names are described there in the change
   log.
6. **Practice content is public and non-financial by design.** If the owner prefers finance-flavoured
   practice for AR, change `practice-ar.js` — but re-run the isolation guard, because practice may not
   overlap the published battery.
7. **Retention, privacy wording and test records** carry over unchanged from the AP assessment and
   remain open decisions in `PRODUCT_HANDOFF.md` section 8.
