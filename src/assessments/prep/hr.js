// HR Assistant preparation. DRAFT: needs subject-matter sign-off before it is relied on.
// Claims to confirm (Basic Conditions of Employment Act, as amended): annual leave 21 consecutive
// days a cycle or 1 day per 17 days worked; sick leave 30 days in a 36-month cycle for a five-day
// week, 1 day per 26 days worked in the first six months; family responsibility leave 3 days a
// year after four months for those working at least four days a week (birth of a child is now
// parental leave); overtime at 1.5 times the normal wage.
// The scenario, names and figures are invented and must never reuse live content.
const NOTICE = 'Your result is recorded with your application and read by a Talent Tree recruiter alongside your experience and references. A short recap and a practice round help it reflect what you can do day to day. Nothing is timed or saved until you start the assessment.';

export const HR_PREP = Object.freeze({
  family: 'hr', status: 'draft', minutes: 5, notice: NOTICE,
  standardFigures: [17, 21, 26, 30, 36],
  sections: [
    { number: 1, expectedTitle: 'Employee records', practical: false,
      outcome: 'Keep employee records accurate, complete and private.',
      brushUp: ['Which changes need a signed form or supporting document.', 'Who may see personal information.'],
      notes: 'Change a record only from a verified request, keep the supporting document, and share personal information only with people who need it for their work.' },
    { number: 2, expectedTitle: 'Workplace judgement', practical: false,
      outcome: 'Choose a sensible, confidential response to everyday HR situations.',
      brushUp: ['Confidentiality of pay and personal matters.', 'When to escalate to your manager.'],
      notes: 'If a request touches someone else\'s private information, or a possible grievance, decline politely and escalate.' },
    { number: 3, expectedTitle: 'Leave rules', practical: false,
      outcome: 'Apply the Basic Conditions of Employment Act leave rules to a case.',
      brushUp: ['Annual leave: 21 consecutive days a cycle, or 1 day per 17 days worked.', 'Sick leave: 30 days in a 36-month cycle for a five-day week; 1 day per 26 days worked in the first six months.', 'Family responsibility leave: 3 days a year after four months, for people working at least four days a week.'],
      notes: 'Work out which leave type applies before you count days.' },
    { number: 4, expectedTitle: 'Written email', practical: true,
      outcome: 'Write a short, clear, professional email.',
      brushUp: ['A subject line that says what the email is about.', 'Answer first, then the detail and any next step.'],
      notes: 'Keep it polite and brief. Check names, dates and figures before you send.' },
    { number: 5, expectedTitle: 'Payroll worksheet', practical: true,
      outcome: 'Complete a payroll worksheet from gross pay to net pay.',
      brushUp: ['Gross pay, deductions and net pay.', 'Overtime at 1.5 times the normal hourly rate.'],
      notes: 'Work line by line and keep cents throughout.',
      method: ['Calculate gross pay, including any overtime.', 'List each deduction.', 'Net pay = gross pay − total deductions.', 'Check that the column totals agree.', 'Round to cents.'] },
  ],
  practice: {
    docTitle: 'Sedgefield Bakery payroll: one employee, November',
    docHeaders: ['Item', 'Amount (R)'],
    rows: [
      ['Gross pay', '14 800.00'],
      ['PAYE', '1 236.40'],
      ['UIF (employee)', '148.00'],
    ],
    items: [
      { id: 'hr-prep-record', sectionNumber: 1, type: 'single',
        prompt: 'An employee phones and asks you to change the bank account their salary is paid into. What do you do?',
        options: [{ id: 'o1', text: 'Change it while they are on the phone' }, { id: 'o2', text: 'Ask for a signed change form and proof of the account' }, { id: 'o3', text: 'Ask a colleague to confirm it is really them' }],
        answer: ['o2'], explanation: 'Bank details are a common target for fraud. Change them only from a verified, documented request.' },
      { id: 'hr-prep-salary', sectionNumber: 2, type: 'single',
        prompt: 'A team leader asks you what a colleague in another team earns. What do you do?',
        options: [{ id: 'o1', text: 'Tell them, since they are a manager' }, { id: 'o2', text: 'Politely decline: pay information is confidential' }, { id: 'o3', text: 'Give an approximate figure only' }],
        answer: ['o2'], explanation: 'Pay is personal information. Share it only with people who need it for their role, through the proper process.' },
      { id: 'hr-prep-annual', sectionNumber: 3, type: 'cell',
        prompt: 'An employee accrues annual leave at 1 day for every 17 days worked. They have worked 221 days. How many days of annual leave have they earned?',
        answer: 13, explanation: '221 ÷ 17 = 13 days.' },
      { id: 'hr-prep-email', sectionNumber: 4, type: 'single',
        prompt: 'A manager asks how many leave days an employee has left. Which reply opening is best?',
        options: [{ id: 'o1', text: 'Hi Thandi, Sipho has 6 leave days left for this cycle.' }, { id: 'o2', text: 'Hi Thandi, as per your previous email and our leave policy, please see below.' }, { id: 'o3', text: 'Hi, I checked the system like you asked.' }],
        answer: ['o1'], explanation: 'Give the answer first, clearly and politely. Detail can follow if it is needed.' },
      { id: 'hr-prep-net', sectionNumber: 5, type: 'cell', usesDoc: true,
        prompt: 'Using the table, what is the employee\'s net pay in rand?',
        answer: 13415.6, explanation: '14 800.00 − 1 236.40 − 148.00 = 13 415.60.' },
      { id: 'hr-prep-overtime', sectionNumber: 5, type: 'cell',
        prompt: 'An employee earns R 92.50 an hour and works 6 hours of overtime, paid at 1.5 times the normal rate. What is the overtime pay in rand?',
        answer: 832.5, explanation: '92.50 × 1.5 = 138.75 an hour. 138.75 × 6 = 832.50.' },
    ],
  },
});
