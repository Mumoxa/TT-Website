/* Per-form score comparison for parallel forms (owner decision 2026-11-27). Read-only; never changes a score.
   The forms of one assessment share a blueprint but are not statistically equated, so their averages are compared
   once each live form has enough results. Rules agreed with the owner: at least 30 first attempts per form, and a gap of
   more than 5 marks between the highest and lowest form average is flagged for review.
   - Only first attempts count: a second attempt carries practice from the first.
   - Only the live (active) version of each form label counts. Replaced versions are listed separately for context.
   - With about 30 results per form, chance alone can move a form average by several marks, so every gap is reported
     with an approximate 95% margin (Welch). A flagged gap whose margin still includes 0 may be chance. */

export const MIN_PER_FORM = 30;
export const GAP_LIMIT = 5;

const round1 = (x) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);
const mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
const sd = (xs) => { if (xs.length < 2) return null; const m = mean(xs); return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1)); };
const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

function summarise(label, version, rows) {
  const overall = rows.map((r) => num(r.overall_score)).filter((x) => x !== null);
  const pick = (k) => round1(mean(rows.map((r) => num(r[k])).filter((x) => x !== null)));
  const m = mean(overall), s = sd(overall), n = overall.length;
  const half = s !== null && n > 1 ? 1.96 * s / Math.sqrt(n) : null;
  return { form_label: label, version_label: version, n, mean: round1(m), sd: round1(s),
    ci_low: half === null ? null : round1(m - half), ci_high: half === null ? null : round1(m + half),
    knowledge_mean: pick('knowledge_score'), reconciliation_mean: pick('reconciliation_score'), _scores: overall };
}

/** rows: one per graded attempt with slug, title, form_label, version_label, form_active, attempt_number, scores. */
export function compareForms(rows, { minPerForm = MIN_PER_FORM, gapLimit = GAP_LIMIT } = {}) {
  const bySlug = new Map();
  for (const r of rows) { if (!r.form_label) continue; if (!bySlug.has(r.slug)) bySlug.set(r.slug, []); bySlug.get(r.slug).push(r); }
  return [...bySlug.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([slug, list]) => {
    const first = list.filter((r) => Number(r.attempt_number || 1) === 1);
    const live = first.filter((r) => Number(r.form_active) === 1);
    const groups = (src) => { const g = new Map(); for (const r of src) { const k = r.form_label + '|' + r.version_label; if (!g.has(k)) g.set(k, []); g.get(k).push(r); } return g; };
    const liveLabels = [...new Set(list.filter((r) => Number(r.form_active) === 1).map((r) => r.form_label + '|' + r.version_label))];
    const forms = [...groups(live).entries()].map(([k, rs]) => summarise(...k.split('|'), rs));
    // Live forms with no first attempts yet still appear, with n = 0.
    for (const k of liveLabels) if (!forms.some((f) => f.form_label + '|' + f.version_label === k)) forms.push(summarise(...k.split('|'), []));
    forms.sort((a, b) => a.form_label.localeCompare(b.form_label));
    const earlier = [...groups(first.filter((r) => Number(r.form_active) !== 1)).entries()].map(([k, rs]) => summarise(...k.split('|'), rs))
      .sort((a, b) => (a.form_label + a.version_label).localeCompare(b.form_label + b.version_label));
    const short = forms.filter((f) => f.n < minPerForm);
    let status, gap = null, margin = null, highest = null, lowest = null;
    const scored = forms.filter((f) => f.n > 0);
    if (scored.length >= 2) {
      highest = scored.reduce((a, b) => (b.mean > a.mean ? b : a)); lowest = scored.reduce((a, b) => (b.mean < a.mean ? b : a));
      gap = round1(highest.mean - lowest.mean);
      const se = highest.n > 1 && lowest.n > 1 ? Math.sqrt((sd(highest._scores) ** 2) / highest.n + (sd(lowest._scores) ** 2) / lowest.n) : null;
      margin = se === null ? null : round1(1.96 * se);
    }
    if (forms.length < 2) status = 'single';
    else if (short.length) status = 'collecting';
    else status = gap > gapLimit ? 'review' : 'ok';
    const message = {
      single: 'Only one live form, so there is nothing to compare.',
      collecting: `Collecting results: ${short.map((f) => `form ${f.form_label} needs ${minPerForm - f.n} more first attempt${minPerForm - f.n === 1 ? '' : 's'}`).join(', ')}. Gaps shown so far are not reliable.`,
      ok: `The form averages are within ${gapLimit} marks of each other (largest gap ${gap}).`,
      review: `Form ${highest?.form_label} averages ${gap} marks above form ${lowest?.form_label}, more than the ${gapLimit}-mark limit. ` +
        (margin !== null && gap - margin > 0 ? 'The gap is larger than its margin of error, so it is unlikely to be chance: compare the two forms item by item.'
          : 'Its margin of error still includes no difference, so it may be chance: keep collecting before changing a form.'),
    }[status];
    const strip = ({ _scores, ...f }) => f;
    return { slug, title: list[0].title, status, message, gap, gap_margin: margin, highest: highest?.form_label || null, lowest: lowest?.form_label || null,
      min_per_form: minPerForm, gap_limit: gapLimit, forms: forms.map(strip), earlier_versions: earlier.map(strip),
      later_attempts_excluded: list.length - first.length };
  });
}
