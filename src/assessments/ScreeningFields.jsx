import React from 'react';
import {startDateBounds, validateStartDate} from './screening.js';
/* Form control id for each screening key, so the start form can focus the field at fault. */
export const SCREENING_FIELD_IDS={contact_number:'tta-phone',id_number:'tta-id',earliest_start_date:'tta-start-date',first_day_confirmed:'tta-first-day',travel_mode:'tta-travel',travel_description:'tta-route',own_transport:'tta-transport'};
export const emptyScreening = () => ({contact_number:'',id_number:'',earliest_start_date:'',first_day_confirmed:false,travel_mode:'',travel_description:'',own_transport:''});
export default function ScreeningFields({value,onChange,invalidField=null,errorId,availability=true}) {
  const bounds=startDateBounds();
  // Checked as soon as a date is picked: the native picker cannot grey out weekends.
  let dateProblem='';
  if(value.earliest_start_date){try{validateStartDate(value.earliest_start_date);}catch(e){dateProblem=e.message;}}
  const bad=key=>invalidField===key?{'aria-invalid':true,'aria-describedby':errorId}:{};
  const field=(key)=>(event)=>onChange({...value,[key]:event.target.type==='checkbox'?event.target.checked:event.target.value});
  return <fieldset className="tta-screening"><legend>{availability ? 'Availability and travel' : 'Contact details'}</legend>
    <label htmlFor="tta-phone">Contact number</label>
    <input id="tta-phone" {...bad('contact_number')} type="tel" autoComplete="tel" required maxLength={30} value={value.contact_number} onChange={field('contact_number')} placeholder="021 000 0000 or +27 21 000 0000" />
    <label htmlFor="tta-id">South African ID number</label>
    <input id="tta-id" inputMode="numeric" required maxLength={13} value={value.id_number} onChange={field('id_number')} autoComplete="off" aria-describedby="tta-id-help" {...(invalidField==='id_number'?{'aria-invalid':true,'aria-describedby':'tta-id-help '+errorId}:{})} />
    <p id="tta-id-help" className="tta-form-note">13 digits. Used to link your attempts; masked in reports.</p>
    {availability && <>
    <label htmlFor="tta-start-date">Earliest date you can start (your first day)</label>
    <input id="tta-start-date" type="date" required min={bounds.min} max={bounds.max} value={value.earliest_start_date} onChange={field('earliest_start_date')}
      aria-invalid={dateProblem||invalidField==='earliest_start_date'?true:undefined} aria-describedby={dateProblem?'tta-date-problem':'tta-date-help'} />
    {dateProblem ? <p id="tta-date-problem" className="tta-field-error" role="alert">{dateProblem}</p>
      : <p id="tta-date-help" className="tta-form-note">Choose a weekday from tomorrow to 90 days from today.</p>}
    <label className="tta-consent"><input id="tta-first-day" type="checkbox" {...bad('first_day_confirmed')} required checked={value.first_day_confirmed} onChange={field('first_day_confirmed')} /><span>I confirm this is the first day I can start.</span></label>
    <label htmlFor="tta-travel">How will you travel to the site?</label>
    <select id="tta-travel" {...bad('travel_mode')} required value={value.travel_mode} onChange={field('travel_mode')}>
      <option value="">Choose travel mode</option><option value="own_vehicle">Own vehicle</option><option value="lift">Lift from someone</option><option value="public_transport">Public transport</option><option value="other">Other</option>
    </select>
    {['public_transport','other'].includes(value.travel_mode) && <><label htmlFor="tta-route">Route description</label><textarea id="tta-route" {...bad('travel_description')} required maxLength={300} value={value.travel_description} onChange={field('travel_description')} rows={3}/></>}
    <label htmlFor="tta-transport">Do you have your own transport?</label>
    <select id="tta-transport" {...bad('own_transport')} required value={value.own_transport} onChange={field('own_transport')}><option value="">Choose an answer</option><option value="yes">Yes</option><option value="no">No</option></select>
    </>}
  </fieldset>;
}
