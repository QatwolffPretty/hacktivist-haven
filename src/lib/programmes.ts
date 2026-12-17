export const programmes = [
  { id: 'adult', label: 'ADULT', title: 'ADULT OPERATIONS', description: 'Adults, career switchers, professionals and independent learners.', points: ['Live instructor-led monthly sessions', 'Guided real-life security demonstrations', 'Learning progress and instructor notes', 'Attendance transcript and session history', 'Graded completion certificate (subject to eligibility)', 'Access to eligible specialist classes'] },
  { id: 'student', label: 'IT STUDENT', title: 'STUDENT TRACK', description: 'University, college, polytechnic and recognised IT-related students.', points: ['Live instructor-led monthly sessions', 'Student-focused practical lab demonstrations', 'Learning progress and instructor notes', 'Verified student training transcript', 'Graded completion certificate (subject to eligibility)', 'Evidence of completed topics'] },
  { id: 'kids', label: 'KIDS', title: 'YOUNG TECHNOLOGISTS', description: 'Younger learners entering technology and cybersecurity fundamentals.', points: ['Live, age-appropriate guided sessions', 'Safe technology and cyber demonstrations', 'Guardian-visible learning progress', 'Attendance and topic transcript', 'Graded completion certificate (subject to eligibility)', 'Parent or guardian account oversight'] },
] as const;
export type ProgrammeId = typeof programmes[number]['id'];
export type PriceMap = Partial<Record<ProgrammeId, { monthly?: number; trial?: number }>>;
export const referencePrices: PriceMap = {
  adult: { monthly: 19900, trial: 5000 },
  student: { monthly: 12900, trial: 2900 },
  kids: { monthly: 9900, trial: 2000 },
};
export function formatPrice(sen: number | undefined) {
  if (sen === undefined) return '—';
  return new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR', currencyDisplay: 'narrowSymbol', minimumFractionDigits: sen % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(sen / 100);
}
export function enquiry(subject: string) {
  return 'mailto:kitten@nexaris.my?subject=' + encodeURIComponent('Hacktivist Haven — ' + subject);
}
