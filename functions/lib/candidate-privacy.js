// Restricted identity protection. This module is server-only; never import it in UI.
const encoder=new TextEncoder();
const bytes=value=>Uint8Array.from(atob(value),char=>char.charCodeAt(0));
const base64=value=>btoa(String.fromCharCode(...new Uint8Array(value)));
export class PrivacyConfigurationError extends Error {}
export async function identityHash(env,definitionId,idNumber) {
 if(typeof env.ASSESSMENT_ID_HASH_KEY!=='string'||env.ASSESSMENT_ID_HASH_KEY.length<32)throw new PrivacyConfigurationError('Identity matching is not configured.');
 const key=await crypto.subtle.importKey('raw',encoder.encode(env.ASSESSMENT_ID_HASH_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const signature=await crypto.subtle.sign('HMAC',key,encoder.encode('assessment-id-v1:'+definitionId+':'+idNumber));
 return [...new Uint8Array(signature)].map(value=>value.toString(16).padStart(2,'0')).join('');
}
export async function encryptId(env,idNumber) {
 let material;
 try{material=bytes(env.ASSESSMENT_PII_KEY);}catch{throw new PrivacyConfigurationError('Private identity storage is not configured.');}
 if(material.length!==32)throw new PrivacyConfigurationError('Private identity storage is not configured.');
 const key=await crypto.subtle.importKey('raw',material,{name:'AES-GCM'},false,['encrypt']);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,encoder.encode(idNumber));
 return 'v1.'+base64(iv)+'.'+base64(ciphertext);
}
// Inverse of encryptId's existing v1 envelope, for server-only private data.
// Authentication failure and malformed ciphertext are never treated as plaintext.
export async function decryptPrivate(env, value) {
 let material;
 try { material = bytes(env.ASSESSMENT_PII_KEY); } catch { throw new PrivacyConfigurationError('Private storage is not configured.'); }
 if (material.length !== 32) throw new PrivacyConfigurationError('Private storage is not configured.');
 const parts = typeof value === 'string' ? value.split('.') : [];
 if (parts.length !== 3 || parts[0] !== 'v1') throw new Error('Invalid private data envelope.');
 try {
  const iv = bytes(parts[1]), ciphertext = bytes(parts[2]);
  if (iv.length !== 12) throw new Error('Invalid IV');
  const key = await crypto.subtle.importKey('raw', material, {name:'AES-GCM'}, false, ['decrypt']);
  const plaintext = await crypto.subtle.decrypt({name:'AES-GCM',iv}, key, ciphertext);
  return new TextDecoder('utf-8', {fatal:true}).decode(plaintext);
 } catch { throw new Error('Private data could not be decrypted.'); }
}
export function maskId(idNumber) {return idNumber.slice(0,6)+'***'+idNumber.slice(-4);}
export function maskContact(phone) {
 const digits=String(phone||'').replace(/\D/g,'');
 return digits.length>=4?'+27•••••'+digits.slice(-4):'Not recorded';
}
export function publicScreening(row) {
 return {
  contact_number_masked:maskContact(row.contact_number),
  id_number_masked:/^\d{6}\*{3}\d{4}$/.test(row.id_number_masked||'')?row.id_number_masked:'Not recorded',
  earliest_start_date:row.earliest_start_date||null,
  first_day_confirmed:row.first_day_confirmed===1||row.first_day_confirmed===true,
  travel_mode:row.travel_mode||null,
  travel_description:row.travel_description||'',
  own_transport:row.own_transport||null,
  assignment_available:row.assignment_available||null,
  assignment_note:row.assignment_note||'',
 };
}

/* Age derived from an ID number. Server-only, same module as decryptPrivate.
   The report never carries the birth date or the ID number itself, only the whole-year age at asOf.
   South African ID: first six digits YYMMDD. Century rule: YY not greater than the current two-digit year
   belongs to this century, otherwise the previous one. Anything not a plausible date yields null. */
export function ageFromIdNumber(idNumber, asOf = new Date()) {
  const match = String(idNumber ?? '').match(/^\s*(\d{2})(\d{2})(\d{2})/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const now = asOf instanceof Date ? asOf : new Date(Number(asOf) || Date.parse(asOf));
  if (Number.isNaN(now.getTime())) return null;
  const century = year <= now.getUTCFullYear() % 100 ? 2000 : 1900;
  const birthYear = century + year;
  const birth = Date.UTC(birthYear, month - 1, day);
  const check = new Date(birth);
  if (check.getUTCFullYear() !== birthYear || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  if (birth > now.getTime()) return null; // birth date in the future
  let age = now.getUTCFullYear() - birthYear;
  const birthdayPassed = now.getUTCMonth() > month - 1 || (now.getUTCMonth() === month - 1 && now.getUTCDate() >= day);
  if (!birthdayPassed) age -= 1;
  return Number.isFinite(age) ? age : null;
}
