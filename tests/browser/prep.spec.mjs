import {test,expect} from '@playwright/test';
import fs from 'node:fs';
import {SYNTHETIC_BATTERY,SYNTHETIC_BATTERY_KEY} from '../fixtures/synthetic-battery.mjs';
const base='http://127.0.0.1:8790';
const key=()=>fs.readFileSync('.wrangler/assessment-sandbox/.dev.vars','utf8').match(/^ASSESSMENT_ADMIN_KEY=(.+)$/m)[1];
async function post(api,route,data){const response=await api.post(base+'/api/assessment/'+route,{headers:{Origin:base,'x-tt-assessment-admin':'1'},data});expect(response.status(),await response.text()).toBe(200);return response.json();}
// The synthetic items spread over six sections that carry the live Accounts Payable section titles.
const AP_TITLES=['1. Debits, credits and ledger mechanics','2. Invoices, VAT and accruals','3. Payment controls and fraud prevention','4. Group companies','5. Practical: supplier statement reconciliation','6. Practical: aged creditors, accruals and VAT'];
function apShaped(){const items=SYNTHETIC_BATTERY.sections.flatMap(section=>section.items);return {...structuredClone(SYNTHETIC_BATTERY),sections:AP_TITLES.map((title,index)=>({id:'s'+(index+1),title,items:[structuredClone(items[index])]}))};}
async function publish(api,slug,payload){await post(api,'admin/login',{key:key()});const draft=await post(api,'admin/draft',{slug,title:'Accounts Payable Clerk Assessment',client_name:'Talent Tree',question_payload:payload,scoring_key:SYNTHETIC_BATTERY_KEY});await post(api,'admin/publish',{version_id:draft.version_id,content_approved:true,privacy_approved:true,approval_reference:'Synthetic browser validation only'});return '/assessments/'+slug;}
const noScroll=async page=>expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
const out='.wrangler/browser-results/prep';

for(const width of [1280,390])test('prepare first: notice, recap and practice with explanations at '+width+'px, keyboard only',async({page,request})=>{
 fs.mkdirSync(out,{recursive:true});await page.setViewportSize({width,height:900});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 const route=await publish(request,'ap-prep-browser-'+width+'-'+Date.now(),apShaped());
 const calls=[];page.on('request',r=>{if(/\/api\/assessment\/(start|save|submit)/.test(r.url()))calls.push(r.url());});
 await page.goto(route);
 await expect(page.getByRole('heading',{name:'Prepare before you start (about 5 minutes)'})).toBeVisible();
 await expect(page.getByText('Your result is recorded with your application',{exact:false})).toBeVisible();
 await expect(page.getByRole('button',{name:'Try the practice',exact:true})).toHaveCount(0);
 await noScroll(page);await page.screenshot({path:`${out}/notice-${width}.png`,fullPage:true});
 await page.getByRole('button',{name:/Prepare first/}).focus();await page.keyboard.press('Enter');
 await expect(page.getByText('Step 1 of 2 · Recap')).toBeVisible();
 await expect(page.getByRole('heading',{level:1,name:'What this assessment covers'})).toBeFocused();
 await expect(page.locator('.ca-prep-section')).toHaveCount(6);await expect(page.locator('.ca-prep-tag')).toHaveCount(2);
 await expect(page.getByRole('heading',{name:/Practical: supplier statement reconciliation/})).toBeVisible();
 await noScroll(page);await page.screenshot({path:`${out}/recap-${width}.png`,fullPage:true});
 await page.getByRole('button',{name:/Continue to practice/}).focus();await page.keyboard.press('Enter');
 await expect(page.getByText('Step 2 of 2 · Practice')).toBeVisible();
 await expect(page.getByRole('heading',{level:1,name:'Practise the line of questioning'})).toBeFocused();
 await page.getByLabel('Credit the account: Kloofnek owes Fynbos more',{exact:true}).focus();await page.keyboard.press('Space');
 await expect(page.getByRole('status').filter({hasText:'Not quite. Right answer: Debit the account: Kloofnek owes Fynbos less. A credit note reduces'})).toBeVisible();
 await expect(page.getByRole('region',{name:/Fynbos Stationers/})).toBeVisible();
 const amount=page.getByRole('textbox',{name:/corrected ledger balance/});await amount.focus();await page.keyboard.type('R 17 570,00');await page.keyboard.press('Enter');
 await expect(page.getByRole('status').filter({hasText:'Correct. 14 210.00 + 3 980.00'})).toBeVisible();
 await noScroll(page);await page.screenshot({path:`${out}/practice-${width}.png`,fullPage:true});
 await page.getByRole('button',{name:/Continue to your details/}).focus();await page.keyboard.press('Enter');
 await expect(page.getByRole('heading',{name:'Your details'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Recap and practice',exact:true})).toBeVisible();
 await expect(page.getByRole('timer')).toHaveCount(0);
 expect(calls).toEqual([]);expect(errors).toEqual([]);
});

test('without server-confirmed prep the welcome page keeps the format practice',async({page,request})=>{
 const route=await publish(request,'synthetic-prep-fallback-'+Date.now(),SYNTHETIC_BATTERY);
 await page.goto(route);
 await expect(page.getByRole('button',{name:'Try the practice',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:/Prepare first/})).toHaveCount(0);
 await page.getByRole('button',{name:'Continue to details',exact:true}).click();
 await expect(page.getByRole('button',{name:'Try the practice',exact:true})).toBeVisible();
});

test('a failed catalogue keeps today\'s flow',async({page,request})=>{
 const route=await publish(request,'ap-prep-offline-'+Date.now(),apShaped());
 await page.route('**/api/assessment/catalog**',route=>route.fulfill({status:503,body:'{}'}));
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto(route);
 await expect(page.getByRole('button',{name:/Prepare first/})).toHaveCount(0);
 expect(errors).toEqual([]);
});
