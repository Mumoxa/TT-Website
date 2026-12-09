# Assessment preparation: recap and practice before each assessment

Status: design, awaiting owner approval. Date: 2026-12-09.

This repository is public. Nothing here, and nothing built from it, may contain live question
wording, options, answers, marking keys or the names and figures used in a live scenario
(`docs/assessments/PRODUCT_HANDOFF.md` §2 rule 9).

## 1. Intent and why

Experienced finance and HR candidates are scoring poorly. Before the timer starts, give each
candidate about five minutes of preparation:

1. a short, diplomatic notice that recommends preparing and says the result is recorded;
2. a two-to-three-minute recap: what each section assesses, what to brush up, short refresher notes;
3. a practice round in the real line of questioning, with an explanation after each answer.

Evidence that this is aimed at the right place (owner-supplied observation plus
`PRODUCT_HANDOFF.md` §4): on an earlier Accounts Payable version, 11 real candidates scored
41–95 % on knowledge but 0–13 % on the practical workbook. Since then the method hints and
definitions were deliberately removed from the live items (v6, v7). The weak area is the
practical method (reconciling a statement, ageing, accruals, VAT from a gross amount), not
vocabulary. The recap therefore weights **method for the practical sections** over definitions.

Preparation cannot fix test-design causes of low scores (time pressure, no partial credit on
multi-select, an unvalidated threshold). Those stay out of scope here and are noted in §9.

## 2. Goals, non-goals, anti-goals

Goals
- Every live knowledge assessment (`ap-clerk-v1`/`ap-clerk-v2`, `ar-clerk-v1`, `hr-assistant-v1`)
  gets its own preparation: notice → recap → practice → details.
- Total time about five minutes: recap reads in 2–3 minutes (≤ 650 words per assessment, at about
  220 words a minute), practice is 5–6 items (about 2 minutes).
- Preparation is the default, recommended path. It can be skipped.
- Practice gives immediate feedback **and a one-to-three-sentence explanation** of why.

Non-goals
- The Workplace Personality Profile: its statements have no right answers. It keeps its current
  flow with no recap.
- No change to live items, keys, scoring, timer, attempts or results.
- No database tables, admin editing screen or content versioning in D1 (approach B, later if
  wanted).
- No recording of whether a candidate prepared. Practice writes no records today and stays that
  way (no new personal data, no privacy-notice change).

Anti-goals (would make this a failure even if it works)
- Preparation that reveals, paraphrases or hints at a live answer, or reuses a live scenario,
  name, document code or figure.
- Any wording that says or implies the result decides, ranks, passes or fails the application.
  Results may not be used as a decision factor. The site already says "It is not a pass mark that
  decides your application"; the notice must stay consistent with that and with the privacy
  notice.
- Preparation that takes noticeably longer than five minutes, or that feels like a second test.
- Accounting or HR content that is wrong. Every note is a draft until a subject expert signs it
  off (see §7).

## 3. Constraints

- Stack and patterns already in use: React views inside `AssessmentApp.jsx` (`view` state),
  `ca-` / `tta-` styles from `candidate-ui.css` and `assessment.css`, practice data as plain JS
  modules chosen by slug (`practice-tables.js` → `practiceForSlug`). No new dependencies.
- Practice isolation is enforced by `functions/lib/practice-isolation.js` and
  `scripts/check-assessment-practice.mjs` (prompt, option text, answer values and source-table
  fingerprint must not match the live battery). New practice content must pass the same check,
  and the check must cover every new prep item, including explanations' figures (§6.4).
- Candidates see percentages only, never pass or fail (`PRODUCT_HANDOFF.md` §2 rule 5).
- Accessibility contract from `DESIGN.md`: keyboard-operable, `aria-live` feedback, visible focus,
  AA contrast, works at 390 px.
- AP and AR are mirrored in the Talza repository; this change is Talent Tree only. Talza is not
  touched.

## 4. Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Prep content as versioned JS modules in the repo, one per assessment family, selected by slug, like the current practice tables. | Fast, reviewable in a pull request, isolation-checked by tests. Changing a note needs a code change and deploy. |
| B | Prep stored with each assessment version in D1, edited in the admin console. | Owner can edit without a developer, but needs schema, admin UI and a harder isolation check. About three times the work. |
| C | A downloadable prep guide (PDF) per assessment. | Cheapest, but no interactive practice or feedback, and low read-through. |

The owner accepted A by not objecting to the recommendation (2026-12-09). B stays possible later:
the module shape in §6.1 is plain data and can move into a version payload unchanged.

## 5. Decided by the owner

- Build it for each assessment; Claude drafts all content from what exists ("assess what we have
  and build from there"). No outcome list was supplied.
- Notice: diplomatic, "a bit cryptic": the result is recorded. Results are **not** allowed to be
  a decision factor, so the wording must not say or imply that they influence decisions.
- Recommend practice strongly; do not force it.
- Five minutes per assessment at most.

## 6. Design

### 6.1 Content modules

`src/assessments/prep/` with one module per family: `ap.js`, `ar.js`, `hr.js`, plus `index.js`
exporting `prepForSlug(slug)`: `ap-*` and an empty/legacy slug (older invitation links) → AP,
`ar-*` → AR, `hr-*` → HR, **anything else → `null`** (no prep), so an unrelated future assessment
such as `bookkeeping-to-trial-balance` never inherits the AP recap. *(Builder-check call.)*

`prepForSlug` is a **separate lookup**. `practiceForSlug` and the format-only practice tables stay
exactly as they are, because the server uses them in the live start check (503 on overlap) and the
publish check (400). Shipping prep therefore cannot block a live start. *(Builder-check call.)*

Shape (plain frozen data):

```js
{
  family: 'ap',
  status: 'draft',                 // 'draft' | 'approved' — see §7
  minutes: 5,
  sections: [                      // one per live section, matched by section number
    {
      number: 1,
      outcome: 'Post supplier invoices, payments and credit notes to the right side of the creditors ledger.',
      brushUp: ['Creditors are a liability: credits increase what you owe, debits reduce it.', ...], // 2–4 bullets
      notes: '2–4 sentence refresher, or for practical sections a short numbered method',
      method: ['Start from the statement closing balance', ...] // practical sections only, ≤ 6 steps
    },
  ],
  practice: {
    docTitle, docHeaders, source,  // a small practice document, a NEW fictional scenario
    items: [                       // 5–6 items; types: single, multi, cell
      { id, type, prompt, options?, answer, explanation, sectionNumber }
    ],
  },
}
```

Section numbers and titles come from the live catalogue at run time (`section_titles`); the module
supplies outcome, brush-up, notes and method for section N **plus the expected title**. A note is
shown only when the live title for that number matches the expected title (normalised, ignoring the
"1." / "1 ·" prefix). If none match, the recap shows the general notice and practice only. A wrong
note under a heading is worse than no note. *(Builder-check call.)*

Live section titles on 2026-12-09 (public catalogue, `GET /api/assessment/catalog`):

- `ap-clerk-v2`: 1. Debits, credits and ledger mechanics · 2. Invoices, VAT and accruals ·
  3. Payment controls and fraud prevention · 4. Group companies · 5. Practical: supplier statement
  reconciliation · 6. Practical: aged creditors, accruals and VAT. (`ap-clerk-v1` is not in the
  public catalogue today; it uses the same AP module, matched by title.)
- `ar-clerk-v1`: 1. Debits, credits and the debtors ledger · 2. Invoicing, VAT and cut-off ·
  3. Credit control and fraud prevention · 4. Bad debts and the debtors control account ·
  5. Practical: receipts and the customer account · 6. Practical: age analysis and collections.
- `hr-assistant-v1`: 1 · Employee records · 2 · Workplace judgement · 3 · Leave rules ·
  4 · Written email · 5 · Payroll worksheet.

### 6.2 Content scope (drafted by Claude, from what exists)

Grounding: AP from the live section titles and the AP v14/v15 battery mirrored in Talza
(migrations 0081 and 0083); AR from its live section titles and the Talza debtors battery it was
ported from; HR from its live section titles only (its items exist only in production D1), so the
HR notes are the most general and need the closest expert review.

- **Accounts Payable** (6 sections): double entry in the creditors ledger (invoice, payment, credit
  note, timing items, duplicates); valid tax invoice before claiming input VAT, accruing goods
  received not invoiced; segregation of duties and verifying changed bank details by phone to a
  known number; group companies (each entity books its own invoices, intercompany payments and
  reconciling the intercompany accounts); **method** for a supplier statement reconciliation
  (statement balance → ledger balance → classify each difference as missing, posted incorrectly,
  duplicated or timing → correct the ledger → compare); **method** for aged creditors (bucket by
  days outstanding), accruals (goods received, not invoiced, excluding VAT) and input VAT from a
  VAT-inclusive amount (× 15/115).
- **Accounts Receivable** (6 sections): the debtors ledger mirror of the above (invoices increase
  the debtor, receipts and credit notes reduce it); output VAT and cut-off; credit control and
  fraud prevention (credit limits, verifying change requests); bad debts and the debtors control
  account; **method** for allocating receipts to the customer account (match by reference,
  short payments, unallocated receipts); **method** for an age analysis and choosing collection
  actions.
- **HR Assistant** (5 sections): accurate employee records; workplace judgement (confidentiality,
  escalation); leave rules under the Basic Conditions of Employment Act (annual, sick and family
  responsibility leave, cycle-based entitlements); writing a clear, professional email;
  **method** for a payroll worksheet (gross to net, check totals, round to cents).

Practice per family: 5–6 items in the same formats as the live assessment (single, multi, typed
amount) on a **new fictional scenario** with its own names, document codes and figures, at least
half of them on the practical sections. Each item carries an explanation.

The current three format-only practice items (umbrella, fruit and so on) are replaced by the new
practice for families that have prep. They remain the fallback for any slug without prep.

### 6.3 Candidate flow and screens

`AssessmentApp.jsx` welcome view, non-personality assessments with prep:

```
[Notice panel]
  Prepare before you start (about 5 minutes)
  Your result is recorded with your application and read by a Talent Tree recruiter alongside
  your experience and references. A short recap and a practice round help it reflect what you
  can do day to day. Nothing is timed or saved until you start the assessment.

  [ Prepare first · about 5 min → ]   (primary)
  [ Skip to your details ]            (quiet)
```

Then two steps with a step indicator ("Step 1 of 2 · Recap", "Step 2 of 2 · Practice"):

- **Recap** (`view === 'prep'`): one page. Per section: number and live title, "You will be asked
  to…" (outcome), "Brush up on" (bullets), and the note or numbered method. Practical sections are
  visually marked "Practical". Buttons: Back, "Continue to practice".
- **Practice** (`view === 'practice'`): the existing `AssessmentPractice` component extended with
  an `explanation` line after feedback ("Correct." / "Not quite." + right answer + why), and a
  documents table with more than two rows. Buttons: Back to recap, "Continue to your details".
- Details form, start dialog and timer: unchanged. The "Try the practice" link on the details form
  goes to the recap (`prep`) when prep exists.

Notice wording rules: say "recorded" and "read by a recruiter alongside your experience and
references" (already true and already on the catalogue page). Never "score decides", "pass",
"fail", "ranked", "shortlisted", "influences" or "used to decide". The final wording is in the
module (`notice`), reviewed in the pull request. The catalogue sentence "It is not a pass mark that
decides your application" stays.

Catalogue copy (`AssessmentCatalog.jsx`, "Lets you practise first"): updated to mention the recap,
for example "Recap and practice first: a five-minute refresher on what is assessed and a practice
round. Practice is never scored or saved."

### 6.4 Isolation and leakage guard

- Extend `practice-isolation.js` with `assertPrepIsolation(payload, key, prep)`: a prep module's
  practice items are checked exactly like the current practice table (prompts, option text,
  answers, source fingerprint), and **no number in a recap note, method step or explanation equals
  a live answer value**, and no live document code (`[A-Z]{2,4}-\d+`) or capitalised proper name
  from the live documents appears in prep text.
- Standard figures are exempt from the number rule through an explicit per-module
  `standardFigures` list (for example 15, 115, 30, 60, 90, 120 and statutory leave days), and numbers
  below 10 are ignored. Practice option text avoids the live choice wording (the check enforces
  this); recap notes may use ordinary job vocabulary. *(Builder-check call.)*
- The server's **publish** route also runs `assertPrepIsolation` for the slug's prep (400 on
  overlap), so a future content change cannot silently collide with prep. The **start** route does
  not, so prep can never stop a candidate starting. *(Builder-check call.)*
- `scripts/check-assessment-practice.mjs` gains a `--slug` argument and checks both the format
  practice and the prep for that slug.
- **Server-confirmed display (the release gate).** HR items exist only in production D1, live AR
  is v3 (not the Talza port) and `ap-clerk-v2` has no mirror, so no one can check prep against
  the real content before merge. The catalogue route (`functions/lib/assessment-catalog.js`)
  therefore runs `assertPrepIsolation` against each published version's own payload and key on
  the server, and returns only a boolean `prep_available` (never content or key). The candidate UI
  shows the Prepare path only when `prep_available` is true; otherwise it shows today's flow with
  the format practice. An overlap hides prep and is logged server-side (no content in the log), so
  a collision can never reach a candidate and never blocks a start. This makes the gate automatic
  for every family and both AP versions, with no owner export step. *(Builder-check call.)* The live payload is only available to
  the owner, so this runs through `scripts/check-assessment-practice.mjs` with an exported payload
  (an owner step before deploy), and in unit tests against synthetic batteries and, for AP, against
  the Talza-mirrored v14/v15 package loaded from a path outside the repo (never committed).
- Unit tests: every family's practice passes its own isolation check against synthetic batteries;
  recap word count ≤ 650; 5–6 practice items, each with an explanation; `prepForSlug` mapping;
  personality returns `null`; notice text contains none of the banned words in §6.3.
- Unit tests for the catalogue: `prep_available` is true for a clean synthetic battery, false for
  one that overlaps prep, and the response never contains key fields.
- Browser test (Playwright): welcome → Prepare → recap → practice (answer one item, see the
  explanation) → details, at 1280 px and 390 px, keyboard only; and the fallback flow when
  `prep_available` is false.

## 7. Content approval

All recap and practice content is a draft written by Claude, not by an accountant or HR
practitioner. Each module carries `status: 'draft'`. Default behaviour (Claude's call, owner can
change): drafts **are shown** to candidates once the owner merges, because the owner asked for this
to address current results. Each module's top comment lists what an expert must check. An
`APPROVAL` section in the pull request lists every claim needing sign-off (VAT rate and fraction,
BCEA leave entitlements, accrual treatment).

## 8. Left to the builder

- Visual layout of the recap and notice within the existing `ca-` / `tta-` styles.
- Exact copy of notes and practice items, within §6.2, the word budget and the anti-goals.
- Whether recap sections are collapsible on phones.
- Splitting `AssessmentPractice` vs. a new component, as long as the current fallback practice keeps
  working unchanged.

## 9. Out of scope, recommended separately

- Look at item-level results to see where marks are lost, before and after this ships, so the
  effect can be seen. Prep is not recorded, so the comparison is by date (before/after release).
- Review test-design causes: 22 items in 20 minutes, all-or-nothing multi-select, the unvalidated
  75 % threshold.
