import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calendarPeriod,validDay,malaysiaDay,sessionsForDay} from '../src/lib/learning/calendar.ts';
test('January 2027 month spans full Monday-based weeks and Malaysia boundaries',()=>{
 const p=calendarPeriod('month','2027-01-20',new Date('2026-12-31T17:00Z'));
 assert.equal(p.first,'2026-12-28');assert.equal(p.end,'2027-02-01');assert.equal(p.days.length,35);
 assert.equal(p.startInstant,'2026-12-27T16:00:00.000Z');assert.equal(p.endInstant,'2027-01-31T16:00:00.000Z');
 assert.equal(p.previous,'2026-12-01');assert.equal(p.next,'2027-02-01');assert.equal(p.today,'2027-01-01');
});
test('week, invalid dates, leap day and Malaysia midnight',()=>{
 const p=calendarPeriod('week','2027-01-03');assert.deepEqual(p.days,['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03']);
 assert.equal(p.previous,'2026-12-21');assert.equal(p.next,'2027-01-04');
 for(const bad of ['2027-02-29','2027-13-01','2027-01-01x',[],null])assert.equal(validDay(bad),null);
 assert.equal(validDay('2028-02-29'),'2028-02-29');assert.equal(malaysiaDay('2026-12-31T16:00:00Z'),'2027-01-01');
});
test('overnight sessions appear on both dates; end exactly midnight excluded',()=>{
 const sessions=[{id:'1',starts_at:'2027-01-02T15:30:00+00:00',ends_at:'2027-01-02T16:30:00+00:00'},{id:'2',starts_at:'2027-01-02T14:30:00Z',ends_at:'2027-01-02T16:00:00Z'}];
 assert.deepEqual(sessionsForDay(sessions,'2027-01-02').map(s=>s.id),['1','2']);
 assert.deepEqual(sessionsForDay(sessions,'2027-01-03').map(s=>s.id),['1']);
});
