import { PRACTICE_TABLES, AP_PRACTICE } from '../../src/assessments/practice-tables.js';

const normalize = value => String(value).normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
const canonicalAnswer = value => typeof value === 'number' || (String(value).trim() !== '' && Number.isFinite(Number(value)))
  ? `number:${Number(value)}` : `text:${normalize(value)}`;
const fingerprint = source => JSON.stringify(Object.entries(source).map(([ref, value]) => [normalize(ref), normalize(value)]).sort(([a], [b]) => a.localeCompare(b)));

// Checks a battery against ONE practice table: complete-content comparison, not shared format
// identifiers, formula names or incidental cells. Scope is a practice table ({items, source}).
// Errors deliberately never include private prompts, options, keys or table contents.
function overlapsTable(payload, key, table) {
  if (!payload || !Array.isArray(payload.sections) || !key?.items || !payload.workbook?.source) {
    throw new Error('Published practice isolation requires a complete battery payload and scoring key.');
  }
  const prompts = new Set(table.items.map(item => normalize(item.prompt)));
  const options = new Set(table.items.flatMap(item => (item.options || []).map(option => normalize(option.text))));
  const answers = new Set(table.items.flatMap(item => item.type === 'cell' ? [canonicalAnswer(item.answer)] : item.answer.map(id => canonicalAnswer(item.options.find(option => option.id === id).text))));
  const overlap = () => { throw new Error('Practice content overlaps the published battery.'); };
  for (const section of payload.sections) {
    if (!Array.isArray(section.items)) throw new Error('Invalid published battery content.');
    for (const item of section.items) {
      const scoring = key.items[item.id];
      if (!scoring) throw new Error('Incomplete published scoring key.');
      // A reviewer-marked note carries no answer to leak, so it cannot overlap practice answers.
      // Every other type must have an answer, or the guard fails closed.
      if (item.type === 'note') continue;
      if (!Object.hasOwn(scoring, 'answer')) throw new Error('Incomplete published scoring key.');
      if (prompts.has(normalize(item.prompt))) overlap();
      if ((item.options || []).some(option => options.has(normalize(option.text)))) overlap();
      if (item.type === 'match') {
        // Line matching: check the choice wording and the line wording against practice content.
        if ((item.choices || []).some(choice => options.has(normalize(choice.text)) || answers.has(canonicalAnswer(choice.text)))) overlap();
        if ((item.lines || []).some(line => prompts.has(normalize(line.detail)))) overlap();
        continue;
      }
      const values = Array.isArray(scoring.answer) ? scoring.answer : [scoring.answer];
      for (const value of values) {
        let text = value;
        if (item.type === 'single' || item.type === 'multi') {
          const option = item.options?.find(candidate => candidate.id === value);
          if (!option) throw new Error('Invalid published choice key.');
          text = option.text;
        }
        if (answers.has(canonicalAnswer(text))) overlap();
      }
    }
  }
  if (fingerprint(payload.workbook.source) === fingerprint(table.source)) overlap();
  return true;
}

/* Compares a published battery with the practice table for its own assessment.
   `scope` defaults to the Accounts Payable table, so existing callers and the existing
   assessment behave exactly as before. A slug-scoped practice table is passed for new families,
   so an Accounts Receivable battery is checked against receivable practice, not payable practice. */
export function assertPracticeIsolation(payload, key, scope = AP_PRACTICE) {
  return overlapsTable(payload, key, scope);
}

// Fails if ANY public practice table is reused, for callers that do not know the family.
export function assertNoPracticeReuse(payload, key) {
  for (const table of PRACTICE_TABLES) overlapsTable(payload, key, table);
  return true;
}

/* Preparation content (src/assessments/prep) carries a recap and a scenario practice in the same
   formats as the live assessment, so it gets a wider check than the format-only tables:
   1. its practice items get the complete-content comparison above;
   2. no number of 10 or more in any prep text may equal a live answer value, unless the module
      lists it as a standard figure (a VAT rate, a statutory day count, ageing buckets);
   3. no live document code (letters-dash-digits) may appear anywhere in prep text;
   4. no live multi-word proper name may appear in the practice scenario.
   Errors never include prep or battery content. */
const NAME_EXEMPT = new Set(['Talent Tree', 'South Africa', 'South African', 'Basic Conditions', 'Employment Act']);
const CODE = /\b[A-Z]{2,4}-\d+\b/g;
const NUMBER = /\d{1,3}(?:[ , ]\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g;
const toNumber = token => Number(String(token).replace(/[ , ]/g, ''));

function prepTexts(prep) {
  const recap = [prep.notice, ...prep.sections.flatMap(section => [section.outcome, section.notes, ...section.brushUp, ...(section.method || [])])];
  const practice = [prep.practice.docTitle, ...prep.practice.docHeaders, ...prep.practice.rows.flat(),
    ...prep.practice.items.flatMap(item => [item.prompt, item.explanation, ...(item.options || []).map(option => option.text)])];
  return { all: [...recap, ...practice].map(String), practice: practice.map(String) };
}

function liveTexts(payload) {
  const items = payload.sections.flatMap(section => section.items || []);
  return [...Object.values(payload.workbook.source || {}),
    ...items.flatMap(item => [item.prompt, ...(item.options || []).map(option => option.text),
      ...(item.choices || []).map(choice => choice.text), ...(item.lines || []).map(line => line.detail)])]
    .filter(value => value !== undefined && value !== null).map(String);
}

function liveAnswerNumbers(payload, key) {
  const numbers = new Set();
  const add = value => { const n = typeof value === 'number' ? value : toNumber(String(value).replace(/^R\s*/i, '')); if (String(value).trim() !== '' && Number.isFinite(n)) numbers.add(n); };
  for (const item of payload.sections.flatMap(section => section.items || [])) {
    const scoring = key.items[item.id];
    if (!scoring || item.type === 'note') continue;
    const values = Array.isArray(scoring.answer) ? scoring.answer : scoring.answer === undefined ? [] : [scoring.answer];
    for (const value of [...values, ...(Array.isArray(scoring.alternatives) ? scoring.alternatives : [])]) {
      const option = (item.type === 'single' || item.type === 'multi') ? item.options?.find(candidate => candidate.id === value) : null;
      add(option ? option.text : value);
    }
  }
  return numbers;
}

function liveNames(texts) {
  const names = new Set();
  for (const text of texts) {
    for (const run of text.match(/(?:[A-Z][\p{L}'’&.-]*(?:\s+|$)){2,}/gu) || []) {
      const words = run.trim().split(/\s+/);
      for (let start = 0; start < words.length; start += 1) {
        for (let end = start + 2; end <= words.length; end += 1) names.add(words.slice(start, end).join(' ').replace(/[.,'’]+$/, ''));
      }
    }
  }
  for (const name of NAME_EXEMPT) names.delete(name);
  return names;
}

export function assertPrepIsolation(payload, key, prep) {
  const overlap = () => { throw new Error('Preparation content overlaps the published battery.'); };
  if (!prep) return true;
  const rows = prep.practice.rows;
  const source = Object.fromEntries(rows.flatMap((row, index) => row.map((value, column) => [String.fromCharCode(65 + column) + (index + 2), value])));
  try {
    overlapsTable(payload, key, { items: prep.practice.items, source });
  } catch (error) {
    if (/overlaps/.test(error.message)) overlap();
    throw error;
  }
  const texts = prepTexts(prep);
  const live = liveTexts(payload);
  const standard = new Set(prep.standardFigures);
  const answers = liveAnswerNumbers(payload, key);
  for (const text of texts.all) {
    for (const token of text.match(NUMBER) || []) {
      const n = toNumber(token);
      if (Math.abs(n) >= 10 && !standard.has(n) && answers.has(n)) overlap();
    }
  }
  const codes = new Set(live.flatMap(text => text.match(CODE) || []));
  if (texts.all.some(text => (text.match(CODE) || []).some(code => codes.has(code)))) overlap();
  const names = liveNames(live);
  const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const name of names) {
    const pattern = new RegExp(`(^|[^\\p{L}])${escape(name)}($|[^\\p{L}])`, 'u');
    if (texts.practice.some(text => pattern.test(text))) overlap();
  }
  return true;
}
