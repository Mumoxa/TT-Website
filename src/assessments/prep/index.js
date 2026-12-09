// Preparation content (recap + practice) for each assessment family, chosen by slug.
// Separate from practiceForSlug: prep is shown only when the catalogue reports it safe
// (prep_available), and it never gates the start of an assessment.
import { AP_PREP } from './ap.js';
import { AR_PREP } from './ar.js';
import { HR_PREP } from './hr.js';

export const PREP_MODULES = Object.freeze([AP_PREP, AR_PREP, HR_PREP]);

export function prepForSlug(slug) {
  if (slug === undefined || slug === null || slug === '') return AP_PREP;
  if (typeof slug !== 'string') return null;
  if (/^ap-/.test(slug)) return AP_PREP;
  if (/^ar-/.test(slug)) return AR_PREP;
  if (/^hr-/.test(slug)) return HR_PREP;
  return null;
}

const words = text => String(text || '').trim().split(/\s+/).filter(Boolean).length;

// Words a candidate reads in the recap step (the notice and practice are counted separately).
export function recapWordCount(prep) {
  return prep.sections.reduce((total, section) => total + words(section.outcome) + words(section.notes)
    + section.brushUp.reduce((sum, line) => sum + words(line), 0)
    + (section.method || []).reduce((sum, line) => sum + words(line), 0), 0);
}

const normalizeTitle = value => String(value || '').normalize('NFKC')
  .replace(/^\s*\d+\s*[.·:)-]?\s*/, '').replace(/\s+/g, ' ').trim().toLowerCase();

// "1 · Employee records", "1. Employee records" and "Employee records" all match.
export function matchesSectionTitle(live, expected) {
  const a = normalizeTitle(live);
  return a !== '' && a === normalizeTitle(expected);
}

// Recap sections for the live assessment, in live order. A section shows only when its live
// title matches the module's expected title, so a renamed section shows no stale note.
export function recapSections(prep, liveTitles) {
  if (!prep || !Array.isArray(liveTitles)) return [];
  return liveTitles.flatMap((live, index) => {
    const section = prep.sections.find(candidate => matchesSectionTitle(live, candidate.expectedTitle));
    return section ? [{ ...section, number: index + 1, title: normalizeTitle(live) === '' ? section.expectedTitle : String(live).replace(/^\s*\d+\s*[.·:)-]?\s*/, '').trim() }] : [];
  });
}
